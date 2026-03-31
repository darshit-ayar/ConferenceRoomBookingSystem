"""
api/views.py — DRF ViewSets + custom action views
Includes: Auth, Rooms, Bookings, Notifications, AuditLogs, Analytics
"""
from datetime import datetime, timedelta, date
from django.contrib.auth.models import User
from django.utils import timezone
from django.db import models
from django.db.models import Count
from django.core.serializers.json import DjangoJSONEncoder
import logging
from django.http import HttpResponse
from django.urls import reverse
from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny, IsAdminUser
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.shortcuts import get_object_or_404
from rest_framework_simplejwt.tokens import RefreshToken
import re
import io
import zipfile
import xml.etree.ElementTree as ET
import secrets

from .models import (
    UserProfile, Room, Booking, Notification, AuditLog,
    Company, Subscription, EmailSetting, Payment, FAQ, ActiveDirectoryConfig, RuleSet
)
from .serializers import (
    UserSerializer, UserCreateSerializer, RoomSerializer,
    BookingSerializer, BookingCreateSerializer,
    NotificationSerializer, AuditLogSerializer,
    CompanySerializer, SubscriptionSerializer,
    EmailSettingSerializer, PaymentSerializer, FAQSerializer,
    ActiveDirectoryConfigSerializer, RuleSetSerializer
)
from .rules import validate_booking, get_rules
from .integrations import (
    create_razorpay_order_stub,
    capture_razorpay_payment_stub,
    verify_razorpay_signature_stub,
    send_smtp_email_safe,
    try_auto_renew_company_subscription,
)


# ─── Helpers ──────────────────────────────────────────────────────────────────
CHECK_IN_OPEN_MINUTES = 15


ROLE_CAPABILITIES = {
    'employee': set(),
    'manager': {'approve_bookings'},
    'it_manager': {'view_audit_logs'},
    'hr_admin': {'manage_users'},
    'admin': {'manage_users', 'manage_rooms', 'manage_rules', 'manage_company_settings', 'approve_bookings', 'view_audit_logs'},
    'superadmin': {'*'},
}


def role_of(user):
    return getattr(getattr(user, 'profile', None), 'role', '')


def has_capability(user, capability):
    capabilities = ROLE_CAPABILITIES.get(role_of(user), set())
    return '*' in capabilities or capability in capabilities


def is_admin(user):
    return role_of(user) in ['admin', 'superadmin']

def is_manager(user):
    return role_of(user) == 'manager'

def is_it_manager(user):
    return role_of(user) == 'it_manager'

def is_superadmin(user):
    return role_of(user) == 'superadmin'


def can_manage_admin_resources(user):
    return (
        can_manage_users(user)
        or can_manage_rooms(user)
        or can_manage_rules(user)
        or can_manage_company_settings(user)
    )


def can_manage_users(user):
    return has_capability(user, 'manage_users')


def can_manage_rooms(user):
    return has_capability(user, 'manage_rooms')


def can_manage_rules(user):
    return has_capability(user, 'manage_rules')


def can_manage_company_settings(user):
    return has_capability(user, 'manage_company_settings')


def can_approve_bookings(user):
    return has_capability(user, 'approve_bookings')


def can_view_audit_logs(user):
    return has_capability(user, 'view_audit_logs')


def can_manage_booking_operations(user):
    return is_superadmin(user) or role_of(user) == 'admin'


def manageable_roles_for(user):
    role = role_of(user)
    if role == 'superadmin':
        return {'employee', 'manager', 'it_manager', 'hr_admin', 'admin', 'superadmin'}
    if role == 'admin':
        return {'employee', 'manager', 'it_manager', 'hr_admin', 'admin'}
    if role == 'hr_admin':
        return {'employee', 'manager'}
    return set()

def require_company(user):
    profile = getattr(user, 'profile', None)
    if not profile or not profile.company:
        raise PermissionDenied("User has no assigned company")
    return profile.company


def parse_iso_date(value):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValidationError({'error': f'Invalid date "{value}". Use YYYY-MM-DD.'}) from exc


def get_analytics_date_range(request):
    start = parse_iso_date(request.query_params.get('start'))
    end = parse_iso_date(request.query_params.get('end'))
    if start and end and start > end:
        start, end = end, start
    return start, end


def filter_bookings_by_date_range(queryset, start, end):
    if start:
        queryset = queryset.filter(date__gte=start)
    if end:
        queryset = queryset.filter(date__lte=end)
    return queryset

def log_action(user, action, entity, entity_id, detail, metadata=None):
    company = getattr(getattr(user, 'profile', None), 'company', None) if user else None
    safe_metadata = metadata or {}
    try:
        import json
        safe_metadata = json.loads(json.dumps(safe_metadata, cls=DjangoJSONEncoder))
    except Exception:
        safe_metadata = {}
    AuditLog.objects.create(
        company=company,
        user=user,
        user_name=user.get_full_name() or user.username if user else 'System',
        action=action, entity=entity, entity_id=str(entity_id), detail=detail, metadata=safe_metadata
    )
    logger = logging.getLogger(__name__)
    logger.info(f"{action} by {user} on {entity}:{entity_id} — {detail}")

def add_notification(user, notif_type, title, body):
    Notification.objects.create(user=user, type=notif_type, title=title, body=body)


def booking_status_for_room(room):
    company = getattr(room, 'company', None)
    if company:
        rules = get_rules(company)
        if rules.approval_required and ((rules.approval_users or []) or (rules.approval_roles or [])):
            return 'pending'
    if company:
        if company.approval_mode == 'all':
            return 'pending'
        if company.approval_mode == 'capacity' and room.capacity >= company.approval_capacity_threshold:
            return 'pending'
    return 'pending' if room.requires_approval else 'upcoming'


def booking_approval_snapshot(room):
    company = getattr(room, 'company', None)
    if not company:
        return {"required_approval_roles": [], "required_approval_user_ids": []}
    rules = get_rules(company)
    if rules.approval_required and ((rules.approval_users or []) or (rules.approval_roles or [])):
        return {
            "required_approval_roles": rules.approval_roles or [],
            "required_approval_user_ids": rules.approval_users or [],
        }
    return {"required_approval_roles": [], "required_approval_user_ids": []}


def approver_allowed(user, company):
    role = getattr(getattr(user, 'profile', None), 'role', '')
    if company:
        rules = get_rules(company)
        if rules.approval_required:
            if rules.approval_users:
                return user.id in (rules.approval_users or [])
            if rules.approval_roles:
                return role in (rules.approval_roles or [])
    if company and company.approval_roles:
        return role in company.approval_roles
    return is_admin(user) or is_manager(user)


def approver_allowed_for_booking(user, booking):
    role = role_of(user)
    required_user_ids = booking.required_approval_user_ids or []
    required_roles = booking.required_approval_roles or []
    if required_user_ids:
        return user.id in required_user_ids
    if required_roles:
        return role in required_roles
    return approver_allowed(user, booking.company)


def approval_scope_for_user(user):
    profile = getattr(user, 'profile', None)
    company = getattr(profile, 'company', None) if profile else None
    if not company or is_superadmin(user):
        return {"approval_roles": [], "approval_users": []}
    rules = get_rules(company)
    return {
        "approval_roles": rules.approval_roles or [],
        "approval_users": rules.approval_users or [],
    }


def approval_access_allowed(user):
    scope = approval_scope_for_user(user)
    return (
        can_approve_bookings(user)
        or user.id in scope["approval_users"]
        or role_of(user) in scope["approval_roles"]
    )


def configured_approvers_for_company(company):
    rules = get_rules(company)
    qs = User.objects.filter(profile__company=company).select_related('profile').distinct()
    if rules.approval_users:
        return qs.filter(id__in=rules.approval_users)
    if rules.approval_roles:
        return qs.filter(profile__role__in=rules.approval_roles)
    return qs.none()


def _create_payment_for_company(company, duration_months):
    subscription = getattr(company, 'subscription', None)
    amount = subscription.total_amount if subscription else 0
    currency = 'INR' if company.country == 'IN' else getattr(subscription, 'currency', 'USD') if subscription else 'USD'
    payment = Payment.objects.create(
        company=company,
        amount=amount,
        currency=currency,
        status='pending',
        metadata={'months': duration_months}
    )
    order = create_razorpay_order_stub(payment, company)
    if order:
        payment.gateway_order_id = order.get('id', '')
        payment.metadata = order | {'months': duration_months}
        payment.save(update_fields=['gateway_order_id', 'metadata'])
    return payment


def swagger_ui(request):
    schema_url = request.build_absolute_uri(reverse('api-schema'))
    html = f"""
    <!doctype html>
    <html>
    <head>
      <title>Swagger UI</title>
      <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
    </head>
    <body>
      <div id="swagger-ui"></div>
      <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
      <script>
        window.onload = () => {{
          SwaggerUIBundle({{ url: '{schema_url}', dom_id: '#swagger-ui' }});
        }};
      </script>
    </body>
    </html>
    """
    return HttpResponse(html)


def redoc_ui(request):
    schema_url = request.build_absolute_uri(reverse('api-schema'))
    html = f"""
    <!doctype html>
    <html>
      <head>
        <title>ReDoc</title>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Montserrat:300,400,700|Roboto:300,400,700" />
        <style>body {{ margin:0; padding:0; }} </style>
      </head>
      <body>
        <redoc spec-url='{schema_url}'></redoc>
        <script src="https://cdn.jsdelivr.net/npm/redoc@next/bundles/redoc.standalone.js"></script>
      </body>
    </html>
    """
    return HttpResponse(html)


# ─── Auth ─────────────────────────────────────────────────────────────────────
@api_view(['POST'])
@permission_classes([AllowAny])
def login_view(request):
    """Login endpoint — returns JWT tokens + user info"""
    from django.contrib.auth import authenticate
    email    = request.data.get('email', '')
    password = request.data.get('password', '')
    duration_months = int(request.data.get('duration_months', 1))
    # Try authenticating by username (email stored as username)
    user = authenticate(request, username=email, password=password)
    if not user:
        # Try finding user by email field
        try:
            u = User.objects.get(email=email)
            user = authenticate(request, username=u.username, password=password)
        except User.DoesNotExist:
            pass
    if not user:
        return Response({'error': 'Invalid email or password'}, status=status.HTTP_401_UNAUTHORIZED)
    if not user.is_active:
        return Response({'error': 'Account disabled'}, status=status.HTTP_403_FORBIDDEN)
    profile = getattr(user, 'profile', None)
    company = getattr(profile, 'company', None) if profile else None
    if profile and profile.role != 'superadmin':
        if not company:
            return Response({'error': 'No company assigned'}, status=403)
        today = timezone.now().date()
        # Company status check
        if company.status in ['inactive', 'suspended']:
            if profile.role == 'admin':
                pay = Payment.objects.filter(company=company, status='pending').last()
                if not pay:
                    pay = _create_payment_for_company(company, duration_months)
                return Response({
                    'pay_required': True,
                    'message': f'Company {company.status}. Complete payment to resume.',
                    'payment': PaymentSerializer(pay).data
                }, status=402)
            return Response({'error': f'Company {company.status}'}, status=403)
        # Service window check
        if company.service_from and today < company.service_from:
            return Response({'error': 'Service not started'}, status=403)
        if company.service_to and today > company.service_to:
            if profile.role == 'admin':
                pay = Payment.objects.filter(company=company, status='pending').last()
                if not pay:
                    pay = _create_payment_for_company(company, duration_months)
                return Response({
                    'pay_required': True,
                    'message': 'Your service period has ended. Please contact your administrator or renew online to continue access.',
                    'payment': PaymentSerializer(pay).data,
                }, status=402)
            return Response({'error': 'Service expired'}, status=403)
        # Subscription check
        subscription = getattr(company, 'subscription', None)
        if not subscription or subscription.status != 'active':
            if profile.role == 'admin':
                pay = Payment.objects.filter(company=company, status='pending').last()
                if not pay:
                    pay = _create_payment_for_company(company, duration_months)
                return Response({
                    'pay_required': True,
                    'message': 'Your service period has ended. Please contact your administrator or renew online to continue access.',
                    'payment': PaymentSerializer(pay).data,
                }, status=402)
            return Response({'error': 'Subscription inactive'}, status=403)
        if subscription.start_date and subscription.start_date > today:
            return Response({'error': 'Subscription not started'}, status=403)
        if subscription.end_date and subscription.end_date < today:
            if profile.role == 'admin':
                pay = Payment.objects.filter(company=company, status='pending').last()
                if not pay:
                    pay = _create_payment_for_company(company, duration_months)
                return Response({
                    'pay_required': True,
                    'message': 'Your service period has ended. Please contact your administrator or renew online to continue access.',
                    'payment': PaymentSerializer(pay).data,
                }, status=402)
            return Response({'error': 'Subscription expired'}, status=403)
    refresh = RefreshToken.for_user(user)
    profile = getattr(user, 'profile', None)
    return Response({
        'access':  str(refresh.access_token),
        'refresh': str(refresh),
        'user': {
            'id':         user.id,
            'name':       user.get_full_name() or user.username,
            'email':      user.email,
            'role':       profile.role if profile else 'employee',
            'department': profile.department if profile else 'General',
            'avatar':     profile.avatar if profile else user.username[:2].upper(),
            **approval_scope_for_user(user),
        }
    })


@api_view(['POST'])
@permission_classes([AllowAny])
def refresh_token_view(request):
    from rest_framework_simplejwt.serializers import TokenRefreshSerializer
    s = TokenRefreshSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    return Response(s.validated_data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me_view(request):
    user    = request.user
    profile = getattr(user, 'profile', None)
    unread  = Notification.objects.filter(user=user, read=False).count()
    return Response({
        'id':         user.id,
        'name':       user.get_full_name() or user.username,
        'email':      user.email,
        'role':       profile.role if profile else 'employee',
        'department': profile.department if profile else 'General',
        'avatar':     profile.avatar if profile else user.username[:2].upper(),
        'unread_notifications': unread,
        **approval_scope_for_user(user),
    })


# ─── Rooms ────────────────────────────────────────────────────────────────────
class RoomViewSet(viewsets.ModelViewSet):
    queryset = Room.objects.all()
    serializer_class = RoomSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Room.objects.all().select_related('company')
        if not is_superadmin(self.request.user):
            user_company = require_company(self.request.user)
            qs = qs.filter(company=user_company)
        # Filters
        status_filter = self.request.query_params.get('status')
        building      = self.request.query_params.get('building')
        min_cap       = self.request.query_params.get('min_capacity')
        if status_filter: qs = qs.filter(status=status_filter)
        if building:      qs = qs.filter(building=building)
        if min_cap:       qs = qs.filter(capacity__gte=int(min_cap))
        return qs

    def perform_create(self, serializer):
        if not can_manage_rooms(self.request.user):
            raise PermissionDenied("Permission denied")
        company = require_company(self.request.user) if not is_superadmin(self.request.user) else None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            raise PermissionDenied("Company is required")
        room = serializer.save(company=company)
        log_action(self.request.user, 'ROOM_CREATED', 'Room', room.id, f"Created room: {room.name}")

    def perform_update(self, serializer):
        if not can_manage_rooms(self.request.user):
            raise PermissionDenied("Permission denied")
        company = require_company(self.request.user) if not is_superadmin(self.request.user) else serializer.instance.company
        room = serializer.save(company=company)
        log_action(self.request.user, 'ROOM_UPDATED', 'Room', room.id, f"Updated room: {room.name}")

    def perform_destroy(self, instance):
        if not can_manage_rooms(self.request.user):
            raise PermissionDenied("Permission denied")
        log_action(self.request.user, 'ROOM_DELETED', 'Room', instance.id, f"Deleted room: {instance.name}")
        instance.delete()

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsAuthenticated()]
        return [IsAuthenticated()]

    @action(detail=False, methods=['get'], url_path='availability')
    def availability(self, request):
        """
        GET /api/rooms/availability/?date=YYYY-MM-DD&start_time=HH:MM&end_time=HH:MM
        Returns all active rooms with an 'available' boolean.
        """
        room_date  = request.query_params.get('date')
        start      = request.query_params.get('start_time')
        end        = request.query_params.get('end_time')
        if not all([room_date, start, end]):
            return Response({'error': 'date, start_time, end_time required'}, status=400)
        from datetime import datetime as dt
        try:
            start_t = dt.strptime(start, '%H:%M').time()
            end_t   = dt.strptime(end, '%H:%M').time()
        except ValueError:
            return Response({'error': 'Invalid time format, use HH:MM'}, status=400)
        rooms = Room.objects.filter(status='active').select_related('company')
        company = None
        if not is_superadmin(request.user):
            company = require_company(request.user)
            rooms = rooms.filter(company=company)
        result = []
        for room in rooms:
            conflict = Booking.objects.filter(
                room=room, date=room_date,
                start_time__lt=end_t, end_time__gt=start_t,
            ).exclude(status__in=['cancelled'])
            if company:
                conflict = conflict.filter(company=company)
            conflict = conflict.exists()
            data = RoomSerializer(room, context={'request': request}).data
            data['available'] = not conflict
            result.append(data)
        return Response(result)


# ─── Bookings ─────────────────────────────────────────────────────────────────
class BookingViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Booking.objects.select_related('company', 'room', 'user')
        if not is_superadmin(user):
            company = require_company(user)
            qs = qs.filter(company=company)
        mine_only = self.request.query_params.get('mine') in {'1', 'true', 'yes'}
        if mine_only:
            qs = qs.filter(user=user)
        if not (can_manage_booking_operations(user) or approval_access_allowed(user)):
            qs = qs.filter(user=user)
        # Filters
        status_f = self.request.query_params.get('status')
        date_f   = self.request.query_params.get('date')
        if status_f: qs = qs.filter(status=status_f)
        if date_f:   qs = qs.filter(date=date_f)
        return qs.select_related('room', 'user', 'company')

    def get_serializer_class(self):
        if self.action == 'create':
            return BookingCreateSerializer
        return BookingSerializer

    def create(self, request, *args, **kwargs):
        s = BookingCreateSerializer(data=request.data, context={'request': request})
        if not s.is_valid():
            return Response(s.errors, status=status.HTTP_400_BAD_REQUEST)
        company = require_company(request.user)
        room = s.validated_data['room']
        if not is_superadmin(request.user) and room.company and room.company != company:
            return Response({'error': 'Room belongs to another company'}, status=403)
        try:
            validate_booking(company, s.validated_data, user=request.user)
        except Exception as exc:  # ValidationError raises DRF style
            return Response(getattr(exc, 'detail', {'error': str(exc)}), status=400)
        booking_status = booking_status_for_room(room)
        approval_snapshot = booking_approval_snapshot(room)
        booking = s.save(
            user=request.user,
            status=booking_status,
            company=company,
            required_approval_roles=approval_snapshot["required_approval_roles"],
            required_approval_user_ids=approval_snapshot["required_approval_user_ids"],
        )
        if booking_status == 'pending':
            for approver in configured_approvers_for_company(company).exclude(id=request.user.id):
                add_notification(
                    approver,
                    'info',
                    'Booking Approval Needed',
                    f"{booking.title} needs approval for {booking.date} {booking.start_time.strftime('%H:%M')}–{booking.end_time.strftime('%H:%M')}.",
                )
        # Notification
        add_notification(
            request.user,
            'confirmation' if booking_status == 'upcoming' else 'info',
            'Booking Confirmed' if booking_status == 'upcoming' else 'Booking Pending Approval',
            (
                f"{booking.title} in {booking.room.name} — "
                f"{booking.date} {booking.start_time.strftime('%H:%M')}–{booking.end_time.strftime('%H:%M')}"
                if booking_status == 'upcoming'
                else f"{booking.title} is waiting for approval before it can be confirmed."
            )
        )
        log_action(request.user, 'BOOKING_CREATED', 'Booking', booking.id, f"Created: {booking.title} in {booking.room.name}")
        return Response(BookingSerializer(booking).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='check-conflict')
    def check_conflict(self, request):
        room_id = request.query_params.get('room')
        room_date = request.query_params.get('date')
        start = request.query_params.get('start_time')
        end = request.query_params.get('end_time')
        if not all([room_id, room_date, start, end]):
            return Response({'available': False, 'error': 'room, date, start_time and end_time are required'}, status=400)

        try:
            room = get_object_or_404(Room.objects.select_related('company'), pk=room_id)
            serializer = BookingCreateSerializer(data={
                'room': room.id,
                'title': 'Availability Check',
                'agenda': '',
                'date': room_date,
                'start_time': start,
                'end_time': end,
                'participants': [],
            }, context={'request': request})
            serializer.is_valid(raise_exception=True)
            company = require_company(request.user)
            if not is_superadmin(request.user) and room.company and room.company != company:
                return Response({'available': False, 'error': 'Room belongs to another company'}, status=403)
            validate_booking(company, serializer.validated_data, user=request.user)
            return Response({
                'available': True,
                'message': 'No conflicts for selected time slot',
                'duration': serializer.validated_data.get('duration'),
            })
        except ValidationError as exc:
            detail = getattr(exc, 'detail', None)
            if isinstance(detail, dict):
                message = next(iter(detail.values()))
                if isinstance(message, list):
                    message = message[0]
            elif isinstance(detail, list):
                message = detail[0]
            else:
                message = detail or str(exc) or 'Conflict exists'
            message = str(message)
            conflict_markers = (
                'CONFLICT:',
                'already booked',
                'already have',
            )
            response_status = status.HTTP_409_CONFLICT if any(marker in message for marker in conflict_markers) else status.HTTP_400_BAD_REQUEST
            return Response({'available': False, 'error': message}, status=response_status)
        except Exception as exc:
            detail = getattr(exc, 'detail', None)
            if isinstance(detail, dict):
                message = next(iter(detail.values()))
                if isinstance(message, list):
                    message = message[0]
            elif isinstance(detail, list):
                message = detail[0]
            else:
                message = detail or str(exc) or 'Conflict exists'
            return Response({'available': False, 'error': str(message)}, status=400)

    def update(self, request, *args, **kwargs):
        booking = self.get_object()
        if booking.user != request.user and not can_manage_booking_operations(request.user):
            return Response({'error': 'Forbidden'}, status=403)
        s = BookingCreateSerializer(booking, data=request.data, partial=True, context={'request': request})
        if not s.is_valid():
            return Response(s.errors, status=400)
        try:
            merged_attrs = {
                'room': s.validated_data.get('room', booking.room),
                'date': s.validated_data.get('date', booking.date),
                'start_time': s.validated_data.get('start_time', booking.start_time),
                'end_time': s.validated_data.get('end_time', booking.end_time),
                'duration': s.validated_data.get('duration', booking.duration),
            }
            validate_booking(booking.company, merged_attrs, user=booking.user, booking_instance=booking)
        except Exception as exc:
            return Response(getattr(exc, 'detail', {'error': str(exc)}), status=400)
        updated = s.save()
        log_action(request.user, 'BOOKING_UPDATED', 'Booking', booking.id, f"Updated: {booking.title}")
        return Response(BookingSerializer(updated).data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        booking = self.get_object()
        if booking.user != request.user and not can_manage_booking_operations(request.user):
            return Response({'error': 'Forbidden'}, status=403)
        if booking.status in ['cancelled', 'completed']:
            return Response({'error': 'Cannot cancel this booking'}, status=400)
        # Cancellation notice policy (admin can bypass)
        if not can_manage_booking_operations(request.user):
            booking_dt = datetime.combine(booking.date, booking.start_time)
            from django.utils import timezone
            now = timezone.localtime()
            aware_booking_dt = timezone.make_aware(booking_dt, timezone.get_current_timezone())
            diff_min = (aware_booking_dt - now).total_seconds() / 60
            if diff_min < 30:
                return Response({'error': 'NOTICE_PERIOD: Cannot cancel less than 30 minutes before meeting'}, status=400)
        booking.status = 'cancelled'
        booking.save()
        add_notification(request.user, 'cancellation', 'Booking Cancelled', f"{booking.title} on {booking.date} has been cancelled")
        log_action(request.user, 'BOOKING_CANCELLED', 'Booking', booking.id, f"Cancelled: {booking.title}")
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'], url_path='check-in')
    def check_in(self, request, pk=None):
        booking = self.get_object()
        if booking.user != request.user and not can_manage_booking_operations(request.user):
            return Response({'error': 'Forbidden'}, status=403)
        if booking.status != 'upcoming':
            return Response({'error': f'Cannot check in — booking status is {booking.status}'}, status=400)
        now = timezone.localtime()
        current_tz = timezone.get_current_timezone()
        booking_start = timezone.make_aware(datetime.combine(booking.date, booking.start_time), current_tz)
        booking_end = timezone.make_aware(datetime.combine(booking.date, booking.end_time), current_tz)
        earliest_check_in = booking_start - timedelta(minutes=CHECK_IN_OPEN_MINUTES)

        if now < earliest_check_in:
            return Response(
                {'error': f'Check-in is available {CHECK_IN_OPEN_MINUTES} minutes before the meeting starts.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if now > booking_end:
            return Response(
                {'error': 'Cannot check in after the meeting has ended.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        booking.status = 'checked-in'
        booking.check_in_time = now.time()
        booking.save()
        log_action(request.user, 'BOOKING_CHECKIN', 'Booking', booking.id, f"Checked in: {booking.title}")
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        booking = get_object_or_404(Booking.objects.select_related('company', 'room', 'user'), pk=pk)
        if not approval_access_allowed(request.user) and not is_superadmin(request.user):
            return Response({'success': False, 'error': 'Permission denied'}, status=403)
        user_company = None if is_superadmin(request.user) else require_company(request.user)
        if user_company and booking.company and booking.company != user_company:
            return Response({'error': 'Forbidden'}, status=403)
        if booking.company and not is_superadmin(request.user) and not approver_allowed_for_booking(request.user, booking):
            return Response({'error': 'Your role cannot approve this booking'}, status=403)
        if booking.status not in ['pending', 'manager-approved']:
            return Response({'error': f'Cannot approve a booking with status {booking.status}'}, status=400)

        required_user_ids = list(dict.fromkeys(booking.required_approval_user_ids or []))
        if required_user_ids:
            approved_ids = list(dict.fromkeys(booking.approval_user_ids or []))
            if request.user.id in approved_ids:
                return Response({'error': 'You have already approved this booking'}, status=400)
            approved_ids.append(request.user.id)
            booking.approval_user_ids = approved_ids

            approved_required_count = len(set(approved_ids) & set(required_user_ids))
            required_count = len(set(required_user_ids))
            if approved_required_count >= required_count:
                booking.status = 'upcoming'
                booking.approval_note = f'Fully approved ({approved_required_count}/{required_count})'
                add_notification(booking.user, 'confirmation', 'Booking Approved', f"Your booking '{booking.title}' has been fully approved.")
            else:
                booking.status = 'pending'
                booking.approval_note = f'Approval progress {approved_required_count}/{required_count}'
                add_notification(
                    booking.user,
                    'info',
                    'Booking Approval In Progress',
                    f"Your booking '{booking.title}' has {approved_required_count} of {required_count} required approvals.",
                )
            booking.approved_by = request.user
        else:
            required_roles = list(dict.fromkeys(booking.required_approval_roles or []))
            # Legacy fallback when approvals are role-based only or room-based only.
            if required_roles:
                if role_of(request.user) in required_roles:
                    booking.status = 'upcoming'
                    booking.approval_note = f'Approved by {role_of(request.user)}'
                    add_notification(booking.user, 'confirmation', 'Booking Approved', f"Your booking '{booking.title}' has been approved.")
                else:
                    return Response({'error': 'Your role cannot approve this booking'}, status=403)
            elif is_manager(request.user) and not can_manage_booking_operations(request.user):
                if booking.status == 'pending':
                    booking.status = 'manager-approved'
            else:
                booking.status = 'upcoming'
            booking.approved_by = request.user
            note = "approved by manager" if booking.status == 'manager-approved' else 'approved'
            add_notification(booking.user, 'confirmation', 'Booking Approved', f"Your booking '{booking.title}' has been {note}.")

        booking.save()
        log_action(request.user, 'BOOKING_APPROVED', 'Booking', booking.id, f"Approved: {booking.title}")
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        booking = get_object_or_404(Booking.objects.select_related('company', 'room', 'user'), pk=pk)
        if not approval_access_allowed(request.user) and not is_superadmin(request.user):
            return Response({'success': False, 'error': 'Permission denied'}, status=403)
        user_company = None if is_superadmin(request.user) else require_company(request.user)
        if user_company and booking.company and booking.company != user_company:
            return Response({'error': 'Forbidden'}, status=403)
        booking.status = 'cancelled'
        booking.approved_by = request.user
        booking.save()
        add_notification(booking.user, 'cancellation', 'Booking Rejected', f"Your booking '{booking.title}' was rejected by admin.")
        log_action(request.user, 'BOOKING_REJECTED', 'Booking', booking.id, f"Rejected: {booking.title}")
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'], url_path='check-out')
    def check_out(self, request, pk=None):
        booking = self.get_object()
        if booking.status != 'checked-in':
            return Response({'error': 'Not checked in'}, status=400)
        from django.utils import timezone
        now = timezone.localtime().time()
        booking.status = 'completed'
        booking.check_out_time = now
        booking.save()
        log_action(request.user, 'BOOKING_CHECKOUT', 'Booking', booking.id, f"Checked out: {booking.title}")
        return Response(BookingSerializer(booking).data)

    @action(detail=True, methods=['post'], url_path='admin-cancel')
    def admin_cancel(self, request, pk=None):
        if not can_manage_booking_operations(request.user):
            return Response({'error': 'Admin only'}, status=403)
        booking = get_object_or_404(Booking.objects.select_related('company', 'room', 'user'), pk=pk)
        booking.status = 'cancelled'
        booking.save()
        add_notification(booking.user, 'cancellation', 'Booking Cancelled by Admin', f"{booking.title} was overridden by admin")
        log_action(request.user, 'ADMIN_OVERRIDE_CANCEL', 'Booking', booking.id, f"Admin cancelled: {booking.title}")
        return Response(BookingSerializer(booking).data)


# ─── Notifications ────────────────────────────────────────────────────────────
class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class   = NotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.select_related('user').filter(user=self.request.user).order_by('-created_at')

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        Notification.objects.filter(user=request.user, read=False).update(read=True)
        return Response({'status': 'ok'})

    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        notif.read = True
        notif.save()
        return Response(NotificationSerializer(notif).data)

    @action(detail=False, methods=['get'], url_path='unread-count')
    def unread_count(self, request):
        count = Notification.objects.filter(user=request.user, read=False).count()
        return Response({'count': count})

    @action(detail=False, methods=['post'], url_path='clear-all')
    def clear_all(self, request):
        deleted_count, _ = Notification.objects.filter(user=request.user).delete()
        return Response({'status': 'ok', 'cleared': deleted_count})


# ─── Audit Logs (Admin) ───────────────────────────────────────────────────────
class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset           = AuditLog.objects.select_related('user').all().order_by('-timestamp')
    serializer_class   = AuditLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if not (can_view_audit_logs(user) or is_superadmin(user)):
            raise PermissionDenied("Permission denied")
        qs = AuditLog.objects.select_related('user', 'company')
        if not is_superadmin(user):
            company = require_company(user)
            qs = qs.filter(company=company)
        action_f = self.request.query_params.get('action')
        entity_f = self.request.query_params.get('entity')
        from_dt  = self.request.query_params.get('from')
        to_dt    = self.request.query_params.get('to')
        if action_f: qs = qs.filter(action=action_f)
        if entity_f: qs = qs.filter(entity=entity_f)
        if from_dt:  qs = qs.filter(timestamp__date__gte=from_dt)
        if to_dt:    qs = qs.filter(timestamp__date__lte=to_dt)
        return qs


# ─── Users (Admin) ────────────────────────────────────────────────────────────
class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().select_related('profile')
    permission_classes = [IsAuthenticated]

    def visible_users_queryset(self, user):
        qs = User.objects.select_related('profile')
        if is_superadmin(user):
            company_id = self.request.query_params.get('company')
            if company_id:
                return qs.filter(profile__company_id=company_id).exclude(profile__role='superadmin')
            return qs
        company = require_company(user)
        return qs.filter(profile__company=company).exclude(profile__role='superadmin')

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return UserCreateSerializer
        return UserSerializer

    def get_queryset(self):
        if not (can_manage_users(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        return self.visible_users_queryset(self.request.user)

    def get_permissions(self):
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        if not can_manage_users(self.request.user) and not is_superadmin(self.request.user):
            raise PermissionDenied("Permission denied")
        requested_role = (self.request.data.get('role', 'employee') or 'employee').strip().lower()
        if requested_role not in manageable_roles_for(self.request.user):
            raise PermissionDenied("You cannot assign that role")
        company = None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            company = require_company(self.request.user)
        user = serializer.save()
        if hasattr(user, 'profile'):
            user.profile.company = company
            user.profile.save()
        log_action(self.request.user, 'USER_CREATED', 'User', user.id, f"Created user: {user.get_full_name()}")

    def perform_update(self, serializer):
        if not can_manage_users(self.request.user) and not is_superadmin(self.request.user):
            raise PermissionDenied("Permission denied")
        requested_role = self.request.data.get('role')
        if requested_role:
            requested_role = str(requested_role).strip().lower()
            if requested_role not in manageable_roles_for(self.request.user):
                raise PermissionDenied("You cannot assign that role")
        user = serializer.save()
        log_action(self.request.user, 'USER_UPDATED', 'User', user.id, f"Updated user: {user.get_full_name()}")

    def perform_destroy(self, instance):
        if not can_manage_users(self.request.user) and not is_superadmin(self.request.user):
            raise PermissionDenied("Permission denied")
        log_action(self.request.user, 'USER_DELETED', 'User', instance.id, f"Deleted user: {instance.get_full_name()}")
        instance.delete()

    @action(detail=False, methods=['get'], url_path='by-role')
    def by_role(self, request):
        if not (can_manage_users(request.user) or can_manage_rules(request.user) or is_superadmin(request.user)):
            raise PermissionDenied("Permission denied")
        role = (request.query_params.get('role') or '').strip().lower().replace(' ', '_')
        if not role:
            return Response({'error': 'role is required'}, status=400)
        if is_superadmin(request.user) and not request.query_params.get('company'):
            return Response({'error': 'company is required for superadmin lookup'}, status=400)
        qs = self.visible_users_queryset(request.user).filter(profile__role=role).order_by('first_name', 'last_name', 'email')
        return Response(UserSerializer(qs, many=True).data)

    @action(detail=False, methods=['post'], url_path='bulk-upload')
    def bulk_upload(self, request):
        if not can_manage_users(request.user):
            raise PermissionDenied("Permission denied")
        upload = request.FILES.get('file')
        if not upload:
            return Response({'error': 'file is required'}, status=400)
        company = require_company(request.user)
        created = 0
        skipped_duplicates = 0
        invalid_rows = 0
        errors = []
        credentials = []
        file_bytes = upload.read()
        logger = logging.getLogger(__name__)
        known_headers = {
            'email', 'email id', 'email_id', 'e-mail', 'mail',
            'name', 'full name', 'full_name', 'employee name', 'employee_name',
            'designation', 'department', 'role', 'password',
            'first name', 'first_name', 'last name', 'last_name',
        }

        def clean_cell(value):
            if value is None:
                return ''
            text = str(value).strip()
            return '' if text.lower() == 'nan' else text

        def normalize_row(row):
            return {
                str(key).strip().lower().replace('\ufeff', ''): clean_cell(value)
                for key, value in row.items()
            }

        def pick_value(row, *keys):
            for key in keys:
                value = row.get(key)
                if value:
                    return value
            return ''

        def extract_custom_fields(raw_row):
            custom_fields = {}
            for key, value in raw_row.items():
                cleaned_key = str(key).strip().replace('\ufeff', '')
                normalized_key = cleaned_key.lower()
                cleaned_value = clean_cell(value)
                if not cleaned_key or not cleaned_value:
                    continue
                if normalized_key in known_headers:
                    continue
                custom_fields[cleaned_key] = cleaned_value
            return custom_fields

        def make_user_row(row_number, raw_row, role="employee"):
            nonlocal created, skipped_duplicates, invalid_rows
            row = normalize_row(raw_row)
            custom_fields = extract_custom_fields(raw_row)
            logger.info("bulk_upload row=%s parsed=%s", row_number, row)

            email = pick_value(row, 'email', 'email id', 'email_id', 'e-mail', 'mail').lower()
            name = pick_value(row, 'name', 'full name', 'full_name', 'employee name', 'employee_name')
            department = pick_value(row, 'designation', 'department') or 'General'

            if not email:
                invalid_rows += 1
                errors.append({
                    'row': row_number,
                    'reason': 'missing_email',
                    'message': 'Email column is missing or empty',
                    'data': row,
                })
                logger.warning("bulk_upload row=%s skipped reason=missing_email", row_number)
                return

            if User.objects.filter(email__iexact=email).exists():
                skipped_duplicates += 1
                errors.append({
                    'row': row_number,
                    'reason': 'duplicate_email',
                    'message': f'User with email {email} already exists',
                    'data': row,
                })
                logger.info("bulk_upload row=%s skipped reason=duplicate_email email=%s", row_number, email)
                return

            if not name:
                name = email.split('@')[0]
            parts = name.split()
            first = parts[0] if parts else ''
            last = ' '.join(parts[1:]) if len(parts) > 1 else ''
            password = secrets.token_urlsafe(10)
            user = User.objects.create_user(username=email, email=email, first_name=first, last_name=last, password=password)
            UserProfile.objects.create(
                user=user,
                role=role,
                department=department,
                company=company,
                custom_fields=custom_fields,
            )
            created += 1
            credentials.append({'email': email, 'password': password})
            logger.info("bulk_upload row=%s created email=%s", row_number, email)
            log_action(request.user, 'USER_CREATED', 'User', user.id, f"Bulk import user {email}")

        filename = upload.name.lower()
        try:
            if filename.endswith('.csv'):
                import csv
                reader = csv.DictReader(io.TextIOWrapper(io.BytesIO(file_bytes), encoding='utf-8-sig', newline=''))
                for row_number, row in enumerate(reader, start=2):
                    make_user_row(row_number, row, 'employee')
            elif filename.endswith(('.xls', '.xlsx')):
                try:
                    import pandas as pd  # optional dependency
                    df = pd.read_excel(io.BytesIO(file_bytes))
                    for row_number, (_, row) in enumerate(df.iterrows(), start=2):
                        make_user_row(row_number, row.to_dict(), 'employee')
                except Exception:
                    try:
                        with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
                            sheet = zf.read('xl/worksheets/sheet1.xml')
                            root = ET.fromstring(sheet)
                            ns = {'a': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
                            rows_xml = root.findall('.//a:sheetData/a:row', ns)
                            headers = []
                            for idx, row_xml in enumerate(rows_xml):
                                cells = [c.find('a:v', ns).text if c.find('a:v', ns) is not None else '' for c in row_xml.findall('a:c', ns)]
                                if idx == 0:
                                    headers = cells
                                    continue
                                data = dict(zip(headers, cells))
                                make_user_row(idx + 1, data, 'employee')
                    except Exception as exc2:
                        return Response({'error': f'Excel import failed: {exc2}'}, status=400)
            elif filename.endswith('.pdf'):
                try:
                    from pypdf import PdfReader
                    reader = PdfReader(upload)
                    text = "\n".join(page.extract_text() or "" for page in reader.pages)
                    for row_number, line in enumerate(text.splitlines(), start=1):
                        emails = re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", line)
                        if emails:
                            email = emails[0]
                            name = line.replace(email, '').strip()
                            make_user_row(row_number, {'name': name or email.split('@')[0], 'email': email, 'designation': 'General'}, 'employee')
                except ImportError:
                    return Response({'error': 'Install pypdf for PDF import'}, status=500)
            else:
                return Response({'error': 'Unsupported file type'}, status=400)
        except Exception as exc:
            logger.exception("bulk_upload failed")
            errors.append({'reason': 'upload_failed', 'message': str(exc)})

        return Response({
            'created': created,
            'skipped_duplicates': skipped_duplicates,
            'invalid_rows': invalid_rows,
            'errors': errors,
            'credentials': credentials,
        })


# ─── Analytics ────────────────────────────────────────────────────────────────
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def analytics_summary(request):
    start_date, end_date = get_analytics_date_range(request)
    today  = date.today()
    qs_rooms = Room.objects.select_related('company')
    qs_bookings = Booking.objects.select_related('company', 'room')
    if not is_superadmin(request.user):
        company = require_company(request.user)
        qs_rooms = qs_rooms.filter(company=company)
        qs_bookings = qs_bookings.filter(company=company)
    active = qs_rooms.filter(status='active')
    all_b  = filter_bookings_by_date_range(qs_bookings, start_date, end_date)
    today_b = all_b.filter(date=today).exclude(status='cancelled')
    used_rooms = all_b.exclude(status='cancelled').values('room').distinct().count()
    now = timezone.localtime()
    current_time = now.time()
    current_bookings = qs_bookings.filter(
        date=now.date(),
        start_time__lte=current_time,
        end_time__gte=current_time,
    ).exclude(status__in=['cancelled', 'completed', 'no-show'])

    return Response({
        'total_rooms':      qs_rooms.count(),
        'active_rooms':     active.count(),
        'today_bookings':   today_b.count(),
        'available_now':    max(0, active.count() - current_bookings.values('room').distinct().count()),
        'total_bookings':   all_b.count(),
        'no_shows':         all_b.filter(status='no-show').count(),
        'utilization_rate': round((used_rooms / active.count() * 100) if active.count() else 0),
        'range_start':      start_date.isoformat() if start_date else None,
        'range_end':        end_date.isoformat() if end_date else None,
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def analytics_utilization(request):
    start_date, end_date = get_analytics_date_range(request)
    rooms = Room.objects.select_related('company')
    bookings = Booking.objects.select_related('company', 'room')
    if not is_superadmin(request.user):
        company = require_company(request.user)
        rooms = rooms.filter(company=company)
        bookings = bookings.filter(company=company)
    result = []
    for room in rooms:
        bkgs = filter_bookings_by_date_range(bookings.filter(room=room), start_date, end_date).exclude(status='cancelled')
        total_hours = sum(b.duration for b in bkgs)
        result.append({
            'room_id':     room.id,
            'room_name':   room.name,
            'bookings':    bkgs.count(),
            'total_hours': total_hours,
            'utilization_rate': round(min(100, total_hours * 5)),
        })
    return Response(sorted(result, key=lambda x: x['bookings'], reverse=True))


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def analytics_peak_hours(request):
    from collections import defaultdict
    start_date, end_date = get_analytics_date_range(request)
    qs = Booking.objects.select_related('company').exclude(status='cancelled')
    if not is_superadmin(request.user):
        company = require_company(request.user)
        qs = qs.filter(company=company)
    qs = filter_bookings_by_date_range(qs, start_date, end_date)
    hours = defaultdict(int)
    for b in qs:
        start = b.start_time.hour
        end   = b.end_time.hour + (1 if b.end_time.minute > 0 else 0)
        for h in range(start, min(end, 24)):
            hours[h] += 1
    return Response([hours.get(h, 0) for h in range(24)])


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def analytics_trend(request):
    start_date, end_date = get_analytics_date_range(request)
    qs = Booking.objects.select_related('company')
    if not is_superadmin(request.user):
        company = require_company(request.user)
        qs = qs.filter(company=company)
    qs = filter_bookings_by_date_range(qs, start_date, end_date)
    result = []
    if start_date and end_date:
        day_count = min((end_date - start_date).days, 30)
        for i in range(day_count, -1, -1):
            d = end_date - timedelta(days=i)
            count = qs.filter(date=d).count()
            result.append({
                'date':  d.isoformat(),
                'label': d.strftime('%d %b'),
                'count': count,
            })
        return Response(result)
    for i in range(6, -1, -1):
        d = date.today() - timedelta(days=i)
        count = qs.filter(date=d).count()
        result.append({
            'date':  d.isoformat(),
            'label': d.strftime('%a'),
            'count': count,
        })
    return Response(result)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def analytics_status_breakdown(request):
    start_date, end_date = get_analytics_date_range(request)
    all_b = Booking.objects.select_related('company')
    if not is_superadmin(request.user):
        company = require_company(request.user)
        all_b = all_b.filter(company=company)
    all_b = filter_bookings_by_date_range(all_b, start_date, end_date)
    return Response({
        'upcoming':   all_b.filter(status='upcoming').count(),
        'managerApproved': all_b.filter(status='manager-approved').count(),
        'completed':  all_b.filter(status='completed').count(),
        'cancelled':  all_b.filter(status='cancelled').count(),
        'noShow':     all_b.filter(status='no-show').count(),
        'checkedIn':  all_b.filter(status='checked-in').count(),
    })


@api_view(['GET', 'PUT'])
@permission_classes([IsAuthenticated])
def approval_settings(request):
    if not can_manage_rules(request.user):
        raise PermissionDenied("Permission denied")
    company = require_company(request.user)
    if request.method == 'GET':
        return Response({
            'approval_mode': company.approval_mode,
            'approval_capacity_threshold': company.approval_capacity_threshold,
            'approval_roles': company.approval_roles or [],
        })
    # PUT
    mode = request.data.get('approval_mode', company.approval_mode)
    threshold = request.data.get('approval_capacity_threshold', company.approval_capacity_threshold)
    roles = request.data.get('approval_roles', company.approval_roles or [])
    company.approval_mode = mode
    company.approval_capacity_threshold = int(threshold or 0)
    company.approval_roles = roles
    company.save(update_fields=['approval_mode', 'approval_capacity_threshold', 'approval_roles'])
    return Response({
        'approval_mode': company.approval_mode,
        'approval_capacity_threshold': company.approval_capacity_threshold,
        'approval_roles': company.approval_roles or [],
    })


# ─── Rules (Admin) ───────────────────────────────────────────────────────────
class RuleSetViewSet(viewsets.ModelViewSet):
    serializer_class = RuleSetSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if is_superadmin(self.request.user):
            return RuleSet.objects.select_related('company')
        company = require_company(self.request.user)
        return RuleSet.objects.filter(company=company)

    def get_permissions(self):
        if not (can_manage_rules(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        return [IsAuthenticated()]

    def create(self, request, *args, **kwargs):
        try:
            serializer = self.get_serializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            company = require_company(request.user)
            rules = serializer.save(company=company)
            log_action(request.user, 'RULES_UPDATED', 'RuleSet', rules.id, 'Created rule set')
            return Response({
                'success': True,
                'message': 'Rules updated successfully',
                'data': RuleSetSerializer(rules).data,
            }, status=status.HTTP_201_CREATED)
        except Exception as exc:
            logger = logging.getLogger(__name__)
            logger.exception("rules_create_failed")
            message = getattr(exc, 'detail', None) or str(exc) or 'Unable to save rules'
            return Response({'success': False, 'error': message if isinstance(message, str) else 'Unable to save rules'}, status=400)

    def update(self, request, *args, **kwargs):
        try:
            partial = kwargs.pop('partial', False)
            instance = self.get_object()
            serializer = self.get_serializer(instance, data=request.data, partial=partial)
            serializer.is_valid(raise_exception=True)
            rules = serializer.save()
            log_action(request.user, 'RULES_UPDATED', 'RuleSet', rules.id, 'Updated rule set', metadata=serializer.validated_data)
            return Response({
                'success': True,
                'message': 'Rules updated successfully',
                'data': RuleSetSerializer(rules).data,
            })
        except Exception as exc:
            logger = logging.getLogger(__name__)
            logger.exception("rules_update_failed")
            message = getattr(exc, 'detail', None) or str(exc) or 'Unable to save rules'
            return Response({'success': False, 'error': message if isinstance(message, str) else 'Unable to save rules'}, status=400)


# ─── Company / Subscription (Superadmin only) ─────────────────────────────────
class CompanyViewSet(viewsets.ModelViewSet):
    queryset = Company.objects.all()
    serializer_class = CompanySerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if not is_superadmin(self.request.user):
            raise PermissionDenied("Superadmin only")
        return [IsAdminUser()]

    def perform_create(self, serializer):
        serializer.save()

    def perform_update(self, serializer):
        serializer.save()


class SubscriptionViewSet(viewsets.ModelViewSet):
    queryset = Subscription.objects.select_related('company')
    serializer_class = SubscriptionSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if not is_superadmin(self.request.user):
            raise PermissionDenied("Superadmin only")
        return [IsAdminUser()]

    def perform_create(self, serializer):
        serializer.save()

    def perform_update(self, serializer):
        serializer.save()


# ─── Email Settings (Admin/Superadmin) ───────────────────────────────────────
class EmailSettingViewSet(viewsets.ModelViewSet):
    serializer_class = EmailSettingSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = EmailSetting.objects.select_related('company')
        if is_superadmin(self.request.user):
            return qs
        company = require_company(self.request.user)
        return qs.filter(company=company)

    def get_permissions(self):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        company = None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            company = require_company(self.request.user)
        serializer.save(company=company)

    def perform_update(self, serializer):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        company = None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            company = require_company(self.request.user)
        serializer.save(company=company)


# ─── Payments (Admin/Superadmin) ─────────────────────────────────────────────
class PaymentViewSet(viewsets.ModelViewSet):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Payment.objects.select_related('company')
        if is_superadmin(self.request.user):
            return qs
        company = require_company(self.request.user)
        return qs.filter(company=company)

    def get_permissions(self):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        company = None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            company = require_company(self.request.user)
        subscription = getattr(company, 'subscription', None)
        amount = subscription.total_amount if subscription else 0
        if company.country == 'IN':
            currency = 'INR'
        else:
            currency = getattr(subscription, 'currency', 'USD') if subscription else 'USD'
        months = int(self.request.data.get('duration_months', 1))
        payment = serializer.save(company=company, amount=amount, currency=currency, status='pending', metadata={'months': months})
        order = create_razorpay_order_stub(payment, company)
        if order:
            payment.gateway_order_id = order.get('id', '')
            payment.metadata = order | {'months': months}
            payment.save(update_fields=['gateway_order_id', 'metadata'])

    def perform_update(self, serializer):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        company = None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            company = require_company(self.request.user)
        serializer.save(company=company)

    @action(detail=True, methods=['post'], url_path='capture')
    def capture(self, request, pk=None):
        payment = self.get_object()
        if payment.status != 'pending':
            return Response({'error': 'Already processed'}, status=400)
        result = capture_razorpay_payment_stub(payment)
        if not result.get('success'):
            payment.status = 'failed'
            payment.save(update_fields=['status'])
            return Response({'error': result.get('error', 'Capture failed')}, status=400)
        payment.status = 'paid'
        payment.gateway_payment_id = result.get('payment_id', '')
        payment.save(update_fields=['status', 'gateway_payment_id'])
        # Activate subscription if present
        sub = getattr(payment.company, 'subscription', None)
        if sub and sub.status != 'active':
            sub.status = 'active'
            sub.save(update_fields=['status'])
        # Extend service window
        months = int(payment.metadata.get('months', 1)) if isinstance(payment.metadata, dict) else 1
        today = timezone.now().date()
        company = payment.company
        company.service_from = today
        to_date = today + timedelta(days=months * 30)
        company.service_to = to_date
        company.status = 'active'
        company.save(update_fields=['service_from', 'service_to', 'status'])
        return Response(PaymentSerializer(payment).data)

    @action(detail=False, methods=['post'], permission_classes=[AllowAny], url_path='razorpay-webhook')
    def razorpay_webhook(self, request):
        payload = request.body
        signature = request.headers.get('X-Razorpay-Signature', '')
        data = request.data
        payment_id = data.get('payload', {}).get('payment', {}).get('entity', {}).get('id')
        order_id = data.get('payload', {}).get('payment', {}).get('entity', {}).get('order_id')
        if not verify_razorpay_signature_stub(payload, signature):
            return Response({'error': 'Invalid signature'}, status=400)
        payment = Payment.objects.filter(gateway_order_id=order_id).first()
        if not payment:
            return Response({'error': 'Payment not found'}, status=404)
        status_event = data.get('event', '')
        if status_event == 'payment.captured':
            payment.status = 'paid'
            payment.gateway_payment_id = payment_id
        elif status_event in ['payment.failed', 'payment.error']:
            payment.status = 'failed'
        payment.gateway_signature = signature
        payment.metadata = data
        payment.save()
        if payment.status == 'paid':
            months = int(data.get('payload', {}).get('payment', {}).get('entity', {}).get('notes', {}).get('months', payment.metadata.get('months', 1)) if isinstance(payment.metadata, dict) else 1)
            today = timezone.now().date()
            company = payment.company
            company.service_from = today
            company.service_to = today + timedelta(days=months * 30)
            company.status = 'active'
            company.save(update_fields=['service_from', 'service_to', 'status'])
        return Response({'ok': True})


# ─── FAQ (Read-only) ────────────────────────────────────────────────────────
class FAQViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = FAQ.objects.all().order_by('order', 'created_at')
    serializer_class = FAQSerializer
    permission_classes = [AllowAny]


# ─── Active Directory Config (Superadmin/Admin) ──────────────────────────────
class ActiveDirectoryConfigViewSet(viewsets.ModelViewSet):
    serializer_class = ActiveDirectoryConfigSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = ActiveDirectoryConfig.objects.select_related('company')
        if is_superadmin(self.request.user):
            return qs
        company = require_company(self.request.user)
        return qs.filter(company=company)

    def perform_create(self, serializer):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        company = None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            company = require_company(self.request.user)
        serializer.save(company=company)

    def perform_update(self, serializer):
        if not (can_manage_company_settings(self.request.user) or is_superadmin(self.request.user)):
            raise PermissionDenied("Permission denied")
        company = None
        if is_superadmin(self.request.user):
            company_id = self.request.data.get('company')
            if company_id:
                company = Company.objects.filter(id=company_id).first()
        if not company:
            company = require_company(self.request.user)
        serializer.save(company=company)
