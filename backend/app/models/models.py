import re
import json
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any, Union, Literal, TypeAlias, Generic, TypeVar
from uuid import UUID, uuid4

from sqlmodel import SQLModel, Field, Relationship, Column
from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    Index,
    Sequence,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.types import TypeDecorator
from pydantic import BaseModel, ConfigDict, AwareDatetime, EmailStr, StrictInt, computed_field, field_validator, model_validator
from app.core.filename_safety import sanitize_attachment_filename
from app.core.entity_ids import (
    ALERT_PREFIX,
    CASE_PREFIX,
    RUNBOOK_PREFIX,
    TASK_PREFIX,
    format_entity_id,
)
from app.core.password_policy import validate_password_policy
from app.models.enums import (
    CaseStatus,
    Priority,
    CaseRunbookStatus,
    PICERLStage,
    AlertStatus,
    ObservableType,
    TaskStatus,
    TimelineActivityKind,
    ActorType,
    SystemType,
    Protocol,
    UserRole,
    UserStatus,
    SessionRevokedReason,
    UploadStatus,
    SettingType,
    SessionStatus,
    MessageRole,
    AccountType,
    RecommendationStatus,
    TriageDisposition,
    RejectionCategory,
    MessageFeedback,
    ContextCriterionType,
)

# The v0.6.0 migration owns this sequence. Keep it detached from SQLModel metadata so
# the filtered baseline schema in migration 001 cannot create it prematurely.
MCP_OAUTH_GRANT_EPOCH_SEQUENCE = Sequence("mcp_oauth_grant_epoch_seq")

TimelineGraphEntityType = Literal["case", "task"]
TimelineGraphEdgeMarker = Literal["none", "forward", "reverse", "bidirectional"]
LinkTemplateSurface = Literal["entity", "timeline_item"]
LinkTemplateEntityType = Literal["alert", "case", "task"]
LinkTemplateVisibility = Literal["PUBLIC", "PERSONAL"]
LINK_TEMPLATE_DENIED_URL_SCHEMES = {"data", "file", "javascript", "vbscript"}
TimelineGraphOperationType = Literal[
    "add_node",
    "add_group",
    "move_node",
    "resize_node",
    "fit_node",
    "update_node_metadata",
    "remove_node",
    "add_edge",
    "reconnect_edge",
    "remove_edge",
    "update_edge_label",
    "update_edge_metadata",
]


def enum_values(enum_cls):
    return [member.value for member in enum_cls]


def _default_link_template_surfaces() -> List[LinkTemplateSurface]:
    return ["timeline_item"]


def _normalize_link_template_surfaces(value: Any) -> List[LinkTemplateSurface]:
    if value is None:
        value = _default_link_template_surfaces()
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        raise ValueError("surface_scopes must be a list")
    if len(value) != 1:
        raise ValueError("surface_scopes must contain exactly one surface")

    allowed = {"entity", "timeline_item"}
    item = value[0]
    if item not in allowed:
        raise ValueError("surface_scopes may only contain 'entity' or 'timeline_item'")
    return [item]


def _normalize_link_template_entity_types(value: Any) -> Optional[List[LinkTemplateEntityType]]:
    if value is None or value == []:
        return None
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        raise ValueError("entity_types must be a list")

    allowed = {"alert", "case", "task"}
    normalized: List[LinkTemplateEntityType] = []
    for item in value:
        if item not in allowed:
            raise ValueError("entity_types may only contain 'alert', 'case', or 'task'")
        if item not in normalized:
            normalized.append(item)
    return normalized or None


def _validate_link_template_icon_name(value: str) -> str:
    if not re.match(r"^[A-Za-z][A-Za-z0-9]*$", value or ""):
        raise ValueError("icon_name must be a valid icon identifier")
    return value


def _validate_link_template_required_string(value: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("link template fields must not be empty")
    return value.strip()


def _validate_link_template_url_template(value: str) -> str:
    value = _validate_link_template_required_string(value)
    scheme = value.split(":", 1)[0].lower() if ":" in value else ""
    if not scheme or scheme in LINK_TEMPLATE_DENIED_URL_SCHEMES:
        raise ValueError("url_template must use an allowed URL scheme")
    return value


def _normalize_response_tags(value: Any) -> List[str]:
    from app.services.tag_filter_utils import normalize_persisted_tags

    return normalize_persisted_tags(value if isinstance(value, list) else [])


class TimelineGraphDocument(SQLModel):
    nodes: Dict[str, Dict[str, Any]] = Field(default_factory=dict)
    edges: Dict[str, Dict[str, Any]] = Field(default_factory=dict)


class TimelineGraphOperation(SQLModel):
    type: TimelineGraphOperationType
    node_id: Optional[str] = None
    edge_id: Optional[str] = None
    item_id: Optional[str] = None
    position: Optional[Dict[str, float]] = None
    width: Optional[float] = None
    height: Optional[float] = None
    parent_node_id: Optional[str] = None
    source: Optional[str] = None
    target: Optional[str] = None
    source_handle: Optional[str] = None
    target_handle: Optional[str] = None
    label: Optional[str] = None
    marker: Optional[TimelineGraphEdgeMarker] = None


class TimelineGraphPatch(SQLModel):
    base_revision: int = Field(ge=0)
    operations: List[TimelineGraphOperation] = Field(default_factory=list)


class TimelineGraphRead(SQLModel):
    entity_type: TimelineGraphEntityType
    entity_id: int
    graph: TimelineGraphDocument = Field(default_factory=TimelineGraphDocument)
    revision: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    created_by: Optional[str] = None
    updated_by: Optional[str] = None


class TimelineGraphConflictRead(SQLModel):
    graph: TimelineGraphRead
    conflicting_operation_indexes: List[int] = Field(default_factory=list)


USERNAME_REGEX = re.compile(r"^[a-z0-9._@-]{3,1024}$")


class InetType(TypeDecorator):
    """Portable INET implementation for Postgres + SQLite."""

    impl = String(45)
    cache_ok = True

    def load_dialect_impl(self, dialect):  # type: ignore[override]
        if dialect.name == "postgresql":
            from sqlalchemy.dialects.postgresql import INET  # type: ignore

            return dialect.type_descriptor(INET())  # type: ignore[arg-type]
        return dialect.type_descriptor(String(45))  # type: ignore[arg-type]


class UTCDateTime(TypeDecorator):
    """Timezone-aware DateTime that round-trips cleanly on SQLite."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def load_dialect_impl(self, dialect):  # type: ignore[override]
        if dialect.name == "sqlite":
            return dialect.type_descriptor(String(64))  # type: ignore[arg-type]
        return dialect.type_descriptor(DateTime(timezone=True))  # type: ignore[arg-type]

    def process_bind_param(self, value, dialect):  # type: ignore[override]
        if value is None:
            return None
        if isinstance(value, datetime) and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        if dialect.name == "sqlite":
            return value.astimezone(timezone.utc).isoformat()
        return value

    def process_result_value(self, value, dialect):  # type: ignore[override]
        if value is None:
            return None
        if dialect.name == "sqlite":
            return datetime.fromisoformat(value).astimezone(timezone.utc)
        if isinstance(value, datetime) and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value


# Timeline Item Models - strongly typed with first-class attributes
TimelineItemStorage: TypeAlias = Dict[str, Dict[str, Any]]
MAX_TIMELINE_REPLY_DEPTH = 5


def _coerce_timeline_item_storage(value: Any, *, depth: int = 0) -> TimelineItemStorage:
    if depth > MAX_TIMELINE_REPLY_DEPTH:
        raise ValueError(f"Replies cannot be nested more than {MAX_TIMELINE_REPLY_DEPTH} levels deep")
    if value is None:
        return {}
    if isinstance(value, dict):
        if all(isinstance(item, dict) for item in value.values()):
            coerced: TimelineItemStorage = {}
            for key, item in value.items():
                item_copy = dict(item)
                replies = item_copy.get("replies")
                if replies is not None:
                    item_copy["replies"] = _coerce_timeline_item_storage(replies, depth=depth + 1)
                item_id = item_copy.get("id") or str(key)
                item_copy["id"] = str(item_id)
                coerced[str(item_id)] = item_copy
            return coerced
        return {}
    if isinstance(value, list):
        coerced = {}
        for item in value:
            if not isinstance(item, dict):
                continue
            item_copy = dict(item)
            item_id = item_copy.get("id")
            if not item_id:
                continue
            replies = item_copy.get("replies")
            if replies is not None:
                item_copy["replies"] = _coerce_timeline_item_storage(replies, depth=depth + 1)
            coerced[str(item_id)] = item_copy
        return coerced
    return {}


class ItemBase(SQLModel):
    """Base class for all timeline items."""

    id: Optional[str] = Field(default=None, description="Unique identifier for timeline item")
    type: str = Field(description="Type of timeline item")
    description: Optional[str] = Field(default=None, description="Free text description of the timeline item")
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc), 
        description="Timestamp when item was created",
        sa_column=Column(DateTime(timezone=True))
    )
    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc), 
        description="Timestamp when event occurred",
        sa_column=Column(DateTime(timezone=True))
    )
    created_by: Optional[str] = Field(default=None, description="User who created this timeline item")
    tags: Optional[List[str]] = Field(default_factory=list)
    flagged: bool = Field(default=False, description="Whether this item is flagged as significant")
    highlighted: bool = Field(default=False, description="Whether this item is highlighted for attention")
    enrichment_status: Optional[str] = Field(default=None, description="Background enrichment status")
    enrichment_task_id: Optional[str] = Field(
        default=None,
        description="Linked pgqueuer job id for the active enrichment task",
    )
    enrichments: Optional[Dict[str, Any]] = Field(
        default_factory=dict,
        description="Provider enrichment payloads keyed by provider identifier",
    )
    # Reply support: parent_id references another timeline item's id for threaded conversations
    parent_id: Optional[str] = Field(default=None, description="ID of parent timeline item for replies (null for top-level items)")
    # Replies use the same ID-keyed object shape as top-level timeline items.
    replies: Optional[TimelineItemStorage] = Field(
        default_factory=dict,
        description="Optional nested timeline items as replies (typed in Union definitions)",
    )
    audit: Optional["TimelineItemAudit"] = Field(
        default=None,
        description="Response-only audit metadata dynamically coalesced from audit logs",
    )

    @field_validator("replies", mode="before")
    @classmethod
    def coerce_replies(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class TimelineItemAudit(SQLModel):
    """Response-only audit metadata for timeline items."""

    edited: bool = False


class DeletedItem(SQLModel):
    """Response-only tombstone for deleted timeline items."""

    id: str
    type: Literal["_deleted"] = "_deleted"
    deleted_at: datetime = Field(sa_column=Column(DateTime(timezone=True)))
    deleted_by: str
    original_type: str
    original_timestamp: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    original_created_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    original_created_by: Optional[str] = None
    parent_id: Optional[str] = None
    replies: Optional[TimelineItemStorage] = Field(default_factory=dict)

    @field_validator("replies", mode="before")
    @classmethod
    def coerce_replies(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class NoteItem(ItemBase):
    """Timeline item for notes/comments."""

    type: Literal["note"] = "note"  # type: ignore
    activity_kind: Optional[TimelineActivityKind] = Field(
        default=None,
        description="Server-assigned activity recorded by this timeline note",
        schema_extra={"json_schema_extra": {"readOnly": True}},
    )

    @field_validator("activity_kind", mode="before")
    @classmethod
    def normalize_activity_kind(cls, value: Any) -> TimelineActivityKind | None:
        if value is None:
            return None
        try:
            return TimelineActivityKind(value)
        except (TypeError, ValueError):
            return None


class AttachmentItem(ItemBase):
    """Timeline item for file attachments."""

    type: Literal["attachment"] = "attachment"  # type: ignore
    
    # Display metadata
    file_name: Optional[str] = None       # Original filename for display
    mime_type: Optional[str] = None       # MIME type (detected server-side)
    file_size: Optional[int] = None       # File size in bytes
    
    # Storage metadata (NEW)
    storage_key: Optional[str] = Field(
        default=None,
        description="Object storage key (e.g., alerts/123/attachments/abc/uuid.pdf)"
    )
    upload_storage_key: Optional[str] = Field(
        default=None,
        description="Temporary object storage key used while upload is in progress"
    )
    file_hash: Optional[str] = Field(
        default=None,
        description="SHA256 hash of file content for integrity verification"
    )
    uploaded_by: Optional[str] = Field(
        default=None,
        description="Username of user who uploaded the file"
    )
    uploaded_by_user_id: Optional[str] = Field(
        default=None,
        description="Stable user ID of user who uploaded the file"
    )
    upload_status: UploadStatus = Field(
        default=UploadStatus.COMPLETE,
        description="Current upload state"
    )
    
    # Legacy support
    url: Optional[str] = None  # External URL for non-storage attachments


class TTPItem(ItemBase):
    """Timeline item for linking to MITRE ATT&CK TTPs."""

    type: Literal["ttp"] = "ttp"  # type: ignore
    # TTP-specific fields
    mitre_id: Optional[str] = None  # e.g., "T1059"
    title: Optional[str] = None  # e.g., "Command and Scripting Interpreter"
    url: Optional[str] = None  # Link to MITRE ATT&CK page
    tactic: Optional[str] = None  # e.g., "Execution"
    technique: Optional[str] = None  # e.g., "Command and Scripting Interpreter"
    mitre_description: Optional[str] = None  # Official MITRE ATT&CK description


class SystemItem(ItemBase):
    """Timeline item for affected systems (e.g. servers, workstations)."""

    type: Literal["system"] = "system"  # type: ignore
    hostname: Optional[str] = None
    ip_address: Optional[str] = None
    system_type: Optional[SystemType] = None
    cmdb_id: Optional[str] = None  # Reference to CMDB (e.g. ServiceNow)
    
    # System characterization flags
    is_critical: bool = Field(default=False, description="Critical business system")
    is_internet_facing: bool = Field(default=False, description="System exposed to internet")
    is_high_risk: bool = Field(default=False, description="System poses elevated security risk")
    is_legacy: bool = Field(default=False, description="Legacy/end-of-life system")
    is_privileged: bool = Field(default=False, description="System with elevated privileges/access")


class ActorItemBase(ItemBase):
    """Fields shared by normalized actor timeline items."""

    # Optional for inbound API requests; identifying fields are used to create an
    # actor on first sighting when the normalized database reference is absent.
    actor_id: Optional[int] = None
    # Optional content hash pins the timeline entry to a historical actor view.
    snapshot_hash: Optional[str] = None

    # Denormalized response fields (the server normalizes them on write).
    name: Optional[str] = None
    title: Optional[str] = None
    org: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None


class InternalActorItem(ActorItemBase):
    """Timeline item for tracking internal actors (employees, contractors)."""

    type: Literal["internal_actor"] = "internal_actor"  # type: ignore
    # Internal actor specific fields
    user_id: Optional[str] = None  # UPN, samaccountname, etc.
    manager_id: Optional[int] = None  # Reference to another internal actor
    
    # Actor characterization flags
    is_vip: bool = Field(default=False, description="High-profile individual (executive, board member)")
    is_privileged: bool = Field(default=False, description="User with elevated system privileges")
    is_high_risk: bool = Field(default=False, description="User poses elevated security risk")
    is_contractor: bool = Field(default=False, description="External contractor or temporary worker")
    is_service_account: bool = Field(default=False, description="Non-human service or system account")

    @model_validator(mode='after')
    def validate_identity(self) -> 'InternalActorItem':
        """Ensure either actor_id or user_id is provided for internal actors."""
        if self.actor_id is None and not self.user_id:
            raise ValueError(
                "Either 'actor_id' or 'user_id' must be provided for internal actors. "
                "When actor_id is omitted, user_id is used to find or create the actor on first sighting."
            )
        return self


class ExternalActorItem(ActorItemBase):
    """Timeline item for tracking external actors (customers, vendors, partners)."""

    type: Literal["external_actor"] = "external_actor"  # type: ignore
    @model_validator(mode='after')
    def validate_identity(self) -> 'ExternalActorItem':
        """Ensure either actor_id or name is provided for external actors."""
        if self.actor_id is None and not self.name:
            raise ValueError(
                "Either 'actor_id' or 'name' must be provided for external actors. "
                "When actor_id is omitted, name (and optionally org) are used to find or create the actor on first sighting."
            )
        return self


class ThreatActorItem(ActorItemBase):
    """Timeline item for tracking threat actors (malicious external entities)."""

    type: Literal["threat_actor"] = "threat_actor"  # type: ignore
    # Threat actor specific fields
    tag_id: Optional[str] = None  # Threat intelligence tag/identifier
    confidence: Optional[int] = None  # 0-100 confidence in identity

    @model_validator(mode='after')
    def validate_identity(self) -> 'ThreatActorItem':
        """Ensure either actor_id or identifying fields are provided for threat actors."""
        if self.actor_id is None and not (self.name or self.tag_id):
            raise ValueError(
                "Either 'actor_id', 'name', or 'tag_id' must be provided for threat actors. "
                "When actor_id is omitted, name/tag_id are used to find or create the actor on first sighting."
            )
        return self


class ObservableItem(ItemBase):
    """Timeline item for observables (IOCs)."""

    type: Literal["observable"] = "observable"  # type: ignore
    # Observable-specific fields
    observable_type: Optional[ObservableType] = None
    observable_value: Optional[str] = None


class LinkItem(ItemBase):
    """Timeline item for links/URLs."""

    type: Literal["link"] = "link"  # type: ignore
    # Link-specific fields
    url: Optional[str] = None


class LinkedTimelineItemBase(ItemBase):
    """Fields shared by timeline links to first-class entities."""

    title: Optional[str] = None
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    entity_description: Optional[str] = Field(
        default=None,
        description="Description from the linked entity; distinct from the timeline link description",
    )
    source_timeline_items: Optional[TimelineItemStorage] = Field(
        default=None,
        description=(
            "Timeline items from the linked entity "
            "(populated on read with include_linked_timelines=true)"
        ),
    )

    @field_validator("source_timeline_items", mode="before")
    @classmethod
    def coerce_source_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class AlertItem(LinkedTimelineItemBase):
    """Timeline item for alerts linked to the case."""

    type: Literal["alert"] = "alert"  # type: ignore
    # Alert-specific fields
    # Use alert primary key (alerts.id)
    alert_id: Optional[int] = None
    status: Optional[AlertStatus] = None


class CaseItem(LinkedTimelineItemBase):
    """Timeline item for linking to another case."""

    type: Literal["case"] = "case"  # type: ignore
    # Case-specific fields
    case_id: int
    status: Optional[CaseStatus] = None


class TaskItem(LinkedTimelineItemBase):
    """Timeline item for tasks."""

    type: Literal["task"] = "task"  # type: ignore
    # Task-specific fields
    task_id: Optional[int] = None
    task_human_id: Optional[str] = None
    status: Optional[TaskStatus] = None
    due_date: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True))
    )
    picerl_stage: Optional[PICERLStage] = None
    source_runbook: Optional[int] = None


class ForensicArtifactItem(ItemBase):
    """Timeline item for forensic artifacts."""

    type: Literal["forensic_artifact"] = "forensic_artifact"  # type: ignore
    # Forensic artifact-specific fields
    hash: Optional[str] = None  # File hash
    hash_type: Optional[str] = None  # e.g. 'md5', 'sha256'
    url: Optional[str] = None  # Evidence location


class EmailItem(ItemBase):
    """Timeline item for email communications."""

    type: Literal["email"] = "email"  # type: ignore
    # Email-specific fields
    sender: Optional[str] = None
    recipient: Optional[str] = None
    subject: Optional[str] = None
    message_id: Optional[str] = None


class NetworkTrafficItem(ItemBase):
    """Timeline item for network traffic events."""

    type: Literal["network_traffic"] = "network_traffic"  # type: ignore
    # Network traffic-specific fields
    source_ip: Optional[str] = None
    destination_ip: Optional[str] = None
    source_port: Optional[int] = None
    destination_port: Optional[int] = None
    protocol: Optional[Protocol] = None
    bytes_sent: Optional[int] = None
    bytes_received: Optional[int] = None
    duration: Optional[int] = None  # Duration in seconds


class ProcessItem(ItemBase):
    """Timeline item for process execution events."""

    type: Literal["process"] = "process"  # type: ignore
    # Process-specific fields
    process_name: Optional[str] = None
    process_id: Optional[int] = None
    parent_process_id: Optional[int] = None
    command_line: Optional[str] = None
    user_account: Optional[str] = None
    duration: Optional[int] = None  # Duration in seconds
    exit_code: Optional[int] = None


class ProcessTreeNode(SQLModel):
    """One process instance observed in a snapshot."""

    id: str = Field(min_length=1, description="Process instance ID unique within the snapshot")
    parent_id: Optional[str] = Field(default=None, description="Parent instance ID within the snapshot")
    process_name: str = Field(min_length=1)
    process_id: StrictInt = Field(ge=0, le=4294967295, description="Operating system process ID")
    command_line: Optional[str] = None
    user_account: Optional[str] = None
    started_at: Optional[AwareDatetime] = None
    status: Optional[Literal["running", "exited"]] = None
    is_alert_source: bool = False
    verdict: Optional[Literal["benign", "suspicious", "malicious"]] = None
    verdict_reason: Optional[str] = None
    image_path: Optional[str] = None
    integrity_level: Optional[str] = None
    signer: Optional[str] = None
    is_signed: Optional[bool] = None
    sha256: Optional[str] = None
    network_connections: Optional[StrictInt] = Field(default=None, ge=0)
    file_writes: Optional[StrictInt] = Field(default=None, ge=0)

    @field_validator("id", "parent_id", "process_name")
    @classmethod
    def reject_blank_values(cls, value: Optional[str]) -> Optional[str]:
        if value is not None and not value.strip():
            raise ValueError("Value must not be blank")
        return value


class ProcessTreeItem(ItemBase):
    """Process forest captured at the timeline item's timestamp."""

    type: Literal["process_tree"] = "process_tree"  # type: ignore
    timestamp: AwareDatetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="Timestamp when the process snapshot was captured",
    )
    hostname: Optional[str] = None
    processes: List[ProcessTreeNode]

    @field_validator("processes")
    @classmethod
    def validate_forest(cls, processes: List[ProcessTreeNode]) -> List[ProcessTreeNode]:
        parent_by_id = {process.id: process.parent_id for process in processes}
        if len(parent_by_id) != len(processes):
            raise ValueError("Process instance IDs must be unique within a snapshot")

        checked: set[str] = set()
        for process in processes:
            chain: set[str] = set()
            node_id: Optional[str] = process.id
            while node_id is not None and node_id not in checked:
                if node_id not in parent_by_id:
                    raise ValueError(f"Parent process {node_id!r} is missing from the snapshot")
                if node_id in chain:
                    raise ValueError(f"Process ancestry contains a cycle at {node_id!r}")
                chain.add(node_id)
                node_id = parent_by_id[node_id]
            checked.update(chain)

        return processes


class AIAgentItem(ItemBase):
    """An observed action attributed to an AI agent or its harness."""

    type: Literal["ai_agent"] = "ai_agent"  # type: ignore
    activity: Literal["tool_call", "file_read", "file_write", "shell_command", "other"]
    harness: Optional[str] = Field(
        default=None,
        description="Observed harness identifier, e.g. codex_cli or claude_code. Custom identifiers are accepted.",
    )
    agent_name: Optional[str] = Field(default=None, description="Name of the agent within the harness")
    tool_name: Optional[str] = Field(default=None, description="Observed tool, including tools that read or write files or run commands")
    file_path: Optional[str] = None
    command_line: Optional[str] = None
    endpoint: Optional[str] = Field(default=None, description="Endpoint on which the action was observed")
    source_event_id: Optional[str] = Field(default=None, description="Event identifier in the source telemetry")
    outcome: Optional[Literal["succeeded", "failed", "blocked"]] = None
    exit_code: Optional[int] = None


class AgentSessionEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    time: Optional[str] = None


class AgentSessionMessage(AgentSessionEntry):
    type: Literal["user", "assistant"]
    text: str


class AgentSessionTool(AgentSessionEntry):
    type: Literal["tool"]
    kind: Literal["read", "write", "shell", "call", "other"]
    tool: str = Field(min_length=1)
    target: Optional[str] = None
    outcome: Optional[Literal["Succeeded", "Failed", "Blocked"]] = None
    exit: Optional[StrictInt] = None
    output: Optional[str] = None


class AgentSessionTranscript(BaseModel):
    """Portable session JSON. Times retain their source precision and ordering."""
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    harness: Optional[str] = None
    agent: Optional[str] = None
    source: Optional[str] = None
    user: Optional[str] = None
    userEmail: Optional[str] = None
    model: Optional[str] = None
    started: Optional[str] = None
    ended: Optional[str] = None
    entries: List[Union[AgentSessionMessage, AgentSessionTool]]

    @field_validator("entries")
    @classmethod
    def unique_entry_ids(cls, entries):
        if len({entry.id for entry in entries}) != len(entries):
            raise ValueError("Entry IDs must be unique within a session")
        return entries


class AIAgentSessionItem(ItemBase):
    """A captured agent transcript, independently annotated on an entity timeline."""
    type: Literal["ai_agent_session"] = "ai_agent_session"
    session: AgentSessionTranscript


class RegistryChangeItem(ItemBase):
    """Timeline item for Windows registry modifications."""

    type: Literal["registry_change"] = "registry_change"  # type: ignore
    # Registry-specific fields
    registry_key: Optional[str] = None
    registry_value: Optional[str] = None
    old_data: Optional[str] = None
    new_data: Optional[str] = None
    operation: Optional[str] = None  # CREATE, MODIFY, DELETE
    user_account: Optional[str] = None


# Union types for timeline items
# Note: The 'replies' field in ItemBase stores nested items keyed by item ID.
# The frontend and type generation tools should treat replies as recursive timeline items.

AlertTimelineItem = Union[
    DeletedItem,
    AIAgentItem,
    AIAgentSessionItem,
    InternalActorItem,
    ExternalActorItem,
    ThreatActorItem,
    AttachmentItem,
    CaseItem,
    EmailItem,
    LinkItem,
    NetworkTrafficItem,
    NoteItem,
    ObservableItem,
    ProcessItem,
    ProcessTreeItem,
    RegistryChangeItem,
    SystemItem,
    TTPItem,
]

CaseTimelineItem = Union[
    DeletedItem,
    AIAgentItem,
    AIAgentSessionItem,
    InternalActorItem,
    ExternalActorItem,
    ThreatActorItem,
    AlertItem,
    AttachmentItem,
    CaseItem,
    EmailItem,
    ForensicArtifactItem,
    LinkItem,
    NetworkTrafficItem,
    NoteItem,
    ObservableItem,
    ProcessItem,
    ProcessTreeItem,
    RegistryChangeItem,
    SystemItem,
    TaskItem,
    TTPItem,
]

TaskTimelineItem = Union[
    DeletedItem,
    AIAgentItem,
    AIAgentSessionItem,
    InternalActorItem,
    ExternalActorItem,
    ThreatActorItem,
    AttachmentItem,
    CaseItem,
    EmailItem,
    LinkItem,
    NetworkTrafficItem,
    NoteItem,
    ObservableItem,
    ProcessItem,
    ProcessTreeItem,
    RegistryChangeItem,
    SystemItem,
    TTPItem,
]


# Base SQLModel classes that can be used for both API and DB
class CaseBase(SQLModel):
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    priority: Priority = Priority.MEDIUM
    # incident_type: Optional[str] = None
    # affected_systems: Optional[str] = None
    # impact_assessment: Optional[str] = None
    tags: Optional[List[str]] = Field(default_factory=list)


class Case(CaseBase, table=True):
    """Case table model for database."""

    __tablename__ = "cases"  # type: ignore

    id: Optional[int] = Field(default=None, primary_key=True)
    status: CaseStatus = Field(default=CaseStatus.NEW)

    # Assignment and ownership
    assignee: Optional[str] = Field(default=None, max_length=100)
    created_by: str = Field(max_length=100)

    # Timestamps
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    closed_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True))
    )

    # Timeline items stored as JSONB for flexibility
    timeline_items: Optional[TimelineItemStorage] = Field(
        default_factory=dict, sa_column=Column(JSONB)
    )

    # Tags stored as JSON array
    tags: Optional[List[str]] = Field(default_factory=list, sa_column=Column(JSONB))

    # Relationships
    alerts: List["Alert"] = Relationship(back_populates="case")
    tasks: List["Task"] = Relationship(back_populates="case")

    @field_validator("timeline_items", mode="before")
    @classmethod
    def coerce_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class CaseCreate(CaseBase):
    """Schema for creating a case."""
    assignee: Optional[str] = None
    created_at: Optional[datetime] = Field(
        default=None,
        description="Migration-only override for the case creation timestamp",
    )
    closed_at: Optional[datetime] = Field(
        default=None,
        description="Migration-only override for the case closure timestamp",
    )


class CaseAlertClosureUpdate(SQLModel):
    """Per-alert closure status to apply when closing a case."""

    alert_id: int
    status: AlertStatus


class CaseLinkedAlertResolutionRequest(SQLModel):
    """Closure resolutions to apply to selected open alerts linked to a case."""

    alert_updates: List[CaseAlertClosureUpdate]
    note: Optional[str] = None


class CaseUpdate(SQLModel):
    """Schema for updating a case."""

    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    status: Optional[CaseStatus] = None
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    # incident_type: Optional[str] = None
    # affected_systems: Optional[str] = None
    # impact_assessment: Optional[str] = None
    tags: Optional[List[str]] = None
    timeline_items: Optional[Dict[str, CaseTimelineItem]] = None
    closed_at: Optional[datetime] = Field(
        default=None,
        description="Migration-only override for the case closure timestamp",
    )
    # Array of per-alert closure status updates to apply when closing the case
    # Only used when status is being set to CLOSED
    alert_closure_updates: Optional[List[CaseAlertClosureUpdate]] = None
    # Optional markdown note to append to the case timeline when closing the case
    closure_summary: Optional[str] = None

    @field_validator("timeline_items", mode="before")
    @classmethod
    def coerce_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class CaseRead(CaseBase):
    """Schema for reading a case."""

    id: int
    status: CaseStatus
    assignee: Optional[str] = None
    created_by: str
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None
    timeline_items: Optional[Dict[str, CaseTimelineItem]] = None
    tags: Optional[List[str]] = None

    @field_validator("timeline_items", mode="before")
    @classmethod
    def coerce_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)

    @field_validator("tags", mode="before")
    @classmethod
    def normalize_tags_for_response(cls, value: Any) -> List[str]:
        return _normalize_response_tags(value)

    @computed_field
    @property
    def human_id(self) -> str:
        return format_entity_id(self.id, CASE_PREFIX)

class TimelineAuthoringReceipt(SQLModel, table=True):
    """Map a parent-scoped client ID to a timeline item generated by MCP."""

    __tablename__ = "timeline_authoring_receipts"

    entity_type: str = Field(primary_key=True)
    entity_id: int = Field(primary_key=True)
    client_item_id: str = Field(primary_key=True)
    item_id: str
    item_type: str
    owner_id: UUID


class TimelineGraph(SQLModel, table=True):
    """Shared timeline graph layout and link state for cases and tasks."""

    __tablename__ = "timeline_graphs"  # type: ignore
    __table_args__ = (
        UniqueConstraint("entity_type", "entity_id", name="uq_timeline_graphs_entity"),
        Index("ix_timeline_graphs_entity", "entity_type", "entity_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    entity_type: str = Field(max_length=20, sa_column=Column(String(20), nullable=False))
    entity_id: int = Field(nullable=False)
    graph: Dict[str, Any] = Field(default_factory=lambda: {"nodes": {}, "edges": {}}, sa_column=Column(JSONB, nullable=False))
    graph_meta: Dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSONB, nullable=False))
    revision: int = Field(default=0, nullable=False)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(DateTime(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(DateTime(timezone=True)))
    created_by: Optional[str] = Field(default=None, max_length=100)
    updated_by: Optional[str] = Field(default=None, max_length=100)


# Alert models
class AlertBase(SQLModel):
    title: str = Field(min_length=1, max_length=500)
    description: Optional[str] = None
    priority: Priority
    source: Optional[str] = None  # General source field from frontend



class Alert(AlertBase, table=True):
    """Alert table model for database."""

    __tablename__ = "alerts"  # type: ignore

    id: Optional[int] = Field(default=None, primary_key=True)
    status: AlertStatus = Field(default=AlertStatus.NEW)
    priority: Priority = Field(
        default=Priority.MEDIUM,
        sa_column_kwargs={"server_default": text("'MEDIUM'")},
    )

    # Assignment
    assignee: Optional[str] = Field(default=None, max_length=100)
    triaged_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True))
    )
    triage_notes: Optional[str] = Field(default=None)

    # Case relationship
    case_id: Optional[int] = Field(default=None, foreign_key="cases.id")
    case: Optional[Case] = Relationship(back_populates="alerts")
    linked_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True))
    )

    # Timestamps
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )

    # Timeline items stored as JSONB for flexibility
    timeline_items: Optional[TimelineItemStorage] = Field(
        default_factory=dict, sa_column=Column(JSONB)
    )

    # Tags stored as JSON array
    tags: Optional[List[str]] = Field(default_factory=list, sa_column=Column(JSONB))
    
    # Triage recommendation relationship (1:1)
    triage_recommendation: Optional["TriageRecommendation"] = Relationship(
        back_populates="alert",
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "uselist": False}
    )

    @field_validator("timeline_items", mode="before")
    @classmethod
    def coerce_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class AlertCreate(AlertBase):
    """Schema for creating an alert."""
    priority: Priority = Priority.MEDIUM
    created_at: Optional[datetime] = Field(
        default=None,
        description="Migration-only override for the alert creation timestamp",
    )


class AlertUpdate(SQLModel):
    """Schema for updating an alert."""

    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None
    status: Optional[AlertStatus] = None
    # The update service uses exclude_unset so omissions preserve the current priority.
    priority: Priority = Field(default_factory=lambda: Priority.MEDIUM)
    source: Optional[str] = None
    assignee: Optional[str] = Field(None, max_length=100)
    tags: Optional[List[str]] = None


class MatchedContextEntry(SQLModel):
    """Analyst-authored context entry matched to an entity."""

    id: int
    criteria: List[Dict[str, str]] = Field(default_factory=list)
    body: str
    author: str
    expires_at: datetime


class MatchedContextSection(SQLModel):
    """Matched analyst context returned with entity detail payloads."""

    items: List[MatchedContextEntry] = Field(default_factory=list)
    total_count: int = 0
    omitted_count: int = 0


class AlertTriageRequest(SQLModel):
    """Schema for triaging an alert."""

    status: AlertStatus
    triage_notes: Optional[str] = None
    escalate_to_case: bool = False
    case_title: Optional[str] = None
    case_description: Optional[str] = None


AlertBulkAction = Literal[
    "update",
    "update_status",
    "link_case",
    "create_case",
    "close_duplicate",
    "add_tags",
    "assign",
]


BulkStatus = TypeVar("BulkStatus", CaseStatus, TaskStatus)


class EntityBulkUpdate(SQLModel, Generic[BulkStatus]):
    entity_ids: List[int] = Field(min_length=1, max_length=200)
    status: Optional[BulkStatus] = None
    assignee: Optional[str] = Field(default=None, max_length=100)
    tags: Optional[List[str]] = None
    note: Optional[str] = None

    @model_validator(mode="after")
    def validate_changes(self):
        if not (self.status or self.assignee or self.tags or (self.note or "").strip()):
            raise ValueError("At least one status, assignee, tag, or note is required")
        return self


class CaseBulkUpdate(EntityBulkUpdate[CaseStatus]):
    """Apply optional status, assignee, tags and a note to the selected cases."""


class TaskBulkUpdate(EntityBulkUpdate[TaskStatus]):
    """Apply optional status, assignee, tags and a note to the selected tasks."""


class BulkUpdateResult(SQLModel):
    updated_count: int


class AlertBulkActionRequest(SQLModel):
    """Schema for supported bulk alert actions."""

    alert_ids: List[int] = Field(min_length=1, max_length=200)
    action: AlertBulkAction
    status: Optional[AlertStatus] = None
    disposition: Optional[TriageDisposition] = None
    case_id: Optional[int] = None
    case_title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    case_description: Optional[str] = None
    tags: Optional[List[str]] = None
    assignee: Optional[str] = Field(default=None, max_length=100)
    duplicate_target_case_id: Optional[int] = None
    duplicate_target_alert_id: Optional[int] = None
    note: Optional[str] = None

    @model_validator(mode="after")
    def validate_action_payload(self) -> "AlertBulkActionRequest":
        if self.action == "update_status" and self.status is None and self.disposition is None:
            raise ValueError("status or disposition is required for update_status")
        if self.action == "update" and not (
            self.status or self.disposition or self.assignee or self.tags or (self.note or "").strip()
        ):
            raise ValueError("At least one status, assignee, tag, or note is required for update")
        if self.action == "update" and (
            self.status == AlertStatus.CLOSED_DUPLICATE
            or self.disposition == TriageDisposition.DUPLICATE
        ):
            raise ValueError("Use close_duplicate to close alerts as duplicates")
        if (
            self.action == "update_status"
            and (
                self.status == AlertStatus.CLOSED_DUPLICATE
                or self.disposition == TriageDisposition.DUPLICATE
            )
            and not (self.duplicate_target_case_id or self.duplicate_target_alert_id)
        ):
            raise ValueError(
                "duplicate_target_case_id or duplicate_target_alert_id is required when closing duplicates"
            )
        if self.action == "link_case" and self.case_id is None:
            raise ValueError("case_id is required for link_case")
        if self.action == "create_case" and not self.case_title:
            raise ValueError("case_title is required for create_case")
        if self.action == "close_duplicate" and not (
            self.duplicate_target_case_id or self.duplicate_target_alert_id
        ):
            raise ValueError(
                "duplicate_target_case_id or duplicate_target_alert_id is required for close_duplicate"
            )
        if self.action == "add_tags" and not self.tags:
            raise ValueError("tags are required for add_tags")
        if self.action == "assign" and not self.assignee:
            raise ValueError("assignee is required for assign")
        return self


class AlertBulkActionResponse(SQLModel):
    """Response for bulk alert actions."""

    updated_alerts: List["AlertRead"]
    updated_count: int
    case_id: Optional[int] = None
    case_human_id: Optional[str] = None


class AlertRead(AlertBase):
    """Schema for reading an alert."""

    id: int
    status: AlertStatus
    assignee: Optional[str] = None
    triaged_at: Optional[datetime] = None
    triage_notes: Optional[str] = None
    case_id: Optional[int] = None
    linked_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    timeline_items: Optional[Dict[str, AlertTimelineItem]] = None
    tags: Optional[List[str]] = None
    triage_recommendation: Optional["TriageRecommendationRead"] = None
    context: Optional[MatchedContextSection] = None

    @field_validator("timeline_items", mode="before")
    @classmethod
    def coerce_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)

    @field_validator("tags", mode="before")
    @classmethod
    def normalize_tags_for_response(cls, value: Any) -> List[str]:
        return _normalize_response_tags(value)

    @computed_field
    @property
    def human_id(self) -> str:
        return format_entity_id(self.id, ALERT_PREFIX)


class AlertTriageRun(SQLModel, table=True):
    """The context delivered to Langflow for one managed triage run."""

    __tablename__ = "alert_triage_runs"  # type: ignore

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    alert_id: int = Field(foreign_key="alerts.id", ondelete="CASCADE", index=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    summary_principal_id: Optional[UUID] = None
    context_snapshot: Optional[Dict[str, Any]] = Field(
        default=None, sa_column=Column(JSONB(none_as_null=True))
    )


# Triage Recommendation model
class TriageRecommendation(SQLModel, table=True):
    """AI-generated triage recommendation for an alert (one per alert)."""
    
    __tablename__ = "triage_recommendations"  # type: ignore
    
    # Primary key
    id: Optional[int] = Field(default=None, primary_key=True)
    
    # Foreign key to alert (1:1 relationship)
    alert_id: int = Field(foreign_key="alerts.id", unique=True, index=True)
    alert: Optional[Alert] = Relationship(back_populates="triage_recommendation")
    triage_run_id: Optional[UUID] = None
    
    # Recommendation details
    disposition: TriageDisposition = Field(sa_column=Column(SAEnum(TriageDisposition)))
    confidence: float = Field(ge=0.0, le=1.0)
    reasoning_bullets: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    recommended_actions: List[Dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSONB))
    recommended_case_runbook_id: Optional[int] = Field(default=None, foreign_key="case_runbooks.id")
    
    # Suggested patches (all optional)
    suggested_status: Optional[AlertStatus] = Field(default=None, sa_column=Column(SAEnum(AlertStatus), nullable=True))
    suggested_priority: Optional[Priority] = Field(default=None, sa_column=Column(SAEnum(Priority), nullable=True))
    suggested_assignee: Optional[str] = Field(default=None, max_length=100)
    suggested_tags_add: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    suggested_tags_remove: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    request_escalate_to_case: bool = Field(default=False)
    
    # Creation tracking
    created_by: str = Field(max_length=100)  # API key identifier
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), index=True)
    )
    
    # Acceptance tracking
    status: RecommendationStatus = Field(
        default=RecommendationStatus.PENDING,
        sa_column=Column(SAEnum(RecommendationStatus), index=True)
    )
    reviewed_by: Optional[str] = Field(default=None, max_length=100)
    reviewed_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True))
    )
    rejection_category: Optional[RejectionCategory] = Field(
        default=None,
        sa_column=Column(SAEnum(RejectionCategory), nullable=True)
    )
    rejection_reason: Optional[str] = Field(default=None, max_length=500)
    applied_changes: List[Dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSONB))
    error_message: Optional[str] = Field(default=None, max_length=1000, description="Error message if triage failed")
    applied_context_entries: List[Dict[str, Any]] = Field(
        default_factory=list,
        sa_column=Column(JSONB),
        description="Analyst context snapshot entries for this recommendation",
    )

    @property
    def context_snapshot_verified(self) -> bool:
        return self.triage_run_id is not None and self.status in {
            RecommendationStatus.PENDING,
            RecommendationStatus.ACCEPTED,
            RecommendationStatus.REJECTED,
            RecommendationStatus.SUPERSEDED,
        }


class TriageRecommendationRead(SQLModel):
    """Schema for reading a triage recommendation."""
    
    id: int
    alert_id: int
    disposition: TriageDisposition
    confidence: float
    reasoning_bullets: List[str] = Field(default_factory=list)
    recommended_actions: List[Any] = Field(
        default_factory=list
    )  # Supports both legacy str and new {title, description} format
    recommended_case_runbook_id: Optional[int] = None
    suggested_status: Optional[AlertStatus] = None
    suggested_priority: Optional[Priority] = None
    suggested_assignee: Optional[str] = None
    suggested_tags_add: List[str] = Field(default_factory=list)
    suggested_tags_remove: List[str] = Field(default_factory=list)
    request_escalate_to_case: bool = False
    created_by: str
    created_at: datetime
    status: RecommendationStatus
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    rejection_category: Optional[RejectionCategory] = None
    rejection_reason: Optional[str] = None
    applied_changes: List[Dict[str, Any]] = Field(default_factory=list)
    error_message: Optional[str] = None
    applied_context_entries: List[Dict[str, Any]] = Field(default_factory=list)
    context_snapshot_verified: bool = False


class RunbookTaskDefinition(SQLModel):
    """Task definition stored inside a case runbook JSONB document."""

    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    picerl_stage: PICERLStage
    relative_due_seconds: Optional[int] = None
    priority: Optional[Priority] = None
    tags: List[str] = Field(default_factory=list)


class RunbookTaskOverride(SQLModel):
    """Per-task override supplied when applying a case runbook."""

    index: int = Field(ge=0)
    selected: bool = True
    assignee: Optional[str] = None
    due_date: Optional[datetime] = Field(default=None, sa_column=Column(DateTime(timezone=True)))


class CaseRunbookBase(SQLModel):
    title: Optional[str] = Field(default=None, max_length=200)
    description: Optional[str] = None
    status: CaseRunbookStatus = Field(default=CaseRunbookStatus.DRAFT)
    case_tags: List[str] = Field(default_factory=list)
    runbook_tasks: List[RunbookTaskDefinition] = Field(default_factory=list)


class CaseRunbook(CaseRunbookBase, table=True):
    """Reusable case work runbook."""

    __tablename__ = "case_runbooks"  # type: ignore
    __table_args__ = (
        Index("ix_case_runbooks_status", "status"),
        Index("ix_case_runbooks_title_normalized", "title_normalized"),
        Index(
            "uq_case_runbooks_active_title_normalized",
            "title_normalized",
            unique=True,
            postgresql_where=text("status != 'DELETED' AND title_normalized IS NOT NULL"),
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    title: Optional[str] = Field(default=None, sa_column=Column(String(200), nullable=True))
    title_normalized: Optional[str] = Field(default=None, max_length=200)
    status: CaseRunbookStatus = Field(
        default=CaseRunbookStatus.DRAFT,
        sa_column=Column(SAEnum(CaseRunbookStatus, name="caserunbookstatus"), nullable=False),
    )
    case_tags: List[str] = Field(default_factory=list, sa_column=Column(JSONB, nullable=False))
    runbook_tasks: List[Dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSONB, nullable=False))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(DateTime(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(DateTime(timezone=True)))
    created_by: str = Field(max_length=100)
    updated_by: str = Field(max_length=100)


class CaseRunbookCreate(CaseRunbookBase):
    status: Optional[CaseRunbookStatus] = None


class CaseRunbookUpdate(SQLModel):
    title: Optional[str] = Field(default=None, max_length=200)
    description: Optional[str] = None
    status: Optional[CaseRunbookStatus] = None
    case_tags: Optional[List[str]] = None
    runbook_tasks: Optional[List[RunbookTaskDefinition]] = None


class CaseRunbookRead(CaseRunbookBase):
    id: int
    title_normalized: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    created_by: str
    updated_by: str

    @field_validator("case_tags", mode="before")
    @classmethod
    def normalize_case_tags_for_response(cls, value: Any) -> List[str]:
        return _normalize_response_tags(value)

    @field_validator("runbook_tasks", mode="after")
    @classmethod
    def normalize_runbook_task_tags_for_response(
        cls, value: List[RunbookTaskDefinition]
    ) -> List[RunbookTaskDefinition]:
        for task in value:
            task.tags = _normalize_response_tags(task.tags)
        return value

    @computed_field
    @property
    def human_id(self) -> str:
        return format_entity_id(self.id, RUNBOOK_PREFIX)


class CaseRunbookApplyRequest(SQLModel):
    task_overrides: List[RunbookTaskOverride] = Field(default_factory=list)


class CaseRunbookApplyTaskWarning(SQLModel):
    index: int
    title: str
    duplicate: bool = False
    reasons: List[str] = Field(default_factory=list)


class CaseRunbookApplyResponse(SQLModel):
    case_id: int
    case_human_id: str
    runbook_id: int
    runbook_human_id: str
    created_task_ids: List[int]
    skipped_task_titles: List[str]
    duplicate_warnings: List[CaseRunbookApplyTaskWarning] = Field(default_factory=list)


class ContextCriterion(SQLModel):
    """Single narrowing criterion for an analyst-authored context entry."""

    type: ContextCriterionType
    value: str = Field(min_length=1, max_length=255)

    @model_validator(mode="after")
    def validate_value(self) -> "ContextCriterion":
        self.value = self.value.strip()
        if not self.value:
            raise ValueError("Criterion value is required")
        return self


class ContextEntry(SQLModel, table=True):
    """Shared analyst-authored context available to matching workflows."""

    __tablename__ = "context_entries"  # type: ignore
    __table_args__ = (
        Index("ix_context_entries_active", "expires_at", "expired_at"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    criteria: List[Dict[str, str]] = Field(default_factory=list, sa_column=Column(JSONB, nullable=False))
    body: str = Field(min_length=1)
    author: str = Field(max_length=100)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(DateTime(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(DateTime(timezone=True)))
    expires_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False, index=True))
    expired_at: Optional[datetime] = Field(default=None, sa_column=Column(DateTime(timezone=True), nullable=True))


class ContextEntryCreate(SQLModel):
    """Schema for creating shared context."""

    criteria: List[ContextCriterion] = Field(default_factory=list)
    body: str = Field(min_length=1, max_length=4000)
    expires_at: datetime


class ContextEntryUpdate(SQLModel):
    """Schema for editing shared context."""

    criteria: Optional[List[ContextCriterion]] = None
    body: Optional[str] = Field(default=None, min_length=1, max_length=4000)
    expires_at: Optional[datetime] = None

    @model_validator(mode="after")
    def validate_has_updates(self) -> "ContextEntryUpdate":
        if not self.model_fields_set.intersection({"criteria", "body", "expires_at"}):
            raise ValueError("At least one editable field must be provided")
        return self


class ContextEntryRead(SQLModel):
    """Schema for reading shared context."""

    id: int
    criteria: List[ContextCriterion] = Field(default_factory=list)
    body: str
    author: str
    created_at: datetime
    updated_at: datetime
    expires_at: datetime
    expired_at: Optional[datetime] = None


class AuditLogBase(SQLModel):
    """Fields shared by persisted audit records and their read schema."""

    event_type: str = Field(max_length=200)
    entity_type: Optional[str] = Field(default=None, max_length=100)
    entity_id: Optional[str] = Field(default=None, max_length=255)
    item_id: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = None
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    performed_by: Optional[str] = Field(default=None, max_length=100)
    performed_at: datetime
    ip_address: Optional[str] = Field(default=None, max_length=100)
    user_agent: Optional[str] = None
    correlation_id: Optional[str] = Field(default=None, max_length=255)


class AuditLog(AuditLogBase, table=True):
    """Unified persisted audit log for all event categories."""

    __tablename__ = "audit_logs"  # type: ignore
    __table_args__ = (
        Index("ix_audit_logs_entity_lookup", "entity_type", "entity_id"),
        Index("ix_audit_logs_event_type", "event_type"),
        Index("ix_audit_logs_performed_by", "performed_by"),
        Index(
            "ix_audit_logs_timeline_coalesce",
            "entity_type",
            "entity_id",
            postgresql_where=text(
                "event_type IN ('timeline.item.updated', 'timeline.item.deleted') AND item_id IS NOT NULL"
            ),
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    performed_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), index=True)
    )


class AuditLogRead(AuditLogBase):
    """Schema for reading persisted audit logs."""

    id: int

    @staticmethod
    def compute_changes(old_value: Optional[str], new_value: Optional[str]) -> List[Dict[str, Any]]:
        """Compute field-level changes from stored snapshots at runtime."""
        if not old_value and not new_value:
            return []

        try:
            before = json.loads(old_value) if old_value else None
            after = json.loads(new_value) if new_value else None
        except (TypeError, json.JSONDecodeError):
            if old_value != new_value:
                return [{"field": "value", "before": old_value, "after": new_value}]
            return []

        if not isinstance(before, dict) or not isinstance(after, dict):
            if before != after:
                return [{"field": "value", "before": before, "after": after}]
            return []

        changes: List[Dict[str, Any]] = []
        for field in sorted(set(before.keys()) | set(after.keys())):
            if before.get(field) != after.get(field):
                changes.append({
                    "field": field,
                    "before": before.get(field),
                    "after": after.get(field),
                })
        return changes


# Response schemas with relationships
class CaseReadWithAlerts(CaseRead):
    """Case with alerts."""

    alerts: List[AlertRead] = Field(default_factory=list)


class AlertReadWithCase(AlertRead):
    """Alert with case information."""

    case: Optional[CaseRead] = None
    triage_context_changed: Optional[bool] = None


# Task models
class TaskBase(SQLModel):
    """Base task model for API and DB."""

    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    priority: Priority = Field(
        default=Priority.MEDIUM,
        sa_column=Column(
            SAEnum(Priority, name="priority", create_type=False)
        )
    )
    due_date: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True))
    )
    picerl_stage: Optional[PICERLStage] = Field(
        default=None,
        sa_column=Column(SAEnum(PICERLStage, name="picerlstage", values_callable=enum_values), nullable=True),
    )


class Task(TaskBase, table=True):
    """Task table model for database."""

    __tablename__ = "tasks"  # type: ignore

    id: Optional[int] = Field(default=None, primary_key=True)
    status: TaskStatus = Field(
        default=TaskStatus.TODO,
        sa_column=Column(
            SAEnum(TaskStatus, name="taskstatus")
        )
    )

    # Assignment and ownership
    assignee: Optional[str] = Field(default=None, max_length=100)
    created_by: str = Field(max_length=100)

    # Case relationship (optional - tasks can be standalone)
    case_id: Optional[int] = Field(default=None, foreign_key="cases.id")
    case: Optional[Case] = Relationship(back_populates="tasks")
    source_runbook: Optional[int] = Field(default=None, foreign_key="case_runbooks.id", index=True)
    linked_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True))
    )

    # Timestamps
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )

    # Timeline items stored as JSONB for flexibility (like alerts/cases)
    timeline_items: Optional[TimelineItemStorage] = Field(
        default_factory=dict, sa_column=Column(JSONB)
    )

    # Tags stored as JSON array
    tags: Optional[List[str]] = Field(default_factory=list, sa_column=Column(JSONB))

    @field_validator("timeline_items", mode="before")
    @classmethod
    def coerce_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class TaskCreate(TaskBase):
    """Schema for creating a task."""
    assignee: Optional[str] = None
    case_id: Optional[int] = None
    status: Optional[TaskStatus] = None
    tags: Optional[List[str]] = None
    created_at: Optional[datetime] = Field(
        default=None,
        description="Migration-only override for the task creation timestamp",
    )


class TaskUpdate(SQLModel):
    """Schema for updating a task."""

    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    priority: Optional[Priority] = None
    assignee: Optional[str] = None
    due_date: Optional[datetime] = None
    picerl_stage: Optional[PICERLStage] = None
    case_id: Optional[int] = None
    source_runbook: Optional[int] = None
    timeline_items: Optional[Dict[str, TaskTimelineItem]] = None
    tags: Optional[List[str]] = None

    @field_validator("timeline_items", mode="before")
    @classmethod
    def coerce_timeline_items(cls, value: Any) -> TimelineItemStorage:
        return _coerce_timeline_item_storage(value)


class TaskRead(TaskBase):
    """Schema for reading a task."""

    id: int
    status: TaskStatus
    assignee: Optional[str] = None
    created_by: str
    case_id: Optional[int] = None
    source_runbook: Optional[int] = None
    linked_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    timeline_items: Optional[Dict[str, TaskTimelineItem]] = None
    tags: Optional[List[str]] = None

    @field_validator("tags", mode="before")
    @classmethod
    def normalize_tags_for_response(cls, value: Any) -> List[str]:
        return _normalize_response_tags(value)

    @computed_field
    @property
    def human_id(self) -> str:
        return format_entity_id(self.id, TASK_PREFIX)


# Normalized Actor models with versioned snapshots
class ActorBase(SQLModel):
    """Shared fields for actor records."""

    actor_type: ActorType
    # For internal actors: stable identity keys (UPN, samaccountname, etc.)
    user_id: Optional[str] = None
    manager_id: Optional[int] = None

    # For external threat actors
    tag_id: Optional[str] = None
    confidence: Optional[int] = None  # 0-100 confidence in identity

    # For external actors: descriptive info
    name: Optional[str] = None
    title: Optional[str] = None
    org: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    
    # Actor characterization flags (for internal actors)
    is_vip: bool = Field(default=False, description="High-profile individual (executive, board member)")
    is_privileged: bool = Field(default=False, description="User with elevated system privileges")
    is_high_risk: bool = Field(default=False, description="User poses elevated security risk")
    is_contractor: bool = Field(default=False, description="External contractor or temporary worker")
    is_service_account: bool = Field(default=False, description="Non-human service or system account")


class Actor(ActorBase, table=True):
    """Canonical Actor entity."""

    __tablename__ = "actors"  # type: ignore
    __table_args__ = (
        # Ensure unique internal actors by (actor_type, user_id)
        UniqueConstraint("actor_type", "user_id", name="uq_actor_internal_user_id"),
        # Ensure unique external actors by (actor_type, name, org)
        UniqueConstraint("actor_type", "name", "org", name="uq_actor_external_identity"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )

    # Relationships
    snapshots: List["ActorSnapshot"] = Relationship(back_populates="actor")


class ActorSnapshot(SQLModel, table=True):
    """Versioned snapshot of an Actor at a point in time."""

    __tablename__ = "actor_snapshots"  # type: ignore
    __table_args__ = (
        UniqueConstraint("actor_id", "snapshot_hash", name="uq_actor_snapshot_hash"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    actor_id: int = Field(foreign_key="actors.id")
    snapshot_hash: str
    # Store the denormalized view used in timelines, immutable per version
    snapshot: Dict[str, Any] = Field(sa_column=Column(JSONB))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )

    # Relationship
    actor: Optional[Actor] = Relationship(back_populates="snapshots")


# ---------------------------------------------------------------------------
# Authentication models & schemas
# ---------------------------------------------------------------------------


TimelineDensity = Literal["row", "compact", "full"]


class UserAccountBase(SQLModel):
    """Base fields shared by all user account types (human and NHI)."""
    username: str = Field(
        regex=USERNAME_REGEX.pattern,
        sa_column=Column(String(1024), unique=True, index=True),
        description="Canonical username (lowercase, unique)",
    )
    role: UserRole = Field(default=UserRole.ANALYST)
    description: Optional[str] = Field(
        default=None,
        max_length=500,
        description="User title (for humans) or purpose description (for NHI accounts)",
    )

    @field_validator("username", mode="before")
    @classmethod
    def _normalize_username(cls, value: str) -> str:
        normalized = str(value).strip().lower()
        if not USERNAME_REGEX.match(normalized):
            raise ValueError(
                "username must be 3-1024 chars and contain lowercase letters, numbers, '.', '_', '@', or '-'"
            )
        return normalized


class UserAccount(UserAccountBase, table=True):
    __tablename__ = "user_accounts"  # type: ignore
    __table_args__ = (
        UniqueConstraint("oidc_issuer", "oidc_subject", name="uq_user_accounts_oidc_identity"),
        CheckConstraint(
            "(oidc_issuer IS NULL AND oidc_subject IS NULL) OR "
            "(oidc_issuer IS NOT NULL AND oidc_subject IS NOT NULL "
            "AND length(btrim(oidc_issuer, E' \\011\\012\\013\\014\\015')) > 0 "
            "AND length(btrim(oidc_subject, E' \\011\\012\\013\\014\\015')) > 0)",
            name="ck_user_accounts_oidc_identity_pair",
        ),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    default_timeline_density: TimelineDensity = Field(
        default="full",
        sa_column=Column(
            String(7), CheckConstraint("default_timeline_density IN ('row', 'compact', 'full')",
                                       name="ck_user_accounts_timeline_density"),
            nullable=False, server_default="full",
        ),
    )
    account_type: AccountType = Field(
        default=AccountType.HUMAN,
        description="Type of account: HUMAN (email/password) or NHI (API key only)",
    )
    # Human-specific fields (required for HUMAN, null for NHI)
    email: Optional[EmailStr] = Field(
        default=None,
        sa_column=Column(String(255), unique=True, index=True, nullable=True),
        description="Optional unique email used for contact and identity metadata",
    )
    password_hash: Optional[str] = Field(
        default=None,
        max_length=256,
        sa_column=Column(String(256), nullable=True),
        description="Argon2id password hash (nullable for OIDC-only HUMAN accounts)",
    )
    oidc_subject: Optional[str] = Field(
        default=None,
        max_length=255,
        sa_column=Column(String(255), nullable=True),
        description="OIDC subject claim for linked SSO identities",
    )
    oidc_issuer: Optional[str] = Field(
        default=None,
        max_length=500,
        sa_column=Column(String(500), nullable=True),
        description="OIDC issuer for linked SSO identities",
    )
    password_updated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    status: UserStatus = Field(default=UserStatus.ACTIVE)
    assignable: bool = Field(
        default=False,
        description="Whether this account can be assigned entity work. Applies to NHI automation accounts.",
    )
    override_timestamps: bool = Field(
        default=False,
        description="Whether this NHI account can override created_at timestamps during migration imports.",
    )
    must_change_password: bool = Field(default=False)
    failed_login_attempts: int = Field(default=0, ge=0)
    lockout_expires_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    last_login_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    credentials_invalidated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime(), nullable=True),
        description=(
            "Credentials issued at or before this time are permanently invalid"
        ),
    )
    created_by_admin_id: Optional[UUID] = Field(
        default=None,
        foreign_key="user_accounts.id",
        description="Admin user responsible for provisioning",
    )

    sessions: List["AuthSession"] = Relationship(back_populates="user")
    reset_requests: List["AdminResetRequest"] = Relationship(
        back_populates="target_user",
        sa_relationship_kwargs={"primaryjoin": "UserAccount.id==AdminResetRequest.target_user_id"},
    )
    issued_reset_requests: List["AdminResetRequest"] = Relationship(
        back_populates="issued_by_admin",
        sa_relationship_kwargs={"primaryjoin": "UserAccount.id==AdminResetRequest.issued_by_admin_id"},
    )
    langflow_sessions: List["LangFlowSession"] = Relationship(back_populates="user")
    api_keys: List["ApiKey"] = Relationship(back_populates="user")
    personal_link_templates: List["PersonalLinkTemplate"] = Relationship(back_populates="user")
    passkey_credentials: List["PasskeyCredential"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"foreign_keys": "[PasskeyCredential.user_id]"},
    )

    @model_validator(mode="after")
    def _validate_account_type_fields(self) -> "UserAccount":
        """Enforce field requirements based on account type."""
        issuer_present = self.oidc_issuer is not None
        subject_present = self.oidc_subject is not None
        invalid_pair = issuer_present != subject_present
        if self.oidc_issuer is not None and self.oidc_subject is not None:
            invalid_pair = (
                not self.oidc_issuer.strip()
                or not self.oidc_subject.strip()
            )
        if invalid_pair:
            raise ValueError(
                "OIDC issuer and subject must be provided together and cannot be blank"
            )

        if self.account_type == AccountType.NHI:
            if self.email is not None:
                raise ValueError("email must be null for NHI accounts")
            if self.password_hash is not None:
                raise ValueError("password_hash must be null for NHI accounts")
            if self.oidc_subject is not None or self.oidc_issuer is not None:
                raise ValueError("oidc identity fields must be null for NHI accounts")
        return self


class AuthSessionBase(SQLModel):
    user_id: UUID = Field(foreign_key="user_accounts.id")
    issued_at: datetime = Field(sa_column=Column(UTCDateTime()))
    last_seen_at: datetime = Field(sa_column=Column(UTCDateTime()))
    expires_at: datetime = Field(sa_column=Column(UTCDateTime()))
    revoked_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    revoked_reason: Optional[SessionRevokedReason] = None
    ip_address: Optional[str] = Field(default=None, sa_column=Column(InetType()))
    user_agent: Optional[str] = Field(default=None, max_length=512)
    correlation_id: Optional[str] = Field(default=None, max_length=128)


class AuthSession(AuthSessionBase, table=True):
    __tablename__ = "auth_sessions"  # type: ignore

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    session_token_hash: str = Field(
        sa_column=Column(String(128), unique=True, index=True),
        description="BLAKE2b hash of the opaque session token",
    )

    user: Optional[UserAccount] = Relationship(back_populates="sessions")


class PasskeyCredentialBase(SQLModel):
    user_id: UUID = Field(foreign_key="user_accounts.id", index=True)
    name: str = Field(min_length=1, max_length=100)
    credential_id: str = Field(
        max_length=2048,
        description="Base64URL encoded WebAuthn credential ID",
    )
    credential_public_key: str = Field(
        max_length=8192,
        description="Base64URL encoded COSE public key bytes",
    )
    sign_count: int = Field(default=0, ge=0)
    transports: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    aaguid: Optional[str] = Field(default=None, max_length=64)
    is_backup_eligible: bool = Field(default=False)
    is_backed_up: bool = Field(default=False)
    last_used_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    revoked_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    revoked_by_admin_id: Optional[UUID] = Field(default=None, foreign_key="user_accounts.id")
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )


class PasskeyCredential(PasskeyCredentialBase, table=True):
    __tablename__ = "passkey_credentials"  # type: ignore
    __table_args__ = (
        UniqueConstraint("credential_id", name="uq_passkey_credentials_credential_id"),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)

    user: Optional[UserAccount] = Relationship(
        back_populates="passkey_credentials",
        sa_relationship_kwargs={"foreign_keys": "PasskeyCredential.user_id"},
    )


class WebAuthnChallenge(SQLModel, table=True):
    __tablename__ = "webauthn_challenges"  # type: ignore
    __table_args__ = (
        Index(
            "ix_webauthn_challenges_source_created",
            "source_fingerprint",
            "created_at",
        ),
        Index(
            "ix_webauthn_challenges_user_fingerprint_created",
            "user_fingerprint",
            "created_at",
        ),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    challenge: str = Field(max_length=512, index=True)
    flow_type: str = Field(max_length=32, index=True)
    user_id: Optional[UUID] = Field(default=None, foreign_key="user_accounts.id", index=True)
    username: Optional[str] = Field(default=None, max_length=64)
    source_fingerprint: Optional[str] = Field(default=None, max_length=64)
    user_fingerprint: Optional[str] = Field(default=None, max_length=64)
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), index=True))
    consumed_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    challenge_metadata: Dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSONB))


class OIDCAuthRequest(SQLModel, table=True):
    __tablename__ = "oidc_auth_requests"  # type: ignore
    __table_args__ = (
        Index(
            "ix_oidc_auth_requests_source_created",
            "source_fingerprint",
            "created_at",
        ),
        Index("ix_oidc_auth_requests_created_at", "created_at"),
    )

    state: str = Field(primary_key=True, max_length=255)
    nonce: str = Field(max_length=255)
    browser_binding_hash: str = Field(max_length=64)
    source_fingerprint: str = Field(max_length=64)
    redirect_to: str = Field(max_length=2048)
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), index=True))
    consumed_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime(), nullable=False),
    )


class PasswordLoginAttempt(SQLModel, table=True):
    """Bounded durable admission ledger for password-login initiations."""

    __tablename__ = "password_login_attempts"  # type: ignore
    __table_args__ = (
        Index(
            "ix_password_login_attempts_source_created",
            "source_fingerprint",
            "created_at",
        ),
        Index("ix_password_login_attempts_created_at", "created_at"),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    source_fingerprint: str = Field(max_length=64)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime(), nullable=False),
    )


class PasswordHashWorkLease(SQLModel, table=True):
    """Short-lived cross-worker reservation for expensive Argon2 work."""

    __tablename__ = "password_hash_work_leases"  # type: ignore
    __table_args__ = (
        Index("ix_password_hash_work_leases_expires_at", "expires_at"),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    work_kind: str = Field(max_length=32)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime(), nullable=False),
    )
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), nullable=False))


class PasswordLoginFailureCounter(SQLModel, table=True):
    """Pending password failures isolated from account authorization locks."""

    __tablename__ = "password_login_failure_counters"  # type: ignore

    user_id: UUID = Field(
        foreign_key="user_accounts.id",
        primary_key=True,
    )
    password_fingerprint: str = Field(max_length=64, primary_key=True)
    failed_attempts: int = Field(default=0, ge=0)
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime(), nullable=False),
    )


class ApiKeyFailureSample(SQLModel, table=True):
    """Durable admission ledger for sampled API-key authentication failures."""

    __tablename__ = "api_key_failure_samples"  # type: ignore
    __table_args__ = (
        Index(
            "ix_api_key_failure_samples_source_created",
            "source_fingerprint",
            "created_at",
        ),
        Index(
            "ix_api_key_failure_samples_failure_created",
            "failure_fingerprint",
            "created_at",
        ),
        Index("ix_api_key_failure_samples_created_at", "created_at"),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    source_fingerprint: str = Field(max_length=64)
    failure_fingerprint: str = Field(max_length=64)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime(), nullable=False),
    )


class AdminResetRequestBase(SQLModel):
    target_user_id: UUID = Field(foreign_key="user_accounts.id")
    issued_by_admin_id: UUID = Field(foreign_key="user_accounts.id")
    token_hash: str = Field(sa_column=Column(String(64), index=True, nullable=False))
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), index=True))
    consumed_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    invalidated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )


class AdminResetRequest(AdminResetRequestBase, table=True):
    __tablename__ = "admin_reset_requests"  # type: ignore

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)

    target_user: Optional[UserAccount] = Relationship(
        back_populates="reset_requests",
        sa_relationship_kwargs={"primaryjoin": "AdminResetRequest.target_user_id==UserAccount.id"},
    )
    issued_by_admin: Optional[UserAccount] = Relationship(
        back_populates="issued_reset_requests",
        sa_relationship_kwargs={"primaryjoin": "AdminResetRequest.issued_by_admin_id==UserAccount.id"},
    )


class PasswordChangeRequest(SQLModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=12)

    @field_validator("new_password")
    @classmethod
    def _validate_new_password(cls, value: str) -> str:
        return validate_password_policy(value)


# ---------------------------------------------------------------------------
# API Key models & schemas
# ---------------------------------------------------------------------------


class ApiKeyBase(SQLModel):
    """Base fields for API keys."""
    name: str = Field(
        min_length=1,
        max_length=100,
        description="User-defined name for this API key",
    )
    expires_at: datetime = Field(
        sa_column=Column(UTCDateTime(), index=True),
        description="Expiration date (required for all API keys)",
    )
    scopes: List[str] = Field(
        default_factory=lambda: [
            "api:admin",
            "api:read",
            "api:write",
            "mcp:access",
        ],
        sa_column=Column(JSONB, nullable=False),
        description="Explicit permissions granted to this API key",
    )


class ApiKey(ApiKeyBase, table=True):
    """API key for programmatic access. Keys inherit the permissions of their owning user."""
    __tablename__ = "api_keys"  # type: ignore

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    user_id: UUID = Field(
        foreign_key="user_accounts.id",
        index=True,
        description="User account that owns this API key",
    )
    prefix: str = Field(
        max_length=12,
        index=True,
        description="First 12 characters of the key (tmi_XXXXXXXX) for identification",
    )
    key_hash: str = Field(
        sa_column=Column(String(128), unique=True, index=True),
        description="BLAKE2b hash of the full API key",
    )
    last_used_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
        description="Last time this key was used for authentication",
    )
    revoked_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
        description="When this key was revoked (null if active)",
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )

    user: Optional[UserAccount] = Relationship(back_populates="api_keys")

class ApiKeyRead(ApiKeyBase):
    """Schema for reading API key metadata (never includes the actual key)."""
    scopes: List[str] = Field(
        description="Explicit permissions granted to this API key",
    )
    id: UUID
    user_id: UUID
    prefix: str
    last_used_at: Optional[datetime]
    revoked_at: Optional[datetime]
    created_at: datetime


class ApiKeyCreateResponse(ApiKeyRead):
    """Response when creating an API key. Includes the full key (shown only once)."""
    key: str = Field(
        description="The full API key (only shown once at creation time)",
    )


# ---------------------------------------------------------------------------
# MCP OAuth models & schemas
# ---------------------------------------------------------------------------


class MCPOAuthClient(SQLModel, table=True):
    """OAuth public client registered for remote MCP access."""

    __tablename__ = "mcp_oauth_clients"  # type: ignore
    __table_args__ = (
        Index("ix_mcp_oauth_clients_client_id", "client_id", unique=True),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    client_id: str = Field(sa_column=Column(String(2048), nullable=False))
    client_name: str = Field(max_length=200)
    client_uri: Optional[str] = Field(default=None, max_length=2048)
    logo_uri: Optional[str] = Field(default=None, max_length=2048)
    redirect_uris: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    scope: str = Field(default="mcp:access", max_length=255)
    grant_types: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    response_types: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    token_endpoint_auth_method: str = Field(default="none", max_length=64)
    contacts: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    jwks_uri: Optional[str] = Field(default=None, max_length=2048)
    client_metadata: Dict[str, Any] = Field(default_factory=dict, sa_column=Column("metadata", JSONB))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    last_seen_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    revoked_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))


class MCPDCRRegistration(SQLModel, table=True):
    """Durable abuse-control record for one dynamic client registration."""

    __tablename__ = "mcp_oauth_dcr_registrations"  # type: ignore
    __table_args__ = (
        Index(
            "ix_mcp_oauth_dcr_registrations_expiry",
            "expires_at",
        ),
        Index(
            "ix_mcp_oauth_dcr_registrations_source_created",
            "source_ip",
            "created_at",
        ),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    client_id: str = Field(
        sa_column=Column(String(2048), nullable=False, unique=True)
    )
    provider_mode: str = Field(max_length=32)
    source_ip: str = Field(max_length=64)
    created_at: datetime = Field(sa_column=Column(UTCDateTime(), nullable=False))
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), nullable=False))
    activated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(UTCDateTime()),
    )


class MCPOAuthAuthorizationCapacity(SQLModel, table=True):
    """Durable reservation for an unauthenticated OAuth authorization flow."""

    __tablename__ = "mcp_oauth_authorization_capacity"  # type: ignore
    __table_args__ = (
        Index(
            "ix_mcp_oauth_authorization_capacity_expiry",
            "expires_at",
        ),
        Index(
            "ix_mcp_oauth_authorization_capacity_client_expiry",
            "client_id",
            "expires_at",
        ),
        Index(
            "ix_mcp_oauth_authorization_capacity_source_expiry",
            "source_ip",
            "expires_at",
        ),
    )

    reservation_id: str = Field(
        sa_column=Column(String(128), primary_key=True, nullable=False)
    )
    client_id: str = Field(sa_column=Column(String(2048), nullable=False))
    provider_mode: str = Field(max_length=32)
    source_ip: str = Field(max_length=64)
    authorization_epoch: int = Field(
        sa_column=Column(BigInteger, nullable=False)
    )
    created_at: datetime = Field(sa_column=Column(UTCDateTime(), nullable=False))
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), nullable=False))


class MCPOAuthClientAssertionJTI(SQLModel, table=True):
    """Durable one-time claim for a FastMCP private_key_jwt assertion."""

    __tablename__ = "mcp_oauth_client_assertion_jtis"  # type: ignore
    __table_args__ = (
        Index(
            "ix_mcp_oauth_client_assertion_jtis_expires_at",
            "expires_at",
        ),
    )

    client_id_hash: str = Field(
        sa_column=Column(String(64), primary_key=True, nullable=False)
    )
    jti_hash: str = Field(
        sa_column=Column(String(64), primary_key=True, nullable=False)
    )
    created_at: datetime = Field(sa_column=Column(UTCDateTime(), nullable=False))
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), nullable=False))


class MCPOAuthPendingAuthorization(SQLModel, table=True):
    """Short-lived browser handoff for a local MCP OAuth authorization request."""

    __tablename__ = "mcp_oauth_pending_authorizations"  # type: ignore

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    client_db_id: UUID = Field(foreign_key="mcp_oauth_clients.id", index=True)
    state: Optional[str] = Field(default=None, max_length=2048)
    scopes: List[str] = Field(default_factory=list, sa_column=Column(JSONB, nullable=False))
    code_challenge: str = Field(max_length=256)
    redirect_uri: str = Field(max_length=2048)
    redirect_uri_provided_explicitly: bool = Field(default=True)
    resource: Optional[str] = Field(default=None, max_length=2048)
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), index=True))
    consumed_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )


class MCPOAuthConsent(SQLModel, table=True):
    """Remembered user authorization for an MCP OAuth client."""

    __tablename__ = "mcp_oauth_consents"  # type: ignore
    __table_args__ = (
        UniqueConstraint("user_id", "client_db_id", "scope", name="uq_mcp_oauth_consent_user_client_scope"),
        Index("ix_mcp_oauth_consents_user", "user_id"),
        Index(
            "ix_mcp_oauth_consents_provider_reference",
            "provider_mode",
            "provider_reference_hash",
        ),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    user_id: UUID = Field(foreign_key="user_accounts.id", index=True)
    client_db_id: UUID = Field(foreign_key="mcp_oauth_clients.id", index=True)
    scope: str = Field(default="mcp:access", max_length=255)
    provider_mode: str = Field(default="local", max_length=32)
    provider_reference_hash: Optional[str] = Field(default=None, max_length=128)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    last_authorized_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    last_authorization_epoch: int = Field(
        default=0,
        sa_column=Column(
            BigInteger,
            nullable=False,
            server_default=text("0"),
        ),
    )
    last_used_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    revoked_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    revocation_epoch: Optional[int] = Field(
        default=None,
        sa_column=Column(BigInteger),
    )


class MCPOAuthProviderGrantReference(SQLModel, table=True):
    """Token-free native-provider family reference for one connected client."""

    __tablename__ = "mcp_oauth_provider_grant_references"  # type: ignore
    __table_args__ = (
        UniqueConstraint(
            "provider_reference_hash",
            name="uq_mcp_oauth_provider_grant_reference_hash",
        ),
        Index(
            "ix_mcp_oauth_provider_grant_references_consent_active",
            "consent_id",
            "revoked_at",
        ),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    consent_id: UUID = Field(foreign_key="mcp_oauth_consents.id", index=True)
    provider_reference_hash: str = Field(max_length=128)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )
    last_used_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    revoked_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))


class MCPOAuthAuthorizationCode(SQLModel, table=True):
    """Short-lived OAuth authorization code for MCP PKCE exchange."""

    __tablename__ = "mcp_oauth_authorization_codes"  # type: ignore

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    code_hash: str = Field(sa_column=Column(String(128), unique=True, index=True))
    client_db_id: UUID = Field(foreign_key="mcp_oauth_clients.id", index=True)
    user_id: UUID = Field(foreign_key="user_accounts.id", index=True)
    redirect_uri: str = Field(max_length=2048)
    code_challenge: str = Field(max_length=256)
    code_challenge_method: str = Field(default="S256", max_length=16)
    scope: str = Field(default="mcp:access", max_length=255)
    resource: str = Field(max_length=2048)
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), index=True))
    consumed_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )


class MCPOAuthToken(SQLModel, table=True):
    """Opaque OAuth access or refresh token for remote MCP access."""

    __tablename__ = "mcp_oauth_tokens"  # type: ignore

    id: UUID = Field(default_factory=uuid4, primary_key=True, index=True)
    token_hash: str = Field(sa_column=Column(String(128), unique=True, index=True))
    token_type: str = Field(max_length=16)
    client_db_id: UUID = Field(foreign_key="mcp_oauth_clients.id", index=True)
    user_id: UUID = Field(foreign_key="user_accounts.id", index=True)
    scope: str = Field(default="mcp:access", max_length=255)
    resource: str = Field(max_length=2048)
    refresh_token_id: Optional[UUID] = Field(default=None, foreign_key="mcp_oauth_tokens.id", index=True)
    rotated_from_token_id: Optional[UUID] = Field(default=None, foreign_key="mcp_oauth_tokens.id")
    expires_at: datetime = Field(sa_column=Column(UTCDateTime(), index=True))
    last_used_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    revoked_at: Optional[datetime] = Field(default=None, sa_column=Column(UTCDateTime()))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime()),
    )


class MCPOAuthClientRead(SQLModel):
    """User-facing connected MCP client metadata."""

    id: UUID
    client_id: str
    client_name: str
    client_uri: Optional[str] = None
    redirect_uris: List[str] = []
    scope: str
    created_at: datetime
    last_authorized_at: datetime
    last_used_at: Optional[datetime] = None


# ---------------------------------------------------------------------------
# File Upload API Models
# ---------------------------------------------------------------------------

class PresignedUploadRequest(SQLModel):
    """Request to generate presigned upload URL."""
    
    filename: str = Field(
        min_length=1,
        max_length=255,
        description="Original filename"
    )
    file_size: int = Field(
        gt=0,
        description="File size in bytes"
    )
    mime_type: str = Field(
        ...,
        description="Client-reported MIME type (validated server-side)"
    )
    description: Optional[str] = Field(
        default=None,
        description="Free text description to store with the attachment",
    )
    timestamp: Optional[datetime] = Field(
        default=None,
        description="Timestamp when the attachment was created or collected",
    )
    tags: Optional[List[str]] = Field(
        default=None,
        description="Tags to store with the attachment",
    )
    
    @field_validator('filename')
    @classmethod
    def sanitize_filename(cls, v: str) -> str:
        """Remove path components while preserving legitimate filename dots."""
        return sanitize_attachment_filename(v)


class PresignedUploadResponse(SQLModel):
    """Response with presigned upload URL and metadata."""
    
    item_id: str = Field(description="Timeline item ID created for this upload")
    upload_url: str = Field(description="Presigned PUT URL for direct upload to storage")
    storage_key: str = Field(description="Temporary object storage key targeted by the presigned upload URL")
    expires_at: datetime = Field(description="URL expiration timestamp")
    max_file_size: int = Field(description="Maximum allowed file size in bytes")


class AttachmentLimitsRead(SQLModel):
    """Effective attachment upload and preview limits."""

    max_upload_size_mb: int = Field(description="Maximum attachment upload size in megabytes")
    max_upload_size_bytes: int = Field(description="Maximum attachment upload size in bytes")
    max_image_preview_size_mb: int = Field(description="Maximum image attachment preview size in megabytes")
    max_image_preview_size_bytes: int = Field(description="Maximum image attachment preview size in bytes")
    max_text_preview_size_mb: int = Field(description="Maximum text attachment preview size in megabytes")
    max_text_preview_size_bytes: int = Field(description="Maximum text attachment preview size in bytes")


class AttachmentStatusUpdate(SQLModel):
    """Update attachment upload status."""
    
    status: UploadStatus = Field(description="New upload status")
    file_hash: Optional[str] = Field(
        default=None,
        description="SHA256 hash of uploaded file (for verification)"
    )


class PresignedDownloadResponse(SQLModel):
    """Response with presigned download URL."""
    
    download_url: str = Field(description="Presigned GET URL for direct download from storage")
    filename: str = Field(description="Original filename for download")
    mime_type: str = Field(description="MIME type for Content-Type header")
    file_size: int = Field(description="File size in bytes")
    expires_at: datetime = Field(description="URL expiration timestamp")


# Link Template Models
class LinkTemplateDefinition(SQLModel):
    """Portable definition shared by public and personal link templates."""
    
    template_id: str = Field(
        index=True,
        max_length=100,
        description="Unique identifier for this template type (e.g., 'virustotal-domain')"
    )
    name: str = Field(
        max_length=200,
        description="Human-readable name of the link template"
    )
    icon_name: str = Field(
        max_length=100,
        description="Lucide or custom icon identifier (e.g., 'Link2', 'VirusTotalIcon')"
    )
    tooltip_template: str = Field(
        description="Tooltip text with {{variable}} placeholders for interpolation"
    )
    url_template: str = Field(
        description="URL template with {{variable}} placeholders for interpolation"
    )
    field_names: Optional[List[str]] = Field(
        default=None,
        description="Array of field names this template applies to"
    )
    conditions: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Object of field/value pairs that must match"
    )
    surface_scopes: List[LinkTemplateSurface] = Field(
        default_factory=_default_link_template_surfaces,
        min_length=1,
        max_length=1,
        description="Single surface where this template can render",
    )
    entity_types: Optional[List[LinkTemplateEntityType]] = Field(
        default=None,
        description="Entity types this template applies to; empty means all entity types",
    )
    enabled: bool = Field(
        default=True,
        description="Whether this template is currently active"
    )
    display_order: int = Field(
        default=0,
        description="Sort order for display (lower numbers first)"
    )

    @field_validator("template_id", "name", "tooltip_template")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        return _validate_link_template_required_string(value)

    @field_validator("icon_name")
    @classmethod
    def validate_icon_name(cls, value: str) -> str:
        return _validate_link_template_icon_name(value)

    @field_validator("url_template")
    @classmethod
    def validate_url_template(cls, value: str) -> str:
        return _validate_link_template_url_template(value)

    @field_validator("surface_scopes", mode="before")
    @classmethod
    def validate_surface_scopes(cls, value: Any) -> List[LinkTemplateSurface]:
        return _normalize_link_template_surfaces(value)

    @field_validator("entity_types", mode="before")
    @classmethod
    def validate_entity_types(cls, value: Any) -> Optional[List[LinkTemplateEntityType]]:
        return _normalize_link_template_entity_types(value)


class LinkTemplateBase(LinkTemplateDefinition):
    """Base schema for public link templates."""


class LinkTemplate(LinkTemplateBase, table=True):
    """Link template configuration stored in database."""
    
    __tablename__ = "link_templates"  # type: ignore
    
    id: Optional[int] = Field(default=None, primary_key=True)
    field_names: Optional[List[str]] = Field(
        default=None,
        sa_column=Column(JSONB),
        description="Array of field names this template applies to",
    )
    conditions: Optional[Dict[str, Any]] = Field(
        default=None,
        sa_column=Column(JSONB),
        description="Object of field/value pairs that must match",
    )
    surface_scopes: List[LinkTemplateSurface] = Field(
        default_factory=_default_link_template_surfaces,
        min_length=1,
        max_length=1,
        sa_column=Column(JSONB),
        description="Single surface where this template can render",
    )
    entity_types: Optional[List[LinkTemplateEntityType]] = Field(
        default=None,
        sa_column=Column(JSONB),
        description="Entity types this template applies to; empty means all entity types",
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime)
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime)
    )


class LinkTemplateCreate(LinkTemplateBase):
    """Schema for creating a link template."""
    pass


class LinkTemplateUpdate(SQLModel):
    """Schema for updating a link template."""
    
    name: Optional[str] = Field(default=None, max_length=200)
    icon_name: Optional[str] = Field(default=None, max_length=100)
    tooltip_template: Optional[str] = None
    url_template: Optional[str] = None
    field_names: Optional[List[str]] = None
    conditions: Optional[Dict[str, Any]] = None
    surface_scopes: Optional[List[LinkTemplateSurface]] = Field(default=None, min_length=1, max_length=1)
    entity_types: Optional[List[LinkTemplateEntityType]] = None
    enabled: Optional[bool] = None
    display_order: Optional[int] = None

    @field_validator("name", "tooltip_template")
    @classmethod
    def validate_required_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        return _validate_link_template_required_string(value)

    @field_validator("icon_name")
    @classmethod
    def validate_icon_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        return _validate_link_template_icon_name(value)

    @field_validator("url_template")
    @classmethod
    def validate_url_template(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        return _validate_link_template_url_template(value)

    @field_validator("surface_scopes", mode="before")
    @classmethod
    def validate_surface_scopes(cls, value: Any) -> Optional[List[LinkTemplateSurface]]:
        if value is None:
            return None
        return _normalize_link_template_surfaces(value)

    @field_validator("entity_types", mode="before")
    @classmethod
    def validate_entity_types(cls, value: Any) -> Optional[List[LinkTemplateEntityType]]:
        return _normalize_link_template_entity_types(value)


class LinkTemplateRead(LinkTemplateBase):
    """Schema for reading a link template."""
    
    id: int
    created_at: datetime
    updated_at: datetime


class PersonalLinkTemplateBase(LinkTemplateDefinition):
    """Base schema for user-owned personal link templates."""


class PersonalLinkTemplate(PersonalLinkTemplateBase, table=True):
    """User-owned private link template configuration."""

    __tablename__ = "personal_link_templates"  # type: ignore
    __table_args__ = (
        UniqueConstraint("user_id", "template_id", name="uq_personal_link_template_user_template_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: UUID = Field(foreign_key="user_accounts.id", index=True)
    field_names: Optional[List[str]] = Field(
        default=None,
        sa_column=Column(JSONB),
        description="Array of field names this template applies to",
    )
    conditions: Optional[Dict[str, Any]] = Field(
        default=None,
        sa_column=Column(JSONB),
        description="Object of field/value pairs that must match",
    )
    surface_scopes: List[LinkTemplateSurface] = Field(
        default_factory=_default_link_template_surfaces,
        min_length=1,
        max_length=1,
        sa_column=Column(JSONB),
        description="Single surface where this template can render",
    )
    entity_types: Optional[List[LinkTemplateEntityType]] = Field(
        default=None,
        sa_column=Column(JSONB),
        description="Entity types this template applies to; empty means all entity types",
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime)
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(UTCDateTime)
    )

    user: Optional[UserAccount] = Relationship(back_populates="personal_link_templates")


class PersonalLinkTemplateCreate(PersonalLinkTemplateBase):
    """Schema for creating a personal link template."""
    pass


class PersonalLinkTemplateUpdate(LinkTemplateUpdate):
    """Schema for updating a personal link template."""


class PersonalLinkTemplateRead(PersonalLinkTemplateBase):
    """Schema for reading a personal link template."""

    id: int
    user_id: UUID
    created_at: datetime
    updated_at: datetime


class PortableLinkTemplate(LinkTemplateDefinition):
    """Portable JSON representation shared by public and personal templates."""


class LinkTemplateExportBundle(SQLModel):
    """Portable export bundle for one or more link templates."""

    schema_version: int = 1
    templates: List[PortableLinkTemplate]


class LinkTemplateExportRequest(SQLModel):
    """Request body for exporting selected templates."""

    template_ids: List[int] = Field(default_factory=list)


class ResolvedLinkTemplateRead(SQLModel):
    """A link template resolved against item context and user values."""

    id: int
    visibility: LinkTemplateVisibility
    template_id: str
    name: str
    icon_name: str
    tooltip: str
    url: str
    display_order: int


class LinkTemplateResolveRequest(SQLModel):
    """Request body for resolving enabled link templates for a context item."""

    surface: LinkTemplateSurface = Field(default="timeline_item")
    entity_type: Optional[LinkTemplateEntityType] = None
    item: Dict[str, Any] = Field(default_factory=dict)


# ============================================================================
# LangFlow AI Chat Integration Models
# ============================================================================

# AppSetting Models - Generic settings storage with encryption support

class AppSettingBase(SQLModel):
    """Base model for application settings."""
    
    key: str = Field(
        max_length=200,
        regex=r"^[a-z0-9._-]+$",
        description="Setting key (lowercase, alphanumeric, dots, underscores, hyphens)"
    )
    value: Optional[str] = Field(default=None, description="Setting value (encrypted if is_secret=true)")
    value_type: SettingType = Field(default=SettingType.STRING, description="Type hint for value")
    is_secret: bool = Field(default=False, description="Whether value should be encrypted")
    description: Optional[str] = Field(default=None, description="Human-readable description")
    category: str = Field(max_length=100, description="Grouping category")


class AppSetting(AppSettingBase, table=True):
    """Application settings table."""
    
    __tablename__ = "app_settings"  # type: ignore[assignment]
    
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )


class AppSettingCreate(AppSettingBase):
    """Schema for creating a setting."""
    pass


class AppSettingUpdate(SQLModel):
    """Schema for updating a setting."""
    
    value: Optional[str] = None
    description: Optional[str] = None
    # key, is_secret, value_type, category cannot be updated


class AppSettingRead(AppSettingBase):
    """Schema for reading a setting."""
    
    id: int
    created_at: datetime
    updated_at: datetime
    local_only: bool = False
    source: str = "default"  # "env", "database", or "default"
    # Note: Service layer masks value if is_secret=true


class EnrichmentCacheEntryBase(SQLModel):
    """Base model for durable enrichment cache entries."""

    provider_id: str = Field(max_length=100, index=True)
    cache_key: str = Field(max_length=500, index=True)
    result: Dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSONB))
    expires_at: datetime = Field(sa_column=Column(DateTime(timezone=True), index=True))


class EnrichmentCacheEntry(EnrichmentCacheEntryBase, table=True):
    """Durable provider cache used to reduce external enrichment calls."""

    __tablename__ = "enrichment_cache"  # type: ignore
    __table_args__ = (
        UniqueConstraint("provider_id", "cache_key", name="uq_enrichment_cache_provider_key"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )


class EnrichmentAliasBase(SQLModel):
    """Base model for alias resolution across enrichment providers."""

    provider_id: str = Field(max_length=100, index=True)
    entity_type: str = Field(max_length=100, index=True)
    canonical_value: str = Field(max_length=500, index=True)
    canonical_display: Optional[str] = Field(default=None, max_length=200)
    alias_type: str = Field(max_length=100, index=True)
    alias_value: str = Field(max_length=500, index=True)
    attributes: Dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSONB))


class EnrichmentAlias(EnrichmentAliasBase, table=True):
    """Canonical alias mappings populated by providers and admin actions."""

    __tablename__ = "enrichment_aliases"  # type: ignore
    __table_args__ = (
        UniqueConstraint("provider_id", "alias_type", "alias_value", name="uq_enrichment_alias_provider_type_value"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )


class EnrichmentAliasCreate(EnrichmentAliasBase):
    """Schema for creating enrichment aliases."""


class EnrichmentAliasUpdate(SQLModel):
    """Schema for updating enrichment aliases."""

    canonical_value: Optional[str] = Field(default=None, max_length=500)
    canonical_display: Optional[str] = Field(default=None, max_length=200)
    alias_type: Optional[str] = Field(default=None, max_length=100)
    alias_value: Optional[str] = Field(default=None, max_length=500)
    attributes: Optional[Dict[str, Any]] = None


class EnrichmentAliasRead(EnrichmentAliasBase):
    """Schema for reading enrichment aliases."""

    id: int
    created_at: datetime
    updated_at: datetime


class EnrichmentProviderStatusRead(SQLModel):
    """Runtime status for a registered enrichment provider."""

    provider_id: str
    display_name: str
    settings_prefix: str
    enabled: bool
    supports_bulk_sync: bool
    item_types: List[str] = Field(default_factory=list)
    cache_entry_count: int = 0
    alias_count: int = 0
    last_activity_at: Optional[datetime] = None


class MaxMindConfigureRequest(SQLModel):
    """Admin request payload for importing a GeoIP.conf file."""

    conf_text: str = Field(min_length=1, description="Raw GeoIP.conf contents")


class MaxMindConfigureResponse(SQLModel):
    """Summary of a successful GeoIP.conf import."""

    account_id: str
    edition_ids: List[str] = Field(default_factory=list)
    settings_saved: int = 0
    task_id: Optional[str] = None


class ServiceNowConfigureRequest(SQLModel):
    """Admin request payload for ServiceNow enrichment configuration."""

    instance_url: str = Field(min_length=1)
    username: str = Field(min_length=1)
    password: str = ""
    auth_type: str = "basic"
    oauth_client_id: str = ""
    oauth_client_secret: str = ""
    user_table_enabled: bool = True
    user_table: str = "sys_user"
    user_query_field: str = "user_name"
    user_vip_field: str = "vip"
    user_privileged_field: str = "u_privileged_user"
    cmdb_table_enabled: bool = True
    cmdb_table: str = "cmdb_ci"
    cmdb_query_field: str = "name"
    cmdb_criticality_field: str = "criticality"
    cmdb_privileged_field: str = "u_privileged_system"
    active_only: bool = True
    ttl_seconds: int = Field(default=86400, ge=60)
    enabled: bool = True


class ServiceNowConfigureResponse(SQLModel):
    """Summary of saved ServiceNow enrichment configuration."""

    instance_url: str
    settings_saved: int = 0
    enabled: bool = True


class ServiceNowPreviewRequest(ServiceNowConfigureRequest):
    """Preview a ServiceNow lookup without saving configuration."""

    item: Dict[str, Any]


class ServiceNowPreviewResponse(SQLModel):
    """ServiceNow enrichment preview payload."""

    provider_id: str
    cache_key: str
    enrichment_data: Dict[str, Any] = Field(default_factory=dict)
    aliases: List[Dict[str, Any]] = Field(default_factory=list)


class MaxMindDatabaseStatus(SQLModel):
    """Current worker/storage status for a configured MaxMind database."""

    edition_id: str
    available_in_storage: bool = False
    loaded: bool = False
    local_path: Optional[str] = None
    file_size_bytes: Optional[int] = None
    last_updated: Optional[datetime] = None
    content_sha256: Optional[str] = None


# LangFlowSession Models - AI chat session tracking

class LangFlowSessionBase(SQLModel):
    """Base model for LangFlow sessions."""
    
    flow_id: str = Field(max_length=200, description="LangFlow flow identifier")
    title: Optional[str] = Field(
        default=None,
        max_length=200,
        description="Session title (auto-generated from first message if not provided)"
    )
    context: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB),
        description="Conversation context/history"
    )
    status: SessionStatus = Field(default=SessionStatus.ACTIVE, description="Session status")


class LangFlowSession(LangFlowSessionBase, table=True):
    """LangFlow session table."""
    
    __tablename__ = "langflow_sessions"  # type: ignore[assignment]
    
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    user_id: UUID = Field(foreign_key="user_accounts.id", index=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True))
    )
    completed_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    
    # Relationships
    user: "UserAccount" = Relationship(back_populates="langflow_sessions")
    messages: List["LangFlowMessage"] = Relationship(
        back_populates="session",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )


class LangFlowSessionCreate(SQLModel):
    """Schema for creating a session. context_type determines which flow to use from server settings."""
    
    context_type: Optional[str] = Field(
        default="general",
        max_length=50,
        description="Context type (general, case, task, alert) - determines which flow to use"
    )
    title: Optional[str] = Field(
        default=None,
        max_length=200,
        description="Session title (auto-generated from first message if not provided)"
    )
    context: Dict[str, Any] = Field(
        default_factory=dict,
        description="Conversation context/history"
    )


class LangFlowSessionUpdate(SQLModel):
    """Schema for updating a session."""
    
    title: Optional[str] = Field(default=None, max_length=200, description="Session title")
    context: Optional[Dict[str, Any]] = None
    status: Optional[SessionStatus] = None


class LangFlowSessionRead(LangFlowSessionBase):
    """Schema for reading a session."""
    
    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None
    message_count: int = 0  # Computed by service layer


# LangFlowMessage Models - Individual chat messages

class LangFlowMessageBase(SQLModel):
    """Base model for LangFlow messages."""
    
    role: MessageRole = Field(description="Message author role")
    content: str = Field(default="", description="Message text content")
    message_metadata: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB),
        description="Additional message context (tokens, model, etc.)"
    )


class LangFlowMessage(LangFlowMessageBase, table=True):
    """LangFlow message table."""
    
    __tablename__ = "langflow_messages"  # type: ignore[assignment]
    
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    session_id: UUID = Field(foreign_key="langflow_sessions.id", index=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), index=True)
    )
    feedback: Optional[MessageFeedback] = Field(
        default=None,
        sa_column=Column(SAEnum(MessageFeedback), nullable=True)
    )
    
    # Relationships
    session: LangFlowSession = Relationship(back_populates="messages")


class LangFlowMessageRead(LangFlowMessageBase):
    """Schema for reading a message."""
    
    id: UUID
    session_id: UUID
    created_at: datetime
    feedback: Optional[MessageFeedback] = None


# SOC Metrics Response Models
# ============================================================================

class MetricsTimeWindow(SQLModel):
    """A single 15-minute time window of metrics data."""
    
    time_window: datetime = Field(description="Start of the 15-minute window (UTC)")
    

class SOCMetricsWindow(MetricsTimeWindow):
    """SOC-level metrics for a single time window."""
    
    priority: Optional[str] = Field(default=None, description="Priority level filter")
    alert_source: Optional[str] = Field(default=None, description="Alert source filter")
    
    # Alert counts
    alert_count: int = Field(default=0, description="Total alerts created")
    alerts_closed: int = Field(default=0, description="Alerts closed (any disposition)")
    alerts_tp: int = Field(default=0, description="Alerts closed as true positive")
    alerts_fp: int = Field(default=0, description="Alerts closed as false positive")
    alerts_bp: int = Field(default=0, description="Alerts closed as benign positive")
    alerts_duplicate: int = Field(default=0, description="Alerts closed as duplicate")
    alerts_unresolved: int = Field(default=0, description="Alerts closed unresolved")
    alerts_escalated: int = Field(default=0, description="Alerts escalated to cases")
    alerts_triaged: int = Field(default=0, description="Alerts that received triage action")
    
    # Alert timing (MTTT)
    mttt_p50_seconds: Optional[float] = Field(default=None, description="Median time to triage (seconds)")
    mttt_mean_seconds: Optional[float] = Field(default=None, description="Mean time to triage (seconds)")
    mttt_p95_seconds: Optional[float] = Field(default=None, description="95th percentile time to triage (seconds)")
    
    # Case counts
    case_count: int = Field(default=0, description="Total cases created")
    cases_closed: int = Field(default=0, description="Cases closed")
    cases_new: int = Field(default=0, description="Cases in NEW status")
    cases_in_progress: int = Field(default=0, description="Cases in IN_PROGRESS status")
    
    # Case timing (MTTR)
    mttr_p50_seconds: Optional[float] = Field(default=None, description="Median time to resolution (seconds)")
    mttr_mean_seconds: Optional[float] = Field(default=None, description="Mean time to resolution (seconds)")
    mttr_p95_seconds: Optional[float] = Field(default=None, description="95th percentile time to resolution (seconds)")
    
    # Task counts
    task_count: int = Field(default=0, description="Total tasks created")
    tasks_completed: int = Field(default=0, description="Tasks completed")
    tasks_todo: int = Field(default=0, description="Tasks in TODO status")
    tasks_in_progress: int = Field(default=0, description="Tasks in IN_PROGRESS status")


class SOCMetricsSummary(SQLModel):
    """Aggregated SOC metrics summary across the query time range."""
    
    # Alert aggregates
    total_alerts: int = Field(default=0, description="Total alerts in period")
    total_alerts_closed: int = Field(default=0, description="Total alerts closed")
    total_alerts_tp: int = Field(default=0, description="Total true positives")
    total_alerts_fp: int = Field(default=0, description="Total false positives")
    total_alerts_bp: int = Field(default=0, description="Total benign positives")
    
    # Calculated rates
    tp_rate: Optional[float] = Field(default=None, description="True positive rate (TP / closed)")
    fp_rate: Optional[float] = Field(default=None, description="False positive rate (FP / closed)")
    bp_rate: Optional[float] = Field(default=None, description="Benign positive rate (BP / closed)")
    escalation_rate: Optional[float] = Field(default=None, description="Escalation rate (escalated / triaged)")
    
    # Overall timing
    mttt_p50_seconds: Optional[float] = Field(default=None, description="Overall median MTTT")
    mttt_mean_seconds: Optional[float] = Field(default=None, description="Overall mean MTTT")
    mttr_p50_seconds: Optional[float] = Field(default=None, description="Overall median MTTR")
    mttr_mean_seconds: Optional[float] = Field(default=None, description="Overall mean MTTR")
    
    # Case aggregates
    total_cases: int = Field(default=0, description="Total cases in period")
    total_cases_closed: int = Field(default=0, description="Total cases closed")
    open_cases: int = Field(default=0, description="Currently open cases")
    
    # Task aggregates
    total_tasks: int = Field(default=0, description="Total tasks in period")
    total_tasks_completed: int = Field(default=0, description="Total tasks completed")
    open_tasks: int = Field(default=0, description="Currently open tasks")


class SOCMetricsResponse(SQLModel):
    """Full SOC metrics response with time series and summary."""
    
    start_time: datetime = Field(description="Query period start (binned to 15-min)")
    end_time: datetime = Field(description="Query period end (binned to 15-min)")
    refreshed_at: Optional[datetime] = Field(default=None, description="Last materialized view refresh")
    
    summary: SOCMetricsSummary = Field(description="Aggregated summary for the period")
    time_series: List[SOCMetricsWindow] = Field(default_factory=list, description="Per-window breakdown")


class AnalystMetricsWindow(MetricsTimeWindow):
    """Per-analyst metrics for a single time window."""
    
    analyst: str = Field(description="Analyst username")
    
    # Alert triage
    alerts_triaged: int = Field(default=0, description="Alerts triaged by analyst")
    alerts_tp: int = Field(default=0, description="True positives")
    alerts_fp: int = Field(default=0, description="False positives")
    alerts_bp: int = Field(default=0, description="Benign positives")
    alerts_escalated: int = Field(default=0, description="Alerts escalated")
    alerts_duplicate: int = Field(default=0, description="Duplicates identified")
    
    # Timing
    mttt_p50_seconds: Optional[float] = Field(default=None, description="Analyst's median MTTT")
    mttt_mean_seconds: Optional[float] = Field(default=None, description="Analyst's mean MTTT")
    
    # Cases
    cases_assigned: int = Field(default=0, description="Cases assigned to analyst")
    cases_closed: int = Field(default=0, description="Cases closed by analyst")
    
    # Tasks
    tasks_assigned: int = Field(default=0, description="Tasks assigned to analyst")
    tasks_completed: int = Field(default=0, description="Tasks completed by analyst")


class AnalystMetricsSummary(SQLModel):
    """Aggregated metrics for a single analyst."""
    
    analyst: str = Field(description="Analyst username")
    
    # Alert aggregates
    total_alerts_triaged: int = Field(default=0, description="Total alerts triaged")
    total_alerts_tp: int = Field(default=0, description="Total true positives")
    total_alerts_fp: int = Field(default=0, description="Total false positives")
    total_alerts_bp: int = Field(default=0, description="Total benign positives")
    total_alerts_escalated: int = Field(default=0, description="Total escalations")
    
    # Rates
    tp_rate: Optional[float] = Field(default=None, description="Analyst TP rate")
    fp_rate: Optional[float] = Field(default=None, description="Analyst FP rate")
    escalation_rate: Optional[float] = Field(default=None, description="Analyst escalation rate")
    
    # Timing comparison
    mttt_p50_seconds: Optional[float] = Field(default=None, description="Analyst median MTTT")
    mttt_mean_seconds: Optional[float] = Field(default=None, description="Analyst mean MTTT")
    team_mttt_p50_seconds: Optional[float] = Field(default=None, description="Team median MTTT for comparison")
    
    # Case/task totals
    total_cases_assigned: int = Field(default=0, description="Total cases worked")
    total_cases_closed: int = Field(default=0, description="Total cases closed")
    total_tasks_completed: int = Field(default=0, description="Total tasks completed")


class AnalystMetricsResponse(SQLModel):
    """Full analyst metrics response."""
    
    start_time: datetime = Field(description="Query period start")
    end_time: datetime = Field(description="Query period end")
    refreshed_at: Optional[datetime] = Field(default=None, description="Last refresh timestamp")
    
    analysts: List[AnalystMetricsSummary] = Field(default_factory=list, description="Per-analyst summaries")
    time_series: List[AnalystMetricsWindow] = Field(default_factory=list, description="Time series by analyst")


class AlertMetricsWindow(MetricsTimeWindow):
    """Alert performance metrics for a single time window."""
    
    source: Optional[str] = Field(default=None, description="Alert source/rule")
    priority: Optional[str] = Field(default=None, description="Alert priority")
    hour_of_day: Optional[int] = Field(default=None, description="Hour of day (0-23)")
    day_of_week: Optional[int] = Field(default=None, description="Day of week (0=Sunday)")
    
    # Volume
    alert_count: int = Field(default=0, description="Total alerts")
    alerts_closed: int = Field(default=0, description="Closed alerts")
    
    # Outcomes
    alerts_tp: int = Field(default=0, description="True positives")
    alerts_fp: int = Field(default=0, description="False positives")
    alerts_bp: int = Field(default=0, description="Benign positives")
    alerts_escalated: int = Field(default=0, description="Escalated")
    alerts_duplicate: int = Field(default=0, description="Duplicates")
    
    # Rates
    fp_rate: Optional[float] = Field(default=None, description="FP rate for this source")
    escalation_rate: Optional[float] = Field(default=None, description="Escalation rate")


class AlertMetricsBySource(SQLModel):
    """Alert metrics aggregated by source."""
    
    source: Optional[str] = Field(default=None, description="Alert source/rule")
    total_alerts: int = Field(default=0, description="Total alerts from source")
    total_closed: int = Field(default=0, description="Total closed")
    total_tp: int = Field(default=0, description="Total true positives")
    total_fp: int = Field(default=0, description="Total false positives")
    total_escalated: int = Field(default=0, description="Total escalated")
    fp_rate: Optional[float] = Field(default=None, description="Overall FP rate")
    escalation_rate: Optional[float] = Field(default=None, description="Overall escalation rate")


class AlertMetricsByDimension(SQLModel):
    """Alert metrics aggregated by a generic dimension (source, title, or tag)."""
    
    dimension: str = Field(description="Dimension type: 'source', 'title', or 'tag'")
    value: Optional[str] = Field(default=None, description="Dimension value")
    total_alerts: int = Field(default=0, description="Total alerts")
    total_closed: int = Field(default=0, description="Total closed")
    total_tp: int = Field(default=0, description="Total true positives")
    total_fp: int = Field(default=0, description="Total false positives")
    total_bp: int = Field(default=0, description="Total benign positives")
    total_escalated: int = Field(default=0, description="Total escalated")
    fp_rate: Optional[float] = Field(default=None, description="Overall FP rate")
    escalation_rate: Optional[float] = Field(default=None, description="Overall escalation rate")


class AlertMetricsHourly(SQLModel):
    """Alert volume by hour of day."""
    
    hour_of_day: int = Field(description="Hour (0-23)")
    alert_count: int = Field(default=0, description="Total alerts")
    avg_alerts: float = Field(default=0, description="Average alerts per day")


class AlertMetricsResponse(SQLModel):
    """Full alert performance metrics response."""
    
    start_time: datetime = Field(description="Query period start")
    end_time: datetime = Field(description="Query period end")
    refreshed_at: Optional[datetime] = Field(default=None, description="Last refresh timestamp")
    group_by: str = Field(default="source", description="Dimension used for grouping: 'source', 'title', or 'tag'")
    
    by_source: List[AlertMetricsBySource] = Field(default_factory=list, description="Breakdown by source (deprecated, use by_dimension)")
    by_dimension: List[AlertMetricsByDimension] = Field(default_factory=list, description="Breakdown by selected dimension")
    by_hour: List[AlertMetricsHourly] = Field(default_factory=list, description="Volume by hour of day")
    time_series: List[AlertMetricsWindow] = Field(default_factory=list, description="Full time series")


# ============================================================================
# AI Accuracy Metrics Response Models
# ============================================================================

class AITriageWeeklyTrend(SQLModel):
    """Weekly trend data for AI triage accuracy."""
    
    week_start: datetime = Field(description="Start of the week (Monday)")
    total_recommendations: int = Field(default=0, description="Total recommendations made")
    accepted: int = Field(default=0, description="Recommendations accepted")
    rejected: int = Field(default=0, description="Recommendations rejected")
    acceptance_rate: Optional[float] = Field(default=None, description="Acceptance rate (0-1)")


class AITriageByCategory(SQLModel):
    """Rejection breakdown by category."""
    
    category: Optional[str] = Field(default=None, description="Rejection category (null for uncategorized)")
    count: int = Field(default=0, description="Number of rejections in this category")
    percentage: Optional[float] = Field(default=None, description="Percentage of total rejections")


class AITriageByDisposition(SQLModel):
    """Recommendation breakdown by disposition."""
    
    disposition: str = Field(description="Triage disposition")
    total: int = Field(default=0, description="Total recommendations with this disposition")
    accepted: int = Field(default=0, description="Accepted recommendations")
    rejected: int = Field(default=0, description="Rejected recommendations")
    acceptance_rate: Optional[float] = Field(default=None, description="Acceptance rate for this disposition")


class AITriageConfidenceCorrelation(SQLModel):
    """Confidence score correlation with acceptance."""
    
    confidence_bucket: str = Field(description="Confidence range (e.g., '0.8-0.9')")
    total: int = Field(default=0, description="Total recommendations in bucket")
    accepted: int = Field(default=0, description="Accepted recommendations")
    rejected: int = Field(default=0, description="Rejected recommendations")
    acceptance_rate: Optional[float] = Field(default=None, description="Acceptance rate for this confidence range")


class AITriageMetricsSummary(SQLModel):
    """Summary statistics for AI triage accuracy."""
    
    total_recommendations: int = Field(default=0, description="Total recommendations in period")
    total_accepted: int = Field(default=0, description="Total accepted")
    total_rejected: int = Field(default=0, description="Total rejected")
    total_pending: int = Field(default=0, description="Currently pending review")
    acceptance_rate: Optional[float] = Field(default=None, description="Overall acceptance rate (0-1)")
    rejection_rate: Optional[float] = Field(default=None, description="Overall rejection rate (0-1)")
    avg_confidence: Optional[float] = Field(default=None, description="Average confidence score")


class AITriageMetricsResponse(SQLModel):
    """Full AI triage accuracy metrics response."""
    
    start_time: datetime = Field(description="Query period start")
    end_time: datetime = Field(description="Query period end")
    
    summary: AITriageMetricsSummary = Field(description="Aggregated summary for the period")
    by_category: List[AITriageByCategory] = Field(default_factory=list, description="Rejection breakdown by category")
    by_disposition: List[AITriageByDisposition] = Field(default_factory=list, description="Breakdown by disposition")
    by_confidence: List[AITriageConfidenceCorrelation] = Field(default_factory=list, description="Confidence correlation")
    weekly_trend: List[AITriageWeeklyTrend] = Field(default_factory=list, description="Weekly acceptance trend")


class AIChatWeeklyTrend(SQLModel):
    """Weekly trend data for AI chat feedback."""
    
    week_start: datetime = Field(description="Start of the week (Monday)")
    total_messages: int = Field(default=0, description="Total AI messages")
    positive_feedback: int = Field(default=0, description="Positive feedback count")
    negative_feedback: int = Field(default=0, description="Negative feedback count")
    feedback_rate: Optional[float] = Field(default=None, description="Percentage of messages with feedback")
    satisfaction_rate: Optional[float] = Field(default=None, description="Positive / (Positive + Negative)")


class AIChatMetricsSummary(SQLModel):
    """Summary statistics for AI chat feedback."""
    
    total_messages: int = Field(default=0, description="Total AI assistant messages in period")
    total_with_feedback: int = Field(default=0, description="Messages with any feedback")
    positive_feedback: int = Field(default=0, description="Positive feedback count")
    negative_feedback: int = Field(default=0, description="Negative feedback count")
    feedback_rate: Optional[float] = Field(default=None, description="Percentage of messages with feedback")
    satisfaction_rate: Optional[float] = Field(default=None, description="Positive / (Positive + Negative)")


class AIChatMetricsResponse(SQLModel):
    """Full AI chat feedback metrics response."""
    
    start_time: datetime = Field(description="Query period start")
    end_time: datetime = Field(description="Query period end")
    
    summary: AIChatMetricsSummary = Field(description="Aggregated summary for the period")
    weekly_trend: List[AIChatWeeklyTrend] = Field(default_factory=list, description="Weekly feedback trend")


# ============================================================================
# AI Report Drill-Down Response Models (Admin-only)
# ============================================================================

class TriageRecommendationDetail(SQLModel):
    """Triage recommendation with linked alert summary for drill-down reports."""
    
    id: int
    alert_id: int
    alert_human_id: str = Field(description="Human-readable alert ID (e.g., ALT-0000001)")
    alert_title: str = Field(description="Alert title")
    alert_source: Optional[str] = Field(default=None, description="Alert source")
    disposition: TriageDisposition
    confidence: float
    status: RecommendationStatus
    rejection_category: Optional[RejectionCategory] = None
    rejection_reason: Optional[str] = None
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime


class TriageRecommendationDrillDownResponse(SQLModel):
    """Paginated response for triage recommendation drill-down."""
    
    items: List[TriageRecommendationDetail] = Field(default_factory=list)
    total: int = Field(default=0, description="Total count matching filters")
    limit: int = Field(default=50)
    offset: int = Field(default=0)


class ChatFeedbackMessageDetail(SQLModel):
    """Chat message with feedback for drill-down reports."""
    
    id: UUID
    session_id: UUID
    session_title: Optional[str] = Field(default=None, description="Session title")
    flow_id: Optional[str] = Field(default=None, description="LangFlow flow ID")
    user_id: UUID
    username: str = Field(description="Username who received the message")
    display_name: Optional[str] = Field(default=None, description="User display name")
    content: str = Field(description="Message content (truncated preview)")
    feedback: MessageFeedback
    created_at: datetime


class ChatFeedbackDrillDownResponse(SQLModel):
    """Paginated response for chat feedback drill-down."""
    
    items: List[ChatFeedbackMessageDetail] = Field(default_factory=list)
    total: int = Field(default=0, description="Total count matching filters")
    limit: int = Field(default=50)
    offset: int = Field(default=0)


# ---------------------------------------------------------------------------
# Queue status (read-only schemas for pgqueuer tables)
# ---------------------------------------------------------------------------

class QueueJobRead(SQLModel):
    """Read-only schema for a pgqueuer job (active or logged)."""

    id: int
    entrypoint: str
    status: str
    priority: int
    payload: Optional[Dict[str, Any]] = None
    created: Optional[datetime] = None
    updated: Optional[datetime] = None
    picked_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    duration_ms: Optional[int] = None
    traceback: Optional[str] = None


class QueueStatsRead(SQLModel):
    """Aggregate count of active jobs grouped by entrypoint and status."""

    entrypoint: str
    status: str
    count: int


class QueueJobsPage(SQLModel):
    """Paginated response for queue jobs."""

    items: List[QueueJobRead] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    size: int = 25
    pages: int = 0


# ---------------------------------------------------------------------------
# Saved queue filters
# ---------------------------------------------------------------------------

class SavedQueueFilter(SQLModel, table=True):
    """A named queue filter shared across the deployment or owned by one user."""

    __tablename__ = "saved_queue_filters"  # type: ignore
    __table_args__ = (
        CheckConstraint(
            "queue IN ('alerts', 'cases', 'tasks')",
            name="ck_saved_queue_filters_queue",
        ),
        CheckConstraint(
            "(scope = 'personal' AND owner_id IS NOT NULL) OR "
            "(scope = 'organization' AND owner_id IS NULL)",
            name="ck_saved_queue_filters_scope_owner",
        ),
        CheckConstraint(
            "navigation_icon IS NULL OR scope = 'organization'",
            name="ck_saved_queue_filters_navigation",
        ),
        CheckConstraint(
            "(navigation_icon IS NULL) = (navigation_position IS NULL) "
            "AND (navigation_position IS NULL OR navigation_position >= 0)",
            name="ck_saved_queue_filters_navigation_position",
        ),
        Index("ix_saved_queue_filters_queue_owner", "queue", "owner_id"),
    )

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    queue: str = Field(max_length=6)
    name: str = Field(max_length=100)
    scope: str = Field(max_length=12)
    owner_id: UUID | None = Field(default=None, foreign_key="user_accounts.id", ondelete="CASCADE")
    filters: dict[str, Any] = Field(sa_column=Column(JSONB, nullable=False))
    navigation_icon: str | None = Field(default=None, max_length=100)
    navigation_position: int | None = Field(default=None)


class PersonalTheme(SQLModel, table=True):
    __tablename__ = "personal_themes"  # type: ignore

    owner_id: UUID = Field(primary_key=True, foreign_key="user_accounts.id", ondelete="CASCADE")
    name: str = Field(primary_key=True, max_length=80)
    document: dict[str, Any] = Field(sa_column=Column(JSONB, nullable=False))
