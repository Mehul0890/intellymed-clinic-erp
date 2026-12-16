import secrets
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import get_client_ip, rate_limiter
from app.core.security import (
    REFRESH_COOKIE_NAME,
    create_access_token,
    create_password_reset_token,
    decode_token,
    generate_six_digit_otp,
    get_current_user,
    hash_otp,
    hash_password,
    hash_token,
    validate_password_strength,
    verify_otp_hash,
    verify_password,
)
from app.models.models import OtpChallenge, RefreshSession, User
from app.schemas.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    ResendOtpRequest,
    ResetPasswordRequest,
    SignupRequest,
    TokenResponse,
    UserOut,
    VerifyOtpRequest,
    VerifyResetOtpResponse,
)
from app.services.billing_service import log_audit, log_security_event
from app.services.email_service import (
    send_password_reset_otp_email,
    send_security_notification_email,
    send_signup_otp_email,
)
from app.services.seed_service import ensure_user_clinic_settings

router = APIRouter(tags=["Auth & Sessions"])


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
        path="/api/auth",
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api/auth")


def _issue_otp_challenge(db: Session, email: str, purpose: str) -> str:
    now = _now_naive()
    # Invalidate prior unused OTPs for this email & purpose
    db.query(OtpChallenge).filter(
        OtpChallenge.email == email,
        OtpChallenge.purpose == purpose,
        OtpChallenge.used_at.is_(None),
    ).update({"used_at": now})

    otp = generate_six_digit_otp()
    challenge = OtpChallenge(
        email=email,
        purpose=purpose,
        otp_hash=hash_otp(email, purpose, otp),
        expires_at=now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
        attempts=0,
        max_attempts=settings.OTP_MAX_ATTEMPTS,
    )
    db.add(challenge)
    db.flush()
    return otp


def _check_resend_cooldown(db: Session, email: str, purpose: str) -> None:
    now = _now_naive()
    latest = (
        db.query(OtpChallenge)
        .filter(OtpChallenge.email == email, OtpChallenge.purpose == purpose)
        .order_by(OtpChallenge.created_at.desc())
        .first()
    )
    if latest:
        elapsed = (now - latest.created_at).total_seconds()
        if elapsed < settings.OTP_RESEND_COOLDOWN_SECONDS:
            wait = int(settings.OTP_RESEND_COOLDOWN_SECONDS - elapsed) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait} seconds before requesting another OTP.",
            )


def _verify_otp_challenge(db: Session, email: str, purpose: str, otp: str, ip: str) -> OtpChallenge:
    now = _now_naive()
    challenge = (
        db.query(OtpChallenge)
        .filter(
            OtpChallenge.email == email,
            OtpChallenge.purpose == purpose,
            OtpChallenge.used_at.is_(None),
        )
        .order_by(OtpChallenge.created_at.desc())
        .first()
    )
    if not challenge:
        log_security_event(db, "OTP_FAILED", f"No active {purpose} OTP found", email=email, ip_address=ip)
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    if challenge.expires_at < now:
        challenge.used_at = now
        log_security_event(db, "OTP_EXPIRED", f"Expired {purpose} OTP attempted", email=email, ip_address=ip)
        db.commit()
        raise HTTPException(status_code=400, detail="Verification code has expired. Please request a new code.")

    if challenge.attempts >= challenge.max_attempts:
        challenge.used_at = now
        log_security_event(db, "OTP_LOCKED", f"Too many incorrect {purpose} OTP attempts", email=email, ip_address=ip)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect attempts. Please request a new verification code.",
        )

    if not verify_otp_hash(email, purpose, otp, challenge.otp_hash):
        challenge.attempts += 1
        remaining = max(0, challenge.max_attempts - challenge.attempts)
        if challenge.attempts >= challenge.max_attempts:
            challenge.used_at = now
        log_security_event(db, "OTP_FAILED", f"Incorrect {purpose} OTP attempt", email=email, ip_address=ip)
        db.commit()
        raise HTTPException(
            status_code=400,
            detail=f"Incorrect verification code. {remaining} attempt(s) remaining.",
        )

    challenge.used_at = now
    db.flush()
    return challenge


@router.post("/auth/signup", status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"signup:{ip}", limit=10, window_seconds=300, message="Too many signup requests. Please try again later.")

    if payload.password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    validate_password_strength(payload.password)

    existing = db.query(User).filter(User.email == payload.email).first()
    if existing and existing.email_verified:
        raise HTTPException(status_code=409, detail="An account with this email is already registered.")

    if existing and not existing.email_verified:
        _check_resend_cooldown(db, payload.email, "signup")
        existing.full_name = payload.full_name.strip()
        existing.password_hash = hash_password(payload.password)
        existing.role = "user"
        existing.account_status = "pending"
        user = existing
    else:
        user = User(
            username=payload.email,
            full_name=payload.full_name.strip(),
            email=payload.email,
            password_hash=hash_password(payload.password),
            role="user",  # Public signup can never assign admin
            email_verified=False,
            account_status="pending",
            subscription_status="free",
            is_active=True,
        )
        db.add(user)
        db.flush()

    otp = _issue_otp_challenge(db, payload.email, "signup")
    send_signup_otp_email(payload.email, user.full_name, otp)

    log_security_event(db, "SIGNUP_PENDING", "Created/updated pending registration and sent OTP", user_id=user.id, email=user.email, ip_address=ip)
    db.commit()
    return {
        "message": "Verification code sent to your email address. Please enter the 6-digit OTP to activate your account.",
        "email": user.email,
        "expires_in_seconds": settings.OTP_EXPIRE_MINUTES * 60,
        "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
    }


@router.post("/auth/verify-otp")
def verify_signup_otp(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"verify:{ip}:{payload.email}", limit=15, window_seconds=300, message="Too many verification attempts. Please wait.")

    user = db.query(User).filter(User.email == payload.email).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")
    if user.email_verified and user.account_status == "active":
        return {"message": "Email is already verified. You can sign in."}

    _verify_otp_challenge(db, payload.email, "signup", payload.otp, ip)
    user.email_verified = True
    user.account_status = "active"
    user.is_active = True
    ensure_user_clinic_settings(db, user)

    log_security_event(db, "OTP_VERIFIED", "Email verified and user account activated", user_id=user.id, email=user.email, ip_address=ip)
    log_audit(db, user.email, "ACCOUNT_ACTIVATED", "User", str(user.id), "User verified email via OTP.", owner_user_id=user.id)
    db.commit()
    return {"message": "Email verified successfully. Your account is now active."}


@router.post("/auth/resend-otp")
def resend_otp(payload: ResendOtpRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"resend:{ip}:{payload.email}", limit=6, window_seconds=300, message="Too many OTP requests. Please wait.")

    user = db.query(User).filter(User.email == payload.email).first()
    if payload.purpose == "signup":
        if not user or user.email_verified:
            return {"message": "If a pending registration exists, a new verification code has been sent.", "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS}
        _check_resend_cooldown(db, payload.email, "signup")
        otp = _issue_otp_challenge(db, payload.email, "signup")
        send_signup_otp_email(payload.email, user.full_name, otp)
    else:
        if not user or not user.email_verified or user.account_status != "active":
            return {"message": "If a verified account exists, a password reset code has been sent.", "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS}
        _check_resend_cooldown(db, payload.email, "reset_password")
        otp = _issue_otp_challenge(db, payload.email, "reset_password")
        send_password_reset_otp_email(payload.email, otp)

    log_security_event(db, "OTP_RESENT", f"Resent {payload.purpose} OTP", user_id=user.id if user else None, email=payload.email, ip_address=ip)
    db.commit()
    return {
        "message": "A new 6-digit code has been sent to your email.",
        "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
    }


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"login:{ip}", limit=20, window_seconds=300, message="Too many login attempts from this network. Please wait 5 minutes.")
    rate_limiter.check(f"login_email:{payload.email}", limit=8, window_seconds=300, message="Too many failed login attempts for this account. Please wait 5 minutes.")

    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        log_security_event(db, "LOGIN_FAILED", "Invalid email or password", user_id=user.id if user else None, email=payload.email, ip_address=ip)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.email_verified or user.account_status == "pending":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before signing in.",
        )

    if not user.is_active or user.account_status == "suspended":
        log_security_event(db, "LOGIN_BLOCKED_SUSPENDED", "Suspended account attempted login", user_id=user.id, email=user.email, ip_address=ip)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Please contact an administrator.",
        )

    now = _now_naive()
    user.last_login_at = now
    ensure_user_clinic_settings(db, user)

    raw_refresh = secrets.token_urlsafe(48)
    refresh_row = RefreshSession(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        user_agent=(request.headers.get("user-agent") or "")[:250],
        ip_address=ip,
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(refresh_row)

    access_token = create_access_token(user.id, user.role, user.email, user.token_version)
    _set_refresh_cookie(response, raw_refresh)

    log_security_event(db, "LOGIN_SUCCESS", f"User signed in ({user.role})", user_id=user.id, email=user.email, ip_address=ip)
    log_audit(db, user.email, "LOGIN", "User", str(user.id), f"User {user.email} signed in.", owner_user_id=user.id)
    db.commit()
    db.refresh(user)
    return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))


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
    if not user or not user.is_active or user.account_status != "active" or not user.email_verified:
        row.revoked_at = now
        _clear_refresh_cookie(response)
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is not active.")

    # Rotate refresh token
    row.revoked_at = now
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

    generic_msg = "If a verified account exists for this email address, a 6-digit password reset code has been sent."
    user = db.query(User).filter(User.email == payload.email).first()
    if user and user.email_verified and user.account_status == "active":
        # Check cooldown silently to prevent account enumeration
        latest = (
            db.query(OtpChallenge)
            .filter(OtpChallenge.email == payload.email, OtpChallenge.purpose == "reset_password")
            .order_by(OtpChallenge.created_at.desc())
            .first()
        )
        now = _now_naive()
        if not latest or (now - latest.created_at).total_seconds() >= settings.OTP_RESEND_COOLDOWN_SECONDS:
            otp = _issue_otp_challenge(db, payload.email, "reset_password")
            send_password_reset_otp_email(payload.email, otp)
            log_security_event(db, "PASSWORD_RESET_REQUEST", "Issued password reset OTP", user_id=user.id, email=user.email, ip_address=ip)
            db.commit()
    else:
        log_security_event(db, "PASSWORD_RESET_IGNORED", "Password reset requested for unknown/unverified email", email=payload.email, ip_address=ip)
        db.commit()

    return {"message": generic_msg, "expires_in_seconds": settings.OTP_EXPIRE_MINUTES * 60}


@router.post("/auth/verify-reset-otp", response_model=VerifyResetOtpResponse)
def verify_reset_otp(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    rate_limiter.check(f"verify_reset:{ip}:{payload.email}", limit=10, window_seconds=300, message="Too many verification attempts. Please wait.")

    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not user.email_verified or user.account_status != "active":
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    _verify_otp_challenge(db, payload.email, "reset_password", payload.otp, ip)
    reset_token = create_password_reset_token(user.id, user.email, user.token_version)
    log_security_event(db, "PASSWORD_RESET_OTP_VERIFIED", "Reset OTP verified", user_id=user.id, email=user.email, ip_address=ip)
    db.commit()
    return VerifyResetOtpResponse(reset_token=reset_token, message="OTP verified. Please choose a new password.")


@router.post("/auth/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    validate_password_strength(payload.new_password)

    token_data = decode_token(payload.reset_token, expected_type="password_reset")
    user_id = int(token_data["sub"])
    token_ver = token_data.get("tv")

    user = db.query(User).filter(User.id == user_id).first()
    if not user or token_ver != user.token_version:
        raise HTTPException(status_code=400, detail="Password reset token is invalid or has already been used.")

    now = _now_naive()
    user.password_hash = hash_password(payload.new_password)
    user.token_version += 1  # Immediately invalidates all previous access/reset tokens
    db.query(RefreshSession).filter(
        RefreshSession.user_id == user.id,
        RefreshSession.revoked_at.is_(None),
    ).update({"revoked_at": now})

    _clear_refresh_cookie(response)
    log_security_event(db, "PASSWORD_RESET_SUCCESS", "Password reset completed and prior sessions invalidated", user_id=user.id, email=user.email, ip_address=ip)
    log_audit(db, user.email, "PASSWORD_RESET", "User", str(user.id), "User reset password via email OTP.", owner_user_id=user.id)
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
    # Returns the signed-in clinic practitioner as default option without exposing other users' records
    return [current_user]
