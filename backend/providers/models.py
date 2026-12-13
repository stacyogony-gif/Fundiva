from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models
from django.db.models import F, Q

from .counties import COUNTY_CHOICES

WEEKDAYS = (
    (0, "Monday"),
    (1, "Tuesday"),
    (2, "Wednesday"),
    (3, "Thursday"),
    (4, "Friday"),
    (5, "Saturday"),
    (6, "Sunday"),
)


def max_5mb(f):
    if f.size > 5 * 1024 * 1024:
        raise ValidationError("File must be 5MB or smaller.")


class Category(models.Model):
    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(unique=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class ProviderProfile(models.Model):
    class Status(models.TextChoices):
        UNVERIFIED = "unverified", "Unverified"
        PENDING = "pending", "Pending review"
        VERIFIED = "verified", "Verified"
        REJECTED = "rejected", "Rejected"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="provider_profile")
    category = models.ForeignKey(Category, null=True, blank=True, on_delete=models.SET_NULL, related_name="providers")
    other_service = models.CharField(max_length=80, blank=True)
    availability_configured = models.BooleanField(default=False)
    county = models.CharField(max_length=30, choices=COUNTY_CHOICES, blank=True)
    bio = models.TextField(max_length=1000, blank=True)
    years_experience = models.PositiveSmallIntegerField(default=0)
    starting_price = models.DecimalField(max_digits=9, decimal_places=2, null=True, blank=True)

    id_number = models.CharField(max_length=8, blank=True)
    id_document = models.FileField(
        upload_to="id_docs/", blank=True,
        validators=[FileExtensionValidator(["pdf", "jpg", "jpeg", "png"]), max_5mb],
    )
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.UNVERIFIED)
    rejection_reason = models.CharField(max_length=300, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.email} ({self.status})"


class ProviderPortfolioItem(models.Model):
    provider = models.ForeignKey(ProviderProfile, on_delete=models.CASCADE, related_name="portfolio_items")
    image = models.ImageField(
        upload_to="provider_portfolio/",
        validators=[FileExtensionValidator(["jpg", "jpeg", "png", "webp"]), max_5mb],
    )
    caption = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"Portfolio item for {self.provider.user.email}"

    def delete(self, *args, **kwargs):
        image = self.image
        result = super().delete(*args, **kwargs)
        if image:
            image.delete(save=False)
        return result


class ProviderAvailability(models.Model):
    provider = models.ForeignKey(ProviderProfile, on_delete=models.CASCADE, related_name="availability")
    weekday = models.PositiveSmallIntegerField(choices=WEEKDAYS)
    start_time = models.TimeField()
    end_time = models.TimeField()

    class Meta:
        ordering = ["weekday"]
        constraints = [
            models.UniqueConstraint(fields=("provider", "weekday"), name="unique_provider_availability_day"),
            models.CheckConstraint(
                condition=Q(start_time__lt=F("end_time")),
                name="provider_availability_start_before_end",
            ),
        ]

    def __str__(self):
        return f"{self.provider.user.email} availability on {self.get_weekday_display()}"


class BookingRequest(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "requested", "Requested"
        ACCEPTED = "accepted", "Accepted"
        DECLINED = "declined", "Declined"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        NO_SHOW = "no_show", "No-show"

    provider = models.ForeignKey(ProviderProfile, on_delete=models.CASCADE, related_name="booking_requests")
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="service_bookings")
    preferred_datetime = models.DateTimeField()
    message = models.TextField(max_length=1000, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.REQUESTED)
    accepted_at = models.DateTimeField(null=True, blank=True)
    decline_reason = models.CharField(max_length=500, blank=True)
    proposed_datetime = models.DateTimeField(null=True, blank=True)
    reschedule_proposed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="booking_reschedule_proposals",
    )
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    same_day_reminder_sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"Booking request from {self.customer.email} to {self.provider.user.email}"


class BookingEvent(models.Model):
    class Type(models.TextChoices):
        CREATED = "created", "Booking requested"
        ACCEPTED = "accepted", "Booking accepted"
        DECLINED = "declined", "Booking declined"
        COMPLETED = "completed", "Booking completed"
        CANCELLED = "cancelled", "Booking cancelled"
        NO_SHOW = "no_show", "No-show reported"
        RESCHEDULE_PROPOSED = "reschedule_proposed", "Reschedule proposed"
        RESCHEDULE_ACCEPTED = "reschedule_accepted", "Reschedule accepted"
        RESCHEDULE_DECLINED = "reschedule_declined", "Reschedule declined"
        ISSUE_REPORTED = "issue_reported", "Issue reported"
        ISSUE_RESOLVED = "issue_resolved", "Issue resolved"
        ISSUE_DISMISSED = "issue_dismissed", "Issue dismissed"

    booking = models.ForeignKey(BookingRequest, on_delete=models.CASCADE, related_name="history")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="booking_events",
    )
    event_type = models.CharField(max_length=24, choices=Type.choices)
    details = models.CharField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.get_event_type_display()} for booking {self.booking_id}"


class BookingIssue(models.Model):
    class Type(models.TextChoices):
        NO_SHOW = "no_show", "No-show"
        DISPUTE = "dispute", "Service dispute"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending review"
        RESOLVED = "resolved", "Resolved"
        DISMISSED = "dismissed", "Dismissed"

    booking = models.ForeignKey(BookingRequest, on_delete=models.CASCADE, related_name="issues")
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="booking_issues",
    )
    issue_type = models.CharField(max_length=10, choices=Type.choices)
    details = models.TextField(max_length=1000)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    admin_note = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=("booking", "issue_type"),
                condition=Q(status="pending"),
                name="unique_pending_booking_issue_type",
            ),
        ]

    def __str__(self):
        return f"{self.get_issue_type_display()} for booking {self.booking_id}"


class ProviderReview(models.Model):
    booking = models.OneToOneField(BookingRequest, on_delete=models.CASCADE, related_name="review")
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(rating__gte=1, rating__lte=5), name="review_rating_1_to_5"),
        ]

    def __str__(self):
        return f"{self.rating}-star review for {self.booking.provider.user.email}"


class ProviderReport(models.Model):
    class Reason(models.TextChoices):
        MISREPRESENTATION = "misrepresentation", "Misrepresentation"
        UNSAFE_WORK = "unsafe_work", "Unsafe or poor-quality work"
        MISCONDUCT = "misconduct", "Unprofessional conduct"
        SPAM = "spam", "Spam or suspicious activity"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending review"
        RESOLVED = "resolved", "Resolved"
        DISMISSED = "dismissed", "Dismissed"

    provider = models.ForeignKey(ProviderProfile, on_delete=models.CASCADE, related_name="reports")
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="provider_reports")
    reason = models.CharField(max_length=24, choices=Reason.choices)
    details = models.TextField(max_length=1000)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    admin_note = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"Report about {self.provider.user.email} by {self.reporter.email}"


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    booking = models.ForeignKey(
        BookingRequest, null=True, blank=True, on_delete=models.SET_NULL, related_name="notifications"
    )
    title = models.CharField(max_length=120)
    message = models.CharField(max_length=500)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"Notification for {self.user.email}: {self.title}"
