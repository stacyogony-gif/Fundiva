from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole, IsCustomer, IsProvider

from .counties import COUNTIES
from .models import BookingRequest, Category, Notification, ProviderPortfolioItem, ProviderProfile
from .serializers import (AdminProviderSerializer, CategorySerializer, OwnProfileSerializer,
                          BookingRequestCreateSerializer, BookingRequestSerializer,
                          BookingResponseSerializer, NotificationSerializer, ProviderPortfolioItemSerializer,
                          PublicProviderSerializer)
from .notifications import notify_booking_requested, notify_booking_updated

S = ProviderProfile.Status


class CategoryList(generics.ListAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    pagination_class = None


class CountyList(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(COUNTIES)


class ProviderList(generics.ListAPIView):
    serializer_class = PublicProviderSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        p = self.request.query_params
        qs = ProviderProfile.objects.filter(status=S.VERIFIED).select_related("user", "category").order_by("-id")
        if p.get("category"):
            qs = qs.filter(category__slug=p["category"])
        if p.get("county"):
            qs = qs.filter(county=p["county"])
        if p.get("q"):
            q = p["q"]
            qs = qs.filter(Q(user__first_name__icontains=q) | Q(user__last_name__icontains=q)
                           | Q(bio__icontains=q) | Q(category__name__icontains=q)
                           | Q(other_service__icontains=q))
        return qs


class ProviderDetail(generics.RetrieveAPIView):
    serializer_class = PublicProviderSerializer
    permission_classes = [AllowAny]
    queryset = ProviderProfile.objects.filter(status=S.VERIFIED).select_related("user", "category")


class PublicPortfolioList(generics.ListAPIView):
    serializer_class = ProviderPortfolioItemSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        return ProviderPortfolioItem.objects.filter(
            provider_id=self.kwargs["pk"], provider__status=S.VERIFIED
        )


def my_profile(user):
    return ProviderProfile.objects.get_or_create(user=user)[0]


class MyProfile(generics.RetrieveUpdateAPIView):
    serializer_class = OwnProfileSerializer
    permission_classes = [IsProvider]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return my_profile(self.request.user)


class MyPortfolioList(generics.ListCreateAPIView):
    serializer_class = ProviderPortfolioItemSerializer
    permission_classes = [IsProvider]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None

    def get_queryset(self):
        return ProviderPortfolioItem.objects.filter(provider__user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(provider=my_profile(self.request.user))


class MyPortfolioDetail(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProviderPortfolioItemSerializer
    permission_classes = [IsProvider]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    http_method_names = ["get", "put", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return ProviderPortfolioItem.objects.filter(provider__user=self.request.user)


class ProviderBookingCreate(generics.CreateAPIView):
    serializer_class = BookingRequestCreateSerializer
    permission_classes = [IsCustomer]

    def perform_create(self, serializer):
        provider = get_object_or_404(
            ProviderProfile, pk=self.kwargs["pk"], status=S.VERIFIED
        )
        booking = serializer.save(provider=provider, customer=self.request.user)
        notify_booking_requested(booking)


class MyCustomerBookings(generics.ListAPIView):
    serializer_class = BookingRequestSerializer
    permission_classes = [IsCustomer]
    pagination_class = None

    def get_queryset(self):
        return BookingRequest.objects.filter(customer=self.request.user).select_related(
            "provider__user", "customer"
        )


class MyProviderBookings(generics.ListAPIView):
    serializer_class = BookingRequestSerializer
    permission_classes = [IsProvider]
    pagination_class = None

    def get_queryset(self):
        return BookingRequest.objects.filter(provider__user=self.request.user).select_related(
            "provider__user", "customer"
        )


class ProviderBookingResponse(APIView):
    permission_classes = [IsProvider]

    def post(self, request, pk):
        booking = get_object_or_404(
            BookingRequest.objects.select_related("provider__user", "customer"),
            pk=pk,
            provider__user=request.user,
        )
        if booking.status != BookingRequest.Status.REQUESTED:
            return Response({"detail": "This booking request has already been handled."}, status=400)

        serializer = BookingResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking.status = (
            BookingRequest.Status.ACCEPTED
            if serializer.validated_data["action"] == "accept"
            else BookingRequest.Status.DECLINED
        )
        booking.save(update_fields=["status", "updated_at"])
        notify_booking_updated(booking)
        return Response(BookingRequestSerializer(booking).data)


class MyNotifications(generics.ListAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user).select_related("booking")


class ReadNotification(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        notification = get_object_or_404(Notification, pk=pk, user=request.user)
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])
        return Response(NotificationSerializer(notification).data)


class SubmitVerification(APIView):
    permission_classes = [IsProvider]

    def post(self, request):
        p = my_profile(request.user)
        if p.status not in (S.UNVERIFIED, S.REJECTED):
            return Response({"detail": "Nothing to submit."}, status=400)
        missing = [f for f in ("category", "county", "bio", "id_number", "id_document") if not getattr(p, f)]
        if p.category_id and p.category.slug == "other" and not p.other_service.strip():
            missing.append("other_service")
        if missing:
            return Response({f: "Required before submitting." for f in missing}, status=400)
        p.status, p.rejection_reason = S.PENDING, ""
        p.save(update_fields=["status", "rejection_reason", "updated_at"])
        return Response(OwnProfileSerializer(p, context={"request": request}).data)


class AdminProviderList(generics.ListAPIView):
    serializer_class = AdminProviderSerializer
    permission_classes = [IsAdminRole]
    pagination_class = None

    def get_queryset(self):
        status = self.request.query_params.get("status", S.PENDING)
        return ProviderProfile.objects.filter(status=status).select_related("user", "category").order_by("updated_at")


class AdminReview(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        p = get_object_or_404(ProviderProfile, pk=pk, status=S.PENDING)
        action = request.data.get("action")
        reason = (request.data.get("reason") or "").strip()
        if action == "verify":
            p.status, p.rejection_reason = S.VERIFIED, ""
        elif action == "reject":
            if not reason:
                return Response({"reason": "Give the provider a reason."}, status=400)
            p.status, p.rejection_reason = S.REJECTED, reason[:300]
        else:
            return Response({"action": "Must be 'verify' or 'reject'."}, status=400)
        p.save()
        return Response(AdminProviderSerializer(p, context={"request": request}).data)
