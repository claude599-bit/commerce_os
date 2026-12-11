"""Render the 1200x630 Open Graph image from scripts/og-image.html.

Usage: python scripts/render-og-image.py [output-path]
Requires: playwright (Python) with chromium installed.
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

repo = Path(__file__).resolve().parent.parent
template = repo / "scripts" / "og-image.html"
output = Path(sys.argv[1]) if len(sys.argv) > 1 else repo / "public" / "og" / "commerce-os-og-v1.png"
output.parent.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
    page.goto(template.as_uri(), wait_until="networkidle")
    page.evaluate("document.fonts.ready.then(() => true)")
    page.wait_for_timeout(700)
    page.screenshot(path=str(output), clip={"x": 0, "y": 0, "width": 1200, "height": 630})
    browser.close()

print(f"OG image written: {output}")