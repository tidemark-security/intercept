"""Store the default timeline density per account."""
from alembic import op
import sqlalchemy as sa

revision = "038_timeline_density"
down_revision = "037_personal_themes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # On fresh installs the baseline creates user_accounts from current metadata.
    op.add_column("user_accounts", sa.Column(
        "default_timeline_density", sa.String(7),
        sa.CheckConstraint("default_timeline_density IN ('row', 'compact', 'full')",
                           name="ck_user_accounts_timeline_density"),
        nullable=False, server_default="full",
    ), if_not_exists=True)


def downgrade() -> None:
    op.drop_column("user_accounts", "default_timeline_density")
