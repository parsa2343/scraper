from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import DeviceToken
from app.schemas import DeviceRegisterRequest, DeviceTokenRead
from app.services.notifier import notifier

router = APIRouter(prefix="/devices", tags=["devices"])


@router.get("", response_model=list[DeviceTokenRead])
async def list_devices(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(DeviceToken).where(DeviceToken.is_active.is_(True)))
    return list(result.scalars().all())


@router.post("/register", response_model=DeviceTokenRead)
async def register_device(payload: DeviceRegisterRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(DeviceToken).where(DeviceToken.expo_push_token == payload.expo_push_token)
    )
    device = result.scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if device is None:
        device = DeviceToken(
            expo_push_token=payload.expo_push_token,
            device_name=payload.device_name,
            platform=payload.platform,
            is_active=True,
            last_seen_at=now,
        )
        db.add(device)
    else:
        device.device_name = payload.device_name or device.device_name
        device.platform = payload.platform or device.platform
        device.is_active = True
        device.last_seen_at = now

    await db.commit()
    await db.refresh(device)
    return device


@router.post("/test-push")
async def send_test_push(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(DeviceToken.expo_push_token).where(DeviceToken.is_active.is_(True))
    )
    tokens = list(result.scalars().all())
    sent, err = await notifier.send_expo_push(
        tokens,
        title="Scraper Alert Test",
        body="Push notifications are connected and ready for instant updates.",
        data={"test": True},
    )
    return {"sent": sent, "device_count": len(tokens), "error": err}
