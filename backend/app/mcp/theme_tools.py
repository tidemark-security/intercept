"""Manage the authenticated account's saved colour themes."""

from uuid import UUID

from fastmcp.exceptions import ToolError

from app.core.database import async_session_factory
from app.mcp.principal import get_current_mcp_principal
from app.models.enums import UserRole
from app.models.theme_schemas import NamedTheme, PersonalThemeDocument, ThemeName
from app.services import personal_theme_service


def _owner_id(*, write: bool = False) -> UUID:
    principal = get_current_mcp_principal()
    if principal is None:
        raise ToolError("Authentication required")
    if write and principal.user.role == UserRole.AUDITOR:
        raise ToolError("Auditor accounts have read-only access")
    return principal.user.id


async def list_personal_themes() -> dict:
    """List the current account's saved theme names and complete editable documents."""
    owner = _owner_id()
    async with async_session_factory() as db:
        themes = await personal_theme_service.list_themes(db, owner)
    return {"themes": [theme.model_dump() for theme in themes]}


async def save_personal_theme(name: ThemeName, document: PersonalThemeDocument) -> NamedTheme:
    """Save a theme in the current account's Profile → Appearance → Load theme menu.
    Reusing a name replaces its entire document. Use list_personal_themes to read an
    existing design before editing it. The user chooses when to apply a saved theme.

    Args:
        name: Personal library name, up to 80 characters.
        document: Version 1 palette. For a new two-colour theme use method "simple",
            preset "Intercept", seed and accent set to the accent colour, surface set
            to the background colour, and empty light and dark objects. Use "guided"
            to generate colours from seed, or "tokens" to start with the preset.
            Both support per-mode token overrides. Colours use #RRGGBB. Tokens
            ending in -blush also accept #RRGGBBAA.
    """
    owner = _owner_id(write=True)
    theme = NamedTheme(name=name, document=document)
    async with async_session_factory() as db:
        await personal_theme_service.save_theme(db, owner, theme)
    return theme


async def delete_personal_theme(name: ThemeName) -> dict:
    """Remove a named theme from the current account's saved library.

    Args:
        name: Exact saved theme name.
    """
    owner = _owner_id(write=True)
    async with async_session_factory() as db:
        await personal_theme_service.delete_theme(db, owner, name)
    return {"name": name}
