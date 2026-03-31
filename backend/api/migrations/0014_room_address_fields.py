from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0013_company_approval_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="room",
            name="address_line",
            field=models.CharField(blank=True, max_length=255),
        ),
        migrations.AddField(
            model_name="room",
            name="city",
            field=models.CharField(blank=True, max_length=100),
        ),
    ]
