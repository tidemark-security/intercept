"""Both direct and frontend-proxied docs require an authenticated reader."""

from datetime import datetime, timedelta, timezone

from app.api.routes import api_docs
from app.core.api_key_scopes import API_READ_SCOPE
from app.services.api_key_service import api_key_service
from tests.fixtures.auth import DEFAULT_TEST_PASSWORD


async def test_api_reference_access(client, session_maker, analyst_user_factory, tmp_path, monkeypatch):
    client.base_url = "https://testserver"
    # Tests do not require a network download or an image build.
    (tmp_path / "swagger-ui.css").write_text("body {}")
    monkeypatch.setattr(api_docs, "assets", api_docs.StaticFiles(directory=tmp_path))
    for prefix in ("", "/api"):
        for path in ("/openapi.json", "/docs", "/redoc", "/docs-assets/swagger-ui.css"):
            assert (await client.get(prefix + path)).status_code == 401

    user = analyst_user_factory()
    async with session_maker() as session:
        session.add(user)
        await session.flush()
        _, key = await api_key_service.create_api_key(
            session, user_id=user.id, name="docs reader", scopes={API_READ_SCOPE},
            expires_at=datetime.now(timezone.utc) + timedelta(days=1),
        )
        await session.commit()

    schema = await client.get("/openapi.json", headers={"Authorization": f"Bearer {key}"})
    assert schema.status_code == 200
    assert "/api/v1/alerts" in schema.json()["paths"]
    assert "/api/docs" not in schema.json()["paths"]

    signed_in = await client.post("/api/v1/auth/login", json={
        "username": user.username, "password": DEFAULT_TEST_PASSWORD,
    })
    assert signed_in.status_code == 200
    assert (await client.get("/api/openapi.json")).json() == schema.json()
    for prefix in ("", "/api"):
        for route, script in [("/docs", "swagger-init.js"), ("/redoc", "redoc.standalone.js")]:
            page = await client.get(prefix + route)
            assert page.status_code == 200
            assert "no-store" in page.headers["cache-control"]
            assert f"./docs-assets/{script}" in page.text
            assert "https://" not in page.text
        assert (await client.get(prefix + "/docs-assets/swagger-ui.css")).text == "body {}"
