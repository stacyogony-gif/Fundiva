from django.core.management.base import BaseCommand
from django.utils.text import slugify

from providers.models import Category

DATA = [("Plumbing", "🚰"), ("Electrical", "💡"), ("Cleaning", "🧹"), ("Carpentry", "🪚"), ("Painting", "🎨"),
        ("Mechanic", "🔧"), ("Beauty & Salon", "💇"), ("Moving & Delivery", "🚚"), ("Gardening", "🌿"),
        ("Appliance Repair", "🔌"), ("Other", "✨")]


class Command(BaseCommand):
    help = "Create the default service categories."

    def handle(self, *args, **opts):
        for name, emoji in DATA:
            Category.objects.get_or_create(slug=slugify(name), defaults={"name": name, "emoji": emoji})
        self.stdout.write(f"{Category.objects.count()} categories ready.")
