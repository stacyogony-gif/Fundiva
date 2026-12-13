import re

from django.utils import timezone
from rest_framework import serializers

from .models import (
    BookingEvent,
    BookingIssue,
    BookingRequest,
    Category,
    Notification,
    ProviderAvailability,
    ProviderPortfolioItem,
    ProviderProfile,
    ProviderReport,
    ProviderReview,
)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name", "slug")


class PublicProviderSerializer(serializers.ModelSerializer):
    """Safe for anyone: no ID number, document or contact details."""
    name = serializers.CharField(source="user.get_full_name", read_only=True)
    category = CategorySerializer(read_only=True)

    class Meta:
        model = ProviderProfile
        fields = ("id", "name", "category", "other_service", "county", "bio", "years_experience",
                  "starting_price", "availability_configured")


class OwnProfileSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="user.get_full_name", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True, default="")

    class Meta:
        model = ProviderProfile
        fields = ("id", "name", "category", "category_name", "county", "bio", "years_experience",
                  "other_service", "starting_price", "id_number", "id_document", "status", "rejection_reason")
        read_only_fields = ("status", "rejection_reason")

    def validate_id_number(self, v):
        if v and not re.fullmatch(r"\d{7,8}", v):
            raise serializers.ValidationError("National ID must be 7 or 8 digits.")
        return v

    def validate(self, attrs):
        s = self.instance.status
        if s == ProviderProfile.Status.PENDING:
            raise serializers.ValidationError("Your profile is under review and can't be edited right now.")
        if s == ProviderProfile.Status.VERIFIED and ("id_number" in attrs or "id_document" in attrs):
            raise serializers.ValidationError("ID details can't be changed once verified. Contact support.")
        category = attrs.get("category", self.instance.category)
        other_service = attrs.get("other_service", self.instance.other_service)
        if category and category.slug == "other":
            if not other_service.strip():
                raise serializers.ValidationError({"other_service": "Enter the service you provide."})
        elif other_service:
            attrs["other_service"] = ""
        return attrs


class AdminProviderSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="user.get_full_name")
    email = serializers.EmailField(source="user.email")
    phone = serializers.CharField(source="user.phone")
    category = serializers.CharField(source="category.name", default="")

    class Meta:
        model = ProviderProfile
        fields = ("id", "name", "email", "phone", "category", "other_service", "county", "bio", "years_experience",
                  "id_number", "id_document", "status", "rejection_reason", "updated_at")


class ProviderPortfolioItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderPortfolioItem
        fields = ("id", "image", "caption", "created_at")
        read_only_fields = ("id", "created_at")

    def update(self, instance, validated_data):
        previous_image = instance.image
        item = super().update(instance, validated_data)
        if previous_image and previous_image.name != item.image.name:
            previous_image.delete(save=False)
        return item


class ProviderAvailabilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderAvailability
        fields = ("weekday", "start_time", "end_time")

    def validate(self, attrs):
        if attrs["start_time"] >= attrs["end_time"]:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})
        return attrs


class PublicProviderWorkSerializer(serializers.ModelSerializer):
    provider_id = serializers.IntegerField(source="provider.id", read_only=True)
    provider_name = serializers.CharField(source="provider.user.get_full_name", read_only=True)
    provider_service = serializers.SerializerMethodField()

    class Meta:
        model = ProviderPortfolioItem
        fields = ("id", "image", "caption", "provider_id", "provider_name", "provider_service", "created_at")
        read_only_fields = fields

    def get_provider_service(self, item):
        return item.provider.other_service or (
            item.provider.category.name if item.provider.category_id else ""
        )


class BookingRequestCreateSerializer(serializers.ModelSerializer):
    provider_id = serializers.IntegerField(source="provider.id", read_only=True)

    class Meta:
        model = BookingRequest
        fields = ("id", "provider_id", "preferred_datetime", "message", "status", "created_at")
        read_only_fields = ("id", "status", "created_at")

    def validate_preferred_datetime(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError("Choose a date and time in the future.")
        return value


class BookingRequestSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.user.get_full_name", read_only=True)
    provider_id = serializers.IntegerField(source="provider.id", read_only=True)
    customer_name = serializers.CharField(source="customer.get_full_name", read_only=True)
    customer_phone = serializers.SerializerMethodField()
    provider_phone = serializers.SerializerMethodField()
    reschedule_proposed_by_id = serializers.IntegerField(read_only=True)
    has_review = serializers.SerializerMethodField()
    has_time_conflict = serializers.SerializerMethodField()
    history = serializers.SerializerMethodField()
    issues = serializers.SerializerMethodField()

    class Meta:
        model = BookingRequest
        fields = ("id", "provider_id", "provider_name", "provider_phone", "customer_name", "customer_phone",
                  "preferred_datetime", "message", "status", "decline_reason", "proposed_datetime",
                  "reschedule_proposed_by_id", "has_review", "has_time_conflict", "accepted_at",
                  "history", "issues", "created_at")
        read_only_fields = fields

    def _is_participant(self, booking):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and (
            request.user.pk == booking.customer_id or request.user.pk == booking.provider.user_id
        ))

    def get_customer_phone(self, booking):
        if booking.accepted_at and self._is_participant(booking):
            return booking.customer.phone
        return ""

    def get_provider_phone(self, booking):
        if booking.accepted_at and self._is_participant(booking):
            return booking.provider.user.phone
        return ""

    def get_has_review(self, booking):
        try:
            booking.review
            return True
        except ProviderReview.DoesNotExist:
            return False

    def get_has_time_conflict(self, booking):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated or request.user.pk != booking.provider.user_id:
            return False
        if booking.status not in (
            BookingRequest.Status.REQUESTED,
            BookingRequest.Status.ACCEPTED,
            BookingRequest.Status.DECLINED,
        ):
            return False
        if hasattr(booking, "has_time_conflict"):
            return booking.has_time_conflict
        scheduled_time = booking.proposed_datetime or booking.preferred_datetime
        return BookingRequest.objects.filter(
            provider=booking.provider,
            status=BookingRequest.Status.ACCEPTED,
            preferred_datetime=scheduled_time,
        ).exclude(pk=booking.pk).exists()

    def get_history(self, booking):
        return BookingEventSerializer(booking.history.all(), many=True).data

    def get_issues(self, booking):
        return BookingIssueSerializer(booking.issues.all(), many=True).data


class BookingEventSerializer(serializers.ModelSerializer):
    event_label = serializers.CharField(source="get_event_type_display", read_only=True)
    actor_name = serializers.CharField(source="actor.get_full_name", read_only=True, default="")

    class Meta:
        model = BookingEvent
        fields = ("id", "event_type", "event_label", "actor_name", "details", "created_at")
        read_only_fields = fields


class BookingIssueSerializer(serializers.ModelSerializer):
    issue_label = serializers.CharField(source="get_issue_type_display", read_only=True)
    reporter_name = serializers.CharField(source="reporter.get_full_name", read_only=True)
    booking_id = serializers.IntegerField(read_only=True)
    customer_name = serializers.CharField(source="booking.customer.get_full_name", read_only=True)
    provider_name = serializers.CharField(source="booking.provider.user.get_full_name", read_only=True)

    class Meta:
        model = BookingIssue
        fields = ("id", "booking_id", "issue_type", "issue_label", "reporter_name",
                  "customer_name", "provider_name", "details", "status", "admin_note",
                  "created_at", "updated_at")
        read_only_fields = fields


class BookingIssueCreateSerializer(serializers.Serializer):
    issue_type = serializers.ChoiceField(choices=(BookingIssue.Type.NO_SHOW, BookingIssue.Type.DISPUTE))
    details = serializers.CharField(max_length=1000, allow_blank=False)

    def validate_details(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Please provide details.")
        return value


class BookingIssueReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=(BookingIssue.Status.RESOLVED, BookingIssue.Status.DISMISSED))
    admin_note = serializers.CharField(required=False, allow_blank=True, max_length=500)


class BookingCancellationSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate_reason(self, value):
        return value.strip()


class BookingResponseSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("accept", "decline", "complete"))
    reason = serializers.CharField(required=False, allow_blank=False, max_length=500)

    def validate_reason(self, value):
        return value.strip()

    def validate(self, attrs):
        if attrs["action"] == "decline" and not attrs.get("reason", "").strip():
            raise serializers.ValidationError({"reason": "A reason is required when declining a booking."})
        return attrs


class BookingRescheduleSerializer(serializers.Serializer):
    preferred_datetime = serializers.DateTimeField()

    def validate_preferred_datetime(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError("Choose a date and time in the future.")
        return value


class BookingRescheduleResponseSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("accept", "decline"))


class ProviderReviewCreateSerializer(serializers.ModelSerializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)

    class Meta:
        model = ProviderReview
        fields = ("id", "rating", "comment", "created_at")
        read_only_fields = ("id", "created_at")


class PublicProviderReviewSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.CharField(source="booking.customer.first_name", read_only=True)

    class Meta:
        model = ProviderReview
        fields = ("id", "reviewer_name", "rating", "comment", "created_at")
        read_only_fields = fields


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ("id", "title", "message", "booking", "is_read", "created_at")
        read_only_fields = fields


class ProviderReportCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderReport
        fields = ("id", "reason", "details", "created_at")
        read_only_fields = ("id", "created_at")


class AdminProviderReportSerializer(serializers.ModelSerializer):
    provider_id = serializers.IntegerField(read_only=True)
    provider_name = serializers.CharField(source="provider.user.get_full_name", read_only=True)
    reporter_name = serializers.CharField(source="reporter.get_full_name", read_only=True)
    reporter_email = serializers.EmailField(source="reporter.email", read_only=True)

    class Meta:
        model = ProviderReport
        fields = ("id", "provider_id", "provider_name", "reporter_name", "reporter_email", "reason",
                  "details", "status", "admin_note", "created_at", "updated_at")
        read_only_fields = ("id", "provider_id", "provider_name", "reporter_name", "reporter_email",
                            "reason", "details", "created_at", "updated_at")


class AdminProviderReportReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=(
        ProviderReport.Status.RESOLVED,
        ProviderReport.Status.DISMISSED,
    ))
    admin_note = serializers.CharField(required=False, allow_blank=True, max_length=500)
