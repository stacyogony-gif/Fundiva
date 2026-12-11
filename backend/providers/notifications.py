import logging
import smtplib

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from .models import BookingRequest, Notification

logger = logging.getLogger(__name__)


def _notify_booking_user(user, booking, title, message, subject, email_body):
    Notification.objects.create(user=user, booking=booking, title=title, message=message)
    try:
        sent = send_mail(
            subject,
            email_body,
            settings.DEFAULT_FROM_EMAIL,
            [user.email],
            fail_silently=False,
        )
    except (OSError, smtplib.SMTPException):
        logger.exception("Booking email notification failed (booking_id=%s)", booking.id)
    else:
        if sent != 1:
            logger.warning("Booking email backend did not send a message (booking_id=%s)", booking.id)


def notify_booking_requested(booking):
    customer_name = booking.customer.get_full_name() or "A customer"
    preferred_time = timezone.localtime(booking.preferred_datetime).strftime("%b %d, %Y at %I:%M %p")
    message = f"{customer_name} requested a booking for {preferred_time}."

    _notify_booking_user(
        booking.provider.user,
        booking,
        "New booking request",
        message,
        "You have a new Fundiva booking request",
        f"{message}\n\nLog in to Fundiva to review and respond to this request.",
    )


def notify_booking_updated(booking):
    status_text = booking.get_status_display().lower()
    preferred_time = timezone.localtime(booking.preferred_datetime).strftime("%b %d, %Y at %I:%M %p")
    message = f"{booking.provider.user.get_full_name()} {status_text} your booking request for {preferred_time}."

    _notify_booking_user(
        booking.customer,
        booking,
        f"Booking request {status_text}",
        message,
        f"Your Fundiva booking request was {status_text}",
        f"{message}\n\nLog in to Fundiva to view your booking requests.",
    )
