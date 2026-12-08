from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole, IsProvider

from .counties import COUNTIES
from .models import Category, ProviderPortfolioItem, ProviderProfile
from .serializers import (AdminProviderSerializer, CategorySerializer, OwnProfileSerializer,
                          ProviderPortfolioItemSerializer, PublicProviderSerializer)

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
                           | Q(bio__icontains=q) | Q(category__name__icontains=q))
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


class SubmitVerification(APIView):
    permission_classes = [IsProvider]

    def post(self, request):
        p = my_profile(request.user)
        if p.status not in (S.UNVERIFIED, S.REJECTED):
            return Response({"detail": "Nothing to submit."}, status=400)
        missing = [f for f in ("category", "county", "bio", "id_number", "id_document") if not getattr(p, f)]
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
