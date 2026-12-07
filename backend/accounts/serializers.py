import re

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import User

KE_PHONE = re.compile(r"^(?:\+254|0)[17]\d{8}$")


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "phone", "role")
        read_only_fields = fields


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    # Admins are never self-registered.
    role = serializers.ChoiceField(choices=[User.Role.CUSTOMER, User.Role.PROVIDER])

    class Meta:
        model = User
        fields = ("email", "first_name", "last_name", "phone", "role", "password")
        extra_kwargs = {"first_name": {"required": True}, "phone": {"required": True}}

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_phone(self, value):
        value = value.replace(" ", "")
        if not KE_PHONE.match(value):
            raise serializers.ValidationError("Enter a valid Kenyan number, e.g. 0712345678 or +254712345678.")
        return value

    def validate(self, attrs):
        validate_password(attrs["password"], User(email=attrs["email"], first_name=attrs["first_name"]))
        return attrs

    def create(self, data):
        return User.objects.create_user(**data)


class LoginSerializer(TokenObtainPairSerializer):
    """Email + password -> access/refresh tokens plus the user object."""

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data
