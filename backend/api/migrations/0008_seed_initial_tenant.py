import datetime
from django.db import migrations
from django.utils import timezone


def seed_initial(apps, schema_editor):
    Company = apps.get_model('api', 'Company')
    Subscription = apps.get_model('api', 'Subscription')
    Room = apps.get_model('api', 'Room')
    FAQ = apps.get_model('api', 'FAQ')
    User = apps.get_model('auth', 'User')
    UserProfile = apps.get_model('api', 'UserProfile')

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

    # Promote superadmin user
    super_user = User.objects.filter(username__iexact='superadmin').first()
    if super_user:
        profile, _ = UserProfile.objects.get_or_create(user=super_user, defaults={'role': 'superadmin'})
        profile.role = 'superadmin'
        profile.company = company
        profile.save()

    # Attach admin user
    admin_user = User.objects.filter(email__iexact='admin@corp.com').first()
    if admin_user:
        profile, _ = UserProfile.objects.get_or_create(user=admin_user, defaults={'role': 'admin'})
        if profile.role != 'superadmin':  # don't override if promoted manually
            profile.role = 'admin'
        profile.company = company
        profile.save()

    # Seed a demo room
    Room.objects.get_or_create(
        company=company,
        name='Main Boardroom',
        defaults={
            'capacity': 12,
            'floor': 3,
            'building': 'HQ',
            'location': 'HQ, Floor 3',
            'equipment': ['Projector', 'Whiteboard', 'VC'],
            'available_from': datetime.time(8, 0),
            'available_to': datetime.time(20, 0),
            'max_booking_hours': 4,
            'requires_approval': True,
            'status': 'active',
        }
    )

    # Seed FAQ entries
    FAQ.objects.get_or_create(order=1, question="How do I book a room?", answer="Go to Find Room, filter, and click Book.")
    FAQ.objects.get_or_create(order=2, question="Why is my booking pending?", answer="Rooms that require approval must be approved by a manager/admin.")
    FAQ.objects.get_or_create(order=3, question="Who can approve bookings?", answer="Managers, admins, and superadmins can approve or reject.")


class Migration(migrations.Migration):
    dependencies = [
        ('api', '0007_payment_gateway_order_id_payment_gateway_payment_id_and_more'),
    ]

    operations = [
        migrations.RunPython(seed_initial, migrations.RunPython.noop),
    ]
