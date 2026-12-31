"""Store named colour themes per account."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "037_personal_themes"
down_revision = "036_shared_filter_navigation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "personal_themes",
        sa.Column("owner_id", sa.Uuid(), sa.ForeignKey("user_accounts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("name", sa.String(80), primary_key=True),
        sa.Column("document", JSONB(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("personal_themes")
