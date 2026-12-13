from fastapi import APIRouter

from app.schemas import (
    PlaygroundFieldResult,
    PlaygroundRequest,
    PlaygroundResponse,
    QueueDetectionResult,
)
from app.services.extractor import extract_xpaths
from app.services.fetcher import fetcher
from app.services.queue_detector import detect_queue

router = APIRouter(prefix="/playground", tags=["playground"])


@router.post("/test", response_model=PlaygroundResponse)
async def test_xpath_and_queue(payload: PlaygroundRequest):
    fetch_res = await fetcher.fetch(
        payload.url.strip(),
        use_playwright=payload.use_playwright,
        custom_headers=payload.custom_headers,
    )

    if fetch_res.error:
        return PlaygroundResponse(
            url=payload.url,
            final_url=fetch_res.final_url,
            http_status=fetch_res.status_code,
            latency_ms=fetch_res.latency_ms,
            queue=QueueDetectionResult(detected=False),
            fields=[],
            error=fetch_res.error,
        )

    queue_res = QueueDetectionResult(detected=False)
    if payload.detect_queue:
        qr = detect_queue(
            original_url=payload.url,
            final_url=fetch_res.final_url,
            status_code=fetch_res.status_code,
            headers=fetch_res.headers,
            html_body=fetch_res.html,
        )
        queue_res = QueueDetectionResult(
            detected=qr.detected,
            provider=qr.provider,
            confidence=qr.confidence,
            reason=qr.reason,
        )

    field_results: list[PlaygroundFieldResult] = []
    if payload.fields:
        xpaths = [f.xpath for f in payload.fields]
        extracted = extract_xpaths(fetch_res.html, xpaths)
        for field_in, ext in zip(payload.fields, extracted):
            field_results.append(
                PlaygroundFieldResult(
                    name=field_in.name,
                    xpath=field_in.xpath,
                    matches=ext.matches[:100],
                    count=len(ext.matches),
                    error=ext.error,
                )
            )

    return PlaygroundResponse(
        url=payload.url,
        final_url=fetch_res.final_url,
        http_status=fetch_res.status_code,
        latency_ms=fetch_res.latency_ms,
        queue=queue_res,
        fields=field_results,
    )
