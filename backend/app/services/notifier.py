import json
import logging
from typing import Any
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Alert, DeviceToken

logger = logging.getLogger(__name__)


class PushNotifier:
    """Dispatches instant Expo Push Notifications and records alerts in SQLite."""

    def __init__(self) -> None:
        self._client: httpx.AsyncClient | None = None

    async def start(self) -> None:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=httpx.Timeout(8.0))

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def send_expo_push(
        self,
        tokens: list[str],
        *,
        title: str,
        body: str,
        data: dict[str, Any] | None = None,
    ) -> tuple[bool, str | None]:
        if not tokens:
            return False, "No registered push tokens"

        if self._client is None:
            await self.start()
        assert self._client is not None

        headers = {
            "Accept": "application/json",
            "Accept-Encoding": "gzip, deflate",
            "Content-Type": "application/json",
        }
        if settings.expo_access_token:
            headers["Authorization"] = f"Bearer {settings.expo_access_token}"

        messages = [
            {
                "to": token,
                "sound": "default",
                "priority": "high",
                "title": title,
                "body": body,
                "data": data or {},
            }
            for token in tokens
        ]

        try:
            resp = await self._client.post(settings.expo_push_url, json=messages, headers=headers)
            if resp.status_code >= 400:
                return False, f"Expo Push HTTP {resp.status_code}: {resp.text[:200]}"
            return True, None
        except Exception as exc:
            logger.warning("Failed to send Expo push: %s", exc)
            return False, str(exc)

    async def create_and_dispatch_alert(
        self,
        db: AsyncSession,
        *,
        monitor_id: int,
        monitor_name: str,
        alert_type: str,
        title: str,
        body: str,
        payload: dict[str, Any] | None = None,
    ) -> Alert:
        result = await db.execute(
            select(DeviceToken.expo_push_token).where(DeviceToken.is_active.is_(True))
        )
        tokens = list(result.scalars().all())

        push_data = {
            "monitorId": monitor_id,
            "alertType": alert_type,
            **(payload or {}),
        }

        push_sent, push_error = await self.send_expo_push(
            tokens,
            title=title,
            body=body,
            data=push_data,
        )

        alert = Alert(
            monitor_id=monitor_id,
            monitor_name=monitor_name,
            alert_type=alert_type,
            title=title,
            body=body,
            payload_json=json.dumps(payload) if payload else None,
            is_read=False,
            push_sent=push_sent,
            push_error=push_error,
        )
        db.add(alert)
        return alert


notifier = PushNotifier()
