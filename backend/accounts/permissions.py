from rest_framework.permissions import BasePermission

from .models import User


def role_required(*roles):
    """Reusable role guard: permission_classes = [IsAuthenticated, role_required('provider')]"""
    class _HasRole(BasePermission):
        def has_permission(self, request, view):
            return bool(request.user and request.user.is_authenticated and request.user.role in roles)
    return _HasRole


IsCustomer = role_required(User.Role.CUSTOMER)
IsProvider = role_required(User.Role.PROVIDER)
IsAdminRole = role_required(User.Role.ADMIN)
