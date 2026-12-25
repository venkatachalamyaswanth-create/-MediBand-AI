"""Initial MediBand AI schema.

This bootstrap migration creates the SQLAlchemy metadata for the initial prototype.
Future schema changes should be generated as explicit Alembic revisions.
"""
from alembic import op

from app.db import Base
from app import models  # noqa: F401 - register all mapped classes

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    Base.metadata.create_all(bind=op.get_bind())


def downgrade():
    Base.metadata.drop_all(bind=op.get_bind())
