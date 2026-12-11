from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models

from .counties import COUNTY_CHOICES


def max_5mb(f):
    if f.size > 5 * 1024 * 1024:
        raise ValidationError("File must be 5MB or smaller.")


class Category(models.Model):
    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(unique=True)
    emoji = models.CharField(max_length=4, blank=True)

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


class BookingRequest(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "requested", "Requested"
        ACCEPTED = "accepted", "Accepted"
        DECLINED = "declined", "Declined"

    provider = models.ForeignKey(ProviderProfile, on_delete=models.CASCADE, related_name="booking_requests")
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="service_bookings")
    preferred_datetime = models.DateTimeField()
    message = models.TextField(max_length=1000, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.REQUESTED)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"Booking request from {self.customer.email} to {self.provider.user.email}"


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
