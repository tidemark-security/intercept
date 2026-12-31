from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.admin_auth import require_authenticated_user, require_shared_authentication
from app.core.database import get_db
from app.models.models import UserAccount
from app.models.theme_schemas import NamedTheme, ThemeName
from app.services import personal_theme_service

router = APIRouter(prefix="/personal-themes", tags=["personal-themes"])


@router.get("", operation_id="listPersonalThemes")
async def list_themes(
    user: UserAccount = Depends(require_authenticated_user), db: AsyncSession = Depends(get_db),
) -> list[NamedTheme]:
    return await personal_theme_service.list_themes(db, user.id)


@router.put("", operation_id="savePersonalTheme", status_code=204)
async def save_theme(
    payload: NamedTheme, user: UserAccount = Depends(require_shared_authentication),
    db: AsyncSession = Depends(get_db),
):
    await personal_theme_service.save_theme(db, user.id, payload)


@router.delete("", operation_id="deletePersonalTheme", status_code=204)
async def delete_theme(
    name: ThemeName, user: UserAccount = Depends(require_shared_authentication),
    db: AsyncSession = Depends(get_db),
):
    await personal_theme_service.delete_theme(db, user.id, name)
