import csv
import io
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import get_client_ip
from app.core.security import require_roles
from app.models.models import AuditLog, RefreshSession, SecurityEvent, User
from app.schemas.schemas import AdminUserStatusUpdate, AuditLogOut, SecurityEventOut, UserOut
from app.services.billing_service import log_audit, log_security_event
from app.services.email_service import send_security_notification_email

router = APIRouter(prefix="/admin", tags=["Admin Panel"])


@router.get("/stats")
def get_admin_stats(
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin")),
):
    users = db.query(User).all()
    total_users = len(users)
    verified_users = sum(1 for u in users if u.email_verified)
    unverified_users = sum(1 for u in users if not u.email_verified)
    active_users = sum(1 for u in users if u.account_status == "active")
    suspended_users = sum(1 for u in users if u.account_status == "suspended")
    return {
        "total_users": total_users,
        "verified_users": verified_users,
        "unverified_users": unverified_users,
        "active_users": active_users,
        "suspended_users": suspended_users,
    }


@router.get("/users", response_model=List[UserOut])
def list_registered_users(
    q: Optional[str] = None,
    verified: Optional[str] = None,  # all | verified | unverified
    status_filter: Optional[str] = None,  # all | active | pending | suspended
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin")),
):
    query = db.query(User)
    if q and q.strip():
        s = f"%{q.strip()}%"
        query = query.filter(or_(User.full_name.ilike(s), User.email.ilike(s), User.uid.ilike(s)))
    if verified == "verified":
        query = query.filter(User.email_verified == True)
    elif verified == "unverified":
        query = query.filter(User.email_verified == False)
    if status_filter and status_filter != "all":
        query = query.filter(User.account_status == status_filter)
    if date_from:
        try:
            dt_from = datetime.strptime(date_from, "%Y-%m-%d")
            query = query.filter(User.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.strptime(date_to, "%Y-%m-%d") + timedelta(days=1)
            query = query.filter(User.created_at < dt_to)
        except ValueError:
            pass
    return query.order_by(User.created_at.desc()).all()


@router.patch("/users/{user_id}/status", response_model=UserOut)
def update_user_status(
    user_id: int,
    payload: AdminUserStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin")),
):
    if user_id == current_admin.id:
        raise HTTPException(status_code=400, detail="You cannot suspend or alter your own active admin account.")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    target.account_status = payload.account_status
    target.is_active = payload.account_status == "active"

    if payload.account_status == "suspended":
        target.token_version += 1
        db.query(RefreshSession).filter(
            RefreshSession.user_id == target.id,
            RefreshSession.revoked_at.is_(None),
        ).update({"revoked_at": now})

    ip = get_client_ip(request)
    log_security_event(
        db,
        "ADMIN_USER_STATUS_CHANGE",
        f"Admin {current_admin.email} set {target.email} status to {payload.account_status}",
        user_id=target.id,
        email=target.email,
        ip_address=ip,
    )
    log_audit(
        db,
        current_admin.email,
        "UPDATE_USER_STATUS",
        "User",
        str(target.id),
        f"Set account status to {payload.account_status}",
        owner_user_id=current_admin.id,
    )
    db.commit()
    db.refresh(target)

    send_security_notification_email(
        target.email,
        f"Account status updated: {payload.account_status.title()}",
        f"Your IntellyMed Clinic ERP account status has been updated to '{payload.account_status}' by an administrator.",
    )
    return target


@router.get("/security-events", response_model=List[SecurityEventOut])
def list_security_events(
    limit: int = 100,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin")),
):
    return db.query(SecurityEvent).order_by(SecurityEvent.created_at.desc()).limit(min(limit, 250)).all()


@router.get("/audit-logs", response_model=List[AuditLogOut])
def list_admin_audit_logs(
    limit: int = 100,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin")),
):
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 250)).all()


@router.get("/users/export")
def export_users_csv(
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin")),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "User ID",
            "UID",
            "Full Name",
            "Email",
            "Role",
            "Email Verified",
            "Account Status",
            "Subscription Status",
            "Created At",
            "Last Login",
        ]
    )
    for u in users:
        writer.writerow(
            [
                u.id,
                u.uid,
                u.full_name,
                u.email,
                u.role,
                "Verified" if u.email_verified else "Unverified",
                u.account_status,
                u.subscription_status,
                u.created_at.isoformat() if u.created_at else "",
                u.last_login_at.isoformat() if u.last_login_at else "",
            ]
        )

    log_audit(
        db,
        current_admin.email,
        "EXPORT_USERS",
        "User",
        None,
        f"Admin exported {len(users)} user records to CSV.",
        owner_user_id=current_admin.id,
    )
    db.commit()
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="registered_users_export.csv"'},
    )
