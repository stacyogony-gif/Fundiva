from django.contrib import admin

from .models import Category, ProviderProfile


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    prepopulated_fields = {"slug": ("name",)}


@admin.register(ProviderProfile)
class ProviderProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "category", "county", "status")
    list_filter = ("status", "category")
