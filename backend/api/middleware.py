from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin
from django.utils import timezone

class SubscriptionEnforcementMiddleware(MiddlewareMixin):
    """
    Blocks access for users whose company is inactive/suspended or whose subscription is expired/inactive.
    Superadmin users bypass these checks.
    """
    def process_view(self, request, view_func, view_args, view_kwargs):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return None  # login/anon paths untouched

        # Allow payment endpoints even if service is paused/expired
        path = request.path.lower()
        if path.startswith('/api/payments'):
            return None

        profile = getattr(user, 'profile', None)
        if not profile:
            return JsonResponse({'error': 'No profile found'}, status=403)

        # Superadmin bypass
        if getattr(profile, 'role', '') == 'superadmin':
            return None

        company = getattr(profile, 'company', None)
        if not company:
            return JsonResponse({'error': 'No company assigned'}, status=403)

        if company.status in ['inactive', 'suspended']:
            return JsonResponse({'error': f'Company {company.status}'}, status=403)

        subscription = getattr(company, 'subscription', None)
        if not subscription:
            return JsonResponse({'error': 'Subscription missing'}, status=403)

        today = timezone.now().date()
        # Company service window override
        if company.service_from and today < company.service_from:
            return JsonResponse({'error': 'Service not started'}, status=403)
        if company.service_to and today > company.service_to:
            return JsonResponse({'error': 'Service paused (service window ended)'}, status=403)
        if subscription.status != 'active':
            return JsonResponse({'error': 'Subscription not active'}, status=403)
        if subscription.start_date and subscription.start_date > today:
            return JsonResponse({'error': 'Subscription not started'}, status=403)
        if subscription.end_date and subscription.end_date < today:
            return JsonResponse({'error': 'Subscription expired'}, status=403)

        return None


class ApiJsonErrorMiddleware(MiddlewareMixin):
    """
    Prevent HTML debug/error pages from leaking through API responses.
    """
    def process_exception(self, request, exception):
        if request.path.startswith('/api/'):
            return JsonResponse({'success': False, 'error': 'Internal server error'}, status=500)
        return None

    def process_response(self, request, response):
        if request.path.startswith('/api/') and response.status_code >= 400:
            content_type = response.get('Content-Type', '')
            if 'text/html' in content_type:
                message = 'Request failed'
                if response.status_code == 404:
                    message = 'API endpoint not found'
                elif response.status_code == 403:
                    message = 'Access denied'
                elif response.status_code == 405:
                    message = 'Method not allowed'
                elif response.status_code >= 500:
                    message = 'Internal server error'
                return JsonResponse({'success': False, 'error': message}, status=response.status_code)
        return response
