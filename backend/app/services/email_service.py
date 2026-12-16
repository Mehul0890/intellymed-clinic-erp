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


def _render_reset_link_email(full_name: str, reset_url: str, expiry_minutes: int) -> tuple[str, str]:
    safe_name = html.escape(full_name or "there")
    safe_url = html.escape(reset_url)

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
          <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#111111;">Reset Your Password</h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#5A5852;">
            Hi {safe_name}, click the button below to choose a new password for your IntellyMed Clinic ERP account.
          </p>
          <div style="text-align:center;margin:24px 0;">
            <a href="{safe_url}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:14px 28px;border-radius:999px;">
              Reset Password
            </a>
          </div>
          <p style="margin:0 0 12px;font-size:12px;color:#7B7973;word-break:break-all;">
            Or copy and paste this secure link into your browser:<br/>
            <a href="{safe_url}" style="color:#111111;">{safe_url}</a>
          </p>
          <div style="background:#FFF1F2;border-radius:12px;padding:12px 14px;font-size:12px;line-height:1.5;color:#881337;">
            <strong>Expires in {expiry_minutes} minutes.</strong> If you did not request a password reset, you can safely ignore this email.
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
        f"IntellyMed Clinic ERP — Password Reset\n\n"
        f"Hi {full_name},\n\n"
        f"Open this secure link to reset your password (expires in {expiry_minutes} minutes):\n"
        f"{reset_url}\n\n"
        f"If you did not request a password reset, please ignore this email.\n"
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


def send_email(to_email: str, subject: str, html_body: str, text_body: str, reset_url_for_test: Optional[str] = None) -> None:
    if is_test_email_capture_enabled():
        _TEST_OUTBOX.append(
            {
                "to": to_email,
                "subject": subject,
                "html": html_body,
                "text": text_body,
                "reset_url": reset_url_for_test or "",
            }
        )
        return

    from_addr = settings.EMAIL_FROM.strip()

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

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Password reset email service is not configured. Set SMTP_* or RESEND_API_KEY & EMAIL_FROM on the server.",
    )


def send_password_reset_link_email(to_email: str, full_name: str, reset_url: str) -> None:
    html_body, text_body = _render_reset_link_email(full_name, reset_url, settings.RESET_TOKEN_EXPIRE_MINUTES)
    send_email(
        to_email,
        "Reset your IntellyMed Clinic ERP password",
        html_body,
        text_body,
        reset_url_for_test=reset_url,
    )


def send_security_notification_email(to_email: str, subject: str, message: str) -> None:
    if not is_test_email_capture_enabled() and not ((settings.SMTP_HOST or settings.RESEND_API_KEY) and settings.EMAIL_FROM):
        return
    html_body, text_body = _render_security_notification(subject, message)
    try:
        send_email(to_email, subject, html_body, text_body)
    except Exception:
        pass
