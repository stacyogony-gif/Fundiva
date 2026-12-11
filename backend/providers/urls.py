from django.urls import path

from . import views

urlpatterns = [
    path("", views.ProviderList.as_view()),
    path("<int:pk>/", views.ProviderDetail.as_view()),
    path("<int:pk>/bookings/", views.ProviderBookingCreate.as_view()),
    path("categories/", views.CategoryList.as_view()),
    path("counties/", views.CountyList.as_view()),
    path("my-bookings/", views.MyCustomerBookings.as_view()),
    path("notifications/", views.MyNotifications.as_view()),
    path("notifications/<int:pk>/read/", views.ReadNotification.as_view()),
    path("me/", views.MyProfile.as_view()),
    path("me/bookings/", views.MyProviderBookings.as_view()),
    path("me/bookings/<int:pk>/respond/", views.ProviderBookingResponse.as_view()),
    path("me/portfolio/", views.MyPortfolioList.as_view()),
    path("me/portfolio/<int:pk>/", views.MyPortfolioDetail.as_view()),
    path("me/submit/", views.SubmitVerification.as_view()),
    path("<int:pk>/portfolio/", views.PublicPortfolioList.as_view()),
    path("admin/", views.AdminProviderList.as_view()),
    path("admin/<int:pk>/review/", views.AdminReview.as_view()),
]
