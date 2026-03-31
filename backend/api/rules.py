from datetime import datetime, date, timedelta
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from .models import RuleSet, Booking


def get_rules(company):
    defaults = {
        "working_days": ["MON", "TUE", "WED", "THU", "FRI"],
        "advanced_days": [],
        "holidays": [],
        "overrides": {},
    }
    rules, _ = RuleSet.objects.get_or_create(company=company, defaults=defaults)
    return rules


def _weekday_code(d: date) -> str:
    return ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"][d.weekday()]


def validate_booking(company, attrs, user=None, booking_instance=None):
    rules = get_rules(company)
    b_date = attrs["date"]
    start = attrs["start_time"]
    end = attrs["end_time"]
    now = timezone.now().date()

    # advance window
    if rules.max_advance_days and b_date > now + timedelta(days=rules.max_advance_days):
        raise ValidationError({"date": f"Cannot book beyond {rules.max_advance_days} days in advance."})
    # working day check
    day_code = _weekday_code(b_date)
    allowed_days = set(rules.working_days or [])
    advanced_ok = False
    for ad in rules.advanced_days or []:
        if ad.get("day") == day_code:
            week = ad.get("week")
            # nth weekday in month
            if week and ((b_date.day - 1) // 7 + 1) == int(week):
                advanced_ok = True
                break
    if rules.overrides.get(b_date.isoformat(), {}).get("allow"):
        advanced_ok = True
    if rules.overrides.get(b_date.isoformat(), {}).get("block"):
        raise ValidationError({"date": "This date is blocked by override."})
    if b_date.isoformat() in (rules.holidays or []):
        raise ValidationError({"date": "Cannot book on a holiday."})
    if day_code not in allowed_days and not advanced_ok:
        raise ValidationError({"date": f"{day_code} is not a working day."})
    # working hours
    if start < rules.working_hours_start or end > rules.working_hours_end:
        raise ValidationError({"start_time": "Outside working hours."})
    # duration limit
    if rules.max_booking_duration and attrs.get("duration", 0) > rules.max_booking_duration:
        raise ValidationError({"duration": f"Cannot book more than {rules.max_booking_duration} hours."})
    # per-day cap
    if rules.max_bookings_per_day and user:
        count = Booking.objects.filter(company=company, user=user, date=b_date).exclude(status="cancelled")
        if booking_instance:
            count = count.exclude(id=booking_instance.id)
        count = count.count()
        if count >= rules.max_bookings_per_day:
            raise ValidationError({"date": "Daily booking limit reached."})

    # user overlap across different rooms
    if user:
        overlapping = Booking.objects.filter(
            company=company,
            user=user,
            date=b_date,
        ).exclude(status__in=["cancelled", "completed", "no-show"]).filter(
            start_time__lt=end,
            end_time__gt=start,
        )
        if booking_instance:
            overlapping = overlapping.exclude(id=booking_instance.id)
        if overlapping.exists():
            conflict = overlapping.select_related("room").first()
            room_name = getattr(getattr(conflict, "room", None), "name", "another room")
            raise ValidationError({
                "start_time": (
                    f"You already have '{conflict.title}' in {room_name} "
                    f"from {conflict.start_time.strftime('%H:%M')}–{conflict.end_time.strftime('%H:%M')}."
                )
            })
    return True
