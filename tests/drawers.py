"""Offline browser regression checks. Requires Playwright and Chromium."""
import json
import shutil
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

SITE = Path(__file__).resolve().parents[1] / "site"
ORIGIN = "https://storefront.test"


def storefront(route):
    """Fulfill everything locally, including extensionless routes and the signup API."""
    url = urlsplit(route.request.url)
    if url.hostname != "storefront.test":
        return route.abort()
    path = url.path.removeprefix("/site/").lstrip("/")
    if path == "_vercel/insights/script.js":
        return route.fulfill(body="", content_type="text/javascript")
    if path == "api/notify":
        if "application/x-www-form-urlencoded" in route.request.headers["content-type"]:
            fields = parse_qs(route.request.post_data)
            assert fields["sku"] == ["R2"]
            return route.fulfill(status=303, headers={"Location": ORIGIN + "/thank-you"})
        fields = route.request.post_data_json
        if fields["source"] == "home":
            assert fields["sku"] in ("P1", "R1", "R2")
        else:
            assert fields["sku"] == "R2"
        return route.fulfill(json={"ok": fields["email"] == "success@example.invalid"})
    path = {"": "index", "alerts": "cart"}.get(path, path)
    if not Path(path).suffix:
        path += ".html"
    file = (SITE / path).resolve()
    assert file.is_relative_to(SITE) and file.is_file(), path
    return route.fulfill(path=file)


def check_editorial(page):
    page.goto(ORIGIN + "/materials/ghk-cu-acetate")
    switcher = page.get_by_role("navigation", name="Compare materials")
    for i in (1, 2, 3, 0):
        link = switcher.locator("a").nth(i)
        name = link.inner_text().strip()
        route = link.get_attribute("href")
        link.click()
        expect(page).to_have_url(ORIGIN + route)
        expect(page.locator("h1")).to_have_text(name)
        expect(switcher.locator("[aria-current]")).to_have_text(name)
        expect(page.locator(".specimen-photo figure img")).to_have_attribute(
            "src", "/media/index-" + route.split("/")[-1] + ".svg"
        )
        expect(page.locator("#ordering")).to_contain_text(name)

    page.goto(ORIGIN + "/about")
    links = page.locator(".story-links a")
    for i, route in enumerate(("/science#molecule", "/shop/serum", "/shop/powder")):
        expect(links.nth(i)).to_have_attribute("href", route)

    for topic in ("lots", "orders", "returns", "safety", "alerts"):
        page.goto(ORIGIN + "/support#" + topic)
        expect(page.locator(".answers details[open]")).to_have_attribute("id", topic)
    page.locator("#safety summary").press("Enter")
    expect(page.locator("#safety p")).to_be_visible()
    expect(page.locator("#alerts p")).to_be_hidden()


def check_journal(page):
    for route, chapter in [("/science", "#color"), ("/quality", "#certificate-guide")]:
        page.goto(ORIGIN + route)
        link = page.locator(f'.chapters a[href="{chapter}"]')
        link.click()
        expect(link).to_have_attribute("aria-current", "location")
        expect(page.locator(".chapters [aria-current]")).to_have_count(1)


def check_explainers(page):
    for route, terms, target in [
        ("/science#molecule", ["Glycine", "Histidine", "Lysine", "Copper"], "#color"),
        ("/quality#certificate-guide", ["Lot code", "Identity", "Purity", "File history"], "#lot-index"),
    ]:
        page.goto(ORIGIN + route)
        guide = page.locator(".explainer")
        keys = guide.locator(".reading-keys button")
        expect(keys).to_have_count(4)
        expect(keys.first).to_have_attribute("aria-pressed", "true")
        keys.first.press("ArrowLeft")
        expect(keys.last).to_be_focused()
        for i, term in enumerate(terms):
            keys.nth(i - 1).press("ArrowRight")
            expect(keys.nth(i)).to_be_focused()
            expect(keys.nth(i)).to_have_attribute("aria-pressed", "true")
            expect(guide.locator('[aria-pressed="true"]')).to_have_count(1)
            entry = guide.locator('dl > div[aria-hidden="false"]')
            expect(entry.locator("dt")).to_have_text(term)
            expect(entry.locator("dd")).to_be_visible()
            if route.startswith("/quality"):
                expect(guide.locator(".cert .num-t.selected")).to_have_text(str(i + 1))
                expect(guide.locator(".cert .hl.selected")).to_have_count(1)
        guide.locator(".reading-link").click()
        expect(page).to_have_url(ORIGIN + route.split("#")[0] + target)


def check_molecular_explorer(page):
    page.goto(ORIGIN + "/science#molecule")
    canvas = page.locator("#molecule canvas")
    expect(canvas).to_be_visible()
    before = canvas.evaluate("node => node.toDataURL()")
    canvas.press("ArrowLeft")
    assert canvas.evaluate("node => node.toDataURL()") != before
    canvas.press("Home")
    assert canvas.evaluate("node => node.toDataURL()") == before
    page.locator("#molecule .reading-keys button").last.click()
    expect(page.locator("#molecule dd:visible")).to_contain_text("Cu(II)")
    assert canvas.evaluate("node => node.toDataURL()") != before
    page.get_by_role("button", name="2D drawing").click()
    expect(page.locator("#molecule img.lineart")).to_be_visible()
    page.get_by_role("button", name="3D model").click()
    expect(canvas).to_be_visible()
    slider = page.locator("#wavelength")
    slider.press("Home")
    expect(slider).to_have_value("400")
    page.get_by_role("button", name="Return to 606 nm").click()
    expect(slider).to_have_value("606")


def check_small_hero(page):
    viewport = page.viewport_size
    for w, h in [(320, 568), (375, 667), (390, 844), (768, 1024)]:
        page.set_viewport_size({"width": w, "height": h})
        page.goto(ORIGIN + "/")
        page.evaluate("document.fonts.ready")
        controls = page.locator(".lens-actions")
        before = controls.bounding_box()
        assert before["y"] + before["height"] <= page.locator("h1").bounding_box()["y"]
        alert = page.locator("[data-hero-alert]:visible")
        expect(alert).to_be_in_viewport(ratio=1)
        expect(alert).to_have_attribute("href", "/alerts?item=P1&source=home")
        expect(page.locator("#alert-note")).to_be_in_viewport(ratio=1)
        initial = alert.bounding_box()
        assert initial["height"] >= 44
        plates = page.locator(".specimen-grid .plate")
        assert plates.first.bounding_box()["width"] > plates.last.bounding_box()["width"]
        expect(page.locator(".plate-cap").first).to_contain_text("Airless pump")
        expect(page.locator("#explore")).to_be_in_viewport(ratio=1)
        assert page.locator("#point").bounding_box()["width"] >= 44
        page.locator(".formats button").last.click()
        expect(page.locator("h1 > span:visible")).to_contain_text("Powder")
        assert controls.bounding_box() == before
        assert alert.bounding_box() == initial
        expect(alert).to_have_attribute("href", "/alerts?item=R1&source=home")
        expect(page.locator(".plate-cap").first.locator("[data-format]:visible")).to_have_text("Powder jar")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size(viewport)


def check_serum_set(page):
    page.goto(ORIGIN + "/shop/serum")
    captions = page.locator(".plate-cap")
    expect(captions).to_have_count(5)
    for i, tag in enumerate(("Illustrative", "Illustrative", "Illustrative", "Not to scale", "Illustrative")):
        expect(captions.nth(i)).to_contain_text(f"Fig. 0{i + 1}")
        expect(captions.nth(i)).to_contain_text(tag)
    for image in page.locator(".plate img").all():
        image.scroll_into_view_if_needed()
        expect(image).to_have_js_property("complete", True)
        assert image.evaluate("image => image.naturalWidth") > 0
    expect(page.locator("h1")).to_have_text("The blue on your vanity.")
    expect(page.locator(".lede")).to_contain_text("Copper peptide serum")
    expect(page.locator(".buy .facts")).to_contain_text("30 mL, pending label confirmation")
    expect(page.locator(".notice")).to_contain_text("For external use only")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def check_product_viewer(page):
    for product in ("serum", "powder"):
        page.goto(ORIGIN + "/shop/" + product)
        if product == "powder":
            sources = page.locator(".samples img")
            page.locator(".samples button").nth(1).click()
            expect(page.locator(".samples button").nth(1)).to_have_attribute("aria-pressed", "true")
            trigger = page.locator(".product-expand")
        else:
            sources = page.locator(".gallery .plate img, .opened .plate img")
            trigger = page.locator(".product-expand").nth(1)
        trigger.press("Enter")
        viewer = page.get_by_role("dialog", name="Product illustrations")
        expect(viewer).to_be_visible()
        image = viewer.locator("img")
        expect(image).to_have_attribute("alt", sources.nth(1).get_attribute("alt"))
        page.keyboard.press("ArrowLeft")
        viewer.get_by_role("button", name="Previous image").click()
        expect(image).to_have_attribute("src", sources.last.get_attribute("src"))
        page.keyboard.press("ArrowRight")
        expect(image).to_have_attribute("src", sources.first.get_attribute("src"))
        assert viewer.evaluate("node => node.scrollWidth <= node.clientWidth")
        page.keyboard.press("Escape")
        expect(trigger).to_be_focused()
        trigger.click()
        viewer.get_by_role("button", name="Close").click()
        expect(viewer).to_be_hidden()


def check_galleries(page):
    for product, views in (("powder", 4),):
        page.goto(ORIGIN + "/shop/" + product)
        expand = page.locator(".expand-photo")
        photo = page.locator(".editorial-photo")
        expect(page.locator(".photo-view img")).to_have_count(0)
        expand.press("Enter")
        viewer = page.get_by_role("dialog", name=f"Illustrative {product} photograph")
        expect(viewer).to_be_visible()
        expect(viewer.locator("img")).to_have_attribute("srcset", photo.get_attribute("srcset"))
        page.keyboard.press("Escape")
        expect(expand).to_be_focused()
        expand.click()
        expect(viewer.locator("img")).to_have_count(1)
        viewer.get_by_role("button", name="Close photograph").click()
        expect(viewer).to_be_hidden()
        page.evaluate("window.scrollTo({top: 0, behavior: 'instant'})")
        tray = page.locator(".samples")
        buttons = tray.get_by_role("button")
        expect(buttons).to_have_count(views)
        expect(buttons.first).to_have_attribute("aria-pressed", "true")
        expect(tray).to_be_in_viewport(ratio=1)
        main = page.locator(".focus img")
        detail = page.locator(".detail-shot img")
        for i in range(1, views):
            buttons.nth(i - 1).press("ArrowRight")
            expect(buttons.nth(i)).to_be_focused()
            expect(buttons.nth(i)).to_have_attribute("aria-pressed", "true")
            expect(tray.locator('[aria-pressed="true"]')).to_have_count(1)
            expect(page.locator(".photo-count")).to_contain_text(f"0{i + 1} / 0{views}")
            expect(main).to_have_count(1)
            expect(detail).to_have_count(1)
            expect(main).to_have_attribute("alt", buttons.nth(i).get_attribute("aria-label"))
            assert main.get_attribute("src") != detail.get_attribute("src")

        # A horizontal gesture wraps to the first view. Vertical scrolling stays native.
        def swipe(dx, dy):
            page.locator(".visual").evaluate("""(gallery, [dx, dy]) => {
                const point = (x, y) => new Touch({identifier: 1, target: gallery, clientX: x, clientY: y});
                gallery.dispatchEvent(new TouchEvent("touchstart", {touches: [point(140, 140)]}));
                gallery.dispatchEvent(new TouchEvent("touchend", {changedTouches: [point(140 + dx, 140 + dy)]}));
            }""", [dx, dy])

        swipe(-110, 4)
        expect(buttons.first).to_have_attribute("aria-pressed", "true")
        swipe(60, 110)
        swipe(110, 4)
        expect(buttons.last).to_have_attribute("aria-pressed", "true")
        buttons.first.click()
        expect(buttons.first).to_have_attribute("aria-pressed", "true")
        expect(detail).to_have_count(1)
        expect(detail).to_have_attribute("alt", f"Illustrative {product} texture")


def check_page_links(page):
    for source, destination in (("launch", "shop/powder"), ("science", "quality"), ("quality", "science")):
        page.goto(ORIGIN + "/" + source)
        link = page.locator(".page-preview")
        expect(link).to_have_attribute("href", "/" + destination)
        link.press("Enter")
        expect(page).to_have_url(ORIGIN + "/" + destination)


def check_collection(page):
    page.goto(ORIGIN + "/shop")
    serum, powder = page.locator(".format-photos a").all()
    expect(serum).to_have_attribute("href", "/shop/serum")
    expect(powder).to_have_attribute("href", "/shop/powder")
    # The bottle and jar appear once. The comparison is text only.
    expect(page.locator("main img[src*='lab-'], main img[src*='pump-']")).to_have_count(2)

    page.goto(ORIGIN + "/launch")
    page.click(".blue-spectrum a")
    expect(page).to_have_url(ORIGIN + "/science#color")
    expect(page.locator("#color")).to_be_visible()

    for size, sku in (("1 g", "R1"), ("5 g", "R2")):
        page.goto(ORIGIN + "/shop")
        page.locator(".pack-links a").filter(has_text=size).click()
        expect(page).to_have_url(ORIGIN + "/shop/powder?pack=" + sku)
        expect(page.locator(f".pack-choice [value={sku}]")).to_be_checked()

    page.goto(ORIGIN + "/shop")
    page.locator("#solution summary").press("Enter")
    expect(page.locator("#solution p")).to_be_visible()
    page.click(".pack-studio .textlink")
    expect(page.locator("#inquiry")).to_be_visible()


def check_home_overlays(page):
    page.goto(ORIGIN + "/")
    links = page.locator("#top .direct a")
    expect(links).to_have_text(["Serum", "Powder", "Science", "Quality"])
    for i, route in enumerate(("/shop/serum", "/shop/powder", "/science", "/quality")):
        page.goto(ORIGIN + "/")
        expect(links.nth(i)).to_be_in_viewport(ratio=1)
        links.nth(i).press("Enter")
        expect(page).to_have_url(ORIGIN + route)
        expect(page.locator("#top [aria-current]")).to_have_count(1)
        expect(links.nth(i)).to_have_attribute("aria-current", "page")
    page.goto(ORIGIN + "/")
    for route in ("/shop", "/materials", "/about", "/launch", "/support"):
        expect(page.locator(f'#footer a[href="{route}"]')).to_be_visible()

    # Product photos, captions and keyboard focus follow the selected format.
    serum, powder = page.locator(".formats button").all()
    for button, key, target, name in (
        (serum, "ArrowRight", powder, "powder"),
        (powder, "ArrowLeft", serum, "serum"),
    ):
        button.press(key)
        expect(target).to_be_focused()
        expect(page.locator(".product-notes:visible")).to_have_attribute("data-format", name)
        for enlarge in page.locator('[data-show="detail-photo"]').all():
            enlarge.press("Enter")
            photo = page.locator("dialog .enlargement img")
            expect(photo).to_be_visible()
            expect(photo).to_have_attribute("data-format", name)
            expect(page.locator("dialog #heading")).to_have_text(photo.get_attribute("alt"))
            page.keyboard.press("Escape")
            expect(enlarge).to_be_focused()

    hotspot = page.locator("#point")
    expect(hotspot.locator("svg")).to_have_css("opacity", "1")
    for i, product in enumerate(("serum", "powder")):
        page.locator(".formats button").nth(i).click()
        hotspot.press("Enter")
        dialog = page.get_by_role("dialog")
        expect(dialog).to_be_visible()
        expect(dialog.locator("h2")).to_contain_text(product.title())
        expect(dialog.locator("a")).to_have_attribute("href", "/shop/" + product)
        if product == "powder":
            expect(dialog).to_contain_text("Do not use directly on skin")
            expect(dialog).to_contain_text("1 g or 5 g")
            page.locator("#close").click()
        else:
            expect(dialog).to_contain_text("Patch-test")
            page.keyboard.press("Escape")
        expect(hotspot).to_be_focused()

    faq = page.locator("#faq")
    expect(faq.locator('a[href="/support"]')).to_be_visible()
    faq.locator("button").click()
    expect(page.locator("dialog .format-cards")).to_be_visible()
    page.keyboard.press("Escape")
    faq.locator("summary").last.press("Enter")
    expect(faq.locator("details[open]")).to_have_count(1)
    expect(faq.locator("[data-alert]")).to_have_attribute("href", "/alerts?item=R1")


def check_formats(page):
    page.goto(ORIGIN + "/")
    serum, powder = page.locator(".formats button").all()
    expect(serum).to_have_attribute("aria-pressed", "true")
    powder.press("Enter")
    expect(powder).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#explore")).to_have_attribute("href", "/shop/powder")
    expect(page.locator("footer [data-alert]")).to_have_attribute("href", "/alerts?item=R1")
    page.click("#hero .compare")
    cards = page.locator("dialog .format-cards")
    expect(cards).to_be_visible()
    expect(cards.locator("a")).to_have_text(["Serum", "Powder"])
    expect(cards).to_contain_text("Never apply directly to skin.")
    page.keyboard.press("Escape")
    serum.click()
    expect(powder).to_have_attribute("aria-pressed", "false")
    expect(page.locator("#explore")).to_have_attribute("href", "/shop/serum?source=home")
    page.goto(ORIGIN + "/shop")
    page.click('[data-show="compare"]')
    expect(cards).to_be_visible()
    expect(cards.locator("a").last).to_have_attribute("href", "/shop/powder")
    expect(cards).to_have_text(page.locator(".matrix .format-cards").text_content())
    page.keyboard.press("Escape")
    page.goto(ORIGIN + "/shop/powder?pack=R2")
    expect(page.locator(".pack-link:visible")).to_have_attribute("href", "#spec-R2")
    page.check(".pack-choice [value=R1]")
    expect(page.locator(".pack-link:visible")).to_have_attribute("href", "#spec-R1")
    expect(page.locator("footer [data-alert]")).to_have_attribute("href", "/alerts?item=R1")


def check_launch_funnel(page):
    for sku in ("P1", "R1", "R2"):
        page.goto(ORIGIN + "/")
        if sku != "P1":
            page.locator(".formats button").last.click()
        link = page.get_by_role("link", name="Get launch alert")
        expect(link).to_have_count(1)
        link.click()
        initial = "P1" if sku == "P1" else "R1"
        expect(page.locator(".picks :checked")).to_have_value(initial)
        if sku == "R2":
            page.check(".picks [value=R2]")
        page.fill("#email", "success@example.invalid")
        with page.expect_request(ORIGIN + "/api/notify") as request:
            page.click("button[type=submit]")
        assert request.value.post_data_json == {
            "email": "success@example.invalid", "sku": sku, "source": "home"
        }
        expect(page.locator("#confirmed-title")).to_be_focused()
        events = page.evaluate("window.vaq.map(args => args[1])")
        assert [e["name"] for e in events] == ["notify_start", "notify_submit", "notify_success"]
        assert all(e["data"] == {"source": "home", "sku": sku} for e in events)
    page.goto(ORIGIN + "/alerts")
    page.fill("#email", "unfinished@example.invalid")
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    events = page.evaluate("window.vaq.map(args => args[1])")
    assert [e["name"] for e in events] == ["notify_start", "notify_abandon"]
    assert "unfinished" not in json.dumps(events)


def check_alerts(page):
    page.goto(ORIGIN + "/shop")
    page.click("footer [data-alert]")
    expect(page.locator(".drawer")).to_be_visible()
    expect(page.locator(".dismiss")).to_have_attribute("href", ORIGIN + "/shop")
    page.keyboard.press("Escape")
    expect(page).to_have_url(ORIGIN + "/shop")
    page.goto(ORIGIN + "/alerts")
    expect(page.locator(".basket")).to_be_hidden()
    expect(page.locator(".picks :checked")).to_have_count(0)
    page.check(".picks [value=R2]")
    page.fill("#email", "retry@example.invalid")
    page.click("button[type=submit]")
    expect(page.locator('[role=status]')).to_contain_text("did not save")
    expect(page.locator("#email")).to_have_value("retry@example.invalid")
    events = page.evaluate("window.vaq.map(args => args[1])")
    assert [e["name"] for e in events] == ["notify_start", "notify_submit", "notify_failure"]
    assert events[-1]["data"] == {"source": "cart", "sku": "R2", "reason": "receipt"}
    expect(page.locator(".alert-confirmation")).to_be_hidden()
    page.fill("#email", "success@example.invalid")
    page.click("button[type=submit]")
    expect(page.locator("#confirmed-title")).to_be_focused()
    expect(page.locator("#alert-receipt")).to_contain_text("Powder · 5 g")
    expect(page.locator(".order")).to_be_hidden()
    page.click(".alert-confirmation button")
    expect(page.locator("#email")).to_have_value("")
    expect(page.locator(".picks :checked")).to_have_count(0)
    expect(page.locator(".picks input").first).to_be_focused()


def check_bag(page):
    book = json.loads((SITE / "pricebook.json").read_text())
    lots = {}
    for product in book["products"]:
        product.update(status="confirmed", checkedOn="2025-05-01")
        lots[product["sku"]] = {"hash": "fixture", "size": product.get("size") or "30 mL"}
    config = (SITE / "config.js").read_text().replace('"preview"', '"live"')
    page.route("**/config.js", lambda r: r.fulfill(body=config, content_type="text/javascript"))
    page.route("**/retail.json", lambda r: r.fulfill(json=book))
    page.route("**/current-lots.js", lambda r: r.fulfill(
        body="export const currentLots = " + json.dumps(lots), content_type="text/javascript"
    ))
    page.goto(ORIGIN + "/shop/serum")
    expect(page.locator(".basket")).to_be_hidden()
    page.click(".order button")
    expect(page.locator(".bag-count")).to_have_text("1")
    page.goto(ORIGIN + "/shop/powder?pack=R2")
    page.check("[data-ack]")
    page.click(".order button")
    expect(page.locator(".bag-count")).to_have_text("2")
    page.goto(ORIGIN + "/alerts?item=P1")
    expect(page.locator(".picks [value=P1]")).to_be_checked()
    page.click(".basket")
    page.click(".bag-summary summary")
    page.check("[name=cosmetic]")
    page.check("[name=raw]")
    page.click("#bag-P1-more")
    expect(page.locator(".bag-count")).to_have_text("3")
    expect(page.locator("details :checked")).to_have_count(2)
    expect(page.locator(".bag-summary button")).to_be_disabled()
    page.click("#bag-R2-remove")
    expect(page.locator("[name=raw]")).to_have_count(0)
    expect(page.locator("[name=cosmetic]")).to_be_checked()
    page.click("#bag-P1-remove")
    expect(page.locator(".empty-bag a")).to_be_focused()
    expect(page.locator(".basket")).to_be_hidden()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width, motion in [(390, "reduce"), (1440, "no-preference")]:
            page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion=motion)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("**/*", storefront)
            check_editorial(page)
            check_journal(page)
            check_explainers(page)
            check_molecular_explorer(page)
            if width == 390:
                check_small_hero(page)
            check_serum_set(page)
            check_product_viewer(page)
            check_galleries(page)
            check_page_links(page)
            check_collection(page)
            check_home_overlays(page)
            check_formats(page)
            check_launch_funnel(page)
            check_alerts(page)
            check_bag(page)
            assert not errors, errors
            page.close()
            print(f"Passed at {width}px with motion preference {motion}")
        page = browser.new_page(java_script_enabled=False)
        page.route("**/*", storefront)
        for route in ("/science", "/quality"):
            page.goto(ORIGIN + route)
            expect(page.locator(".reading-keys")).to_be_hidden()
            expect(page.locator(".explainer dd:visible")).to_have_count(4)
        page.goto(ORIGIN + "/shop/powder")
        expect(page.locator("#top .direct a")).to_have_count(4)
        expect(page.locator("#top .direct a").last).to_be_visible()
        expect(page.locator(".product-expand")).to_have_count(0)
        expect(page.locator(".expand-photo")).to_be_hidden()
        expect(page.locator(".editorial-photo")).to_be_visible()
        expect(page.locator(".samples")).to_be_hidden()
        expect(page.locator(".focus img")).to_be_visible()
        expect(page.locator(".detail-shot img")).to_be_visible()
        page.goto(ORIGIN + "/support")
        page.locator("#lots summary").click()
        expect(page.locator("#lots p")).to_be_visible()
        page.goto(ORIGIN + "/alerts")
        page.select_option("select[name=sku]", "R2")
        page.fill("#email", "native@example.invalid")
        page.click("button[type=submit]")
        expect(page).to_have_url(ORIGIN + "/thank-you")
        print("Passed native signup without JavaScript")
        browser.close()
