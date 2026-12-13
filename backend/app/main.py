from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import init_db
from app.routers import alerts, devices, monitors, playground
from app.services.poller import poller


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    await poller.start()
    try:
        yield
    finally:
        await poller.stop()


app = FastAPI(
    title="SpeedScraper Monitor API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def api_key_auth(request: Request, call_next):
    if settings.api_key and request.url.path not in ("/health", "/docs", "/openapi.json"):
        provided = request.headers.get("X-API-Key", "")
        if provided != settings.api_key:
            return JSONResponse(status_code=401, content={"detail": "Invalid or missing API key"})
    return await call_next(request)


@app.get("/health")
async def health_check():
    return {"status": "ok"}


app.include_router(monitors.router)
app.include_router(playground.router)
app.include_router(alerts.router)
app.include_router(devices.router)
