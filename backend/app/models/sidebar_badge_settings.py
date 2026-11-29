"""Configuration for counts displayed in the main navigation."""

from pydantic import BaseModel, ConfigDict, StrictBool

from app.models.enums import AlertStatus, CaseStatus, TaskStatus


SIDEBAR_BADGE_SETTINGS_KEY = "sidebar.badge_counts"


class SidebarBadgeSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    include_assigned: StrictBool
    alerts: tuple[AlertStatus, ...]
    cases: tuple[CaseStatus, ...]
    tasks: tuple[TaskStatus, ...]


DEFAULT_SIDEBAR_BADGE_SETTINGS = SidebarBadgeSettings(
    include_assigned=False,
    alerts=(AlertStatus.NEW, AlertStatus.IN_PROGRESS),
    cases=(CaseStatus.NEW, CaseStatus.IN_PROGRESS),
    tasks=(TaskStatus.TODO, TaskStatus.IN_PROGRESS),
)
