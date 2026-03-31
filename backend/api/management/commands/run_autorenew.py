from django.core.management.base import BaseCommand
from django.utils import timezone
from api.models import Company
from api.integrations import try_auto_renew_company_subscription


class Command(BaseCommand):
    help = "Idempotent auto-renew/subscription status refresher. Safe to run via cron."

    def handle(self, *args, **options):
        today = timezone.now().date()
        for company in Company.objects.all():
            result = try_auto_renew_company_subscription(company)
            self.stdout.write(f"{company.name}: {result}")
