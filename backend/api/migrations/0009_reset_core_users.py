from django.db import migrations
from django.contrib.auth.hashers import make_password
import datetime
from django.utils import timezone


def reset_core_users(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    UserProfile = apps.get_model('api', 'UserProfile')
    Company = apps.get_model('api', 'Company')
    Subscription = apps.get_model('api', 'Subscription')

    # Clean slate
    User.objects.all().delete()

    today = timezone.now().date()
    end_date = today + datetime.timedelta(days=365)

    company, _ = Company.objects.get_or_create(
        name='Acme Corp',
        defaults={
            'server_connection_id': 'acme-001',
            'country': 'IN',
            'status': 'active',
        }
    )
    Subscription.objects.update_or_create(
        company=company,
        defaults={
            'plan_name': 'Standard',
            'per_user_rate': 0,
            'tax_rate': 0,
            'currency': 'INR',
            'user_limit': 100,
            'start_date': today - datetime.timedelta(days=1),
            'end_date': end_date,
            'status': 'active',
        }
    )

    # Superadmin (only one)
    sa = User.objects.create(
        username='superadmin',
        email='superadmin@corp.com',
        first_name='Super',
        last_name='Admin',
        is_staff=True,
        is_superuser=True,
        password=make_password('SuperAdmin@2026'),
    )
    UserProfile.objects.create(user=sa, role='superadmin', company=company, department='Executive')

    # Admin (company lead)
    admin = User.objects.create(
        username='admin@corp.com',
        email='admin@corp.com',
        first_name='Alex',
        last_name='Admin',
        is_staff=True,
        password=make_password('Admin@2026'),
    )
    UserProfile.objects.create(user=admin, role='admin', company=company, department='Operations')

    # Employee (basic)
    emp = User.objects.create(
        username='employee@corp.com',
        email='employee@corp.com',
        first_name='Ella',
        last_name='Employee',
        is_staff=False,
        password=make_password('Employee@2026'),
    )
    UserProfile.objects.create(user=emp, role='employee', company=company, department='General')


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0008_seed_initial_tenant'),
    ]

    operations = [
        migrations.RunPython(reset_core_users, noop),
    ]
