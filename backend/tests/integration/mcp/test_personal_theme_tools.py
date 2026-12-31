from types import SimpleNamespace

from fastmcp.exceptions import ToolError, ValidationError
import pytest

from app.mcp import theme_tools
from app.mcp.server import mcp


@pytest.mark.asyncio
async def test_theme_calls_validate_and_isolate_named_palettes(
    session_maker, analyst_user_factory, auditor_user_factory, monkeypatch,
):
    first, second, auditor = analyst_user_factory(), analyst_user_factory(), auditor_user_factory()
    async with session_maker() as db:
        db.add_all([first, second, auditor])
        await db.commit()
    monkeypatch.setattr(theme_tools, "async_session_factory", session_maker)
    user = first
    monkeypatch.setattr(theme_tools, "get_current_mcp_principal",
                        lambda: SimpleNamespace(user=user) if user else None)

    async def call(tool, **arguments):
        return (await mcp.call_tool(tool, arguments)).structured_content

    draft = {"preset": "Iris", "seed": "#443388", "accent": "#443388",
             "surface": "#221133", "light": {}, "dark": {"brand-600": "#CCBBFF"}}
    theme = {"name": "Iris variation", "document": {"version": 1, "method": "tokens", "draft": draft}}
    await call("save_personal_theme", **theme)
    user = second
    assert await call("list_personal_themes") == {"themes": []}
    await call("save_personal_theme", **theme)
    await call("delete_personal_theme", name=theme["name"])
    assert await call("list_personal_themes") == {"themes": []}
    user = first
    assert await call("list_personal_themes") == {"themes": [theme]}
    draft["dark"] = {"brand-primary-blush": "#CCBBFF33"}
    await call("save_personal_theme", **theme)
    invalid = {**theme["document"], "draft": {**draft, "dark": {"brand-600": "#CCBBFF33"}}}
    with pytest.raises(ValidationError, match="requires an opaque colour"):
        await call("save_personal_theme", name=theme["name"], document=invalid)
    assert await call("list_personal_themes") == {"themes": [theme]}
    user = auditor
    assert await call("list_personal_themes") == {"themes": []}
    for tool, arguments in (("save_personal_theme", theme), ("delete_personal_theme", {"name": theme["name"]})):
        with pytest.raises(ToolError, match="read-only"):
            await call(tool, **arguments)
    user = None
    with pytest.raises(ToolError, match="Authentication required"):
        await call("list_personal_themes")
