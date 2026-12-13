import pytest
from httpx import ASGITransport, AsyncClient

from app.database import init_db
from app.main import app


@pytest.mark.asyncio
async def test_health_and_monitor_crud():
    await init_db()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        health = await client.get("/health")
        assert health.status_code == 200
        assert health.json() == {"status": "ok"}

        # Create monitor
        create_resp = await client.post(
            "/monitors",
            json={
                "name": "Pokemon Center TCG",
                "url": "https://www.pokemoncenter.ca/en-ca/category/trading-card-game",
                "interval_seconds": 10,
                "use_playwright": False,
                "detect_queue": True,
                "is_active": False,
                "fields": [
                    {
                        "name": "Products",
                        "xpath": "//div[@class='product-title']/text()",
                        "mode": "new_items",
                    }
                ],
            },
        )
        assert create_resp.status_code == 201
        created = create_resp.json()
        monitor_id = created["id"]
        assert created["name"] == "Pokemon Center TCG"
        assert created["interval_seconds"] == 10
        assert created["detect_queue"] is True
        assert len(created["fields"]) == 1

        # List monitors
        list_resp = await client.get("/monitors")
        assert list_resp.status_code == 200
        assert any(m["id"] == monitor_id for m in list_resp.json())

        # Register device token
        dev_resp = await client.post(
            "/devices/register",
            json={
                "expo_push_token": "ExponentPushToken[test-token-12345]",
                "device_name": "Test Phone",
                "platform": "ios",
            },
        )
        assert dev_resp.status_code == 200
        assert dev_resp.json()["expo_push_token"] == "ExponentPushToken[test-token-12345]"

        # Delete monitor
        del_resp = await client.delete(f"/monitors/{monitor_id}")
        assert del_resp.status_code == 204
