from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("providers", "0010_bookingrequest_accepted_at_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="bookingrequest",
            name="same_day_reminder_sent_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
