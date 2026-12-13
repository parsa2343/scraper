import re
from dataclasses import dataclass
from urllib.parse import urlparse


@dataclass
class QueueCheckResult:
    detected: bool
    provider: str | None = None
    confidence: str = "none"  # "high", "medium", "none"
    reason: str | None = None


_QUEUE_URL_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("queue-it", re.compile(r"queue-it\.net|queueit", re.IGNORECASE)),
    ("cloudflare-waiting-room", re.compile(r"__cf_chl|cf-waiting-room|waiting-room", re.IGNORECASE)),
    ("imperva-waiting-room", re.compile(r"incapsula|imperva.*waiting", re.IGNORECASE)),
    ("pokemoncenter-queue", re.compile(r"pokemoncenter\.(ca|com)/.*(queue|waiting|line)", re.IGNORECASE)),
    ("generic-queue", re.compile(r"/(queue|waiting-?room|virtual-?queue|waitroom)(/|\?|$)", re.IGNORECASE)),
]

_QUEUE_BODY_PATTERNS: list[tuple[str, str, re.Pattern[str]]] = [
    (
        "pokemoncenter-queue",
        "high",
        re.compile(
            r"(pokemon\s*center.*(virtual\s*queue|waiting\s*room|you\s*are\s*in\s*line)|"
            r"high\s*volume\s*of\s*trainers|estimated\s*wait\s*time.*pokemon|"
            r"thank\s*you\s*for\s*your\s*patience.*pokemon\s*center)",
            re.IGNORECASE | re.DOTALL,
        ),
    ),
    (
        "queue-it",
        "high",
        re.compile(
            r"(queue-it|queueclient|queueittoken|in\s*the\s*queue|your\s*queue\s*number|"
            r"estimated\s*wait\s*time|number\s*of\s*users\s*in\s*line\s*ahead\s*of\s*you)",
            re.IGNORECASE,
        ),
    ),
    (
        "cloudflare-waiting-room",
        "high",
        re.compile(
            r"(cf-waiting-room|cloudflare\s*waiting\s*room|"
            r"you\s*are\s*now\s*in\s*line|estimated\s*wait\s*time\s*is)",
            re.IGNORECASE,
        ),
    ),
    (
        "akamai-queue",
        "high",
        re.compile(r"(akamai.*waiting\s*room|akam-waiting-room)", re.IGNORECASE),
    ),
    (
        "generic-queue",
        "medium",
        re.compile(
            r"(you\s*are\s*(currently\s*)?in\s*(a\s*|the\s*)?(virtual\s*)?(queue|waiting\s*room|line)|"
            r"please\s*do\s*not\s*(refresh|close)\s*(this\s*)?(page|browser).*wait|"
            r"we\s*are\s*experiencing\s*high\s*(traffic|demand|volume).*waiting)",
            re.IGNORECASE | re.DOTALL,
        ),
    ),
]


def detect_queue(
    *,
    original_url: str,
    final_url: str,
    status_code: int | None,
    headers: dict[str, str],
    html_body: str,
) -> QueueCheckResult:
    """
    Detect whether a response represents an active virtual queue / waiting room
    (such as Queue-it, Cloudflare Waiting Room, Pokemon Center queue, etc.).
    """
    lowered_headers = {k.lower(): v for k, v in headers.items()}

    # 1. Check redirect / final URL patterns
    if final_url:
        for provider, pattern in _QUEUE_URL_PATTERNS:
            if pattern.search(final_url):
                return QueueCheckResult(
                    detected=True,
                    provider=provider,
                    confidence="high",
                    reason=f"Redirected or resolved to queue URL: {final_url}",
                )

    # 2. Check known waiting room / queue HTTP headers
    for header_name in ("x-queueit-ajaxpageurl", "x-queue-it", "cf-waiting-room"):
        if header_name in lowered_headers:
            provider = "cloudflare-waiting-room" if "cf-" in header_name else "queue-it"
            return QueueCheckResult(
                detected=True,
                provider=provider,
                confidence="high",
                reason=f"Queue response header detected: {header_name}",
            )

    set_cookie = lowered_headers.get("set-cookie", "")
    if "queueittoken" in set_cookie.lower() or "queue-it" in set_cookie.lower():
        return QueueCheckResult(
            detected=True,
            provider="queue-it",
            confidence="high",
            reason="Queue-it session cookie detected",
        )

    # 3. Check HTML title and body signatures
    body_sample = html_body[:60000] if html_body else ""
    host = urlparse(original_url).netloc.lower()

    # Special check for Pokemon Center (CA/US) waiting rooms or 503/429 queue pages
    if "pokemoncenter." in host and status_code in (429, 503):
        if "queue" in body_sample.lower() or "waiting" in body_sample.lower() or "high volume" in body_sample.lower():
            return QueueCheckResult(
                detected=True,
                provider="pokemoncenter-queue",
                confidence="high",
                reason=f"Pokemon Center returned HTTP {status_code} with queue/waiting room text",
            )

    for provider, confidence, pattern in _QUEUE_BODY_PATTERNS:
        match = pattern.search(body_sample)
        if match:
            snippet = match.group(0).strip().replace("\n", " ")[:100]
            return QueueCheckResult(
                detected=True,
                provider=provider,
                confidence=confidence,
                reason=f"Matched queue indicator: '{snippet}'",
            )

    # 4. HTTP 429 / 503 with Retry-After + waiting room keywords
    if status_code in (429, 503) and "retry-after" in lowered_headers:
        if re.search(r"(wait|queue|line|traffic)", body_sample, re.IGNORECASE):
            return QueueCheckResult(
                detected=True,
                provider="generic-queue",
                confidence="medium",
                reason=f"HTTP {status_code} with Retry-After and waiting text",
            )

    return QueueCheckResult(detected=False)
