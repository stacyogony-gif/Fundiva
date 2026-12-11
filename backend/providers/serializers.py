import re

from django.utils import timezone
from rest_framework import serializers

from .models import BookingRequest, Category, Notification, ProviderPortfolioItem, ProviderProfile


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name", "slug", "emoji")


class PublicProviderSerializer(serializers.ModelSerializer):
    """Safe for anyone: no ID number, document or contact details."""
    name = serializers.CharField(source="user.get_full_name", read_only=True)
    category = CategorySerializer(read_only=True)

    class Meta:
        model = ProviderProfile
        fields = ("id", "name", "category", "other_service", "county", "bio", "years_experience", "starting_price")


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


class BookingRequestCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = BookingRequest
        fields = ("id", "preferred_datetime", "message", "status", "created_at")
        read_only_fields = ("id", "status", "created_at")

    def validate_preferred_datetime(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError("Choose a date and time in the future.")
        return value


class BookingRequestSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.user.get_full_name", read_only=True)
    customer_name = serializers.CharField(source="customer.get_full_name", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)

    class Meta:
        model = BookingRequest
        fields = ("id", "provider_name", "customer_name", "customer_phone", "preferred_datetime",
                  "message", "status", "created_at")
        read_only_fields = fields


class BookingResponseSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("accept", "decline"))


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ("id", "title", "message", "booking", "is_read", "created_at")
        read_only_fields = fields
