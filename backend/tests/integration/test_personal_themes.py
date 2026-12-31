import pytest

from tests.fixtures.auth import DEFAULT_TEST_PASSWORD


@pytest.mark.asyncio
async def test_named_themes_are_validated_and_private_to_the_owner(client, session_maker, analyst_user_factory):
    client.base_url = "https://testserver"
    path = "/api/v1/personal-themes"
    accounts = [analyst_user_factory(), analyst_user_factory()]
    async with session_maker() as session:
        session.add_all(accounts)
        await session.commit()

    async def sign_in(account):
        client.cookies.clear()
        response = await client.post("/api/v1/auth/login", json={
            "username": account.username, "password": DEFAULT_TEST_PASSWORD,
        })
        assert response.status_code == 200

    document = {
        "version": 1, "method": "tokens", "draft": {
            "preset": "Intercept", "seed": "#D0FF00", "accent": "#D0FF00", "surface": "#191919",
            "light": {"brand-600": "#123456"}, "dark": {"brand-primary-blush": "#12345680"},
        },
    }
    theme = {"name": "Night shift", "document": document}
    assert (await client.get(path)).status_code == 401
    await sign_in(accounts[0])
    assert (await client.put(path, json=theme)).status_code == 204
    assert (await client.get(path)).json() == [theme]
    await sign_in(accounts[1])
    assert (await client.get(path)).json() == []
    assert (await client.delete(path, params={"name": theme["name"]})).status_code == 204
    await sign_in(accounts[0])
    assert (await client.get(path)).json() == [theme]
    document["draft"]["dark"]["default-font"] = "#FEDCBA"
    document["draft"]["light"]["timeline-icon"] = "#113355"
    document["draft"]["dark"]["timeline-icon"] = "#AACCEE"
    assert (await client.put(path, json=theme)).status_code == 204
    assert (await client.get(path)).json() == [theme]
    document["draft"]["light"]["timeline-icon"] = "#11335580"
    assert (await client.put(path, json=theme)).status_code == 422
    del document["draft"]["light"]["timeline-icon"]
    document["draft"]["dark"]["default-font"] = "invalid"
    assert (await client.put(path, json=theme)).status_code == 422
    assert (await client.delete(path, params={"name": theme["name"]})).status_code == 204
    assert (await client.get(path)).json() == []
