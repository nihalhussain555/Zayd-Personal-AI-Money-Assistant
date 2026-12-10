from datetime import datetime, date, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def get_zoneinfo(tz_name: str | None) -> ZoneInfo:
    """Resolve an IANA timezone name, falling back to Asia/Kolkata."""
    try:
        return ZoneInfo(tz_name or "Asia/Kolkata")
    except ZoneInfoNotFoundError:
        return ZoneInfo("Asia/Kolkata")


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def ensure_utc(dt: datetime) -> datetime:
    """Ensure a datetime is timezone-aware UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_user_datetime_to_utc(value: str | datetime, tz_name: str = "Asia/Kolkata") -> datetime:
    """Parse ISO string or datetime in user's timezone if naive, returning UTC datetime."""
    if isinstance(value, datetime):
        dt = value
    else:
        raw = value.strip()
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        dt = datetime.fromisoformat(raw)

    if dt.tzinfo is None:
        tz = get_zoneinfo(tz_name)
        dt = dt.replace(tzinfo=tz)
    return dt.astimezone(timezone.utc)


def format_in_timezone(dt: datetime, tz_name: str = "Asia/Kolkata") -> datetime:
    """Convert a UTC datetime into the user's local timezone."""
    tz = get_zoneinfo(tz_name)
    return ensure_utc(dt).astimezone(tz)


def local_day_bounds_utc(target_date: date, tz_name: str = "Asia/Kolkata") -> tuple[datetime, datetime]:
    """Return [start_utc, end_utc) for a local calendar date."""
    tz = get_zoneinfo(tz_name)
    start_local = datetime.combine(target_date, time.min, tzinfo=tz)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)


def local_week_bounds_utc(anchor_date: date, tz_name: str = "Asia/Kolkata") -> tuple[datetime, datetime]:
    """Return [monday_start_utc, next_monday_start_utc) for the week containing anchor_date."""
    monday = anchor_date - timedelta(days=anchor_date.weekday())
    tz = get_zoneinfo(tz_name)
    start_local = datetime.combine(monday, time.min, tzinfo=tz)
    end_local = start_local + timedelta(days=7)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)


def local_month_bounds_utc(year: int, month: int, tz_name: str = "Asia/Kolkata") -> tuple[datetime, datetime]:
    """Return [month_start_utc, next_month_start_utc) for a local year and month."""
    tz = get_zoneinfo(tz_name)
    start_local = datetime(year, month, 1, 0, 0, 0, tzinfo=tz)
    if month == 12:
        end_local = datetime(year + 1, 1, 1, 0, 0, 0, tzinfo=tz)
    else:
        end_local = datetime(year, month + 1, 1, 0, 0, 0, tzinfo=tz)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)
