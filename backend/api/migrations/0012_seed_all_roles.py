from django.db import migrations

def seed_roles(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    Company = apps.get_model('api', 'Company')
    UserProfile = apps.get_model('api', 'UserProfile')
    company = Company.objects.first()
    if not company:
        return

    seeds = [
        ('manager@corp.com', 'Manager', 'manager'),
        ('itmanager@corp.com', 'IT Manager', 'it_manager'),
        ('hradmin@corp.com', 'HR Admin', 'hr_admin'),
    ]
    for email, name, role in seeds:
        if User.objects.filter(email=email).exists():
            continue
        first, *rest = name.split()
        last = ' '.join(rest)
        user = User.objects.create_user(username=email, email=email, first_name=first, last_name=last, password='Pass@1234')
        UserProfile.objects.create(user=user, role=role, department='General', company=company)


def undo(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    for email in ['manager@corp.com', 'itmanager@corp.com', 'hradmin@corp.com']:
        User.objects.filter(email=email).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0011_rules_and_auditlog_company'),
    ]

    operations = [
        migrations.RunPython(seed_roles, undo),
    ]
