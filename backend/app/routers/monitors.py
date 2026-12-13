import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import Monitor, MonitorField, MonitorRun
from app.schemas import MonitorCreate, MonitorRead, MonitorRunRead, MonitorUpdate
from app.services.poller import poller

router = APIRouter(prefix="/monitors", tags=["monitors"])


@router.get("", response_model=list[MonitorRead])
async def list_monitors(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Monitor).options(selectinload(Monitor.fields)).order_by(desc(Monitor.id))
    )
    monitors = result.scalars().all()
    return [MonitorRead.from_orm_monitor(m) for m in monitors]


@router.post("", response_model=MonitorRead, status_code=status.HTTP_201_CREATED)
async def create_monitor(payload: MonitorCreate, db: AsyncSession = Depends(get_db)):
    monitor = Monitor(
        name=payload.name.strip(),
        url=payload.url,
        interval_seconds=payload.interval_seconds,
        use_playwright=payload.use_playwright,
        detect_queue=payload.detect_queue,
        is_active=payload.is_active,
        custom_headers_json=json.dumps(payload.custom_headers) if payload.custom_headers else None,
    )
    for f in payload.fields:
        monitor.fields.append(
            MonitorField(name=f.name.strip(), xpath=f.xpath.strip(), mode=f.mode)
        )

    db.add(monitor)
    await db.commit()
    await db.refresh(monitor)

    if monitor.is_active:
        poller.schedule_monitor(monitor.id)

    return MonitorRead.from_orm_monitor(monitor)


@router.get("/{monitor_id}", response_model=MonitorRead)
async def get_monitor(monitor_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Monitor).options(selectinload(Monitor.fields)).where(Monitor.id == monitor_id)
    )
    monitor = result.scalar_one_or_none()
    if monitor is None:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return MonitorRead.from_orm_monitor(monitor)


@router.patch("/{monitor_id}", response_model=MonitorRead)
async def update_monitor(
    monitor_id: int, payload: MonitorUpdate, db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Monitor).options(selectinload(Monitor.fields)).where(Monitor.id == monitor_id)
    )
    monitor = result.scalar_one_or_none()
    if monitor is None:
        raise HTTPException(status_code=404, detail="Monitor not found")

    if payload.name is not None:
        monitor.name = payload.name.strip()
    if payload.url is not None:
        monitor.url = payload.url
        monitor.etag = None
        monitor.last_modified = None
    if payload.interval_seconds is not None:
        monitor.interval_seconds = payload.interval_seconds
    if payload.use_playwright is not None:
        monitor.use_playwright = payload.use_playwright
    if payload.detect_queue is not None:
        monitor.detect_queue = payload.detect_queue
    if payload.is_active is not None:
        monitor.is_active = payload.is_active
    if payload.custom_headers is not None:
        monitor.custom_headers_json = json.dumps(payload.custom_headers)

    if payload.fields is not None:
        monitor.fields.clear()
        for f in payload.fields:
            monitor.fields.append(
                MonitorField(name=f.name.strip(), xpath=f.xpath.strip(), mode=f.mode)
            )

    await db.commit()
    await db.refresh(monitor)

    if monitor.is_active:
        poller.schedule_monitor(monitor.id)
        poller.trigger_now(monitor.id)
    else:
        poller.unschedule_monitor(monitor.id)

    return MonitorRead.from_orm_monitor(monitor)


@router.delete("/{monitor_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_monitor(monitor_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Monitor).where(Monitor.id == monitor_id))
    monitor = result.scalar_one_or_none()
    if monitor is None:
        raise HTTPException(status_code=404, detail="Monitor not found")

    poller.unschedule_monitor(monitor_id)
    await db.delete(monitor)
    await db.commit()


@router.post("/{monitor_id}/check", response_model=MonitorRead)
async def check_monitor_now(monitor_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Monitor).where(Monitor.id == monitor_id))
    monitor = result.scalar_one_or_none()
    if monitor is None:
        raise HTTPException(status_code=404, detail="Monitor not found")

    if monitor.is_active:
        await poller.run_once(monitor_id)
    else:
        # Temporarily run once even if paused? Better to only run if active or run_once checks is_active.
        raise HTTPException(status_code=400, detail="Monitor is paused; resume it to check")

    refreshed = await db.execute(
        select(Monitor).options(selectinload(Monitor.fields)).where(Monitor.id == monitor_id)
    )
    return MonitorRead.from_orm_monitor(refreshed.scalar_one())


@router.get("/{monitor_id}/runs", response_model=list[MonitorRunRead])
async def get_monitor_runs(
    monitor_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(MonitorRun)
        .where(MonitorRun.monitor_id == monitor_id)
        .order_by(desc(MonitorRun.checked_at))
        .limit(limit)
    )
    runs = result.scalars().all()
    return [MonitorRunRead.from_orm_run(r) for r in runs]
