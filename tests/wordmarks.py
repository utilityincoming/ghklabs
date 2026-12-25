"""Check the header and footer wordmarks with current, stale and unavailable navigation assets."""
import re
import shutil

from playwright.sync_api import sync_playwright

from drawers import ORIGIN, SITE, storefront


def check_layout(page, scenario, width, with_bag):
    page.set_viewport_size({"width": width, "height": 800})
    boxes = page.evaluate("""visible => {
        const basket = document.querySelector(".basket");
        basket.hidden = !visible;
        basket.querySelector(".bag-count").textContent = "99+";
        const rect = sel => document.querySelector(sel).getBoundingClientRect();
        const controls = [".direct", ".basket"].map(rect).filter(r => r.width);
        return [rect(".bar"), rect("#top .identity img"), rect(".colophon"),
                rect("#footer .identity img"), controls, document.documentElement.scrollWidth];
    }""", with_bag)
    bar, logo, colophon, footer, controls, scroll_width = boxes
    case = (scenario, width, with_bag, boxes)
    assert 0 < logo["height"] <= 44 and logo["width"] <= 190, case
    assert bar["top"] <= logo["top"] and logo["bottom"] <= bar["bottom"], case
    assert controls and scroll_width <= width, case
    # On phones the links wrap to a second row, so check overlap in both directions.
    items = [logo, *controls]
    for i, a in enumerate(items):
        assert bar["left"] <= a["left"] and a["right"] <= bar["right"], case
        for b in items[i + 1:]:
            assert (a["right"] <= b["left"] or b["right"] <= a["left"]
                    or a["bottom"] <= b["top"] or b["bottom"] <= a["top"]), case
    assert 0 < footer["width"] <= colophon["width"] + 1, case


if __name__ == "__main__":
    # Simulate a cached pre-Liquid Lens stylesheet without depending on git history.
    frame = (SITE / "media/glass/frame.css").read_text()
    stale = re.sub(r"[^{}]*\.identity[^{}]*\{[^{}]*\}", "", frame)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for scenario in ["current", "stale", "missing stylesheet", "missing logos"]:
            page = browser.new_page(device_scale_factor=1.2, reduced_motion="reduce")
            page.route("**/*", storefront)
            if scenario == "stale":
                page.route("**/frame.css*", lambda route: route.fulfill(body=stale, content_type="text/css"))
            elif scenario == "missing stylesheet":
                page.route("**/frame.css*", lambda route: route.abort())
            elif scenario == "missing logos":
                page.route("**/brand/logo-*.svg", lambda route: route.abort())
            page.goto(ORIGIN + "/")
            page.evaluate("document.fonts.ready")
            for width in (320, 390, 760, 761, 900, 901, 1080, 1150, 1151, 1440, 1920):
                for with_bag in (False, True):
                    check_layout(page, scenario, width, with_bag)
            page.close()
            print("Passed:", scenario)
        browser.close()
