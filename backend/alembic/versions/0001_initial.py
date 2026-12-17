"""initial schema

Revision ID: 0001
Revises:
Create Date: 2026-11-03
"""
import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "teachers",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("is_demo", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("created_at", TS, nullable=False),
    )
    op.create_index("ix_teachers_email", "teachers", ["email"], unique=True)

    op.create_table(
        "classrooms",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("teacher_id", sa.Integer, sa.ForeignKey("teachers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("class_level", sa.Integer, nullable=False),
        sa.Column("join_code", sa.String(16), nullable=False),
        sa.Column("is_demo", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("created_at", TS, nullable=False),
    )
    op.create_index("ix_classrooms_teacher_id", "classrooms", ["teacher_id"])
    op.create_index("ix_classrooms_join_code", "classrooms", ["join_code"], unique=True)

    op.create_table(
        "students",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("display_name", sa.String(30), nullable=False),
        sa.Column("avatar", sa.String(50), nullable=False),
        sa.Column("class_level", sa.Integer, nullable=False),
        sa.Column("language", sa.String(5), nullable=False),
        sa.Column("classroom_id", sa.Integer, sa.ForeignKey("classrooms.id", ondelete="SET NULL"), nullable=True),
        sa.Column("device_token_hash", sa.String(64), nullable=False),
        sa.Column("is_demo", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("created_at", TS, nullable=False),
    )
    op.create_index("ix_students_classroom_id", "students", ["classroom_id"])

    op.create_table(
        "lessons",
        sa.Column("id", sa.String(100), primary_key=True),
        sa.Column("class_level", sa.Integer, nullable=False),
        sa.Column("subject", sa.String(20), nullable=False),
        sa.Column("topic_key", sa.String(100), nullable=False),
        sa.Column("teaches_language", sa.String(5), nullable=True),
        sa.Column("data", sa.JSON, nullable=False),
    )
    op.create_index("ix_lessons_class_level", "lessons", ["class_level"])
    op.create_index("ix_lessons_subject", "lessons", ["subject"])

    op.create_table(
        "groups",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("classroom_id", sa.Integer, sa.ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
    )
    op.create_index("ix_groups_classroom_id", "groups", ["classroom_id"])

    op.create_table(
        "group_members",
        sa.Column("group_id", sa.Integer, sa.ForeignKey("groups.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("student_id", sa.String(36), sa.ForeignKey("students.id", ondelete="CASCADE"), primary_key=True),
    )

    op.create_table(
        "assignments",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("classroom_id", sa.Integer, sa.ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", sa.String(100), sa.ForeignKey("lessons.id", ondelete="CASCADE"), nullable=False),
        sa.Column("group_id", sa.Integer, sa.ForeignKey("groups.id", ondelete="CASCADE"), nullable=True),
        sa.Column("due_date", sa.Date, nullable=True),
        sa.Column("created_at", TS, nullable=False),
    )
    op.create_index("ix_assignments_classroom_id", "assignments", ["classroom_id"])

    op.create_table(
        "learning_events",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("event_id", sa.String(36), nullable=False, unique=True),
        sa.Column("student_id", sa.String(36), sa.ForeignKey("students.id", ondelete="CASCADE"), nullable=False),
        sa.Column("type", sa.String(30), nullable=False),
        sa.Column("lesson_id", sa.String(100), nullable=True),
        sa.Column("question_id", sa.String(50), nullable=True),
        sa.Column("answer", sa.String(500), nullable=True),
        sa.Column("correct", sa.Boolean, nullable=True),
        sa.Column("misconception", sa.String(100), nullable=True),
        sa.Column("occurred_at", TS, nullable=False),
        sa.Column("received_at", TS, nullable=False),
    )
    op.create_index("ix_learning_events_student_id", "learning_events", ["student_id"])

    op.create_table(
        "lesson_progress",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("student_id", sa.String(36), sa.ForeignKey("students.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lesson_id", sa.String(100), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("attempts", sa.Integer, nullable=False),
        sa.Column("answered", sa.Integer, nullable=False),
        sa.Column("correct", sa.Integer, nullable=False),
        sa.Column("mastery", sa.Float, nullable=False),
        sa.Column("last_activity", TS, nullable=True),
        sa.UniqueConstraint("student_id", "lesson_id"),
    )
    op.create_index("ix_lesson_progress_student_id", "lesson_progress", ["student_id"])


def downgrade() -> None:
    for t in ("lesson_progress", "learning_events", "assignments", "group_members", "groups", "lessons",
              "students", "classrooms", "teachers"):
        op.drop_table(t)
