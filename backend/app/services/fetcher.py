import time
from dataclasses import dataclass
import httpx

from app.config import settings


@dataclass
class FetchResult:
    final_url: str
    status_code: int | None
    headers: dict[str, str]
    html: str
    latency_ms: int
    not_modified: bool = False
    etag: str | None = None
    last_modified: str | None = None
    error: str | None = None


class HybridFetcher:
    """
    Speed-optimized fetcher:
    - Uses a persistent HTTP/2 httpx.AsyncClient with connection pooling.
    - Supports ETag / If-Modified-Since conditional requests (304 Not Modified).
    - Falls back to headless Playwright when `use_playwright=True` for JS-rendered pages.
    """

    def __init__(self) -> None:
        self._client: httpx.AsyncClient | None = None
        self._playwright = None
        self._browser = None

    async def start(self) -> None:
        if self._client is None:
            limits = httpx.Limits(max_connections=100, max_keepalive_connections=40)
            self._client = httpx.AsyncClient(
                http2=True,
                follow_redirects=True,
                timeout=httpx.Timeout(settings.default_http_timeout_seconds),
                limits=limits,
                headers={
                    "User-Agent": settings.default_user_agent,
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    "Accept-Language": "en-CA,en-US;q=0.9,en;q=0.8",
                    "Cache-Control": "no-cache",
                },
            )

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None
        if self._browser is not None:
            await self._browser.close()
            self._browser = None
        if self._playwright is not None:
            await self._playwright.stop()
            self._playwright = None

    async def _get_browser(self):
        if self._browser is None:
            from playwright.async_api import async_playwright

            self._playwright = await async_playwright().start()
            self._browser = await self._playwright.chromium.launch(headless=True)
        return self._browser

    async def fetch(
        self,
        url: str,
        *,
        use_playwright: bool = False,
        custom_headers: dict[str, str] | None = None,
        etag: str | None = None,
        last_modified: str | None = None,
    ) -> FetchResult:
        if use_playwright:
            return await self._fetch_playwright(url, custom_headers=custom_headers)
        return await self._fetch_http(
            url,
            custom_headers=custom_headers,
            etag=etag,
            last_modified=last_modified,
        )

    async def _fetch_http(
        self,
        url: str,
        *,
        custom_headers: dict[str, str] | None = None,
        etag: str | None = None,
        last_modified: str | None = None,
    ) -> FetchResult:
        if self._client is None:
            await self.start()
        assert self._client is not None

        req_headers: dict[str, str] = {}
        if custom_headers:
            req_headers.update(custom_headers)
        if etag:
            req_headers["If-None-Match"] = etag
        if last_modified:
            req_headers["If-Modified-Since"] = last_modified

        start_ts = time.perf_counter()
        try:
            resp = await self._client.get(url, headers=req_headers)
            latency_ms = int((time.perf_counter() - start_ts) * 1000)
            resp_headers = {k: v for k, v in resp.headers.items()}
            new_etag = resp.headers.get("etag") or etag
            new_last_mod = resp.headers.get("last-modified") or last_modified

            if resp.status_code == 304:
                return FetchResult(
                    final_url=str(resp.url),
                    status_code=304,
                    headers=resp_headers,
                    html="",
                    latency_ms=latency_ms,
                    not_modified=True,
                    etag=new_etag,
                    last_modified=new_last_mod,
                )

            return FetchResult(
                final_url=str(resp.url),
                status_code=resp.status_code,
                headers=resp_headers,
                html=resp.text,
                latency_ms=latency_ms,
                etag=new_etag,
                last_modified=new_last_mod,
            )
        except Exception as exc:
            latency_ms = int((time.perf_counter() - start_ts) * 1000)
            return FetchResult(
                final_url=url,
                status_code=None,
                headers={},
                html="",
                latency_ms=latency_ms,
                error=str(exc),
            )

    async def _fetch_playwright(
        self,
        url: str,
        *,
        custom_headers: dict[str, str] | None = None,
    ) -> FetchResult:
        start_ts = time.perf_counter()
        context = None
        try:
            browser = await self._get_browser()
            context = await browser.new_context(
                user_agent=settings.default_user_agent,
                extra_http_headers=custom_headers or {},
            )
            page = await context.new_page()
            response = await page.goto(
                url,
                wait_until="domcontentloaded",
                timeout=int(settings.playwright_timeout_seconds * 1000),
            )
            # Short settle for client-rendered content
            await page.wait_for_timeout(800)
            html_content = await page.content()
            final_url = page.url
            status_code = response.status if response else None
            resp_headers = dict(response.headers) if response else {}
            latency_ms = int((time.perf_counter() - start_ts) * 1000)
            return FetchResult(
                final_url=final_url,
                status_code=status_code,
                headers=resp_headers,
                html=html_content,
                latency_ms=latency_ms,
            )
        except Exception as exc:
            latency_ms = int((time.perf_counter() - start_ts) * 1000)
            return FetchResult(
                final_url=url,
                status_code=None,
                headers={},
                html="",
                latency_ms=latency_ms,
                error=f"Playwright error: {exc}",
            )
        finally:
            if context is not None:
                await context.close()


fetcher = HybridFetcher()
