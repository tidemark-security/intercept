"""Public API contracts for named queue filters."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

from app.models.enums import AlertStatus, CaseStatus, Priority, TaskStatus
from app.services.date_filter_utils import is_relative_date_filter, resolve_date_filter_bounds
from app.services.search_service import normalize_search_query


class SavedFilterQueue(str, Enum):
    ALERTS = "alerts"
    CASES = "cases"
    TASKS = "tasks"


class SavedFilterScope(str, Enum):
    PERSONAL = "personal"
    ORGANIZATION = "organization"


_QUEUE_STATUSES = {
    SavedFilterQueue.ALERTS: {status.value for status in AlertStatus},
    SavedFilterQueue.CASES: {status.value for status in CaseStatus},
    SavedFilterQueue.TASKS: {status.value for status in TaskStatus},
}

FilterValue = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1024, pattern=r"^[^\x00]+$")
]
FilterName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100, pattern=r"^[^\x00]+$")
]


class SavedFilterDateRange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    start: str = Field(max_length=64, description="Start bound as ISO8601 or a rolling expression such as -7d")
    end: str = Field(max_length=64, description="End bound as ISO8601 or a rolling expression such as -3d or now")
    preset: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=16)] | None = None

    @model_validator(mode="after")
    def validate_range(self) -> Self:
        if self.preset not in (None, "", "custom") and not is_relative_date_filter(self.preset):
            raise ValueError("Invalid relative date preset")
        start, end = resolve_date_filter_bounds(self.start, self.end)
        if self.preset and self.preset != "custom":
            self.resolve_bounds()
        elif start is None and end is None:
            raise ValueError("A custom date range needs a start or end date")
        if start is not None and end is not None and start > end:
            raise ValueError("Start date must be before end date")
        return self

    def resolve_bounds(self, now: datetime | None = None) -> tuple[datetime | None, datetime | None]:
        """Resolve rolling presets and custom bounds at count time."""
        if self.preset and self.preset != "custom":
            return resolve_date_filter_bounds(self.preset, "now", now=now)
        return resolve_date_filter_bounds(self.start, self.end, now=now)


class SavedFilterSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    search: str = Field(default="", max_length=200, pattern=r"^[^\x00]*$")
    status: list[FilterValue] | None = Field(default=None, max_length=100)
    priority: list[Priority] | None = Field(default=None, max_length=100)
    assignee: list[FilterValue] | None = Field(default=None, max_length=100)
    include_tags: list[FilterValue] | None = Field(default=None, max_length=100)
    exclude_tags: list[FilterValue] | None = Field(default=None, max_length=100)
    date_range: SavedFilterDateRange | None = None
    sort_by: Literal["created_at", "updated_at", "priority", "status"] | None = None
    sort_order: Literal["asc", "desc"] | None = None

    @field_validator("search")
    @classmethod
    def validate_search(cls, search: str) -> str:
        return normalize_search_query(search, allow_filter_only=False) if search.strip() else ""


class SavedFilterRename(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: FilterName


class SavedFilterCreate(SavedFilterRename):
    queue: SavedFilterQueue
    scope: SavedFilterScope
    filters: SavedFilterSnapshot

    @model_validator(mode="after")
    def validate_queue_statuses(self) -> Self:
        if set(self.filters.status or ()) - _QUEUE_STATUSES[self.queue]:
            raise ValueError("One or more statuses are invalid for this queue")
        return self


class SavedFilterRead(SavedFilterCreate):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: UUID
    navigation_icon: str | None = None
    navigation_position: int | None = None


class SavedFilterNavigationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    icon_name: Annotated[str, StringConstraints(max_length=100, pattern=r"^[A-Za-z][A-Za-z0-9]*$")] | None


class SavedFilterNavigationOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")

    filter_ids: list[UUID]
