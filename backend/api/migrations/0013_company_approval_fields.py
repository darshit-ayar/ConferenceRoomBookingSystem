from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0012_seed_all_roles"),
    ]

    operations = [
        migrations.AddField(
            model_name="company",
            name="approval_mode",
            field=models.CharField(
                choices=[("none", "None"), ("all", "All"), ("capacity", "Capacity Threshold")],
                default="none",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="company",
            name="approval_capacity_threshold",
            field=models.PositiveIntegerField(default=10),
        ),
        migrations.AddField(
            model_name="company",
            name="approval_roles",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
