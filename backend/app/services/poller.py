import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.config import settings
from app.database import AsyncSessionLocal
from app.models import Monitor, MonitorRun
from app.services.extractor import extract_xpaths
from app.services.fetcher import fetcher
from app.services.notifier import notifier
from app.services.queue_detector import detect_queue

logger = logging.getLogger(__name__)


class MonitorPoller:
    """
    High-speed asyncio scheduler.
    Each active monitor runs in its own lightweight coroutine loop with
    concurrency bounded by a semaphore, prioritizing low-latency detection & push.
    """

    def __init__(self) -> None:
        self._tasks: dict[int, asyncio.Task] = {}
        self._wake_events: dict[int, asyncio.Event] = {}
        self._semaphore = asyncio.Semaphore(settings.max_concurrent_polls)
        self._running = False

    async def start(self) -> None:
        self._running = True
        await fetcher.start()
        await notifier.start()
        async with AsyncSessionLocal() as db:
            result = await db.execute(select(Monitor.id).where(Monitor.is_active.is_(True)))
            monitor_ids = list(result.scalars().all())
        for mid in monitor_ids:
            self.schedule_monitor(mid)
        logger.info("MonitorPoller started with %d active monitors", len(monitor_ids))

    async def stop(self) -> None:
        self._running = False
        for task in list(self._tasks.values()):
            task.cancel()
        if self._tasks:
            await asyncio.gather(*self._tasks.values(), return_exceptions=True)
        self._tasks.clear()
        self._wake_events.clear()
        await fetcher.close()
        await notifier.close()

    def schedule_monitor(self, monitor_id: int) -> None:
        if not self._running:
            return
        if monitor_id in self._tasks and not self._tasks[monitor_id].done():
            return
        event = asyncio.Event()
        self._wake_events[monitor_id] = event
        self._tasks[monitor_id] = asyncio.create_task(self._monitor_loop(monitor_id, event))

    def unschedule_monitor(self, monitor_id: int) -> None:
        task = self._tasks.pop(monitor_id, None)
        self._wake_events.pop(monitor_id, None)
        if task and not task.done():
            task.cancel()

    def trigger_now(self, monitor_id: int) -> None:
        event = self._wake_events.get(monitor_id)
        if event:
            event.set()
        else:
            self.schedule_monitor(monitor_id)

    async def _monitor_loop(self, monitor_id: int, wake_event: asyncio.Event) -> None:
        while self._running:
            interval = 30
            try:
                async with self._semaphore:
                    interval = await self.run_once(monitor_id)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.exception("Unexpected error polling monitor %d: %s", monitor_id, exc)
                interval = 30

            if interval <= 0:
                # Monitor was deleted or deactivated
                break

            try:
                await asyncio.wait_for(wake_event.wait(), timeout=interval)
                wake_event.clear()
            except asyncio.TimeoutError:
                pass
            except asyncio.CancelledError:
                break

    async def run_once(self, monitor_id: int) -> int:
        """
        Execute a single poll cycle for monitor_id.
        Returns the monitor's interval_seconds, or 0 if inactive/deleted.
        """
        async with AsyncSessionLocal() as db:
            result = await db.execute(
                select(Monitor)
                .options(selectinload(Monitor.fields))
                .where(Monitor.id == monitor_id)
            )
            monitor = result.scalar_one_or_none()
            if monitor is None or not monitor.is_active:
                return 0

            custom_headers = None
            if monitor.custom_headers_json:
                try:
                    custom_headers = json.loads(monitor.custom_headers_json)
                except json.JSONDecodeError:
                    custom_headers = None

            fetch_res = await fetcher.fetch(
                monitor.url,
                use_playwright=monitor.use_playwright,
                custom_headers=custom_headers,
                etag=monitor.etag,
                last_modified=monitor.last_modified,
            )

            now = datetime.now(timezone.utc)
            monitor.last_checked_at = now
            monitor.last_latency_ms = fetch_res.latency_ms
            if fetch_res.etag:
                monitor.etag = fetch_res.etag
            if fetch_res.last_modified:
                monitor.last_modified = fetch_res.last_modified

            if fetch_res.error:
                monitor.last_status = "error"
                monitor.last_error = fetch_res.error
                db.add(
                    MonitorRun(
                        monitor_id=monitor.id,
                        checked_at=now,
                        status="error",
                        http_status=fetch_res.status_code,
                        latency_ms=fetch_res.latency_ms,
                        queue_detected=False,
                        error_message=fetch_res.error,
                    )
                )
                await db.commit()
                return monitor.interval_seconds

            if fetch_res.not_modified:
                monitor.last_status = "not_modified"
                monitor.last_error = None
                db.add(
                    MonitorRun(
                        monitor_id=monitor.id,
                        checked_at=now,
                        status="not_modified",
                        http_status=304,
                        latency_ms=fetch_res.latency_ms,
                        queue_detected=monitor.queue_state == "queued",
                        queue_provider=monitor.queue_provider,
                    )
                )
                await db.commit()
                return monitor.interval_seconds

            # 1. Queue Detection (e.g., pokemoncenter.ca, Queue-it, Cloudflare Waiting Room)
            queue_res = None
            if monitor.detect_queue:
                queue_res = detect_queue(
                    original_url=monitor.url,
                    final_url=fetch_res.final_url,
                    status_code=fetch_res.status_code,
                    headers=fetch_res.headers,
                    html_body=fetch_res.html,
                )

                if queue_res.detected:
                    was_queued = monitor.queue_state == "queued"
                    monitor.queue_state = "queued"
                    monitor.queue_provider = queue_res.provider
                    monitor.last_status = "queued"
                    monitor.last_error = None

                    if not was_queued:
                        await notifier.create_and_dispatch_alert(
                            db,
                            monitor_id=monitor.id,
                            monitor_name=monitor.name,
                            alert_type="queue_started",
                            title=f"Queue Detected: {monitor.name}",
                            body=queue_res.reason or f"Virtual queue active ({queue_res.provider})",
                            payload={
                                "url": monitor.url,
                                "final_url": fetch_res.final_url,
                                "provider": queue_res.provider,
                                "confidence": queue_res.confidence,
                            },
                        )

                    db.add(
                        MonitorRun(
                            monitor_id=monitor.id,
                            checked_at=now,
                            status="queued",
                            http_status=fetch_res.status_code,
                            latency_ms=fetch_res.latency_ms,
                            queue_detected=True,
                            queue_provider=queue_res.provider,
                            queue_details=queue_res.reason,
                        )
                    )
                    await db.commit()
                    return monitor.interval_seconds

                # Queue cleared transition!
                if monitor.queue_state == "queued":
                    prev_provider = monitor.queue_provider
                    monitor.queue_state = "normal"
                    monitor.queue_provider = None
                    await notifier.create_and_dispatch_alert(
                        db,
                        monitor_id=monitor.id,
                        monitor_name=monitor.name,
                        alert_type="queue_cleared",
                        title=f"Queue Cleared: {monitor.name}",
                        body=f"Site is back to normal (was {prev_provider or 'queued'}).",
                        payload={"url": monitor.url, "previous_provider": prev_provider},
                    )

            # 2. XPath Extraction & Diffing
            changes: list[dict[str, Any]] = []
            field_errors: list[str] = []

            if monitor.fields:
                xpaths = [f.xpath for f in monitor.fields]
                extractions = extract_xpaths(fetch_res.html, xpaths)

                for field, ext in zip(monitor.fields, extractions):
                    if ext.error:
                        field_errors.append(f"{field.name}: {ext.error}")
                        continue

                    if field.mode == "new_items":
                        seen: list[str] = []
                        if field.seen_items_json:
                            try:
                                seen = json.loads(field.seen_items_json)
                            except json.JSONDecodeError:
                                seen = []
                        seen_set = set(seen)
                        current_items = list(dict.fromkeys(ext.matches))  # preserve order, dedupe

                        if field.seen_items_json is None:
                            # First baseline capture
                            field.seen_items_json = json.dumps(current_items)
                            field.last_value = json.dumps(current_items[:5])
                        else:
                            new_items = [item for item in current_items if item not in seen_set]
                            if new_items:
                                updated_seen = seen + new_items
                                field.seen_items_json = json.dumps(updated_seen[-500:])
                                field.last_value = json.dumps(current_items[:5])
                                changes.append(
                                    {
                                        "field_name": field.name,
                                        "mode": "new_items",
                                        "added_items": new_items,
                                    }
                                )
                    else:
                        # value_changed mode
                        new_val = " | ".join(ext.matches) if ext.matches else ""
                        if field.last_value is None:
                            # Baseline capture
                            field.last_value = new_val
                        elif new_val != field.last_value:
                            old_val = field.last_value
                            field.last_value = new_val
                            changes.append(
                                {
                                    "field_name": field.name,
                                    "mode": "value_changed",
                                    "old_value": old_val,
                                    "new_value": new_val,
                                }
                            )

            if changes:
                monitor.last_status = "changed"
                monitor.last_error = "; ".join(field_errors) if field_errors else None
                summary_parts = []
                for c in changes:
                    if c["mode"] == "new_items":
                        preview = ", ".join(c["added_items"][:3])
                        summary_parts.append(
                            f"{c['field_name']}: +{len(c['added_items'])} new ({preview})"
                        )
                    else:
                        summary_parts.append(
                            f"{c['field_name']}: '{c['old_value']}' -> '{c['new_value']}'"
                        )

                await notifier.create_and_dispatch_alert(
                    db,
                    monitor_id=monitor.id,
                    monitor_name=monitor.name,
                    alert_type="new_items"
                    if any(c["mode"] == "new_items" for c in changes)
                    else "field_changed",
                    title=f"Update: {monitor.name}",
                    body=" | ".join(summary_parts)[:240],
                    payload={"url": monitor.url, "changes": changes},
                )
            elif field_errors:
                monitor.last_status = "error"
                monitor.last_error = "; ".join(field_errors)
            else:
                monitor.last_status = "ok"
                monitor.last_error = None

            db.add(
                MonitorRun(
                    monitor_id=monitor.id,
                    checked_at=now,
                    status=monitor.last_status,
                    http_status=fetch_res.status_code,
                    latency_ms=fetch_res.latency_ms,
                    queue_detected=False,
                    changes_json=json.dumps(changes) if changes else None,
                    error_message=monitor.last_error,
                )
            )
            await db.commit()
            return monitor.interval_seconds


poller = MonitorPoller()
