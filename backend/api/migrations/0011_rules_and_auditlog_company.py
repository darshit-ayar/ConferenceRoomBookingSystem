from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0010_company_service_from_company_service_to'),
    ]

    operations = [
        migrations.CreateModel(
            name='RuleSet',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('working_hours_start', models.TimeField(default='09:00')),
                ('working_hours_end', models.TimeField(default='18:00')),
                ('working_days', models.JSONField(blank=True, default=list)),
                ('advanced_days', models.JSONField(blank=True, default=list)),
                ('holidays', models.JSONField(blank=True, default=list)),
                ('overrides', models.JSONField(blank=True, default=dict)),
                ('max_booking_duration', models.PositiveIntegerField(default=4)),
                ('max_bookings_per_day', models.PositiveIntegerField(default=5)),
                ('max_advance_days', models.PositiveIntegerField(default=60)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('company', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='rules', to='api.company')),
            ],
        ),
        migrations.AddField(
            model_name='auditlog',
            name='company',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='audit_logs', to='api.company'),
        ),
        migrations.AddField(
            model_name='auditlog',
            name='metadata',
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
