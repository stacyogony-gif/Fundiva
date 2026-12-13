from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from providers.models import BookingRequest
from providers.notifications import notify_booking_day_of_reminder, notify_booking_reminder


class Command(BaseCommand):
    help = "Send 24-hour and appointment-day reminders for accepted appointments."

    def handle(self, *args, **options):
        now = timezone.now()
        due_ids = BookingRequest.objects.filter(
            status=BookingRequest.Status.ACCEPTED,
            reminder_sent_at__isnull=True,
            preferred_datetime__gt=now,
            preferred_datetime__lte=now + timedelta(hours=24),
        ).values_list("id", flat=True)
        sent_24h = 0

        for booking_id in due_ids.iterator():
            with transaction.atomic():
                booking = (
                    BookingRequest.objects.select_for_update()
                    .filter(
                        pk=booking_id,
                        status=BookingRequest.Status.ACCEPTED,
                        reminder_sent_at__isnull=True,
                        preferred_datetime__gt=now,
                        preferred_datetime__lte=now + timedelta(hours=24),
                    )
                    .select_related("customer", "provider__user")
                    .first()
                )
                if booking is None:
                    continue
                notify_booking_reminder(booking)
                booking.reminder_sent_at = now
                booking.save(update_fields=["reminder_sent_at", "updated_at"])
                sent_24h += 1

        sent_day_of = 0
        if timezone.localtime(now).hour >= 9:
            local_date = timezone.localdate(now)
            day_of_ids = BookingRequest.objects.filter(
                status=BookingRequest.Status.ACCEPTED,
                same_day_reminder_sent_at__isnull=True,
                preferred_datetime__date=local_date,
                preferred_datetime__gt=now,
            ).values_list("id", flat=True)
            for booking_id in day_of_ids.iterator():
                with transaction.atomic():
                    booking = (
                        BookingRequest.objects.select_for_update()
                        .filter(
                            pk=booking_id,
                            status=BookingRequest.Status.ACCEPTED,
                            same_day_reminder_sent_at__isnull=True,
                            preferred_datetime__date=local_date,
                            preferred_datetime__gt=now,
                        )
                        .select_related("customer", "provider__user")
                        .first()
                    )
                    if booking is None:
                        continue
                    notify_booking_day_of_reminder(booking)
                    booking.same_day_reminder_sent_at = now
                    booking.save(update_fields=["same_day_reminder_sent_at", "updated_at"])
                    sent_day_of += 1

        self.stdout.write(self.style.SUCCESS(
            f"Sent 24-hour reminders for {sent_24h} appointment(s) and day-of reminders for {sent_day_of}."
        ))
