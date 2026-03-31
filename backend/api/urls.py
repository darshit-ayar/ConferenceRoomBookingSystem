"""api/urls.py — DRF router for all API endpoints"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework.schemas import get_schema_view
from . import views

router = DefaultRouter()
router.register(r'rooms',         views.RoomViewSet,         basename='room')
router.register(r'bookings',      views.BookingViewSet,      basename='booking')
router.register(r'notifications', views.NotificationViewSet, basename='notification')
router.register(r'audit-logs',    views.AuditLogViewSet,     basename='auditlog')
router.register(r'users',         views.UserViewSet,         basename='user')
router.register(r'companies',     views.CompanyViewSet,      basename='company')
router.register(r'subscriptions', views.SubscriptionViewSet, basename='subscription')
router.register(r'email-settings', views.EmailSettingViewSet, basename='emailsetting')
router.register(r'payments',      views.PaymentViewSet,      basename='payment')
router.register(r'faq',           views.FAQViewSet,          basename='faq')
router.register(r'ad-config',     views.ActiveDirectoryConfigViewSet, basename='adconfig')
router.register(r'rules',         views.RuleSetViewSet,      basename='ruleset')

urlpatterns = [
    # Auth
    path('auth/login/',   views.login_view,         name='login'),
    path('auth/refresh/', views.refresh_token_view, name='token_refresh'),
    path('auth/me/',      views.me_view,            name='me'),
    # Analytics
    path('analytics/summary/',          views.analytics_summary,          name='analytics-summary'),
    path('analytics/utilization/',      views.analytics_utilization,      name='analytics-utilization'),
    path('analytics/peak-hours/',       views.analytics_peak_hours,       name='analytics-peak-hours'),
    path('analytics/trend/',            views.analytics_trend,            name='analytics-trend'),
    path('analytics/status-breakdown/', views.analytics_status_breakdown, name='analytics-status'),
    path('approval-settings/',          views.approval_settings,          name='approval-settings'),
    # Docs
    path('schema/', get_schema_view(title="RoomBook API", version="1.0"), name='api-schema'),
    path('schema/swagger-ui/', views.swagger_ui, name='swagger-ui'),
    path('schema/redoc/', views.redoc_ui, name='redoc'),
    # Router
    path('', include(router.urls)),
]
