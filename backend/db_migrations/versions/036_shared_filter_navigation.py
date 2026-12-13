"""Allow shared filters from every queue to be pinned to navigation."""

from alembic import op


revision = "036_shared_filter_navigation"
down_revision = "035_saved_filter_pin_order"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_saved_queue_filters_navigation", "saved_queue_filters", type_="check")
    op.create_check_constraint(
        "ck_saved_queue_filters_navigation",
        "saved_queue_filters",
        "navigation_icon IS NULL OR scope = 'organization'",
    )


def downgrade() -> None:
    op.execute("""
        UPDATE saved_queue_filters
        SET navigation_icon = NULL, navigation_position = NULL
        WHERE queue <> 'alerts' AND navigation_icon IS NOT NULL
    """)
    op.drop_constraint("ck_saved_queue_filters_navigation", "saved_queue_filters", type_="check")
    op.create_check_constraint(
        "ck_saved_queue_filters_navigation",
        "saved_queue_filters",
        "navigation_icon IS NULL OR (scope = 'organization' AND queue = 'alerts')",
    )
