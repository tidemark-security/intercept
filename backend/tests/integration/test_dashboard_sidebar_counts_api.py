from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
from httpx import AsyncClient

from app.models.enums import AlertStatus, CaseStatus, TaskStatus
from app.models.models import Alert, Case, Task
from app.services import dashboard_service
from tests.fixtures.auth import DEFAULT_TEST_PASSWORD


async def _login_and_get_session_cookie(
    client: AsyncClient,
    session_maker: Any,
    analyst_user_factory,
) -> str:
    user = analyst_user_factory()

    async with session_maker() as session:
        session.add(user)
        await session.commit()

    login_response = await client.post(
        "/api/v1/auth/login",
        json={"username": user.username, "password": DEFAULT_TEST_PASSWORD},
    )
    assert login_response.status_code == 200

    session_cookie = login_response.cookies.get("intercept_session")
    assert session_cookie is not None
    return session_cookie


@pytest.mark.asyncio
async def test_sidebar_badge_counts_returns_open_and_unassigned_counts(
    client: AsyncClient,
    session_maker: Any,
    analyst_user_factory,
    admin_user_factory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    now = datetime(2026, 11, 29, 4, 30, 0, 750_000, tzinfo=timezone.utc)

    class FixedClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return now.astimezone(tz)

    monkeypatch.setattr(dashboard_service, "datetime", FixedClock)

    session_cookie = await _login_and_get_session_cookie(
        client,
        session_maker,
        analyst_user_factory,
    )

    async with session_maker() as session:
        session.add_all(
            [
                Alert(title="New unassigned alert", status=AlertStatus.NEW),
                Alert(
                    title="In-progress assigned alert",
                    status=AlertStatus.IN_PROGRESS,
                    assignee="analyst-a",
                ),
                Alert(title="Escalated unassigned alert", status=AlertStatus.ESCALATED),
                Alert(title="Closed unassigned alert", status=AlertStatus.CLOSED_FP),
                Case(
                    title="New unassigned case",
                    status=CaseStatus.NEW,
                    created_by="seed-user",
                ),
                Case(
                    title="In-progress assigned case",
                    status=CaseStatus.IN_PROGRESS,
                    assignee="analyst-a",
                    created_by="seed-user",
                    created_at=now - timedelta(milliseconds=250),
                ),
                Case(
                    title="Closed unassigned case",
                    status=CaseStatus.CLOSED,
                    created_by="seed-user",
                ),
                Task(
                    title="Todo unassigned task",
                    status=TaskStatus.TODO,
                    created_by="seed-user",
                ),
                Task(
                    title="In-progress assigned task",
                    status=TaskStatus.IN_PROGRESS,
                    assignee="analyst-a",
                    created_by="seed-user",
                ),
                Task(
                    title="Done unassigned task",
                    status=TaskStatus.DONE,
                    created_by="seed-user",
                ),
            ]
        )
        await session.commit()

    member = {"Cookie": f"intercept_session={session_cookie}"}
    sidebar_path = "/api/v1/dashboard/sidebar-badge-counts"
    response = await client.get(sidebar_path, headers=member)

    assert response.status_code == 200, response.text
    assert response.json() == {
        "settings": {
            "include_assigned": False,
            "alerts": ["NEW", "IN_PROGRESS"],
            "cases": ["NEW", "IN_PROGRESS"],
            "tasks": ["TODO", "IN_PROGRESS"],
        },
        "alerts": {"open": 2, "unassigned": 1, "count": 1},
        "pinned_alert_filters": [],
        "pinned_shared_filters": [],
        "cases": {"open": 2, "unassigned": 1, "count": 1},
        "tasks": {"open": 2, "unassigned": 1, "count": 1},
    }

    settings_path = "/api/v1/admin/settings"
    setting_key = "sidebar.badge_counts"
    configuration = {
        "include_assigned": True,
        "alerts": ["ESCALATED"],
        "cases": ["IN_PROGRESS"],
        "tasks": [],
    }
    setting = {"key": setting_key, "value": json.dumps(configuration), "category": "user_interface"}
    assert (await client.post(settings_path, headers=member, json=setting)).status_code == 403

    admin_cookie = await _login_and_get_session_cookie(client, session_maker, admin_user_factory)
    admin = {"Cookie": f"intercept_session={admin_cookie}"}
    invalid = {**setting, "value": json.dumps({**configuration, "cases": ["TODO"]})}
    assert (await client.post(settings_path, headers=admin, json=invalid)).status_code == 400
    created = await client.post(settings_path, headers=admin, json=setting)
    assert created.status_code == 201, created.text
    fetched = await client.get(f"{settings_path}/{setting_key}", headers=admin)
    assert json.loads(fetched.json()["value"]) == configuration

    pin_range = {"start": "-7d", "end": "now", "preset": "custom"}
    saved = await client.post("/api/v1/saved-filters", headers=admin, json={
        "queue": "cases",
        "scope": "organization",
        "name": "Recently assigned cases",
        "filters": {"status": ["IN_PROGRESS"], "date_range": pin_range},
    })
    assert saved.status_code == 201, saved.text
    pin_id = saved.json()["id"]
    pinned = await client.put(
        f"/api/v1/saved-filters/{pin_id}/navigation", headers=admin, json={"icon_name": "Bookmark"}
    )
    assert pinned.status_code == 200, pinned.text

    badges = (await client.get(sidebar_path, headers=member)).json()
    assert badges["settings"] == configuration
    assert badges["alerts"] == {"open": 2, "unassigned": 1, "count": 1}
    assert badges["cases"] == {"open": 2, "unassigned": 1, "count": 1}
    assert badges["tasks"] == {"open": 2, "unassigned": 1, "count": 0}
    [case_pin] = badges["pinned_shared_filters"]
    assert case_pin["filter"]["id"] == pin_id
    assert case_pin["counts"] == {"open": 1, "unassigned": 0, "count": 1}

    configuration["include_assigned"] = False
    updated = await client.put(
        f"{settings_path}/{setting_key}", headers=admin, json={"value": json.dumps(configuration)}
    )
    assert updated.status_code == 200, updated.text
    badges = (await client.get(sidebar_path, headers=member)).json()
    assert badges["settings"] == configuration
    assert badges["cases"]["count"] == 0
    assert badges["pinned_shared_filters"][0]["counts"]["count"] == 0
