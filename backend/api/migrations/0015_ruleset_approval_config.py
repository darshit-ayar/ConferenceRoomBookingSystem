from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0014_room_address_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="ruleset",
            name="approval_required",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="ruleset",
            name="approval_roles",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="ruleset",
            name="approval_users",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
