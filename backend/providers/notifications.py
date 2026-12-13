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
    customer_message = (
        f"Your booking request with {booking.provider.user.get_full_name()} for {preferred_time} "
        "was sent and is waiting for the provider to respond."
    )

    _notify_booking_user(
        booking.provider.user,
        booking,
        "New booking request",
        message,
        "You have a new Fundiva booking request",
        f"{message}\n\nLog in to Fundiva to review and respond to this request.",
    )
    _notify_booking_user(
        booking.customer,
        booking,
        "Booking request pending",
        customer_message,
        "Your Fundiva booking request is pending",
        f"{customer_message}\n\nLog in to Fundiva to view your booking status.",
    )


def notify_booking_updated(booking):
    status_text = booking.get_status_display().lower()
    preferred_time = timezone.localtime(booking.preferred_datetime).strftime("%b %d, %Y at %I:%M %p")
    message = f"{booking.provider.user.get_full_name()} {status_text} your booking request for {preferred_time}."
    if booking.status == BookingRequest.Status.DECLINED and booking.decline_reason:
        message = f"{message} Reason: {booking.decline_reason}"

    _notify_booking_user(
        booking.customer,
        booking,
        f"Booking request {status_text}",
        message,
        f"Your Fundiva booking request was {status_text}",
        f"{message}\n\nLog in to Fundiva to view your booking requests.",
    )


def notify_booking_cancelled(booking, actor, reason=""):
    actor_name = actor.get_full_name() or "A participant"
    preferred_time = timezone.localtime(booking.preferred_datetime).strftime("%b %d, %Y at %I:%M %p")
    message = f"{actor_name} cancelled the booking scheduled for {preferred_time}."
    if reason:
        message = f"{message} Reason: {reason}"
    for user in (booking.customer, booking.provider.user):
        _notify_booking_user(
            user,
            booking,
            "Booking cancelled",
            message,
            "A Fundiva booking was cancelled",
            f"{message}\n\nLog in to Fundiva to view the booking history.",
        )


def notify_booking_no_show(booking, reporter):
    recipient = booking.provider.user if reporter == booking.customer else booking.customer
    message = f"{reporter.get_full_name() or 'A participant'} reported a no-show for your appointment."
    _notify_booking_user(
        recipient,
        booking,
        "No-show reported",
        message,
        "A Fundiva appointment was reported as a no-show",
        f"{message}\n\nLog in to Fundiva to view the booking and contact Fundiva support if you disagree.",
    )


def notify_booking_issue_reported(issue, reporter):
    booking = issue.booking
    recipient = booking.provider.user if reporter == booking.customer else booking.customer
    message = f"A {issue.get_issue_type_display().lower()} was reported for your booking."
    _notify_booking_user(
        recipient,
        booking,
        "Booking issue reported",
        message,
        "A Fundiva booking issue was reported",
        f"{message}\n\nLog in to Fundiva to view the issue details.",
    )


def notify_booking_issue_reviewed(issue):
    booking = issue.booking
    status_text = issue.get_status_display().lower()
    message = f"The {issue.get_issue_type_display().lower()} for your booking was {status_text}."
    if issue.admin_note:
        message = f"{message} Admin note: {issue.admin_note}"
    for user in (booking.customer, booking.provider.user):
        _notify_booking_user(
            user,
            booking,
            f"Booking issue {status_text}",
            message,
            "A Fundiva booking issue was reviewed",
            f"{message}\n\nLog in to Fundiva to view the booking history.",
        )


def notify_reschedule_proposed(booking):
    proposed_time = timezone.localtime(booking.proposed_datetime).strftime("%b %d, %Y at %I:%M %p")
    proposer = booking.reschedule_proposed_by
    recipient = booking.provider.user if proposer == booking.customer else booking.customer
    message = f"{proposer.get_full_name()} proposed moving your appointment to {proposed_time}."
    _notify_booking_user(
        recipient,
        booking,
        "Appointment reschedule proposed",
        message,
        "A Fundiva appointment reschedule was proposed",
        f"{message}\n\nLog in to Fundiva to accept or decline this change.",
    )


def notify_reschedule_decision(booking, proposer, proposed_time, accepted):
    recipient = booking.provider.user if proposer == booking.customer else booking.customer
    if accepted:
        message = (
            f"Your proposed appointment change was accepted. The appointment is now "
            f"{timezone.localtime(booking.preferred_datetime).strftime('%b %d, %Y at %I:%M %p')}."
        )
        title = "Appointment reschedule accepted"
    else:
        message = "Your proposed appointment change was declined. The existing appointment time remains unchanged."
        title = "Appointment reschedule declined"
    _notify_booking_user(
        recipient,
        booking,
        title,
        message,
        title,
        f"{message}\n\nThe proposed time was {timezone.localtime(proposed_time).strftime('%b %d, %Y at %I:%M %p')}.",
    )


def notify_booking_reminder(booking):
    preferred_time = timezone.localtime(booking.preferred_datetime).strftime("%b %d, %Y at %I:%M %p")
    message = f"Reminder: your Fundiva appointment is scheduled for {preferred_time}."
    for user in (booking.customer, booking.provider.user):
        _notify_booking_user(
            user,
            booking,
            "Appointment reminder",
            message,
            "Fundiva appointment reminder",
            f"{message}\n\nLog in to Fundiva to review the booking details.",
        )


def notify_booking_day_of_reminder(booking):
    preferred_time = timezone.localtime(booking.preferred_datetime).strftime("%b %d, %Y at %I:%M %p")
    message = f"Reminder: your Fundiva appointment is today at {preferred_time}."
    for user in (booking.customer, booking.provider.user):
        _notify_booking_user(
            user,
            booking,
            "Appointment today",
            message,
            "Fundiva appointment today",
            f"{message}\n\nLog in to Fundiva to review the booking details.",
        )
