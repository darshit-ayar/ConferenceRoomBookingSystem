"""
Lightweight integration helpers for Razorpay, SMTP email, and subscription auto-renewal.
These are safe stubs that avoid hard failures when external credentials are missing.
"""
import hmac
import hashlib
import json
import logging
import os
import smtplib
from email.message import EmailMessage
from django.utils import timezone
from .models import Payment, Subscription

logger = logging.getLogger(__name__)


# ─── Razorpay Helpers (stubbed when SDK/keys unavailable) ─────────────────────
def _razorpay_keys():
    key_id = os.getenv('RAZORPAY_KEY_ID')
    key_secret = os.getenv('RAZORPAY_KEY_SECRET')
    return key_id, key_secret


def create_razorpay_order_stub(payment: Payment, company):
    key_id, key_secret = _razorpay_keys()
    if not key_id or not key_secret:
        logger.warning("Razorpay keys missing; returning stub order")
        return {'id': f'stub_order_{payment.id}', 'amount': int(payment.amount * 100), 'currency': payment.currency}
    # Real SDK call would go here; kept as stub to avoid dependency.
    return {'id': f'stub_order_{payment.id}', 'amount': int(payment.amount * 100), 'currency': payment.currency}


def capture_razorpay_payment_stub(payment: Payment):
    key_id, key_secret = _razorpay_keys()
    if not key_id or not key_secret:
        return {'success': False, 'error': 'Razorpay keys not configured'}
    return {'success': True, 'payment_id': payment.gateway_payment_id or f'stub_pay_{payment.id}'}


def verify_razorpay_signature_stub(raw_body: bytes, signature: str) -> bool:
    _, key_secret = _razorpay_keys()
    if not key_secret:
        logger.warning("Razorpay secret missing; accepting signature as stub")
        return True
    digest = hmac.new(key_secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, signature or '')


# ─── SMTP Email Helper ────────────────────────────────────────────────────────
def send_smtp_email_safe(company, subject: str, body: str, to_email: str):
    settings = getattr(company, 'email_settings', None)
    if settings.exists():
        config = settings.first()
    else:
        logger.info("No email settings for company; skipping email")
        return
    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = config.username or f"no-reply@{company.name.lower().replace(' ', '')}.com"
    msg['To'] = to_email
    msg.set_content(body)
    try:
        with smtplib.SMTP(config.host, config.port, timeout=5) as server:
            if config.use_tls:
                server.starttls()
            if config.username:
                server.login(config.username, os.getenv('SMTP_PASSWORD', ''))
            server.send_message(msg)
        logger.info("Email sent to %s", to_email)
    except Exception as exc:
        logger.warning("SMTP send failed: %s", exc)


# ─── Auto Renew Helper (idempotent) ───────────────────────────────────────────
def try_auto_renew_company_subscription(company):
    sub: Subscription = getattr(company, 'subscription', None)
    if not sub:
        return {'skipped': 'no subscription'}
    today = timezone.now().date()
    if sub.end_date and sub.end_date < today:
        sub.status = 'expired'
        sub.save(update_fields=['status'])
        return {'expired': True}
    if sub.status != 'active' and sub.start_date and sub.start_date <= today <= (sub.end_date or today):
        sub.status = 'active'
        sub.save(update_fields=['status'])
        return {'activated': True}
    return {'noop': True}
