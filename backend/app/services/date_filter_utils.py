"""Shared parsing and UTC normalization for date bounds."""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone


_RELATIVE_OFFSET = re.compile(r"-([0-9]+)(m|min|h|hr|d)")
_MINUTES_PER_UNIT = {"m": 1, "min": 1, "h": 60, "hr": 60, "d": 1440}


class DateFilterValidationError(ValueError):
    """Raised when an API date bound or range is invalid."""

    def __init__(self, message: str, *, parameter: str | None = None):
        super().__init__(message)
        self.parameter = parameter


def parse_utc_datetime(value: str | datetime) -> datetime:
    """Parse an ISO-8601 value and normalize naive/offset values to UTC."""
    if isinstance(value, datetime):
        parsed = value
    else:
        normalized = f"{value[:-1]}+00:00" if value.endswith("Z") else value
        parsed = datetime.fromisoformat(normalized)

    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def parse_optional_utc_datetime(value: object) -> datetime | None:
    """Return a normalized timestamp, or ``None`` for absent/invalid input."""
    if not isinstance(value, (str, datetime)):
        return None

    try:
        return parse_utc_datetime(value)
    except ValueError:
        return None


def parse_datetime_filter(
    value: str | datetime | None,
    *,
    parameter: str,
) -> datetime | None:
    """Parse an optional filter bound and reject malformed client input."""
    if not value:
        return None

    try:
        return parse_utc_datetime(value)
    except (ValueError, OverflowError) as exc:
        raise DateFilterValidationError(
            f"Invalid {parameter} format; expected an ISO-8601 timestamp",
            parameter=parameter,
        ) from exc


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def is_relative_date_filter(value: str | datetime | None) -> bool:
    if not isinstance(value, str):
        return False
    expression = value.strip().lower()
    return expression == "now" or _RELATIVE_OFFSET.fullmatch(expression) is not None


def resolve_date_filter_bounds(
    start: str | datetime | None,
    end: str | datetime | None,
    *,
    now: datetime | None = None,
    parameters: tuple[str, str] = ("start_date", "end_date"),
) -> tuple[datetime | None, datetime | None]:
    """Resolve a range against one UTC instant while preserving open bounds."""
    relative_start = is_relative_date_filter(start)
    relative_end = is_relative_date_filter(end)
    if relative_start or relative_end:
        reference = _now_utc() if now is None else parse_utc_datetime(now)

        def resolve(value: str | datetime | None, relative: bool, parameter: str) -> datetime | None:
            if not relative or not isinstance(value, str):
                return parse_datetime_filter(value, parameter=parameter)
            expression = value.strip().lower()
            match = _RELATIVE_OFFSET.fullmatch(expression)
            if match is None:  # now
                return reference
            amount, unit = match.groups()
            try:
                return reference - timedelta(minutes=int(amount) * _MINUTES_PER_UNIT[unit])
            except (OverflowError, ValueError) as exc:
                raise DateFilterValidationError(
                    f"Relative {parameter} is out of range"
                ) from exc

        start_at = resolve(start, relative_start, parameters[0])
        end_at = resolve(end, relative_end, parameters[1])
        if start_at is not None and end_at is not None:
            if relative_start != relative_end:
                raise DateFilterValidationError("Start and end dates must both be fixed or both be rolling")
            if start_at > end_at:
                raise DateFilterValidationError("Start date must be before end date")
        return start_at, end_at

    return (
        parse_datetime_filter(start, parameter=parameters[0]),
        parse_datetime_filter(end, parameter=parameters[1]),
    )
