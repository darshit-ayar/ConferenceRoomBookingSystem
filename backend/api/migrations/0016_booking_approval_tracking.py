from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0015_ruleset_approval_config"),
    ]

    operations = [
        migrations.AddField(
            model_name="booking",
            name="approval_user_ids",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="booking",
            name="required_approval_roles",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="booking",
            name="required_approval_user_ids",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
