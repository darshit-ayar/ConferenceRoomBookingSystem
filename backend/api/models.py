"""
api/models.py — Database models for Conference Room Booking System
Tables: UserProfile, Room, Booking, Notification, AuditLog
"""
from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone
import json


class Company(models.Model):
    STATUS_CHOICES = [
        ('active', 'Active'),
        ('inactive', 'Inactive'),
        ('suspended', 'Suspended'),
    ]

    name = models.CharField(max_length=150, unique=True)
    server_connection_id = models.CharField(max_length=100, unique=True)
    country = models.CharField(max_length=2, blank=True, default='')  # ISO country code, used for currency logic
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    service_from = models.DateField(null=True, blank=True)
    service_to = models.DateField(null=True, blank=True)
    APPROVAL_MODES = [('none', 'None'), ('all', 'All'), ('capacity', 'Capacity Threshold')]
    approval_mode = models.CharField(max_length=20, choices=APPROVAL_MODES, default='none')
    approval_capacity_threshold = models.PositiveIntegerField(default=10)
    approval_roles = models.JSONField(default=list, blank=True)  # e.g. ["admin","manager","hr_admin"]
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} ({self.status})"


class Subscription(models.Model):
    CURRENCY_CHOICES = [
        ('INR', 'Indian Rupee'),
        ('USD', 'US Dollar'),
    ]
    STATUS_CHOICES = [
        ('active', 'Active'),
        ('expired', 'Expired'),
        ('pending', 'Pending'),
        ('suspended', 'Suspended'),
    ]

    company = models.OneToOneField(Company, on_delete=models.CASCADE, related_name='subscription')
    plan_name = models.CharField(max_length=100, default='Standard')
    per_user_rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)  # percentage
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='INR')
    user_limit = models.PositiveIntegerField(default=10)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.company.name} — {self.plan_name} ({self.status})"

    @property
    def total_amount(self):
        base = float(self.per_user_rate) * float(self.user_limit)
        tax = base * (float(self.tax_rate) / 100)
        return round(base + tax, 2)


class UserProfile(models.Model):
    ROLE_CHOICES = [
        ('employee', 'Employee'),
        ('manager', 'Manager'),
        ('it_manager', 'IT Manager'),
        ('hr_admin', 'HR/Admin'),
        ('admin', 'Admin'),
        ('superadmin', 'Superadmin'),
    ]

    user       = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    role       = models.CharField(max_length=20, choices=ROLE_CHOICES, default='employee')
    department = models.CharField(max_length=100, default='General')
    avatar     = models.CharField(max_length=4, blank=True)  # initials e.g. "AJ"
    company    = models.ForeignKey(Company, on_delete=models.SET_NULL, null=True, blank=True, related_name='users')
    custom_fields = models.JSONField(default=dict, blank=True)  # dynamic profile fields

    def save(self, *args, **kwargs):
        if not self.avatar and self.user:
            parts = (self.user.get_full_name() or self.user.username).split()
            self.avatar = ''.join(p[0].upper() for p in parts[:2])
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user.get_full_name()} ({self.role})"


class Room(models.Model):
    STATUS_CHOICES = [('active', 'Active'), ('maintenance', 'Maintenance'), ('inactive', 'Inactive')]

    company          = models.ForeignKey(Company, on_delete=models.SET_NULL, null=True, blank=True, related_name='rooms')
    name             = models.CharField(max_length=100)
    capacity         = models.PositiveIntegerField(default=10)
    floor            = models.PositiveIntegerField(default=1)
    building         = models.CharField(max_length=100, default='Main Building')
    city             = models.CharField(max_length=100, blank=True)
    address_line     = models.CharField(max_length=255, blank=True)
    location         = models.CharField(max_length=200, blank=True)
    equipment        = models.JSONField(default=list)   # e.g. ["Projector", "Whiteboard"]
    available_from   = models.TimeField(default='08:00')
    available_to     = models.TimeField(default='20:00')
    max_booking_hours = models.PositiveIntegerField(default=4)
    requires_approval = models.BooleanField(default=False)
    status           = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    image            = models.ImageField(upload_to='rooms/', null=True, blank=True)
    created_at       = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        parts = [part for part in [self.address_line, self.building, self.city] if part]
        derived_location = ", ".join(parts) if parts else f"{self.building}, Floor {self.floor}"
        if self.floor:
            derived_location = f"{derived_location} - Floor {self.floor}"
        self.location = derived_location[:200]
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.capacity} pax)"

    class Meta:
        ordering = ['building', 'floor', 'name']


class Booking(models.Model):
    STATUS_CHOICES = [
        ('pending',    'Pending Approval'),
        ('manager-approved', 'Manager Approved'),
        ('upcoming',   'Upcoming'),
        ('checked-in', 'Checked In'),
        ('completed',  'Completed'),
        ('cancelled',  'Cancelled'),
        ('no-show',    'No Show'),
    ]
    RECURRING_CHOICES = [('daily', 'Daily'), ('weekly', 'Weekly'), ('biweekly', 'Bi-weekly')]

    company       = models.ForeignKey(Company, on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    room          = models.ForeignKey(Room, on_delete=models.CASCADE, related_name='bookings')
    user          = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bookings')
    title         = models.CharField(max_length=200)
    agenda        = models.TextField(blank=True)
    date          = models.DateField()
    start_time    = models.TimeField()
    end_time      = models.TimeField()
    duration      = models.FloatField(default=1.0)  # hours
    participants  = models.JSONField(default=list)   # list of participant names
    status        = models.CharField(max_length=20, choices=STATUS_CHOICES, default='upcoming')
    is_recurring  = models.BooleanField(default=False)
    recurring_type = models.CharField(max_length=20, choices=RECURRING_CHOICES, blank=True)
    check_in_time  = models.TimeField(null=True, blank=True)
    check_out_time = models.TimeField(null=True, blank=True)
    created_at     = models.DateTimeField(auto_now_add=True)
    updated_at     = models.DateTimeField(auto_now=True)
    approved_by    = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_bookings')
    approval_note  = models.CharField(max_length=255, blank=True)
    required_approval_roles = models.JSONField(default=list, blank=True)
    required_approval_user_ids = models.JSONField(default=list, blank=True)
    approval_user_ids = models.JSONField(default=list, blank=True)

    def __str__(self):
        return f"{self.title} — {self.room.name} on {self.date}"

    class Meta:
        ordering = ['date', 'start_time']


class RuleSet(models.Model):
    """Per-company booking and working rules."""
    company = models.OneToOneField(Company, on_delete=models.CASCADE, related_name='rules')
    working_hours_start = models.TimeField(default='09:00')
    working_hours_end   = models.TimeField(default='18:00')
    working_days        = models.JSONField(default=list, blank=True)   # e.g. ["MON","TUE",...]
    advanced_days       = models.JSONField(default=list, blank=True)   # e.g. [{"week":1,"day":"SAT"}]
    holidays            = models.JSONField(default=list, blank=True)   # list of ISO dates
    overrides           = models.JSONField(default=dict, blank=True)   # {"2026-03-31": {"allow": true}}
    max_booking_duration = models.PositiveIntegerField(default=4)
    max_bookings_per_day = models.PositiveIntegerField(default=5)
    max_advance_days     = models.PositiveIntegerField(default=60)
    approval_required    = models.BooleanField(default=False)
    approval_roles       = models.JSONField(default=list, blank=True)
    approval_users       = models.JSONField(default=list, blank=True)
    updated_at          = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Rules for {self.company.name}"


class Notification(models.Model):
    TYPE_CHOICES = [
        ('confirmation', 'Confirmation'),
        ('reminder',     'Reminder'),
        ('cancellation', 'Cancellation'),
        ('alert',        'Alert'),
        ('info',         'Info'),
    ]

    user       = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    type       = models.CharField(max_length=20, choices=TYPE_CHOICES, default='info')
    title      = models.CharField(max_length=200)
    body       = models.TextField()
    read       = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"[{self.type}] {self.title} → {self.user.username}"

    class Meta:
        ordering = ['-created_at']


class AuditLog(models.Model):
    ACTION_CHOICES = [
        ('BOOKING_CREATED', 'Booking Created'),
        ('BOOKING_UPDATED', 'Booking Updated'),
        ('BOOKING_CANCELLED', 'Booking Cancelled'),
        ('BOOKING_CHECKIN', 'Checked In'),
        ('BOOKING_CHECKOUT', 'Checked Out'),
        ('BOOKING_NO_SHOW', 'No Show'),
        ('BOOKING_APPROVED', 'Booking Approved'),
        ('ROOM_CREATED', 'Room Created'),
        ('ROOM_UPDATED', 'Room Updated'),
        ('ROOM_DELETED', 'Room Deleted'),
        ('ADMIN_OVERRIDE_CANCEL', 'Admin Override Cancel'),
        ('USER_CREATED', 'User Created'),
        ('USER_UPDATED', 'User Updated'),
        ('USER_DELETED', 'User Deleted'),
        ('RULES_UPDATED', 'Rules Updated'),
    ]

    company   = models.ForeignKey(Company, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    user      = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    user_name = models.CharField(max_length=150, default='System')
    action    = models.CharField(max_length=50, choices=ACTION_CHOICES)
    entity    = models.CharField(max_length=50)   # e.g. 'Booking', 'Room'
    entity_id = models.CharField(max_length=50, blank=True)
    detail    = models.TextField()
    metadata  = models.JSONField(default=dict, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user_name} — {self.action} at {self.timestamp}"

    class Meta:
        ordering = ['-timestamp']


class EmailSetting(models.Model):
    PROVIDER_CHOICES = [('gmail', 'Gmail'), ('outlook', 'Outlook'), ('custom', 'Custom')]
    company   = models.ForeignKey(Company, on_delete=models.CASCADE, null=True, blank=True, related_name='email_settings')
    provider  = models.CharField(max_length=20, choices=PROVIDER_CHOICES, default='custom')
    host      = models.CharField(max_length=200)
    port      = models.PositiveIntegerField(default=587)
    username  = models.CharField(max_length=200, blank=True)
    use_tls   = models.BooleanField(default=True)
    use_ssl   = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        scope = self.company.name if self.company else "Global"
        return f"{self.provider} ({scope})"


class Payment(models.Model):
    STATUS_CHOICES = [('pending', 'Pending'), ('paid', 'Paid'), ('failed', 'Failed')]
    PROVIDER_CHOICES = [('razorpay', 'Razorpay')]

    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default='INR')
    provider = models.CharField(max_length=20, choices=PROVIDER_CHOICES, default='razorpay')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    notes = models.TextField(blank=True)
    gateway_order_id = models.CharField(max_length=100, blank=True)
    gateway_payment_id = models.CharField(max_length=100, blank=True)
    gateway_signature = models.CharField(max_length=200, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.company.name} {self.amount} {self.currency} ({self.status})"


class ActiveDirectoryConfig(models.Model):
    """
    Stores per-company AD/SSO settings (SAML/OAuth) — kept minimal and non-breaking.
    """
    AUTH_TYPE_CHOICES = [('saml', 'SAML'), ('oauth', 'OAuth')]
    company = models.OneToOneField(Company, on_delete=models.CASCADE, related_name='ad_config')
    auth_type = models.CharField(max_length=10, choices=AUTH_TYPE_CHOICES, default='saml')
    entity_id = models.CharField(max_length=255, blank=True)
    acs_url = models.CharField(max_length=255, blank=True)   # assertion consumer service URL
    client_id = models.CharField(max_length=255, blank=True)
    client_secret = models.CharField(max_length=255, blank=True)
    tenant_id = models.CharField(max_length=255, blank=True)
    metadata_url = models.CharField(max_length=255, blank=True)
    enabled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"AD Config for {self.company.name} ({'enabled' if self.enabled else 'disabled'})"


class FAQ(models.Model):
    question = models.CharField(max_length=255)
    answer = models.TextField()
    order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['order', '-created_at']

    def __str__(self):
        return self.question
