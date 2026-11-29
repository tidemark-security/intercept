"""
Declarative settings registry — single source of truth for all application settings.

Every setting in the system is declared here with its key, env var mapping,
type, default value, category, and whether it is local-only.

**Precedence chain** (highest wins):
    1. Environment variable
    2. .env file (resolved via Pydantic BaseSettings)
    3. Database (app_settings table) — skipped for local_only settings
    4. Default from this registry

**local_only** settings:
    - Never read from / written to the database
    - Cannot be changed at runtime via the admin API
    - Serve as a proxy for "not hot-swappable" (e.g. database URL, secret key,
      Argon2 params whose change would break existing hashes, CORS origins
      baked into middleware at startup, etc.)
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Optional

from app.models.enums import SettingType
from app.models.sidebar_badge_settings import DEFAULT_SIDEBAR_BADGE_SETTINGS, SIDEBAR_BADGE_SETTINGS_KEY


@dataclass(frozen=True)
class SettingDefinition:
    """Metadata for a single application setting."""

    key: str
    """Dotted setting key, e.g. ``langflow.base_url``."""

    env_var: str
    """Environment variable name that maps to this key.

    Auto-derived from *key* as ``key.upper().replace('.', '__')`` unless
    explicitly overridden.
    """

    value_type: SettingType = SettingType.STRING
    """How to coerce the raw string value."""

    default: Any = None
    """Default value when neither env var, .env, nor DB provides one."""

    is_secret: bool = False
    """Whether the value should be masked in API responses and encrypted in DB."""

    local_only: bool = False
    """If True the setting is never stored in / read from the database.

    It can only be supplied via an environment variable or ``.env`` file.
    The admin API will expose it as read-only.
    """

    category: str = "general"
    """Grouping key used by the admin UI to organise settings into sections."""

    description: str = ""
    """Human-readable explanation shown in the admin UI."""


def _def(
    key: str,
    *,
    env_var: Optional[str] = None,
    value_type: SettingType = SettingType.STRING,
    default: Any = None,
    is_secret: bool = False,
    local_only: bool = False,
    category: str = "general",
    description: str = "",
) -> SettingDefinition:
    """Convenience factory that auto-derives *env_var* from *key*."""
    resolved_env_var = env_var or key.upper().replace(".", "__")
    return SettingDefinition(
        key=key,
        env_var=resolved_env_var,
        value_type=value_type,
        default=default,
        is_secret=is_secret,
        local_only=local_only,
        category=category,
        description=description,
    )


# ============================================================================
# Settings Registry
# ============================================================================
# Grouped by category.  local_only=True means env/.env only (no DB).

SETTINGS_REGISTRY: Dict[str, SettingDefinition] = {}


def _register(*defs: SettingDefinition) -> None:
    seen_keys = set(SETTINGS_REGISTRY)
    duplicate_keys: set[str] = set()
    for d in defs:
        if d.key in seen_keys:
            duplicate_keys.add(d.key)
        seen_keys.add(d.key)

    if duplicate_keys:
        duplicates = ", ".join(sorted(duplicate_keys))
        raise ValueError(f"Duplicate setting definition(s): {duplicates}")

    for d in defs:
        SETTINGS_REGISTRY[d.key] = d


def _bulk_sync_schedule_defs(provider_id: str, provider_label: str) -> tuple[SettingDefinition, SettingDefinition]:
    return (
        _def(
            f"enrichment.{provider_id}.bulk_sync_enabled",
            value_type=SettingType.BOOLEAN,
            category="enrichment",
            description=f"Enable daily pgqueuer-backed bulk sync scheduling for {provider_label}",
            default=False,
        ),
        _def(
            f"enrichment.{provider_id}.bulk_sync_time_utc",
            category="enrichment",
            description=f"Daily UTC time for {provider_label} bulk sync in HH:MM format",
            default="",
        ),
    )


def _worker_task_timeout_def(task_name: str, *, default: Any = None) -> SettingDefinition:
    return _def(
        f"worker.tasks.{task_name}.execution_timeout_seconds",
        value_type=SettingType.NUMBER,
        category="worker",
        description=(
            f"Execution timeout for {task_name} worker tasks in seconds. "
            "Leave unset to inherit worker.tasks.default.execution_timeout_seconds."
        ),
        default=default,
    )


# ---------------------------------------------------------------------------
# Bootstrap / infrastructure  (local_only — needed before DB is available)
# ---------------------------------------------------------------------------
_register(
    _def(
        "database.url",
        env_var="DATABASE_URL",
        local_only=True,
        is_secret=True,
        category="bootstrap",
        description="PostgreSQL connection string (asyncpg)",
        default="postgresql+asyncpg://intercept_user:intercept_password@localhost:5432/intercept_case_db",
    ),
    _def(
        "database.echo",
        env_var="DATABASE_ECHO",
        local_only=True,
        value_type=SettingType.BOOLEAN,
        category="bootstrap",
        description="Enable SQLAlchemy SQL echo logging",
        default=False,
    ),
    _def(
        "secret_key",
        env_var="SECRET_KEY",
        local_only=True,
        is_secret=True,
        category="bootstrap",
        description="Application secret key for encryption and signing",
        default="your-super-secret-key-change-this-in-production",
    ),
    _def(
        "log_level",
        env_var="LOG_LEVEL",
        local_only=True,
        category="bootstrap",
        description="Python logging level (DEBUG, INFO, WARNING, ERROR)",
        default="INFO",
    ),
    _def(
        "cors_origins",
        env_var="CORS_ORIGINS",
        value_type=SettingType.JSON,
        local_only=True,
        category="bootstrap",
        description="Allowed CORS origins (JSON array)",
        default=[
            "http://localhost:3000",
            "http://localhost:5173",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5173",
        ],
    ),
    _def(
        "http.trusted_hosts",
        env_var="HTTP_TRUSTED_HOSTS",
        value_type=SettingType.JSON,
        local_only=True,
        category="bootstrap",
        description="Host header allowlist for the API, OAuth discovery, and MCP",
        default=["localhost", "127.0.0.1", "testserver"],
    ),
    _def(
        "http.trusted_proxy_cidrs",
        env_var="HTTP_TRUSTED_PROXY_CIDRS",
        value_type=SettingType.JSON,
        local_only=True,
        category="bootstrap",
        description=(
            "Direct proxy IP networks permitted to supply X-Forwarded-For "
            "client addresses"
        ),
        default=[],
    ),
    _def(
        "dummy_data.enabled",
        env_var="DUMMY_DATA_ENABLED",
        value_type=SettingType.BOOLEAN,
        local_only=True,
        category="bootstrap",
        description="Mount development-only dummy-data API routes",
        default=False,
    ),
    _def(
        "worker.concurrency",
        env_var="WORKER_CONCURRENCY",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="worker",
        description="Number of concurrent tasks processed by each worker process",
        default=20,
    ),
    _def(
        "worker.health_port",
        env_var="HEALTH_PORT",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="worker",
        description="Port for the worker health and metrics HTTP server",
        default=8001,
    ),
    _def(
        "worker.database.command_timeout_seconds",
        env_var="WORKER_DATABASE_COMMAND_TIMEOUT_SECONDS",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="worker",
        description="asyncpg command timeout for worker task queue database operations",
        default=60,
    ),
)

# ---------------------------------------------------------------------------
# Worker task runtime settings (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "worker.tasks.default.execution_timeout_seconds",
        value_type=SettingType.NUMBER,
        category="worker",
        description="Default execution timeout for worker tasks in seconds",
        default=600,
    ),
    _worker_task_timeout_def("langflow_chat"),
    _worker_task_timeout_def("langflow_batch"),
    _worker_task_timeout_def("triage_alert"),
    _worker_task_timeout_def("autonomous_task"),
    _worker_task_timeout_def("enrich_item"),
    _worker_task_timeout_def("directory_sync", default=3600),
    _worker_task_timeout_def("refresh_bulk_sync_schedules"),
    _worker_task_timeout_def("maxmind_update"),
    _def(
        "worker.tasks.retry_initial_delay_seconds",
        value_type=SettingType.NUMBER,
        category="worker",
        description="Initial in-worker retry backoff delay in seconds",
        default=5,
    ),
    _def(
        "worker.tasks.retry_max_delay_seconds",
        value_type=SettingType.NUMBER,
        category="worker",
        description="Maximum in-worker retry backoff delay in seconds",
        default=60,
    ),
    _def(
        "worker.tasks.retry_timer_buffer_seconds",
        value_type=SettingType.NUMBER,
        category="worker",
        description="Additional pgqueuer stale-job lease buffer above each task execution timeout",
        default=300,
    ),
    _def(
        "worker.task_settings_refresh_interval_seconds",
        value_type=SettingType.NUMBER,
        category="worker",
        description="How often running workers refresh task timeout settings from the registry",
        default=30,
    ),
)

# ---------------------------------------------------------------------------
# Session / Cookie  (local_only — read per-request but from frozen singleton)
# ---------------------------------------------------------------------------
_register(
    _def(
        "auth.session.cookie_name",
        env_var="SESSION_COOKIE_NAME",
        local_only=True,
        category="session",
        description="Name of the session cookie",
        default="intercept_session",
    ),
    _def(
        "auth.session.cookie_domain",
        env_var="SESSION_COOKIE_DOMAIN",
        local_only=True,
        category="session",
        description="Domain attribute for the session cookie",
        default=None,
    ),
    _def(
        "auth.session.cookie_path",
        env_var="SESSION_COOKIE_PATH",
        local_only=True,
        category="session",
        description="Path attribute for the session cookie",
        default="/",
    ),
    _def(
        "auth.session.cookie_secure",
        env_var="SESSION_COOKIE_SECURE",
        value_type=SettingType.BOOLEAN,
        local_only=True,
        category="session",
        description="Whether the session cookie requires HTTPS",
        default=True,
    ),
    _def(
        "auth.session.cookie_http_only",
        env_var="SESSION_COOKIE_HTTP_ONLY",
        value_type=SettingType.BOOLEAN,
        local_only=True,
        category="session",
        description="Whether the session cookie is HTTP-only",
        default=True,
    ),
    _def(
        "auth.session.cookie_same_site",
        env_var="SESSION_COOKIE_SAME_SITE",
        local_only=True,
        category="session",
        description="SameSite attribute (lax, strict, none)",
        default="lax",
    ),
    _def(
        "auth.session.idle_timeout_hours",
        env_var="SESSION_IDLE_TIMEOUT_HOURS",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="session",
        description="Hours before an idle session expires",
        default=12,
    ),
    _def(
        "auth.session.absolute_timeout_hours",
        env_var="SESSION_ABSOLUTE_TIMEOUT_HOURS",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="session",
        description="Maximum session lifetime in hours regardless of activity",
        default=48,
    ),
    _def(
        "auth.csrf.enabled",
        env_var="CSRF_ENABLED",
        value_type=SettingType.BOOLEAN,
        local_only=True,
        category="session",
        description="Whether CSRF validation is enforced for session-cookie mutations",
        default=True,
    ),
    _def(
        "auth.csrf.cookie_name",
        env_var="CSRF_COOKIE_NAME",
        local_only=True,
        category="session",
        description="Name of the readable CSRF cookie",
        default="XSRF-TOKEN",
    ),
    _def(
        "auth.csrf.header_name",
        env_var="CSRF_HEADER_NAME",
        local_only=True,
        category="session",
        description="Header that must mirror the CSRF cookie on unsafe requests",
        default="X-XSRF-TOKEN",
    ),
    _def(
        "auth.api_keys.max_lifetime_days",
        env_var="API_KEY_MAX_LIFETIME_DAYS",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="session",
        description="Maximum lifetime permitted for newly issued API keys",
        default=90,
    ),
    _def(
        "auth.password_work.max_concurrent",
        env_var="PASSWORD_HASH_MAX_CONCURRENT",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="session",
        description=(
            "Maximum Argon2 password operations reserved across all backend "
            "workers, with the same value used as a per-process safety cap"
        ),
        default=8,
    ),
    _def(
        "auth.password_work.lease_seconds",
        env_var="PASSWORD_HASH_LEASE_SECONDS",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="session",
        description=(
            "Crash-recovery lease for reserved Argon2 password work; keep "
            "comfortably above the worst-case executor runtime"
        ),
        default=900,
    ),
)

# ---------------------------------------------------------------------------
# Argon2 password hashing  (local_only — changing breaks existing hashes)
# ---------------------------------------------------------------------------
_register(
    _def(
        "auth.argon2.time_cost",
        env_var="ARGON2_TIME_COST",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="argon2",
        description="Argon2 time cost parameter",
        default=2,
    ),
    _def(
        "auth.argon2.memory_cost_kib",
        env_var="ARGON2_MEMORY_COST_KIB",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="argon2",
        description="Argon2 memory cost in KiB",
        default=19_456,
    ),
    _def(
        "auth.argon2.parallelism",
        env_var="ARGON2_PARALLELISM",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="argon2",
        description="Argon2 parallelism factor",
        default=1,
    ),
    _def(
        "auth.argon2.hash_len",
        env_var="ARGON2_HASH_LEN",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="argon2",
        description="Argon2 hash length in bytes",
        default=32,
    ),
    _def(
        "auth.argon2.salt_len",
        env_var="ARGON2_SALT_LEN",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="argon2",
        description="Argon2 salt length in bytes",
        default=16,
    ),
    _def(
        "auth.argon2.encoding",
        env_var="ARGON2_ENCODING",
        local_only=True,
        category="argon2",
        description="Argon2 string encoding",
        default="utf-8",
    ),
)

# ---------------------------------------------------------------------------
# MITRE ATT&CK  (local_only — loaded once, cached forever)
# ---------------------------------------------------------------------------
_register(
    _def(
        "mitre.attack_stix_path",
        env_var="MITRE_ATTACK_STIX_PATH",
        local_only=True,
        category="mitre",
        description="Path to MITRE ATT&CK STIX bundle JSON file",
        default=None,
    ),
)

# ---------------------------------------------------------------------------
# Reset token  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "reset_token.expiry_minutes",
        env_var="RESET_TOKEN_EXPIRY_MINUTES",
        value_type=SettingType.NUMBER,
        category="security",
        description="Minutes before an admin-issued password reset token expires",
        default=30,
    ),
)

# ---------------------------------------------------------------------------
# OIDC  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "oidc.enabled",
        env_var="OIDC_ENABLED",
        value_type=SettingType.BOOLEAN,
        category="oidc",
        description="Enable OpenID Connect single sign-on",
        default=False,
    ),
    _def(
        "oidc.discovery_url",
        env_var="OIDC_DISCOVERY_URL",
        category="oidc",
        description="OpenID Connect discovery URL",
        default=None,
    ),
    _def(
        "oidc.client_id",
        env_var="OIDC_CLIENT_ID",
        category="oidc",
        description="OIDC client ID",
        default=None,
    ),
    _def(
        "oidc.client_secret",
        env_var="OIDC_CLIENT_SECRET",
        is_secret=True,
        category="oidc",
        description="OIDC client secret",
        default=None,
    ),
    _def(
        "oidc.redirect_uri",
        env_var="OIDC_REDIRECT_URI",
        local_only=True,
        category="oidc",
        description="Exact externally registered callback URI for main-app OIDC",
        default="http://localhost:8080/api/v1/auth/oidc/callback",
    ),
    _def(
        "oidc.clock_skew_seconds",
        env_var="OIDC_CLOCK_SKEW_SECONDS",
        value_type=SettingType.NUMBER,
        local_only=True,
        category="oidc",
        description="Permitted OIDC token clock skew in seconds",
        default=60,
    ),
    _def(
        "oidc.scopes",
        env_var="OIDC_SCOPES",
        category="oidc",
        description="Space-delimited OIDC scopes requested during login",
        default="openid email profile",
    ),
    _def(
        "oidc.provider_name",
        env_var="OIDC_PROVIDER_NAME",
        category="oidc",
        description="Display name for the OIDC provider on the login page",
        default="SSO",
    ),
    _def(
        "oidc.jit_provisioning",
        env_var="OIDC_JIT_PROVISIONING",
        value_type=SettingType.BOOLEAN,
        category="oidc",
        description=(
            "Explicitly opt in to creating local user accounts for first-time OIDC "
            "sign-ins; exact issuer/subject pre-provisioning is the default"
        ),
        default=False,
    ),
    _def(
        "oidc.default_role",
        env_var="OIDC_DEFAULT_ROLE",
        category="oidc",
        description="Fallback local role assigned to OIDC users when claim mapping does not apply",
        default="ANALYST",
    ),
    _def(
        "oidc.role_claim_path",
        env_var="OIDC_ROLE_CLAIM_PATH",
        category="oidc",
        description="Dot-path to the OIDC claim used for role mapping, e.g. realm_access.roles",
        default="",
    ),
    _def(
        "oidc.role_mapping",
        env_var="OIDC_ROLE_MAPPING",
        value_type=SettingType.JSON,
        category="oidc",
        description="JSON object mapping IdP claim values to local roles",
        default={},
    ),
    _def(
        "oidc.sso_bypass_users",
        env_var="OIDC_SSO_BYPASS_USERS",
        value_type=SettingType.JSON,
        category="oidc",
        description="JSON array of usernames allowed to use local password login while OIDC is enabled",
        default=[],
    ),
    _def(
        "oidc.allowed_redirect_origins",
        env_var="OIDC_ALLOWED_REDIRECT_ORIGINS",
        value_type=SettingType.JSON,
        category="oidc",
        description="JSON array of allowed frontend origins for the OIDC next parameter",
        default=[
            "http://localhost:3000",
            "http://localhost:5173",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5173",
        ],
    ),
    _def(
        "oidc.browser_binding.cookie_name",
        env_var="OIDC_BROWSER_BINDING_COOKIE_NAME",
        local_only=True,
        category="oidc",
        description="Cookie used to bind an OIDC login flow to the initiating browser",
        default="intercept_oidc_binding",
    ),
)

# ---------------------------------------------------------------------------
# MCP authentication (loaded when the backend starts)
# ---------------------------------------------------------------------------
_register(
    _def(
        "mcp.oauth.enabled",
        env_var="MCP_OAUTH_ENABLED",
        value_type=SettingType.BOOLEAN,
        category="mcp",
        description="Enable interactive authentication for the remote MCP server. Backend restart required after changes",
        default=False,
    ),
    _def(
        "mcp.oauth.public_base_url",
        env_var="MCP_OAUTH_PUBLIC_BASE_URL",
        category="mcp",
        description="Public Intercept origin for MCP issuer and discovery metadata; HTTPS is required except for loopback. Backend restart required after changes",
        default="",
    ),
    _def(
        "mcp.oauth.login_base_url",
        env_var="MCP_OAUTH_LOGIN_BASE_URL",
        category="mcp",
        description="Public frontend origin used when an MCP browser flow needs local Intercept login. Backend restart required after changes",
        default="",
    ),
    _def(
        "mcp.oauth.refresh_token_ttl_days",
        env_var="MCP_OAUTH_REFRESH_TOKEN_TTL_DAYS",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Days before MCP OAuth refresh tokens expire. Backend restart required after changes",
        default=30,
    ),
    _def(
        "mcp.oauth.access_token_ttl_seconds",
        env_var="MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Seconds before MCP OAuth access tokens expire. Backend restart required after changes",
        default=3600,
    ),
    _def(
        "mcp.oauth.registration_max_body_bytes",
        env_var="MCP_OAUTH_REGISTRATION_MAX_BODY_BYTES",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum JSON body size for MCP dynamic client registration. Backend restart required after changes",
        default=65536,
    ),
    _def(
        "mcp.oauth.registration_pending_quota",
        env_var="MCP_OAUTH_REGISTRATION_PENDING_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum unclaimed MCP dynamic registrations across all workers. Backend restart required after changes",
        default=1000,
    ),
    _def(
        "mcp.oauth.registration_total_quota",
        env_var="MCP_OAUTH_REGISTRATION_TOTAL_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum tracked MCP dynamic registrations, including active clients. Backend restart required after changes",
        default=5000,
    ),
    _def(
        "mcp.oauth.registration_per_ip_quota",
        env_var="MCP_OAUTH_REGISTRATION_PER_IP_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum MCP dynamic registrations per validated source address and rate window. Backend restart required after changes",
        default=600,
    ),
    _def(
        "mcp.oauth.registration_rate_window_seconds",
        env_var="MCP_OAUTH_REGISTRATION_RATE_WINDOW_SECONDS",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Durable per-client MCP registration rate window in seconds. Backend restart required after changes",
        default=3600,
    ),
    _def(
        "mcp.oauth.registration_abandoned_ttl_seconds",
        env_var="MCP_OAUTH_REGISTRATION_ABANDONED_TTL_SECONDS",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Seconds before an unused MCP dynamic registration is expired and cleaned up. Backend restart required after changes",
        default=3600,
    ),
    _def(
        "mcp.oauth.registration_active_ttl_seconds",
        env_var="MCP_OAUTH_REGISTRATION_ACTIVE_TTL_SECONDS",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Inactivity lifetime for authorized MCP dynamic clients, never shorter than the configured token lifetimes. Backend restart required after changes",
        default=2592000,
    ),
    _def(
        "mcp.oauth.pending_authorization_global_quota",
        env_var="MCP_OAUTH_PENDING_AUTHORIZATION_GLOBAL_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum pending MCP OAuth authorizations and admitted CIMD fetches across all workers. Backend restart required after changes",
        default=1000,
    ),
    _def(
        "mcp.oauth.pending_authorization_per_client_quota",
        env_var="MCP_OAUTH_PENDING_AUTHORIZATION_PER_CLIENT_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum pending MCP OAuth authorizations and admitted CIMD fetches per client ID. Backend restart required after changes",
        default=10,
    ),
    _def(
        "mcp.oauth.pending_authorization_per_source_quota",
        env_var="MCP_OAUTH_PENDING_AUTHORIZATION_PER_SOURCE_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum pending MCP OAuth authorizations and admitted CIMD fetches per validated source address. Backend restart required after changes",
        default=50,
    ),
    _def(
        "mcp.oauth.cimd_fetch_reservation_ttl_seconds",
        env_var="MCP_OAUTH_CIMD_FETCH_RESERVATION_TTL_SECONDS",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Seconds a CIMD metadata-fetch admission occupies authorization capacity when no flow is created. Backend restart required after changes",
        default=60,
    ),
    _def(
        "mcp.oauth.cimd_cache_max_entries",
        env_var="MCP_OAUTH_CIMD_CACHE_MAX_ENTRIES",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum process-local FastMCP CIMD documents retained in memory. Backend restart required after changes",
        default=256,
    ),
    _def(
        "mcp.oauth.client_assertion_replay_global_quota",
        env_var="MCP_OAUTH_CLIENT_ASSERTION_REPLAY_GLOBAL_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum durable FastMCP private_key_jwt replay claims across all clients. Backend restart required after changes",
        default=100000,
    ),
    _def(
        "mcp.oauth.client_assertion_replay_per_client_quota",
        env_var="MCP_OAUTH_CLIENT_ASSERTION_REPLAY_PER_CLIENT_QUOTA",
        value_type=SettingType.NUMBER,
        category="mcp",
        description="Maximum durable FastMCP private_key_jwt replay claims per client ID. Backend restart required after changes",
        default=10000,
    ),
)

# ---------------------------------------------------------------------------
# Attachment storage and preview limits  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "storage.max_upload_size_mb",
        env_var="MAX_UPLOAD_SIZE_MB",
        value_type=SettingType.NUMBER,
        category="storage",
        description="Maximum attachment upload size in megabytes",
        default=50,
    ),
    _def(
        "storage.max_image_preview_size_mb",
        value_type=SettingType.NUMBER,
        category="storage",
        description="Maximum image attachment size in megabytes that will render an inline preview",
        default=5,
    ),
    _def(
        "storage.max_text_preview_size_mb",
        value_type=SettingType.NUMBER,
        category="storage",
        description="Maximum text attachment size in megabytes that will render an inline preview",
        default=1,
    ),
    _def(
        "storage.allowed_file_types",
        env_var="ALLOWED_FILE_TYPES",
        value_type=SettingType.JSON,
        category="storage",
        description=(
            "JSON array of MIME types accepted for attachment uploads. "
            "Legacy aliases (e.g. application/x-zip-compressed) are normalized to "
            "their canonical type before matching."
        ),
        default=[
            # Images
            "image/png", "image/jpeg", "image/gif", "image/webp",
            "image/bmp", "image/tiff",
            # Documents
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            # Text / data
            "text/plain", "application/json", "text/csv",
            "text/markdown", "application/xml",
            # Email
            "message/rfc822", "application/vnd.ms-outlook",
            # Archives
            "application/zip", "application/x-7z-compressed",
            "application/gzip", "application/x-tar",
            # Forensics / network captures
            "application/vnd.tcpdump.pcap",
            # Generic binary (e.g. memory dumps, firmware)
            "application/octet-stream",
        ],
    ),
    _def(
        "storage.denied_file_types",
        env_var="DENIED_FILE_TYPES",
        value_type=SettingType.JSON,
        category="storage",
        description=(
            "JSON array of MIME types rejected for attachment uploads even when "
            "present in the allowed list. Defaults to script-capable types that "
            "could enable stored XSS if served inline."
        ),
        default=[
            "text/html",
            "image/svg+xml",
            "application/xhtml+xml",
        ],
    ),
)

# ---------------------------------------------------------------------------
# Login protection  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "auth.login.lockout_threshold",
        env_var="LOGIN_LOCKOUT_THRESHOLD",
        value_type=SettingType.NUMBER,
        category="login",
        description="Failed login attempts before account lockout",
        default=5,
    ),
    _def(
        "auth.login.lockout_duration_minutes",
        env_var="LOGIN_LOCKOUT_DURATION_MINUTES",
        value_type=SettingType.NUMBER,
        category="login",
        description="Account lockout duration in minutes",
        default=15,
    ),
    _def(
        "auth.login.rate_limit_attempts",
        env_var="LOGIN_RATE_LIMIT_ATTEMPTS",
        value_type=SettingType.NUMBER,
        category="login",
        description=(
            "Max password-login initiations per resolved client source and "
            "rate-limit window"
        ),
        default=10,
    ),
    _def(
        "auth.login.rate_limit_window_seconds",
        env_var="LOGIN_RATE_LIMIT_WINDOW_SECONDS",
        value_type=SettingType.NUMBER,
        category="login",
        description="Per-source password-login rate-limit window in seconds",
        default=60,
    ),
)

# ---------------------------------------------------------------------------
# LangFlow AI integration  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "langflow.base_url",
        category="langflow",
        description="LangFlow API base URL",
        default=None,
    ),
    _def(
        "langflow.intercept_mcp_url",
        local_only=True,
        category="langflow",
        description="Default Intercept MCP streamable HTTP URL reachable from Langflow",
        default=None,
    ),
    _def(
        "langflow.api_key",
        is_secret=True,
        category="langflow",
        description="LangFlow API key",
        default=None,
    ),
    _def(
        "langflow.timeout",
        value_type=SettingType.NUMBER,
        category="langflow",
        description="LangFlow HTTP request timeout in seconds. Agent flows (alert triage, case chat) make multiple LLM round-trips and tool calls, so this needs to be well above a single LLM response time.",
        default=300,
    ),
    _def(
        "langflow.default_flow_id",
        category="langflow",
        description="Default LangFlow flow ID for general chat",
        default=None,
    ),
    _def(
        "langflow.case_detail_flow_id",
        category="langflow",
        description="LangFlow flow ID for case context chat",
        default=None,
    ),
    _def(
        "langflow.task_detail_flow_id",
        category="langflow",
        description="LangFlow flow ID for task context chat",
        default=None,
    ),
    _def(
        "langflow.autonomous_task_flow_id",
        category="langflow",
        description="LangFlow flow ID for autonomous task execution when tasks are assigned to assignable NHI accounts",
        default=None,
    ),
    _def(
        "langflow.alert_triage_flow_id",
        category="langflow",
        description="LangFlow flow ID for alert triage",
        default=None,
    ),
)

# ---------------------------------------------------------------------------
# Feature flags / triage  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "triage.auto_enqueue",
        value_type=SettingType.BOOLEAN,
        category="features",
        description="Automatically enqueue new alerts for AI triage",
        default=False,
    ),
    _def(
        "case_closure.recommended_tags",
        value_type=SettingType.JSON,
        category="features",
        description="Recommended tags for case closure",
        default=None,
    ),
    _def(
        SIDEBAR_BADGE_SETTINGS_KEY,
        value_type=SettingType.JSON,
        category="user_interface",
        description="Which items count toward navigation badges for queues and pinned Shared Filters",
        default=DEFAULT_SIDEBAR_BADGE_SETTINGS.model_dump(mode="json"),
    ),
    _def(
        "link_templates.allowed_url_schemes_extra",
        value_type=SettingType.JSON,
        category="link_templates",
        description="Additional URL schemes allowed in shared and personal link templates beyond http, https, mailto, and tel",
        default=[],
    ),
)

# ---------------------------------------------------------------------------
# Enrichment framework  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "enrichment.cache.default_ttl_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="Default TTL for provider cache entries in seconds",
        default=86400,
    ),
    _def(
        "enrichment.cache.hot_cache_max_size",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="Maximum number of process-local enrichment cache entries",
        default=1024,
    ),
    _def(
        "enrichment.ignore_timeline_tag",
        category="enrichment",
        description="Timeline items with this tag are skipped by all item enrichment providers",
        default="migrated",
    ),
    _def(
        "enrichment.cross_case_observable.enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable exact-match observable correlation across alert, case, and task timelines",
        default=True,
    ),
    _def(
        "enrichment.cross_case_observable.ttl_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="Legacy TTL for observable correlation results in seconds",
        default=3600,
    ),
    _def(
        "enrichment.cross_case_observable.max_lookback_days",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="Maximum age, in days, for alert, case, and task rows considered by observable correlation",
        default=180,
    ),
    _def(
        "enrichment.entra_id.enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable Microsoft Entra ID user enrichment provider",
        default=False,
    ),
    _def(
        "enrichment.entra_id.tenant_id",
        category="enrichment",
        description="Microsoft Entra tenant ID used for Graph API authentication",
        default=None,
    ),
    _def(
        "enrichment.entra_id.client_id",
        category="enrichment",
        description="Microsoft Entra client ID for the enrichment application",
        default=None,
    ),
    _def(
        "enrichment.entra_id.client_secret",
        is_secret=True,
        category="enrichment",
        description="Microsoft Entra client secret for the enrichment application",
        default=None,
    ),
    _def(
        "enrichment.entra_id.ttl_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="TTL for Microsoft Entra enrichment results in seconds",
        default=86400,
    ),
    _def(
        "enrichment.entra_id.request_timeout_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="Microsoft Graph per-request timeout for Entra ID enrichment and bulk sync in seconds",
        default=30,
    ),
    _def(
        "enrichment.entra_id.bulk_sync_page_size",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="Microsoft Graph user page size for Entra ID bulk sync, clamped by the backend to 1-999",
        default=999,
    ),
    _def(
        "enrichment.entra_id.bulk_sync_max_records",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="Maximum Entra ID users processed per bulk sync run; 0 means unlimited",
        default=0,
    ),
    _def(
        "enrichment.google_workspace.enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable Google Workspace user enrichment provider",
        default=False,
    ),
    _def(
        "enrichment.google_workspace.domain",
        category="enrichment",
        description="Primary Google Workspace domain for directory lookups",
        default=None,
    ),
    _def(
        "enrichment.google_workspace.client_email",
        category="enrichment",
        description="Google service account client email used for directory access",
        default=None,
    ),
    _def(
        "enrichment.google_workspace.private_key",
        is_secret=True,
        category="enrichment",
        description="Google service account private key used for directory access",
        default=None,
    ),
    _def(
        "enrichment.google_workspace.private_key_id",
        category="enrichment",
        description="Optional Google service account private key ID",
        default=None,
    ),
    _def(
        "enrichment.google_workspace.token_uri",
        category="enrichment",
        description="Token URI used for Google service account access token exchange",
        default="https://oauth2.googleapis.com/token",
    ),
    _def(
        "enrichment.google_workspace.service_account_json",
        is_secret=True,
        category="enrichment",
        description="Deprecated legacy Google service account JSON blob used for directory access fallback",
        default=None,
    ),
    _def(
        "enrichment.google_workspace.admin_email",
        category="enrichment",
        description="Admin email to impersonate for Google Workspace directory access",
        default=None,
    ),
    _def(
        "enrichment.google_workspace.ttl_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="TTL for Google Workspace enrichment results in seconds",
        default=86400,
    ),
    _def(
        "enrichment.ldap.enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable LDAP user enrichment provider",
        default=False,
    ),
    _def(
        "enrichment.ldap.url",
        category="enrichment",
        description="LDAP or LDAPS connection URL",
        default=None,
    ),
    _def(
        "enrichment.ldap.bind_dn",
        category="enrichment",
        description="LDAP bind DN for enrichment queries",
        default=None,
    ),
    _def(
        "enrichment.ldap.bind_password",
        is_secret=True,
        category="enrichment",
        description="LDAP bind password for enrichment queries",
        default=None,
    ),
    _def(
        "enrichment.ldap.search_base",
        category="enrichment",
        description="LDAP base DN used for user searches",
        default=None,
    ),
    _def(
        "enrichment.ldap.use_ssl",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Use SSL/TLS when connecting to the LDAP server",
        default=True,
    ),
    _def(
        "enrichment.ldap.ca_certs_file",
        category="enrichment",
        description="Optional CA bundle path used to validate LDAPS certificates",
        default=None,
    ),
    _def(
        "enrichment.ldap.user_search_filter",
        category="enrichment",
        description="LDAP search filter template for on-demand user lookups; use {uid} as the placeholder",
        default="(|(sAMAccountName={uid})(userPrincipalName={uid})(mail={uid}))",
    ),
    _def(
        "enrichment.ldap.ttl_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="TTL for LDAP enrichment results in seconds",
        default=86400,
    ),
    _def(
        "enrichment.servicenow.enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable ServiceNow user enrichment provider",
        default=False,
    ),
    _def(
        "enrichment.servicenow.instance_url",
        category="enrichment",
        description="Base ServiceNow instance URL, for example https://example.service-now.com",
        default=None,
    ),
    _def(
        "enrichment.servicenow.username",
        category="enrichment",
        description="ServiceNow API username with read access to the configured user table",
        default=None,
    ),
    _def(
        "enrichment.servicenow.password",
        is_secret=True,
        category="enrichment",
        description="ServiceNow API password for the configured API user",
        default=None,
    ),
    _def(
        "enrichment.servicenow.auth_type",
        category="enrichment",
        description="ServiceNow authentication mode: basic or oauth_password",
        default="basic",
    ),
    _def(
        "enrichment.servicenow.oauth_client_id",
        category="enrichment",
        description="ServiceNow OAuth application client ID",
        default=None,
    ),
    _def(
        "enrichment.servicenow.oauth_client_secret",
        is_secret=True,
        category="enrichment",
        description="ServiceNow OAuth application client secret",
        default=None,
    ),
    _def(
        "enrichment.servicenow.table",
        category="enrichment",
        description="ServiceNow table used for user enrichment lookups",
        default="sys_user",
    ),
    _def(
        "enrichment.servicenow.user_table_enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable ServiceNow user table enrichment lookups",
        default=True,
    ),
    _def(
        "enrichment.servicenow.user_query_field",
        category="enrichment",
        description="Comma-separated ServiceNow user table fields matched by the simplified setup form",
        default="user_name",
    ),
    _def(
        "enrichment.servicenow.active_only",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Append active=true to simplified ServiceNow user lookups",
        default=True,
    ),
    _def(
        "enrichment.servicenow.fields",
        category="enrichment",
        description="Comma-separated ServiceNow fields returned for enrichment and bulk sync",
        default=(
            "sys_id,user_name,email,name,first_name,last_name,title,department,"
            "department.name,company,company.name,phone,mobile_phone,active,vip,u_privileged_user"
        ),
    ),
    _def(
        "enrichment.servicenow.user_vip_field",
        category="enrichment",
        description="ServiceNow user field that marks VIP users",
        default="vip",
    ),
    _def(
        "enrichment.servicenow.user_privileged_field",
        category="enrichment",
        description="ServiceNow user field that marks privileged users",
        default="u_privileged_user",
    ),
    _def(
        "enrichment.servicenow.lookup_query_template",
        category="enrichment",
        description="Legacy compatibility mirror derived from the ServiceNow user lookup fields",
        default="email={value}^ORuser_name={value}^ORname={value}",
    ),
    _def(
        "enrichment.servicenow.bulk_sync_query",
        category="enrichment",
        description="ServiceNow encoded query used for bulk sync/backfill",
        default="active=true",
    ),
    _def(
        "enrichment.servicenow.page_size",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="ServiceNow bulk sync page size, clamped by the backend to 1-1000",
        default=500,
    ),
    _def(
        "enrichment.servicenow.max_records",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description=(
            "Maximum ServiceNow records processed per bulk sync/backfill run, "
            "clamped by the backend to 1-50000"
        ),
        default=5000,
    ),
    _def(
        "enrichment.servicenow.ttl_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="TTL for ServiceNow enrichment results in seconds",
        default=86400,
    ),
    _def(
        "enrichment.servicenow.cmdb_table",
        category="enrichment",
        description="ServiceNow CMDB table used for system lookups",
        default="cmdb_ci",
    ),
    _def(
        "enrichment.servicenow.cmdb_table_enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable ServiceNow CMDB table enrichment lookups",
        default=True,
    ),
    _def(
        "enrichment.servicenow.cmdb_query_field",
        category="enrichment",
        description="Comma-separated ServiceNow CMDB fields matched against timeline system identifiers",
        default="name",
    ),
    _def(
        "enrichment.servicenow.cmdb_fields",
        category="enrichment",
        description="Comma-separated ServiceNow CMDB fields returned for system enrichment",
        default="sys_id,name,fqdn,ip_address,asset_tag,classification,criticality,u_privileged_system,install_status",
    ),
    _def(
        "enrichment.servicenow.cmdb_criticality_field",
        category="enrichment",
        description="ServiceNow CMDB field that marks critical systems",
        default="criticality",
    ),
    _def(
        "enrichment.servicenow.cmdb_privileged_field",
        category="enrichment",
        description="ServiceNow CMDB field that marks privileged systems",
        default="u_privileged_system",
    ),
    _def(
        "enrichment.maxmind.enabled",
        value_type=SettingType.BOOLEAN,
        category="enrichment",
        description="Enable MaxMind MMDB enrichment provider",
        default=False,
    ),
    _def(
        "enrichment.maxmind.account_id",
        category="enrichment",
        description="MaxMind account ID used for direct database downloads",
        default=None,
    ),
    _def(
        "enrichment.maxmind.license_key",
        is_secret=True,
        category="enrichment",
        description="MaxMind license key used for direct database downloads",
        default=None,
    ),
    _def(
        "enrichment.maxmind.edition_ids",
        value_type=SettingType.JSON,
        category="enrichment",
        description="Configured MaxMind MMDB editions to download and use for enrichment",
        default=["GeoLite2-ASN", "GeoLite2-City", "GeoLite2-Country"],
    ),
    _def(
        "enrichment.maxmind.ttl_seconds",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="TTL for MaxMind enrichment results in seconds",
        default=604800,
    ),
    _def(
        "enrichment.maxmind.update_frequency_hours",
        value_type=SettingType.NUMBER,
        category="enrichment",
        description="How often workers should check for MaxMind database updates",
        default=24,
    ),
    _def(
        "enrichment.maxmind.local_cache_dir",
        category="enrichment",
        description="Local filesystem directory where workers cache MaxMind MMDB files",
        default="/tmp/tmi-maxmind",
        local_only=True,
    ),
    _def(
        "enrichment.maxmind.storage_prefix",
        category="enrichment",
        description="Blob storage prefix used for MaxMind MMDB and metadata objects",
        default="maxmind/",
        local_only=True,
    ),
    *_bulk_sync_schedule_defs("entra_id", "Microsoft Entra ID"),
    *_bulk_sync_schedule_defs("google_workspace", "Google Workspace"),
    *_bulk_sync_schedule_defs("ldap", "LDAP / Active Directory"),
    *_bulk_sync_schedule_defs("servicenow", "ServiceNow"),
)

# ---------------------------------------------------------------------------
# Passkey / WebAuthn  (hot-swappable)
# ---------------------------------------------------------------------------
_register(
    _def(
        "auth.passkeys.rp_id",
        category="passkeys",
        description="WebAuthn Relying Party ID (usually the domain)",
        default="localhost",
    ),
    _def(
        "auth.passkeys.rp_name",
        category="passkeys",
        description="WebAuthn Relying Party display name",
        default="Tidemark Intercept",
    ),
    _def(
        "auth.passkeys.expected_origins",
        value_type=SettingType.JSON,
        category="passkeys",
        description="Allowed WebAuthn origins (JSON array or comma-separated string)",
        default=None,
    ),
    _def(
        "auth.passkeys.timeout_ms",
        value_type=SettingType.NUMBER,
        category="passkeys",
        description="WebAuthn challenge timeout in milliseconds",
        default=60000,
    ),
    _def(
        "auth.passkeys.challenge_ttl_seconds",
        value_type=SettingType.NUMBER,
        category="passkeys",
        description="WebAuthn challenge time-to-live in seconds",
        default=300,
    ),
    _def(
        "auth.passkeys.user_verification",
        category="passkeys",
        description="WebAuthn user verification requirement (required, preferred, discouraged)",
        default="required",
    ),
    _def(
        "auth.passkeys.resident_key",
        local_only=True,
        category="passkeys",
        description="WebAuthn discoverable credential requirement (fixed to required)",
        default="required",
    ),
    _def(
        "auth.passkeys.attestation",
        category="passkeys",
        description="WebAuthn attestation conveyance (none, indirect, direct, enterprise)",
        default="none",
    ),
    _def(
        "auth.passkeys.authenticator_attachment",
        category="passkeys",
        description="WebAuthn authenticator attachment (platform, cross-platform, or null for any)",
        default=None,
    ),
)


# ---------------------------------------------------------------------------
# Public helpers
# ---------------------------------------------------------------------------

_SENTINEL = object()

# Lazy-loaded .env mapping – populated once on first call to ``get_local``.
_dotenv_values: Optional[Dict[str, str]] = None


def _load_dotenv() -> Dict[str, str]:
    """Load ``.env`` file once and cache the result."""
    global _dotenv_values
    if _dotenv_values is None:
        try:
            from dotenv import dotenv_values  # shipped with pydantic-settings
            _dotenv_values = {k: v for k, v in dotenv_values(".env").items() if v is not None}
        except ImportError:
            _dotenv_values = {}
    return _dotenv_values


def get_environment_value(env_var: str) -> Optional[str]:
    """Resolve one environment name from the process, then the cached .env."""
    import os

    value = os.getenv(env_var)
    if value is not None:
        return value
    return _load_dotenv().get(env_var)


def get_setting_default(key: str) -> Any:
    """Return a registered setting's canonical default."""
    try:
        return SETTINGS_REGISTRY[key].default
    except KeyError:
        raise KeyError(f"Unknown setting key: {key!r}") from None


def get_local(key: str, default: Any = _SENTINEL) -> Any:
    """Read a setting value from environment / .env only (no database).

    Intended for bootstrap-phase and singleton callers that cannot use
    the async ``SettingsService``.

    Resolution order:
        1. ``os.environ[env_var]``  (real environment variable)
        2. ``.env`` file value (loaded via python-dotenv)
        3. Registry default
        4. *default* argument (if provided)

    Raises ``KeyError`` if the key is not in the registry and no *default*
    is supplied.
    """
    defn = SETTINGS_REGISTRY.get(key)
    if defn is None:
        if default is _SENTINEL:
            raise KeyError(f"Unknown setting key: {key!r}")
        return default

    # 1–2. Real environment variable, then .env file.
    raw = get_environment_value(defn.env_var)
    if raw is not None:
        return coerce_setting_value(raw, defn.value_type)

    # 3. Registry default
    if defn.default is not None:
        return defn.default

    # 4. Caller-supplied default
    if default is not _SENTINEL:
        return default

    return defn.default  # may be None


def coerce_setting_value(raw: str, value_type: SettingType) -> Any:
    """Coerce a raw string value based on SettingType."""
    import json

    if value_type == SettingType.NUMBER:
        try:
            return int(raw)
        except ValueError:
            return float(raw)
    elif value_type == SettingType.BOOLEAN:
        return raw.lower() in ("true", "1", "yes", "on")
    elif value_type == SettingType.JSON:
        return json.loads(raw)
    return raw
