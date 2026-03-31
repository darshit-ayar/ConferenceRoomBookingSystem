"""api/admin.py — Django Admin registrations for all models"""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import User
from .models import UserProfile, Room, Booking, Notification, AuditLog


class UserProfileInline(admin.StackedInline):
    model = UserProfile
    can_delete = False
    verbose_name_plural = 'Profile'
    extra = 1


class UserAdmin(BaseUserAdmin):
    inlines = [UserProfileInline]
    list_display  = ['username', 'email', 'first_name', 'last_name', 'get_role', 'get_department', 'is_active']
    list_filter   = ['profile__role', 'is_active']
    search_fields = ['email', 'first_name', 'last_name']

    def get_role(self, obj):
        return obj.profile.role if hasattr(obj, 'profile') else '-'
    get_role.short_description = 'Role'

    def get_department(self, obj):
        return obj.profile.department if hasattr(obj, 'profile') else '-'
    get_department.short_description = 'Department'


admin.site.unregister(User)
admin.site.register(User, UserAdmin)


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    list_display  = ['name', 'capacity', 'floor', 'building', 'status', 'max_booking_hours', 'requires_approval']
    list_filter   = ['status', 'building', 'requires_approval']
    search_fields = ['name', 'building']
    list_editable = ['status']
    ordering      = ['building', 'floor', 'name']


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display  = ['title', 'room', 'user', 'date', 'start_time', 'end_time', 'status', 'is_recurring']
    list_filter   = ['status', 'is_recurring', 'date']
    search_fields = ['title', 'user__email', 'room__name']
    date_hierarchy = 'date'
    ordering      = ['-date', 'start_time']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display  = ['title', 'user', 'type', 'read', 'created_at']
    list_filter   = ['type', 'read']
    search_fields = ['title', 'user__email']
    list_editable = ['read']


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display  = ['timestamp', 'user_name', 'action', 'entity', 'entity_id']
    list_filter   = ['action', 'entity']
    search_fields = ['user_name', 'detail', 'entity_id']
    readonly_fields = ['timestamp', 'user', 'user_name', 'action', 'entity', 'entity_id', 'detail']

    def has_add_permission(self, request): return False
    def has_change_permission(self, request, obj=None): return False


# Customize admin site branding
admin.site.site_header  = 'ConfBook Admin'
admin.site.site_title   = 'ConfBook'
admin.site.index_title  = 'Conference Room Booking Management'
