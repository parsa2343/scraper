import re
from dataclasses import dataclass
from lxml import html, etree


@dataclass
class ExtractionResult:
    matches: list[str]
    error: str | None = None


_WHITESPACE_RE = re.compile(r"\s+")


def _normalize_text(value: str) -> str:
    return _WHITESPACE_RE.sub(" ", value).strip()


def _stringify_node(node: object) -> str:
    if isinstance(node, etree._Element):
        text = " ".join(node.itertext())
        return _normalize_text(text)
    if isinstance(node, (str, bytes)):
        if isinstance(node, bytes):
            node = node.decode("utf-8", errors="replace")
        return _normalize_text(node)
    return _normalize_text(str(node))


def extract_xpaths(html_content: str, xpaths: list[str]) -> list[ExtractionResult]:
    """Parse HTML once and evaluate all XPath expressions against it."""
    if not html_content or not html_content.strip():
        return [ExtractionResult(matches=[], error="Empty HTML response") for _ in xpaths]

    try:
        tree = html.fromstring(html_content)
    except Exception as exc:
        return [ExtractionResult(matches=[], error=f"HTML parse error: {exc}") for _ in xpaths]

    results: list[ExtractionResult] = []
    for xp in xpaths:
        try:
            raw = tree.xpath(xp)
            if not isinstance(raw, list):
                raw = [raw]
            matches = [text for node in raw if (text := _stringify_node(node)) != ""]
            results.append(ExtractionResult(matches=matches))
        except etree.XPathEvalError as exc:
            results.append(ExtractionResult(matches=[], error=f"Invalid XPath: {exc}"))
        except Exception as exc:
            results.append(ExtractionResult(matches=[], error=f"XPath error: {exc}"))
    return results
