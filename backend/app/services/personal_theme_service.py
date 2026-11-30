from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import PersonalTheme
from app.models.theme_schemas import NamedTheme


async def list_themes(db: AsyncSession, owner_id: UUID) -> list[NamedTheme]:
    rows = await db.execute(select(PersonalTheme).where(
        PersonalTheme.owner_id == owner_id
    ).order_by(PersonalTheme.name))
    return [NamedTheme.model_validate(row, from_attributes=True) for row in rows.scalars()]


async def save_theme(db: AsyncSession, owner_id: UUID, theme: NamedTheme) -> None:
    statement = insert(PersonalTheme).values(owner_id=owner_id, **theme.model_dump())
    await db.execute(statement.on_conflict_do_update(
        index_elements=[PersonalTheme.owner_id, PersonalTheme.name],
        set_={"document": statement.excluded.document},
    ))
    await db.commit()


async def delete_theme(db: AsyncSession, owner_id: UUID, name: str) -> None:
    await db.execute(delete(PersonalTheme).where(
        PersonalTheme.owner_id == owner_id, PersonalTheme.name == name,
    ))
    await db.commit()
