from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Alert
from app.schemas import AlertRead

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertRead])
async def list_alerts(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Alert).order_by(desc(Alert.created_at)).limit(limit)
    if unread_only:
        stmt = stmt.where(Alert.is_read.is_(False))
    result = await db.execute(stmt)
    return [AlertRead.from_orm_alert(a) for a in result.scalars().all()]


@router.post("/{alert_id}/read", response_model=AlertRead)
async def mark_alert_read(alert_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Alert).where(Alert.id == alert_id))
    alert = result.scalar_one_or_none()
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_read = True
    await db.commit()
    await db.refresh(alert)
    return AlertRead.from_orm_alert(alert)


@router.post("/read-all")
async def mark_all_alerts_read(db: AsyncSession = Depends(get_db)):
    await db.execute(update(Alert).where(Alert.is_read.is_(False)).values(is_read=True))
    await db.commit()
    return {"status": "ok"}
