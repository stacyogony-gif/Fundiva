from django.contrib import admin

from .models import BookingEvent, BookingIssue, Category, ProviderPortfolioItem, ProviderProfile


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    prepopulated_fields = {"slug": ("name",)}


@admin.register(ProviderProfile)
class ProviderProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "category", "county", "status")
    list_filter = ("status", "category")


@admin.register(ProviderPortfolioItem)
class ProviderPortfolioItemAdmin(admin.ModelAdmin):
    list_display = ("provider", "caption", "created_at")
    list_filter = ("created_at",)


@admin.register(BookingIssue)
class BookingIssueAdmin(admin.ModelAdmin):
    list_display = ("booking", "issue_type", "reporter", "status", "created_at")
    list_filter = ("issue_type", "status", "created_at")
    readonly_fields = ("booking", "reporter", "issue_type", "details", "created_at", "updated_at")


@admin.register(BookingEvent)
class BookingEventAdmin(admin.ModelAdmin):
    list_display = ("booking", "event_type", "actor", "created_at")
    list_filter = ("event_type", "created_at")
    readonly_fields = ("booking", "actor", "event_type", "details", "created_at")
