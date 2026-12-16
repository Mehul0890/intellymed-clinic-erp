import html
import json
import os
import smtplib
import urllib.error
import urllib.request
from email.message import EmailMessage
from typing import Dict, List, Optional

from fastapi import HTTPException, status

from app.core.config import settings

# Test-only in-memory outbox (active ONLY when PYTEST_CURRENT_TEST or TESTING=1)
_TEST_OUTBOX: List[Dict[str, str]] = []


def is_test_email_capture_enabled() -> bool:
    return bool(os.environ.get("PYTEST_CURRENT_TEST") or os.environ.get("TESTING") == "1")


def clear_test_outbox() -> None:
    _TEST_OUTBOX.clear()


def get_test_outbox() -> List[Dict[str, str]]:
    return list(_TEST_OUTBOX)


def _render_otp_email(title: str, subtitle: str, otp: str, expiry_minutes: int, warning: str) -> tuple[str, str]:
    safe_title = html.escape(title)
    safe_sub = html.escape(subtitle)
    safe_otp = html.escape(otp)
    safe_warn = html.escape(warning)

    html_body = f"""<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#FAF8F2;font-family:'Segoe UI',Arial,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #E5E1D6;overflow:hidden;">
      <tr>
        <td style="background:#111111;padding:24px 28px;color:#FFFFFF;">
          <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">
            <span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:8px;background:#F7C2E1;color:#111111;margin-right:8px;">I</span>
            intelly <span style="font-size:12px;font-weight:500;color:#F7C2E1;">CLINIC ERP</span>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#111111;">{safe_title}</h1>
          <p style="margin:0 0 22px;font-size:14px;line-height:1.5;color:#5A5852;">{safe_sub}</p>
          <div style="background:#FAF8F2;border:1px dashed #111111;border-radius:16px;padding:18px;text-align:center;margin-bottom:20px;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#7B7973;">Your 6-Digit Verification Code</div>
            <div style="margin-top:8px;font-size:34px;font-weight:800;letter-spacing:0.25em;color:#111111;">{safe_otp}</div>
            <div style="margin-top:8px;font-size:12px;font-weight:600;color:#B45309;">Expires in {expiry_minutes} minutes</div>
          </div>
          <div style="background:#FFF1F2;border-radius:12px;padding:12px 14px;font-size:12px;line-height:1.5;color:#881337;">
            <strong>Security Notice:</strong> {safe_warn}
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background:#F1EFE7;font-size:11px;color:#7B7973;text-align:center;">
          IntellyMed Clinic Billing &amp; Management ERP · Automated Security Mailer
        </td>
      </tr>
    </table>
  </body>
</html>"""

    text_body = (
        f"IntellyMed Clinic ERP — {title}\n\n"
        f"{subtitle}\n\n"
        f"Verification Code: {otp}\n"
        f"Expires in {expiry_minutes} minutes.\n\n"
        f"Security Notice: {warning}\n"
    )
    return html_body, text_body


def _render_security_notification(subject: str, message: str) -> tuple[str, str]:
    safe_sub = html.escape(subject)
    safe_msg = html.escape(message)
    html_body = f"""<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#FAF8F2;font-family:'Segoe UI',Arial,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:24px;border:1px solid #E5E1D6;overflow:hidden;">
      <tr>
        <td style="background:#111111;padding:24px 28px;color:#FFFFFF;">
          <div style="font-size:20px;font-weight:800;">intelly <span style="font-size:12px;color:#F7C2E1;">SECURITY ALERT</span></div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h2 style="margin:0 0 10px;font-size:18px;font-weight:800;">{safe_sub}</h2>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#3F3E3A;">{safe_msg}</p>
          <p style="margin:0;font-size:12px;color:#7B7973;">If you did not perform this action, please reset your password immediately or contact your clinic administrator.</p>
        </td>
      </tr>
    </table>
  </body>
</html>"""
    text_body = f"IntellyMed Security Alert — {subject}\n\n{message}\n"
    return html_body, text_body


def send_email(to_email: str, subject: str, html_body: str, text_body: str, otp_for_test: Optional[str] = None) -> None:
    if is_test_email_capture_enabled():
        _TEST_OUTBOX.append(
            {
                "to": to_email,
                "subject": subject,
                "html": html_body,
                "text": text_body,
                "otp": otp_for_test or "",
            }
        )
        return

    from_addr = settings.EMAIL_FROM.strip()
    if settings.RESEND_API_KEY and from_addr:
        payload = json.dumps(
            {
                "from": from_addr,
                "to": [to_email],
                "subject": subject,
                "html": html_body,
                "text": text_body,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://api.resend.com/emails",
            data=payload,
            headers={
                "Authorization": f"Bearer {settings.RESEND_API_KEY}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                if resp.status >= 400:
                    raise RuntimeError(f"Resend returned status {resp.status}")
            return
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="ignore")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Email delivery failed via Resend: {detail or exc.reason}",
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Email delivery failed: {exc}",
            )

    if settings.SMTP_HOST and from_addr:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = from_addr
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")
        try:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
                if settings.SMTP_USE_TLS:
                    server.starttls()
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
            return
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"SMTP delivery failed: {exc}",
            )

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Email service is not configured. Set RESEND_API_KEY & EMAIL_FROM (or SMTP_* variables) on the server.",
    )


def send_signup_otp_email(to_email: str, full_name: str, otp: str) -> None:
    html_body, text_body = _render_otp_email(
        title=f"Welcome to IntellyMed, {full_name}",
        subtitle="Use the 6-digit verification code below to verify your email address and activate your clinic account.",
        otp=otp,
        expiry_minutes=settings.OTP_EXPIRE_MINUTES,
        warning="Never share this verification code with anyone. IntellyMed staff will never ask for your OTP.",
    )
    send_email(to_email, "Verify your IntellyMed Clinic account (6-digit OTP)", html_body, text_body, otp_for_test=otp)


def send_password_reset_otp_email(to_email: str, otp: str) -> None:
    html_body, text_body = _render_otp_email(
        title="Password Reset Request",
        subtitle="We received a request to reset the password for your IntellyMed Clinic ERP account. Enter this code to continue.",
        otp=otp,
        expiry_minutes=settings.OTP_EXPIRE_MINUTES,
        warning="If you did not request a password reset, you can safely ignore this email. Your existing password remains unchanged.",
    )
    send_email(to_email, "IntellyMed Password Reset Verification Code", html_body, text_body, otp_for_test=otp)


def send_security_notification_email(to_email: str, subject: str, message: str) -> None:
    if not is_test_email_capture_enabled() and not ((settings.RESEND_API_KEY or settings.SMTP_HOST) and settings.EMAIL_FROM):
        return
    html_body, text_body = _render_security_notification(subject, message)
    try:
        send_email(to_email, subject, html_body, text_body)
    except Exception:
        # Notification failures should not block completed security actions
        pass
