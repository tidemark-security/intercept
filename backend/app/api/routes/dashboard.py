"""
Dashboard API Routes

Provides aggregated statistics for the dashboard homepage.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from typing import List, Optional, Literal
from datetime import datetime

from app.core.database import get_db
from app.services.dashboard_service import dashboard_service
from app.models.models import UserAccount
from app.models.saved_filter_schemas import SavedFilterRead
from app.models.sidebar_badge_settings import SidebarBadgeSettings
from app.models.enums import Priority
from app.api.routes.admin_auth import require_authenticated_user

router = APIRouter(
    prefix="/dashboard",
    tags=["dashboard"],
    dependencies=[Depends(require_authenticated_user)]
)


class DashboardStatsResponse(BaseModel):
    """Response model for dashboard statistics."""
    
    unacknowledged_alerts: int
    open_tasks: int
    assigned_cases: int
    tasks_due_today: int
    critical_cases: int


class SidebarBadgeCount(BaseModel):
    """Counts for a queue or a pinned filter."""

    open: int
    unassigned: int
    count: int


class PinnedSharedFilterBadge(BaseModel):
    filter: SavedFilterRead
    counts: SidebarBadgeCount


class PinnedAlertFilterBadge(PinnedSharedFilterBadge):
    """Legacy alerts-only representation used by existing clients."""


class SidebarBadgeCountsResponse(BaseModel):
    """Response model for sidebar badge counts."""

    settings: SidebarBadgeSettings
    alerts: SidebarBadgeCount
    cases: SidebarBadgeCount
    tasks: SidebarBadgeCount
    pinned_alert_filters: list[PinnedAlertFilterBadge]
    pinned_shared_filters: list[PinnedSharedFilterBadge]


class RecentItem(BaseModel):
    """A recent item for the dashboard."""
    
    id: int
    human_id: str
    title: str
    item_type: Literal["alert", "case", "task"]
    priority: Optional[Priority] = None
    status: str
    updated_at: datetime


class RecentItemsResponse(BaseModel):
    """Response model for recent items."""
    
    items: List[RecentItem]
    truncated: bool = False


@router.get("/sidebar-badge-counts", response_model=SidebarBadgeCountsResponse)
async def get_sidebar_badge_counts(
    db: AsyncSession = Depends(get_db),
    _current_user: UserAccount = Depends(require_authenticated_user)
):
    """Get sidebar badge counts according to the organization settings."""
    return await dashboard_service.get_sidebar_badge_counts(db)


@router.get("/stats", response_model=DashboardStatsResponse)
async def get_dashboard_stats(
    my_items: bool = Query(
        True,
        description="If true, filter stats to current user's assignments only"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: UserAccount = Depends(require_authenticated_user)
):
    """Get dashboard statistics.
    
    Returns counts for:
    - Unacknowledged alerts (NEW status)
    - Open tasks (TODO or IN_PROGRESS)
    - Assigned cases (NEW or IN_PROGRESS)
    - Tasks due today
    - Critical cases (CRITICAL or EXTREME priority)
    
    If my_items=true (default), stats are filtered to current user's assignments.
    """
    username = current_user.username if my_items else None
    stats = await dashboard_service.get_dashboard_stats(db, username)

    return DashboardStatsResponse(
        unacknowledged_alerts=stats.unacknowledged_alerts,
        open_tasks=stats.open_tasks,
        assigned_cases=stats.assigned_cases,
        tasks_due_today=stats.tasks_due_today,
        critical_cases=stats.critical_cases,
    )


@router.get("/recent", response_model=RecentItemsResponse)
async def get_recent_items(
    limit: int = Query(10, ge=1, le=50, description="Maximum number of items to return"),
    my_items: bool = Query(
        True,
        description="If true, filter to current user's assignments only"
    ),
    db: AsyncSession = Depends(get_db),
    current_user: UserAccount = Depends(require_authenticated_user)
):
    """Get recently updated items (alerts, cases, tasks).
    
    Returns items sorted by updated_at descending.
    If my_items=true (default), only items assigned to current user are returned.
    """
    username = current_user.username if my_items else None
    items = await dashboard_service.get_recent_items(db, username, limit)

    return RecentItemsResponse(items=items)


@router.get("/priority-items", response_model=RecentItemsResponse)
async def get_priority_items(
    limit: int = Query(100, ge=1, le=100, description="Maximum number of items to return"),
    db: AsyncSession = Depends(get_db),
    current_user: UserAccount = Depends(require_authenticated_user)
):
    """Get open items assigned to current user (My Open Items).
    
    Returns all open alerts, cases, and tasks assigned to the current user,
    sorted by priority (highest first), then by type (alerts, tasks, cases).
    This helps analysts see their workload prioritized.
    """
    items, truncated = await dashboard_service.get_priority_items(
        db, current_user.username, limit
    )

    return RecentItemsResponse(items=items, truncated=truncated)
