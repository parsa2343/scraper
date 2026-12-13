from app.services.queue_detector import detect_queue


def test_detect_queue_it_redirect():
    res = detect_queue(
        original_url="https://www.pokemoncenter.ca/en-ca/category/tcg",
        final_url="https://pokemoncenter.queue-it.net/?c=pokemoncenter&e=drop123",
        status_code=200,
        headers={},
        html_body="<html><body>Please wait</body></html>",
    )
    assert res.detected is True
    assert res.provider == "queue-it"
    assert res.confidence == "high"


def test_detect_pokemoncenter_waiting_room_body():
    res = detect_queue(
        original_url="https://www.pokemoncenter.ca/en-ca/",
        final_url="https://www.pokemoncenter.ca/en-ca/",
        status_code=503,
        headers={"Retry-After": "15"},
        html_body="<html><title>Pokemon Center</title><body>We are experiencing a high volume of Trainers. You are in line in our virtual queue.</body></html>",
    )
    assert res.detected is True
    assert res.provider == "pokemoncenter-queue"
    assert res.confidence == "high"


def test_detect_cloudflare_waiting_room_header():
    res = detect_queue(
        original_url="https://example.com/drop",
        final_url="https://example.com/drop",
        status_code=200,
        headers={"cf-waiting-room": "1"},
        html_body="<html><body>Waiting Room</body></html>",
    )
    assert res.detected is True
    assert res.provider == "cloudflare-waiting-room"


def test_normal_page_not_flagged_as_queue():
    res = detect_queue(
        original_url="https://www.pokemoncenter.ca/en-ca/product/123",
        final_url="https://www.pokemoncenter.ca/en-ca/product/123",
        status_code=200,
        headers={"Content-Type": "text/html"},
        html_body="<html><body><h1>Scarlet & Violet Booster Box</h1><button>Add to Cart</button></body></html>",
    )
    assert res.detected is False
    assert res.provider is None
