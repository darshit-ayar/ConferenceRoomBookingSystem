"""
api/serializers.py — DRF serializers for all models
"""
from rest_framework import serializers
from django.contrib.auth.models import User
from .models import UserProfile, Room, Booking, Notification, AuditLog, Company, Subscription, EmailSetting, Payment, FAQ, ActiveDirectoryConfig, RuleSet


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = ['id', 'name', 'server_connection_id', 'country', 'status', 'service_from', 'service_to',
                  'approval_mode', 'approval_capacity_threshold', 'approval_roles',
                  'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class SubscriptionSerializer(serializers.ModelSerializer):
    company = serializers.PrimaryKeyRelatedField(queryset=Company.objects.all())

    class Meta:
        model = Subscription
        fields = [
            'id', 'company', 'plan_name', 'per_user_rate', 'tax_rate', 'currency',
            'user_limit', 'start_date', 'end_date', 'status', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


# ─── User / Auth ──────────────────────────────────────────────────────────────
class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = ['role', 'department', 'avatar', 'company', 'custom_fields']
        read_only_fields = ['avatar', 'company']


class UserSerializer(serializers.ModelSerializer):
    profile = UserProfileSerializer(read_only=True)
    name = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    department = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'name',
            'role', 'department', 'avatar', 'profile', 'is_active',
        ]

    def get_name(self, obj):
        return obj.get_full_name() or obj.username

    def get_role(self, obj):
        return getattr(getattr(obj, 'profile', None), 'role', 'employee')

    def get_department(self, obj):
        return getattr(getattr(obj, 'profile', None), 'department', 'General')

    def get_avatar(self, obj):
        profile = getattr(obj, 'profile', None)
        if profile and profile.avatar:
            return profile.avatar
        parts = (obj.get_full_name() or obj.username).split()
        return ''.join(p[0].upper() for p in parts[:2])[:4]


class UserCreateSerializer(serializers.ModelSerializer):
    role       = serializers.ChoiceField(choices=['employee', 'manager', 'it_manager', 'hr_admin', 'admin', 'superadmin'], default='employee')
    department = serializers.CharField(default='General')
    password   = serializers.CharField(write_only=True)
    is_active  = serializers.BooleanField(default=True)
    custom_fields = serializers.DictField(required=False, default=dict)

    class Meta:
        model = User
        fields = ['id', 'email', 'first_name', 'last_name', 'password', 'role', 'department', 'is_active', 'custom_fields']

    def validate_email(self, value):
        normalized_email = (value or '').strip().lower()
        existing = User.objects.filter(email__iexact=normalized_email)
        if self.instance:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists() or User.objects.filter(username__iexact=normalized_email).exclude(pk=getattr(self.instance, 'pk', None)).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized_email

    def create(self, validated_data):
        role       = validated_data.pop('role', 'employee')
        department = validated_data.pop('department', 'General')
        custom_fields = validated_data.pop('custom_fields', {}) or {}
        email      = validated_data['email']
        is_active  = validated_data.pop('is_active', True)
        password   = validated_data.pop('password')
        user = User.objects.create_user(
            username=email,
            email=email,
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            password=password,
            is_active=is_active,
        )
        UserProfile.objects.create(user=user, role=role, department=department, custom_fields=custom_fields)
        return user

    def to_representation(self, instance):
        return UserSerializer(instance).data

    def update(self, instance, validated_data):
        role       = validated_data.pop('role', None)
        department = validated_data.pop('department', None)
        custom_fields = validated_data.pop('custom_fields', None)
        if 'password' in validated_data:
            instance.set_password(validated_data.pop('password'))
        if 'is_active' in validated_data:
            instance.is_active = validated_data.pop('is_active')
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if hasattr(instance, 'profile'):
            if role:       instance.profile.role = role
            if department: instance.profile.department = department
            if custom_fields is not None:
                merged_custom_fields = dict(instance.profile.custom_fields or {})
                merged_custom_fields.update(custom_fields)
                instance.profile.custom_fields = merged_custom_fields
            instance.profile.save()
        return instance


# ─── Room ─────────────────────────────────────────────────────────────────────
class RoomSerializer(serializers.ModelSerializer):
    available_from = serializers.TimeField(format='%H:%M')
    available_to   = serializers.TimeField(format='%H:%M')
    image = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model  = Room
        fields = [
            'id', 'name', 'capacity', 'floor', 'building', 'city', 'address_line', 'location',
            'equipment', 'available_from', 'available_to',
            'max_booking_hours', 'requires_approval', 'status', 'image', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        request = self.context.get('request')
        instance = getattr(self, 'instance', None)

        company = None
        if instance and instance.company:
            company = instance.company
        elif request and hasattr(request.user, 'profile'):
            company = getattr(request.user.profile, 'company', None)

        name = (attrs.get('name') or getattr(instance, 'name', '')).strip()
        capacity = attrs.get('capacity', getattr(instance, 'capacity', None))
        floor = attrs.get('floor', getattr(instance, 'floor', None))
        building = (attrs.get('building') or getattr(instance, 'building', '')).strip()
        city = (attrs.get('city') or getattr(instance, 'city', '')).strip()
        address_line = (attrs.get('address_line') or getattr(instance, 'address_line', '')).strip()

        if company and name and capacity is not None and floor is not None and building:
            duplicates = Room.objects.filter(
                company=company,
                name__iexact=name,
                capacity=capacity,
                floor=floor,
                building__iexact=building,
                city__iexact=city,
                address_line__iexact=address_line,
            )
            if instance:
                duplicates = duplicates.exclude(pk=instance.pk)
            if duplicates.exists():
                raise serializers.ValidationError(
                    "An identical room already exists. Change at least one room detail before saving."
                )

        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        image = getattr(instance, 'image', None)
        if image:
            url = image.url or ''
            if url and not url.startswith('/'):
                url = f'/{url}'
            data['image'] = url
        else:
            data['image'] = None
        return data


# ─── Booking ──────────────────────────────────────────────────────────────────
class BookingSerializer(serializers.ModelSerializer):
    user_name  = serializers.SerializerMethodField()
    room_name  = serializers.SerializerMethodField()
    room_location = serializers.SerializerMethodField()
    date       = serializers.DateField(format='%Y-%m-%d')
    start_time = serializers.TimeField(format='%H:%M')
    end_time   = serializers.TimeField(format='%H:%M')
    check_in_time  = serializers.TimeField(format='%H:%M', allow_null=True, required=False)
    check_out_time = serializers.TimeField(format='%H:%M', allow_null=True, required=False)
    approved_by = serializers.SerializerMethodField()

    class Meta:
        model  = Booking
        fields = [
            'id', 'room', 'room_name', 'room_location', 'user', 'user_name',
            'title', 'agenda', 'date', 'start_time', 'end_time', 'duration',
            'participants', 'status', 'is_recurring', 'recurring_type',
            'check_in_time', 'check_out_time', 'created_at', 'updated_at',
            'approved_by', 'approval_note', 'approval_user_ids',
        ]
        read_only_fields = ['id', 'user', 'status', 'check_in_time', 'check_out_time', 'created_at', 'updated_at']

    def get_user_name(self, obj):
        return obj.user.get_full_name() or obj.user.username

    def get_room_name(self, obj):
        return obj.room.name if obj.room else ''

    def get_room_location(self, obj):
        if not obj.room:
            return ''
        parts = [part for part in [obj.room.address_line, obj.room.building, obj.room.city] if part]
        if parts:
            return f"{', '.join(parts)} - Floor {obj.room.floor}"
        return obj.room.location

    def get_approved_by(self, obj):
        return obj.approved_by.get_full_name() if obj.approved_by else None


class BookingCreateSerializer(serializers.ModelSerializer):
    date       = serializers.DateField(format='%Y-%m-%d', input_formats=['%Y-%m-%d'])
    start_time = serializers.TimeField(format='%H:%M', input_formats=['%H:%M'])
    end_time   = serializers.TimeField(format='%H:%M', input_formats=['%H:%M'])

    class Meta:
        model  = Booking
        fields = [
            'room', 'title', 'agenda', 'date', 'start_time', 'end_time',
            'duration', 'participants', 'is_recurring', 'recurring_type',
        ]

    def validate(self, attrs):
        import datetime
        room       = attrs['room']
        date       = attrs['date']
        start_time = attrs['start_time']
        end_time   = attrs['end_time']
        # Duration limit
        delta = datetime.datetime.combine(date, end_time) - datetime.datetime.combine(date, start_time)
        hours = delta.seconds / 3600
        if hours > room.max_booking_hours:
            raise serializers.ValidationError(
                f"Maximum booking duration for {room.name} is {room.max_booking_hours} hours."
            )
        if hours <= 0:
            raise serializers.ValidationError("End time must be after start time.")
        if start_time < room.available_from or end_time > room.available_to:
            raise serializers.ValidationError(
                f"{room.name} can only be booked between "
                f"{room.available_from.strftime('%H:%M')} and {room.available_to.strftime('%H:%M')}."
            )
        # Overlap check
        conflicts = Booking.objects.filter(
            room=room, date=date,
        ).exclude(status='cancelled').filter(
            start_time__lt=end_time,
            end_time__gt=start_time,
        )
        if self.instance:
            conflicts = conflicts.exclude(id=self.instance.id)
        if conflicts.exists():
            c = conflicts.first()
            raise serializers.ValidationError(
                f"CONFLICT: '{c.title}' is already booked {c.start_time.strftime('%H:%M')}–{c.end_time.strftime('%H:%M')}"
            )
        attrs['duration'] = round(hours, 2)
        return attrs


# ─── Notification ─────────────────────────────────────────────────────────────
class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model  = Notification
        fields = ['id', 'type', 'title', 'body', 'read', 'created_at']
        read_only_fields = ['id', 'created_at']


# ─── Audit Log ────────────────────────────────────────────────────────────────
class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model  = AuditLog
        fields = ['id', 'company', 'user_name', 'action', 'entity', 'entity_id', 'detail', 'metadata', 'timestamp']
        read_only_fields = fields


class EmailSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailSetting
        fields = ['id', 'company', 'provider', 'host', 'port', 'username', 'use_tls', 'use_ssl', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at', 'company']


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = [
            'id', 'company', 'amount', 'currency', 'provider', 'status', 'notes',
            'gateway_order_id', 'gateway_payment_id', 'gateway_signature', 'metadata',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'company', 'gateway_order_id', 'gateway_payment_id', 'gateway_signature', 'created_at', 'updated_at']


class FAQSerializer(serializers.ModelSerializer):
    class Meta:
        model = FAQ
        fields = ['id', 'question', 'answer', 'order', 'created_at']
        read_only_fields = ['id', 'created_at']


class ActiveDirectoryConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActiveDirectoryConfig
        fields = [
            'id', 'company', 'auth_type', 'entity_id', 'acs_url', 'client_id',
            'client_secret', 'tenant_id', 'metadata_url', 'enabled', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'company', 'created_at', 'updated_at']


class RuleSetSerializer(serializers.ModelSerializer):
    approval_users = serializers.ListField(child=serializers.IntegerField(), required=False)
    approval_roles = serializers.ListField(child=serializers.CharField(), required=False)

    class Meta:
        model = RuleSet
        fields = [
            'id', 'company', 'working_hours_start', 'working_hours_end',
            'working_days', 'advanced_days', 'holidays', 'overrides',
            'max_booking_duration', 'max_bookings_per_day', 'max_advance_days',
            'approval_required', 'approval_roles', 'approval_users',
            'updated_at',
        ]
        read_only_fields = ['id', 'company', 'updated_at']

    def validate(self, attrs):
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'profile', None)
        company = getattr(company, 'company', None) if company else None
        if self.instance and self.instance.company:
            company = self.instance.company

        start = attrs.get('working_hours_start', getattr(self.instance, 'working_hours_start', None))
        end = attrs.get('working_hours_end', getattr(self.instance, 'working_hours_end', None))
        if start and end and start >= end:
            raise serializers.ValidationError("Start time must be before end time")

        approval_required = attrs.get('approval_required', getattr(self.instance, 'approval_required', False))
        approval_roles = attrs.get('approval_roles', getattr(self.instance, 'approval_roles', [])) or []
        approval_users = attrs.get('approval_users', getattr(self.instance, 'approval_users', [])) or []

        if approval_required and not approval_roles and not approval_users:
            raise serializers.ValidationError("Select at least one approval role or approver.")

        if approval_users:
            if not company:
                raise serializers.ValidationError("Company context is required to validate approvers.")
            eligible_users = User.objects.filter(
                id__in=approval_users,
                profile__company=company,
            ).select_related('profile')
            if eligible_users.count() != len(set(approval_users)):
                raise serializers.ValidationError("One or more approval users are invalid for this company.")
            if approval_roles:
                invalid = [
                    user.id for user in eligible_users
                    if getattr(getattr(user, 'profile', None), 'role', '') not in approval_roles
                ]
                if invalid:
                    raise serializers.ValidationError("Selected approvers must belong to the selected approval roles.")
        return attrs
