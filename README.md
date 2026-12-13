# SpeedScraper

High-speed website change monitor, XPath data extractor, and virtual queue detector (including `pokemoncenter.ca`, Queue-it, and Cloudflare Waiting Room) with instant mobile push notification popups.

## Architecture

- **`backend/`**: Python **FastAPI** + **SQLite (WAL)** + **`asyncio` Poller**
  - Persistent HTTP/2 connection pooling (`httpx`) + `ETag` / `If-Modified-Since` (`304 Not Modified`) caching for sub-second polling down to **5 seconds**.
  - Hybrid fetching: fast `httpx` + `lxml` XPath by default, with a per-URL toggle for **Playwright** JS rendering.
  - **Queue Detection**: Detects virtual queues / waiting rooms (Queue-it, Cloudflare Waiting Room, `pokemoncenter.ca`, etc.) and notifies on queue start and queue clear.
  - **Instant Push**: Dispatches real-time OS notification popups via the **Expo Push API**.
- **`mobile/`**: **React Native / Expo** app (iOS, Android, and Web)
  - Monitors dashboard, multi-field XPath editor, Run History & diffs, live XPath & Queue Playground, Alerts feed, and Server Settings.

## Running the Backend

```bash
cd backend
cp .env.example .env
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Or with Docker:

```bash
cp backend/.env.example backend/.env
docker compose up -d --build
```

## Running & Building the Mobile App

```bash
cd mobile
npm install
npm start
```

### Building a Downloadable Android APK or iOS App (EAS)

```bash
cd mobile
npm install -g eas-cli
eas login
eas build -p android --profile preview   # Downloads an installable APK
eas build -p ios --profile production    # TestFlight / App Store build
```

Open **Settings** in the app, enter your backend URL (e.g. `http://YOUR_SERVER_IP:8000`), and tap **Save & Test Connection** to register your phone for instant push notification popups.
