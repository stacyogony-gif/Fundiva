from django.db import transaction
from django.db.models import Exists, OuterRef, Q
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole, IsCustomer, IsProvider

from .counties import COUNTIES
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
from .serializers import (AdminProviderSerializer, CategorySerializer, OwnProfileSerializer,
                          BookingCancellationSerializer, BookingIssueCreateSerializer,
                          BookingIssueReviewSerializer, BookingIssueSerializer,
                          AdminProviderReportReviewSerializer, AdminProviderReportSerializer,
                          BookingRequestCreateSerializer, BookingRequestSerializer,
                          BookingRescheduleResponseSerializer, BookingRescheduleSerializer,
                          BookingResponseSerializer, NotificationSerializer, ProviderAvailabilitySerializer,
                          ProviderPortfolioItemSerializer, ProviderReportCreateSerializer,
                          ProviderReviewCreateSerializer, PublicProviderReviewSerializer,
                          PublicProviderSerializer, PublicProviderWorkSerializer)
from .notifications import (
    notify_booking_reminder,
    notify_booking_requested,
    notify_booking_updated,
    notify_booking_cancelled,
    notify_booking_issue_reported,
    notify_booking_issue_reviewed,
    notify_booking_no_show,
    notify_reschedule_decision,
    notify_reschedule_proposed,
)

S = ProviderProfile.Status


def record_booking_event(booking, event_type, actor=None, details=""):
    return BookingEvent.objects.create(
        booking=booking,
        event_type=event_type,
        actor=actor,
        details=details,
    )


def validate_provider_availability(provider, preferred_datetime):
    if not provider.availability_configured:
        return
    local_datetime = timezone.localtime(preferred_datetime)
    if not ProviderAvailability.objects.filter(
        provider=provider,
        weekday=local_datetime.weekday(),
        start_time__lte=local_datetime.time(),
        end_time__gt=local_datetime.time(),
    ).exists():
        raise ValidationError({"preferred_datetime": "This provider is not available at the selected time."})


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


class PublicProviderAvailability(APIView):
    permission_classes = [AllowAny]

    def get(self, request, pk):
        provider = get_object_or_404(
            ProviderProfile.objects.filter(status=S.VERIFIED),
            pk=pk,
        )
        slots = ProviderAvailability.objects.filter(provider=provider)
        return Response({
            "configured": provider.availability_configured,
            "slots": ProviderAvailabilitySerializer(slots, many=True).data,
        })


class MyProviderAvailability(APIView):
    permission_classes = [IsProvider]

    def get(self, request):
        provider = my_profile(request.user)
        slots = ProviderAvailability.objects.filter(provider=provider)
        return Response({
            "configured": provider.availability_configured,
            "slots": ProviderAvailabilitySerializer(slots, many=True).data,
        })

    def put(self, request):
        provider = my_profile(request.user)
        serializer = ProviderAvailabilitySerializer(data=request.data, many=True)
        serializer.is_valid(raise_exception=True)
        weekdays = [item["weekday"] for item in serializer.validated_data]
        if len(weekdays) != len(set(weekdays)):
            raise ValidationError({"availability": "A provider can set one availability window per day."})
        with transaction.atomic():
            ProviderAvailability.objects.filter(provider=provider).delete()
            ProviderAvailability.objects.bulk_create([
                ProviderAvailability(provider=provider, **item)
                for item in serializer.validated_data
            ])
            provider.availability_configured = True
            provider.save(update_fields=["availability_configured", "updated_at"])
        slots = ProviderAvailability.objects.filter(provider=provider)
        return Response({
            "configured": provider.availability_configured,
            "slots": ProviderAvailabilitySerializer(slots, many=True).data,
        })


class PublicPortfolioList(generics.ListAPIView):
    serializer_class = ProviderPortfolioItemSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        return ProviderPortfolioItem.objects.filter(
            provider_id=self.kwargs["pk"], provider__status=S.VERIFIED
        )


class PublicProviderWorkList(generics.ListAPIView):
    serializer_class = PublicProviderWorkSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        return ProviderPortfolioItem.objects.filter(
            provider__status=S.VERIFIED
        ).select_related("provider__user", "provider__category")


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
        active_booking = BookingRequest.objects.filter(
            provider=provider,
            customer=self.request.user,
            status__in=(BookingRequest.Status.REQUESTED, BookingRequest.Status.ACCEPTED),
        ).exists()
        if active_booking:
            raise ValidationError({"detail": "You already have an active booking with this provider."})
        validate_provider_availability(provider, serializer.validated_data["preferred_datetime"])
        booking = serializer.save(provider=provider, customer=self.request.user)
        record_booking_event(booking, BookingEvent.Type.CREATED, self.request.user)
        notify_booking_requested(booking)


class MyCustomerBookings(generics.ListAPIView):
    serializer_class = BookingRequestSerializer
    permission_classes = [IsCustomer]
    pagination_class = None

    def get_queryset(self):
        return BookingRequest.objects.filter(customer=self.request.user).select_related(
            "provider__user", "customer", "review"
        ).prefetch_related("history__actor", "issues__reporter")


class MyProviderBookings(generics.ListAPIView):
    serializer_class = BookingRequestSerializer
    permission_classes = [IsProvider]
    pagination_class = None

    def get_queryset(self):
        conflicts = BookingRequest.objects.filter(
            provider_id=OuterRef("provider_id"),
            status=BookingRequest.Status.ACCEPTED,
            preferred_datetime=Coalesce(OuterRef("proposed_datetime"), OuterRef("preferred_datetime")),
        ).exclude(pk=OuterRef("pk"))
        return BookingRequest.objects.filter(provider__user=self.request.user).select_related(
            "provider__user", "customer", "review"
        ).prefetch_related("history__actor", "issues__reporter").annotate(
            has_time_conflict=Exists(conflicts)
        )


class ProviderBookingResponse(APIView):
    permission_classes = [IsProvider]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            BookingRequest.objects.select_for_update().select_related("provider__user", "customer"),
            pk=pk,
            provider__user=request.user,
        )
        serializer = BookingResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]
        allowed_actions = {
            BookingRequest.Status.REQUESTED: ("accept", "decline"),
            BookingRequest.Status.ACCEPTED: ("complete",),
            BookingRequest.Status.DECLINED: ("accept",),
        }
        if action not in allowed_actions.get(booking.status, ()):
            return Response({"detail": "That action is not available for this booking."}, status=400)
        if action == "accept" and booking.status == BookingRequest.Status.DECLINED:
            if booking.preferred_datetime <= timezone.now():
                raise ValidationError({"detail": "A past booking request can’t be accepted."})
            another_active_booking = BookingRequest.objects.filter(
                provider=booking.provider,
                customer=booking.customer,
                status__in=(BookingRequest.Status.REQUESTED, BookingRequest.Status.ACCEPTED),
            ).exclude(pk=booking.pk).exists()
            if another_active_booking:
                raise ValidationError({
                    "detail": "This request can’t be accepted while another booking with this customer is active."
                })
        booking.status = {
            "accept": BookingRequest.Status.ACCEPTED,
            "decline": BookingRequest.Status.DECLINED,
            "complete": BookingRequest.Status.COMPLETED,
        }[action]
        event_type = {
            "accept": BookingEvent.Type.ACCEPTED,
            "decline": BookingEvent.Type.DECLINED,
            "complete": BookingEvent.Type.COMPLETED,
        }[action]
        if action == "accept" and booking.accepted_at is None:
            booking.accepted_at = timezone.now()
        if action == "decline":
            booking.decline_reason = serializer.validated_data["reason"]
        elif action == "accept":
            booking.decline_reason = ""
        booking.save(update_fields=["status", "decline_reason", "accepted_at", "updated_at"])
        record_booking_event(booking, event_type, request.user, booking.decline_reason if action == "decline" else "")
        notify_booking_updated(booking)
        return Response(BookingRequestSerializer(booking, context={"request": request}).data)


class BookingCancellation(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            BookingRequest.objects.select_for_update().filter(
                Q(customer=request.user) | Q(provider__user=request.user)
            ).select_related("provider__user", "customer"),
            pk=pk,
        )
        if booking.status not in (BookingRequest.Status.REQUESTED, BookingRequest.Status.ACCEPTED):
            raise ValidationError({"detail": "Only pending or accepted bookings can be cancelled."})
        if booking.preferred_datetime <= timezone.now():
            raise ValidationError({"detail": "A booking can’t be cancelled after its appointment time."})
        serializer = BookingCancellationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking.status = BookingRequest.Status.CANCELLED
        booking.proposed_datetime = None
        booking.reschedule_proposed_by = None
        booking.save(update_fields=[
            "status", "proposed_datetime", "reschedule_proposed_by", "updated_at",
        ])
        reason = serializer.validated_data.get("reason", "")
        record_booking_event(booking, BookingEvent.Type.CANCELLED, request.user, reason)
        notify_booking_cancelled(booking, request.user, reason)
        return Response(BookingRequestSerializer(booking, context={"request": request}).data)


class BookingIssueCreate(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            BookingRequest.objects.select_for_update().filter(
                Q(customer=request.user) | Q(provider__user=request.user)
            ).select_related("provider__user", "customer"),
            pk=pk,
        )
        serializer = BookingIssueCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        issue_type = serializer.validated_data["issue_type"]
        details = serializer.validated_data["details"]
        if issue_type == BookingIssue.Type.NO_SHOW:
            if booking.status != BookingRequest.Status.ACCEPTED:
                raise ValidationError({"detail": "A no-show can only be reported for an accepted appointment."})
            if booking.preferred_datetime > timezone.now():
                raise ValidationError({"detail": "A no-show can only be reported after the appointment time."})
        elif booking.status not in (BookingRequest.Status.COMPLETED, BookingRequest.Status.NO_SHOW):
            raise ValidationError({"detail": "A dispute can be filed after completion or a no-show report."})
        if BookingIssue.objects.filter(
            booking=booking,
            issue_type=issue_type,
            status=BookingIssue.Status.PENDING,
        ).exists():
            raise ValidationError({"detail": "There is already a pending issue of this type for this booking."})

        issue = BookingIssue.objects.create(
            booking=booking,
            reporter=request.user,
            issue_type=issue_type,
            details=details,
        )
        event_type = (
            BookingEvent.Type.NO_SHOW
            if issue_type == BookingIssue.Type.NO_SHOW
            else BookingEvent.Type.ISSUE_REPORTED
        )
        record_booking_event(booking, event_type, request.user, details)
        if issue_type == BookingIssue.Type.NO_SHOW:
            booking.status = BookingRequest.Status.NO_SHOW
            booking.proposed_datetime = None
            booking.reschedule_proposed_by = None
            booking.save(update_fields=[
                "status", "proposed_datetime", "reschedule_proposed_by", "updated_at",
            ])
            notify_booking_no_show(booking, request.user)
        else:
            notify_booking_issue_reported(issue, request.user)
        return Response(BookingRequestSerializer(booking, context={"request": request}).data, status=201)


class MyBookingIssues(generics.ListAPIView):
    serializer_class = BookingIssueSerializer
    permission_classes = [IsAdminRole]
    pagination_class = None

    def get_queryset(self):
        status = self.request.query_params.get("status", BookingIssue.Status.PENDING)
        if status not in BookingIssue.Status.values:
            raise ValidationError({"status": "Choose pending, resolved, or dismissed."})
        return BookingIssue.objects.filter(status=status).select_related(
            "booking__customer", "booking__provider__user", "reporter"
        )


class AdminBookingIssueReview(APIView):
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        issue = get_object_or_404(
            BookingIssue.objects.select_for_update().select_related(
                "booking__customer", "booking__provider__user", "reporter"
            ),
            pk=pk,
            status=BookingIssue.Status.PENDING,
        )
        serializer = BookingIssueReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        issue.status = serializer.validated_data["status"]
        issue.admin_note = serializer.validated_data.get("admin_note", "").strip()
        issue.save(update_fields=["status", "admin_note", "updated_at"])
        event_type = (
            BookingEvent.Type.ISSUE_RESOLVED
            if issue.status == BookingIssue.Status.RESOLVED
            else BookingEvent.Type.ISSUE_DISMISSED
        )
        record_booking_event(issue.booking, event_type, request.user, issue.admin_note)
        notify_booking_issue_reviewed(issue)
        return Response(BookingIssueSerializer(issue).data)


class BookingReschedule(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            BookingRequest.objects.filter(
                Q(customer=request.user) | Q(provider__user=request.user)
            ).select_for_update().select_related("provider", "provider__user", "customer"),
            pk=pk,
        )
        if booking.status != BookingRequest.Status.ACCEPTED:
            raise ValidationError({"detail": "Only accepted appointments can be rescheduled."})
        if booking.proposed_datetime:
            raise ValidationError({"detail": "A reschedule proposal is already awaiting a response."})
        serializer = BookingRescheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        proposed_datetime = serializer.validated_data["preferred_datetime"]
        validate_provider_availability(booking.provider, proposed_datetime)
        booking.proposed_datetime = proposed_datetime
        booking.reschedule_proposed_by = request.user
        booking.save(update_fields=["proposed_datetime", "reschedule_proposed_by", "updated_at"])
        record_booking_event(
            booking,
            BookingEvent.Type.RESCHEDULE_PROPOSED,
            request.user,
            timezone.localtime(proposed_datetime).strftime("%b %d, %Y at %I:%M %p"),
        )
        notify_reschedule_proposed(booking)
        return Response(BookingRequestSerializer(booking, context={"request": request}).data)


class BookingRescheduleResponse(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            BookingRequest.objects.filter(
                Q(customer=request.user) | Q(provider__user=request.user)
            ).select_for_update().select_related("provider", "provider__user", "customer"),
            pk=pk,
        )
        if booking.status != BookingRequest.Status.ACCEPTED or not booking.proposed_datetime:
            raise ValidationError({"detail": "There is no reschedule proposal to respond to."})
        if booking.reschedule_proposed_by_id == request.user.id:
            raise ValidationError({"detail": "You can’t respond to your own reschedule proposal."})
        serializer = BookingRescheduleResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        accepted = serializer.validated_data["action"] == "accept"
        proposed_datetime = booking.proposed_datetime
        proposer = booking.reschedule_proposed_by
        if accepted:
            if proposed_datetime <= timezone.now():
                raise ValidationError({"detail": "A past appointment time can’t be accepted."})
            validate_provider_availability(booking.provider, proposed_datetime)
            booking.preferred_datetime = proposed_datetime
            booking.reminder_sent_at = None
            booking.same_day_reminder_sent_at = None
        booking.proposed_datetime = None
        booking.reschedule_proposed_by = None
        booking.save(update_fields=[
            "preferred_datetime", "proposed_datetime", "reschedule_proposed_by",
            "reminder_sent_at", "same_day_reminder_sent_at", "updated_at",
        ])
        event_type = (
            BookingEvent.Type.RESCHEDULE_ACCEPTED
            if accepted
            else BookingEvent.Type.RESCHEDULE_DECLINED
        )
        record_booking_event(
            booking,
            event_type,
            request.user,
            timezone.localtime(proposed_datetime).strftime("%b %d, %Y at %I:%M %p"),
        )
        notify_reschedule_decision(booking, proposer, proposed_datetime, accepted)
        return Response(BookingRequestSerializer(booking, context={"request": request}).data)


class CustomerBookingReviewCreate(generics.CreateAPIView):
    serializer_class = ProviderReviewCreateSerializer
    permission_classes = [IsCustomer]

    def perform_create(self, serializer):
        booking = get_object_or_404(
            BookingRequest.objects.select_related("provider", "customer"),
            pk=self.kwargs["pk"],
            customer=self.request.user,
        )
        if booking.status != BookingRequest.Status.COMPLETED:
            raise ValidationError({"detail": "You can review a booking after the provider marks it complete."})
        if ProviderReview.objects.filter(booking=booking).exists():
            raise ValidationError({"detail": "You have already reviewed this booking."})
        serializer.save(booking=booking)


class CustomerProviderReportCreate(generics.CreateAPIView):
    serializer_class = ProviderReportCreateSerializer
    permission_classes = [IsCustomer]

    def perform_create(self, serializer):
        provider = get_object_or_404(
            ProviderProfile.objects.filter(status=S.VERIFIED),
            pk=self.kwargs["pk"],
        )
        if ProviderReport.objects.filter(
            provider=provider,
            reporter=self.request.user,
            status=ProviderReport.Status.PENDING,
        ).exists():
            raise ValidationError({"detail": "You already have a pending report about this provider."})
        serializer.save(provider=provider, reporter=self.request.user)


class AdminProviderReportList(generics.ListAPIView):
    serializer_class = AdminProviderReportSerializer
    permission_classes = [IsAdminRole]
    pagination_class = None

    def get_queryset(self):
        status = self.request.query_params.get("status", ProviderReport.Status.PENDING)
        if status not in ProviderReport.Status.values:
            raise ValidationError({"status": "Choose pending, resolved, or dismissed."})
        return ProviderReport.objects.filter(status=status).select_related(
            "provider__user", "reporter"
        )


class AdminProviderReportReview(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        report = get_object_or_404(ProviderReport, pk=pk, status=ProviderReport.Status.PENDING)
        serializer = AdminProviderReportReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report.status = serializer.validated_data["status"]
        report.admin_note = serializer.validated_data.get("admin_note", "").strip()
        report.save(update_fields=["status", "admin_note", "updated_at"])
        return Response(AdminProviderReportSerializer(report).data)


class PublicProviderReviewList(generics.ListAPIView):
    serializer_class = PublicProviderReviewSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        return ProviderReview.objects.filter(
            booking__provider_id=self.kwargs["pk"],
            booking__provider__status=S.VERIFIED,
            booking__status=BookingRequest.Status.COMPLETED,
        ).select_related("booking__customer")

    def list(self, request, *args, **kwargs):
        reviews = list(self.get_queryset())
        average_rating = round(sum(review.rating for review in reviews) / len(reviews), 1) if reviews else None
        return Response({
            "count": len(reviews),
            "average_rating": average_rating,
            "results": self.get_serializer(reviews, many=True).data,
        })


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
