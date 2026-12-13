from app.services.extractor import extract_xpaths


def test_extract_single_and_list_xpaths():
    html = """
    <html>
      <body>
        <h1 class="title">Elite Trainer Box</h1>
        <span class="price">  $64.99  </span>
        <ul class="items">
          <li>Charizard ex</li>
          <li>Pikachu Plush</li>
          <li>Booster Bundle</li>
        </ul>
      </body>
    </html>
    """
    res = extract_xpaths(
        html,
        [
            "//h1[@class='title']/text()",
            "//span[@class='price']",
            "//ul[@class='items']/li/text()",
            "//invalid[xpath(",
        ],
    )
    assert res[0].matches == ["Elite Trainer Box"]
    assert res[0].error is None

    assert res[1].matches == ["$64.99"]
    assert res[1].error is None

    assert res[2].matches == ["Charizard ex", "Pikachu Plush", "Booster Bundle"]
    assert res[2].error is None

    assert res[3].matches == []
    assert res[3].error is not None
