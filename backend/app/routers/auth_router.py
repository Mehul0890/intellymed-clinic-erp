import secrets
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import get_client_ip, rate_limiter
from app.core.security import (
    REFRESH_COOKIE_NAME,
    create_access_token,
    get_current_user,
    hash_password,
    hash_token,
    validate_password_strength,
    verify_password,
)
from app.models.models import PasswordResetToken, RefreshSession, User
from app.schemas.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
    SignupRequest,
    TokenResponse,
    UserOut,
)
from app.services.billing_service import log_audit, log_security_event
from app.services.email_service import (
    send_password_reset_link_email,
    send_security_notification_email,
)
from app.services.seed_service import ensure_user_clinic_settings

router = APIRouter(tags=["Auth & Sessions"])

REFRESH_ROTATION_GRACE_SECONDS = 20


def _now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _set_refresh_cookie(response: Response, raw_refresh: str) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_refresh,
        httponly=True,
        secure=settings.IS_PRODUCTION,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/api",
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api")
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api/auth")


def _create_user_session(
    db: Session,
    user: User,
    request: Request,
    response: Response,
    ip: str,
) -> TokenResponse:
    now = _now_naive()
    user.last_login_at = now
    ensure_user_clinic_settings(db, user)

    raw_refresh = secrets.token_urlsafe(48)
    db.add(
        RefreshSession(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            user_agent=(request.headers.get("user-agent") or "")[:250],
            ip_address=ip,
            expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    access_token = create_access_token(user.id, user.role, user.email, user.token_version)
    _set_refresh_cookie(response, raw_refresh)
    db.flush()
    db.refresh(user)
    return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))


@router.post("/auth/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"signup:{ip}", limit=20, window_seconds=300, message="Too many signup requests. Please try again later.")

    if payload.password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    validate_password_strength(payload.password)

    existing = db.query(User).filter(func.lower(User.email) == payload.email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email is already registered.")

    user = User(
        username=payload.email,
        full_name=payload.full_name.strip(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="user",  # Public signup can never assign admin privileges
        email_verified=True,
        account_status="active",
        subscription_status="free",
        is_active=True,
    )
    db.add(user)
    db.flush()

    token_res = _create_user_session(db, user, request, response, ip)
    log_security_event(db, "SIGNUP_SUCCESS", "Registered new user account and created persistent 30-day session", user_id=user.id, email=user.email, ip_address=ip)
    log_audit(db, user.email, "ACCOUNT_CREATED", "User", str(user.id), "User registered and activated immediately.", owner_user_id=user.id)
    db.commit()
    return token_res


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"login:{ip}", limit=30, window_seconds=300, message="Too many login attempts from this network. Please wait 5 minutes.")
    rate_limiter.check(f"login_email:{payload.email}", limit=10, window_seconds=300, message="Too many failed login attempts for this account. Please wait 5 minutes.")

    user = db.query(User).filter(func.lower(User.email) == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        log_security_event(db, "LOGIN_FAILED", "Invalid email or password", user_id=user.id if user else None, email=payload.email, ip_address=ip)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active or user.account_status == "suspended":
        log_security_event(db, "LOGIN_BLOCKED_SUSPENDED", "Suspended account attempted login", user_id=user.id, email=user.email, ip_address=ip)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Please contact an administrator.",
        )

    rate_limiter.reset(f"login_email:{payload.email}")
    token_res = _create_user_session(db, user, request, response, ip)
    log_security_event(db, "LOGIN_SUCCESS", f"User signed in ({user.role})", user_id=user.id, email=user.email, ip_address=ip)
    log_audit(db, user.email, "LOGIN", "User", str(user.id), f"User {user.email} signed in.", owner_user_id=user.id)
    db.commit()
    return token_res


@router.post("/auth/refresh", response_model=TokenResponse)
def refresh_session(request: Request, response: Response, db: Session = Depends(get_db)):
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_refresh:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh session missing.")

    now = _now_naive()
    row = (
        db.query(RefreshSession)
        .filter(RefreshSession.token_hash == hash_token(raw_refresh))
        .first()
    )
    if not row or row.revoked_at is not None or row.expires_at < now:
        _clear_refresh_cookie(response)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please sign in again.")

    user = db.query(User).filter(User.id == row.user_id).first()
    if not user or not user.is_active or user.account_status != "active":
        row.revoked_at = now
        _clear_refresh_cookie(response)
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is not active.")

    # Concurrent request / multi-tab rotation grace window: do not punish parallel refreshes
    if row.rotated_at is not None:
        elapsed = (now - row.rotated_at).total_seconds()
        if elapsed <= REFRESH_ROTATION_GRACE_SECONDS:
            access_token = create_access_token(user.id, user.role, user.email, user.token_version)
            return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))
        _clear_refresh_cookie(response)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please sign in again.")

    row.rotated_at = now
    new_raw = secrets.token_urlsafe(48)
    db.add(
        RefreshSession(
            user_id=user.id,
            token_hash=hash_token(new_raw),
            user_agent=(request.headers.get("user-agent") or "")[:250],
            ip_address=get_client_ip(request),
            expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    access_token = create_access_token(user.id, user.role, user.email, user.token_version)
    _set_refresh_cookie(response, new_raw)
    db.commit()
    return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))


@router.post("/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_refresh:
        row = db.query(RefreshSession).filter(RefreshSession.token_hash == hash_token(raw_refresh)).first()
        if row and row.revoked_at is None:
            row.revoked_at = _now_naive()
            log_security_event(db, "LOGOUT", "User logged out", user_id=row.user_id, ip_address=get_client_ip(request))
            db.commit()
    _clear_refresh_cookie(response)
    return {"message": "Signed out successfully."}


@router.post("/auth/logout-all")
def logout_all(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = _now_naive()
    current_user.token_version += 1
    db.query(RefreshSession).filter(
        RefreshSession.user_id == current_user.id,
        RefreshSession.revoked_at.is_(None),
    ).update({"revoked_at": now})
    log_security_event(db, "LOGOUT_ALL", "Revoked all active sessions", user_id=current_user.id, email=current_user.email, ip_address=get_client_ip(request))
    db.commit()
    _clear_refresh_cookie(response)
    return {"message": "All active sessions have been signed out."}


@router.post("/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"forgot:{ip}", limit=8, window_seconds=300, message="Too many password reset requests. Please try again later.")
    rate_limiter.check(f"forgot_email:{payload.email}", limit=4, window_seconds=300, message="Too many reset requests for this email. Please wait.")

    generic_msg = "If an account exists for this email address, a password reset link has been sent."
    user = db.query(User).filter(func.lower(User.email) == payload.email).first()
    if user and user.is_active and user.account_status == "active":
        now = _now_naive()
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        ).update({"used_at": now})

        raw_token = secrets.token_urlsafe(32)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=now + timedelta(minutes=settings.RESET_TOKEN_EXPIRE_MINUTES),
            )
        )
        db.flush()

        origin = request.headers.get("origin")
        base_url = origin.rstrip("/") if origin and origin in settings.allowed_origins else settings.APP_URL.rstrip("/")
        reset_url = f"{base_url}/?reset_token={raw_token}"

        send_password_reset_link_email(user.email, user.full_name, reset_url)
        log_security_event(db, "PASSWORD_RESET_LINK_SENT", "Issued password reset email link", user_id=user.id, email=user.email, ip_address=ip)
        db.commit()
    else:
        log_security_event(db, "PASSWORD_RESET_IGNORED", "Password reset requested for unknown/inactive email", email=payload.email, ip_address=ip)
        db.commit()

    return {"message": generic_msg}


@router.get("/auth/reset-password/validate")
def validate_reset_token(token: str = Query(..., min_length=16), db: Session = Depends(get_db)):
    now = _now_naive()
    row = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == hash_token(token))
        .first()
    )
    if not row or row.used_at is not None or row.expires_at < now:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")
    return {"valid": True}


@router.post("/auth/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    validate_password_strength(payload.new_password)

    now = _now_naive()
    row = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == hash_token(payload.reset_token))
        .first()
    )
    if not row or row.used_at is not None or row.expires_at < now:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or has expired.")

    user = db.query(User).filter(User.id == row.user_id).first()
    if not user or not user.is_active or user.account_status != "active":
        raise HTTPException(status_code=400, detail="Account is inactive or suspended.")

    row.used_at = now
    user.password_hash = hash_password(payload.new_password)
    user.token_version += 1
    db.query(RefreshSession).filter(
        RefreshSession.user_id == user.id,
        RefreshSession.revoked_at.is_(None),
    ).update({"revoked_at": now})

    _clear_refresh_cookie(response)
    log_security_event(db, "PASSWORD_RESET_SUCCESS", "Password reset via email link and prior sessions invalidated", user_id=user.id, email=user.email, ip_address=ip)
    log_audit(db, user.email, "PASSWORD_RESET", "User", str(user.id), "User reset password via email link.", owner_user_id=user.id)
    db.commit()

    send_security_notification_email(
        user.email,
        "Your IntellyMed password was changed",
        "Your IntellyMed Clinic ERP password was successfully updated and all previous sessions were signed out.",
    )
    return {"message": "Password updated successfully. Please sign in with your new password."}


@router.get("/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/doctors", response_model=List[UserOut])
def list_doctors(current_user: User = Depends(get_current_user)):
    return [current_user]
