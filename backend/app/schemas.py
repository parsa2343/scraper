import json
from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


DetectionMode = Literal["value_changed", "new_items"]


class MonitorFieldCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    xpath: str = Field(..., min_length=1)
    mode: DetectionMode = "value_changed"


class MonitorFieldRead(BaseModel):
    id: int
    name: str
    xpath: str
    mode: DetectionMode
    last_value: str | None = None
    seen_items: list[str] = Field(default_factory=list)
    updated_at: datetime

    @classmethod
    def from_orm_field(cls, field: Any) -> "MonitorFieldRead":
        seen = []
        if field.seen_items_json:
            try:
                seen = json.loads(field.seen_items_json)
            except json.JSONDecodeError:
                seen = []
        return cls(
            id=field.id,
            name=field.name,
            xpath=field.xpath,
            mode=field.mode,
            last_value=field.last_value,
            seen_items=seen,
            updated_at=field.updated_at,
        )


class MonitorCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    url: str = Field(..., min_length=4)
    interval_seconds: int = Field(default=30, ge=5, le=86400)
    use_playwright: bool = False
    detect_queue: bool = True
    is_active: bool = True
    custom_headers: dict[str, str] | None = None
    fields: list[MonitorFieldCreate] = Field(default_factory=list)

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        v = v.strip()
        if not (v.startswith("http://") or v.startswith("https://")):
            raise ValueError("URL must start with http:// or https://")
        return v


class MonitorUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    url: str | None = Field(default=None, min_length=4)
    interval_seconds: int | None = Field(default=None, ge=5, le=86400)
    use_playwright: bool | None = None
    detect_queue: bool | None = None
    is_active: bool | None = None
    custom_headers: dict[str, str] | None = None
    fields: list[MonitorFieldCreate] | None = None

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if not (v.startswith("http://") or v.startswith("https://")):
            raise ValueError("URL must start with http:// or https://")
        return v


class MonitorRead(BaseModel):
    id: int
    name: str
    url: str
    interval_seconds: int
    use_playwright: bool
    detect_queue: bool
    queue_state: str
    queue_provider: str | None = None
    custom_headers: dict[str, str] | None = None
    is_active: bool
    last_checked_at: datetime | None = None
    last_latency_ms: int | None = None
    last_status: str
    last_error: str | None = None
    created_at: datetime
    updated_at: datetime
    fields: list[MonitorFieldRead] = Field(default_factory=list)

    @classmethod
    def from_orm_monitor(cls, monitor: Any) -> "MonitorRead":
        headers = None
        if monitor.custom_headers_json:
            try:
                headers = json.loads(monitor.custom_headers_json)
            except json.JSONDecodeError:
                headers = None
        return cls(
            id=monitor.id,
            name=monitor.name,
            url=monitor.url,
            interval_seconds=monitor.interval_seconds,
            use_playwright=monitor.use_playwright,
            detect_queue=monitor.detect_queue,
            queue_state=monitor.queue_state,
            queue_provider=monitor.queue_provider,
            custom_headers=headers,
            is_active=monitor.is_active,
            last_checked_at=monitor.last_checked_at,
            last_latency_ms=monitor.last_latency_ms,
            last_status=monitor.last_status,
            last_error=monitor.last_error,
            created_at=monitor.created_at,
            updated_at=monitor.updated_at,
            fields=[MonitorFieldRead.from_orm_field(f) for f in monitor.fields],
        )


class MonitorRunRead(BaseModel):
    id: int
    monitor_id: int
    checked_at: datetime
    status: str
    http_status: int | None = None
    latency_ms: int | None = None
    queue_detected: bool
    queue_provider: str | None = None
    queue_details: str | None = None
    changes: list[dict[str, Any]] = Field(default_factory=list)
    error_message: str | None = None

    @classmethod
    def from_orm_run(cls, run: Any) -> "MonitorRunRead":
        changes = []
        if run.changes_json:
            try:
                changes = json.loads(run.changes_json)
            except json.JSONDecodeError:
                changes = []
        return cls(
            id=run.id,
            monitor_id=run.monitor_id,
            checked_at=run.checked_at,
            status=run.status,
            http_status=run.http_status,
            latency_ms=run.latency_ms,
            queue_detected=run.queue_detected,
            queue_provider=run.queue_provider,
            queue_details=run.queue_details,
            changes=changes,
            error_message=run.error_message,
        )


class AlertRead(BaseModel):
    id: int
    monitor_id: int
    monitor_name: str
    alert_type: str
    title: str
    body: str
    payload: dict[str, Any] | None = None
    is_read: bool
    push_sent: bool
    push_error: str | None = None
    created_at: datetime

    @classmethod
    def from_orm_alert(cls, alert: Any) -> "AlertRead":
        payload = None
        if alert.payload_json:
            try:
                payload = json.loads(alert.payload_json)
            except json.JSONDecodeError:
                payload = None
        return cls(
            id=alert.id,
            monitor_id=alert.monitor_id,
            monitor_name=alert.monitor_name,
            alert_type=alert.alert_type,
            title=alert.title,
            body=alert.body,
            payload=payload,
            is_read=alert.is_read,
            push_sent=alert.push_sent,
            push_error=alert.push_error,
            created_at=alert.created_at,
        )


class DeviceRegisterRequest(BaseModel):
    expo_push_token: str = Field(..., min_length=10, max_length=255)
    device_name: str | None = None
    platform: str | None = None


class DeviceTokenRead(BaseModel):
    id: int
    expo_push_token: str
    device_name: str | None = None
    platform: str | None = None
    is_active: bool
    created_at: datetime
    last_seen_at: datetime

    model_config = {"from_attributes": True}


class PlaygroundFieldInput(BaseModel):
    name: str = "Field 1"
    xpath: str = Field(..., min_length=1)


class PlaygroundRequest(BaseModel):
    url: str = Field(..., min_length=4)
    use_playwright: bool = False
    detect_queue: bool = True
    custom_headers: dict[str, str] | None = None
    fields: list[PlaygroundFieldInput] = Field(default_factory=list)


class PlaygroundFieldResult(BaseModel):
    name: str
    xpath: str
    matches: list[str]
    count: int
    error: str | None = None


class QueueDetectionResult(BaseModel):
    detected: bool
    provider: str | None = None
    confidence: str = "none"
    reason: str | None = None


class PlaygroundResponse(BaseModel):
    url: str
    final_url: str
    http_status: int | None
    latency_ms: int
    queue: QueueDetectionResult
    fields: list[PlaygroundFieldResult]
    error: str | None = None
