"""Interactive dashboard chart checks against a local admin build.
Requires Python Playwright and Chromium. All Supabase requests are synthetic.
ADMIN_TEST_URL=http://127.0.0.1:5174 python tests/browser-chart.py
"""
import base64
import datetime
import json
import os
from pathlib import Path
import time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

expect.set_options(timeout=30000)
BASE_URL = os.environ.get('ADMIN_TEST_URL', 'http://127.0.0.1:5174')
TODAY = datetime.datetime.now(datetime.timezone.utc).date()
DAY = TODAY - datetime.timedelta(days=2)
YESTERDAY = TODAY - datetime.timedelta(days=1)
USER = {'id': '00000000-0000-4000-8000-000000000099', 'email': 'chart@example.invalid', 'app_metadata': {'role': 'admin'}, 'user_metadata': {}, 'aud': 'authenticated', 'role': 'authenticated', 'factors': []}


def encoded(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')


def order(identifier, day, product, value, status='Delivered'):
    return {'id': identifier, 'created_at': day.isoformat()+'T12:00:00Z', 'customer_name': 'Synthetic chart customer', 'customer_email': 'buyer@example.invalid', 'shipping_address': '', 'phone': '', 'items': [{'productId': product, 'sku': product, 'name': 'Chart fixture', 'size': 'M', 'color': 'Green', 'qty': 1, 'unitPrice': value, 'image': ''}], 'subtotal': value, 'tax': value*.12, 'total': value*1.12, 'status': status, 'channel': 'Online', 'payment_method': 'Demo'}


PRODUCTS = [{'id': identifier, 'name': 'Chart fixture', 'category': category, 'sku_prefix': identifier, 'price': 100, 'sizes': ['M'], 'colors': ['Green'], 'created_at': '2026-01-01T00:00:00Z', 'image': ''} for identifier, category in [('outer', 'Outerwear'), ('denim', 'Denim'), ('tops', 'Tops')]]
ORDERS = [order('A', DAY, 'outer', 1240), order('B', DAY, 'denim', 680), order('C', DAY, 'archived', 245), order('D', YESTERDAY, 'outer', 50), order('E', YESTERDAY, 'tops', 320), order('F', TODAY-datetime.timedelta(days=3), 'outer', 100), order('G', TODAY-datetime.timedelta(days=3), 'denim', 100), order('SAMPLE-CHART', TODAY, 'outer', 9999), order('VOID-CHART', TODAY, 'outer', 8200, 'Voided')]


def backend(route):
    request = route.request
    path = urlparse(request.url).path
    if path == '/auth/v1/token':
        token = encoded({'alg': 'HS256', 'typ': 'JWT'})+'.'+encoded({'sub': USER['id'], 'exp': int(time.time())+3600, 'iat': int(time.time()), 'role': 'authenticated', 'aal': 'aal1'})+'.synthetic-signature'
        return route.fulfill(status=200, json={'access_token': token, 'refresh_token': 'synthetic-refresh', 'expires_in': 3600, 'expires_at': int(time.time())+3600, 'token_type': 'bearer', 'user': USER})
    if path == '/auth/v1/user': return route.fulfill(status=200, json=USER)
    tables = {'/rest/v1/products': PRODUCTS, '/rest/v1/orders': ORDERS, '/rest/v1/categories': [{'name': product['category']} for product in PRODUCTS], '/rest/v1/inventory': [], '/rest/v1/customers': [], '/rest/v1/staff': [], '/rest/v1/suppliers': [], '/rest/v1/purchase_orders': []}
    if path in tables: return route.fulfill(status=200, json=tables[path])
    return route.fulfill(status=400, json={'message': 'Unexpected synthetic endpoint'})


def sign_in(page):
    page.set_default_timeout(30000)
    page.route('https://*.supabase.co/**', backend)
    page.goto(BASE_URL, wait_until='domcontentloaded')
    page.locator('input[type=email]').fill(USER['email'])
    page.locator('input[type=password]').fill('synthetic-password')
    page.get_by_role('button', name='Sign In to Admin Dashboard', exact=True).click()
    expect(page.get_by_role('heading', name='Overview Dashboard', exact=True)).to_be_visible()


def point(plot, index, value, maximum=1240):
    bounds = plot.bounding_box()
    return {'x': bounds['x']+(8+index*577/29)/600*bounds['width'], 'y': bounds['y']+(125-value/maximum*98)/135*bounds['height']}


def date_text(day):
    return day.strftime('%b')+' '+str(day.day)+', '+str(day.year)



def expect_bubbles(page, day, values):
    bubbles = page.get_by_role('tooltip')
    expect(bubbles).to_have_count(len(values))
    for category, value in values.items():
        bubble = bubbles.filter(has=page.get_by_text(category, exact=True))
        expect(bubble).to_contain_text(date_text(day))
        expect(bubble).to_contain_text(value)
        expect(bubble).to_contain_text('UTC')
        color = page.get_by_role('button', name='Inspect '+category, exact=True).locator('span').first.evaluate('(node)=>getComputedStyle(node).backgroundColor')
        assert bubble.evaluate('(node)=>getComputedStyle(node).backgroundColor') == color
    boxes = [bubbles.nth(index).bounding_box() for index in range(len(values))]
    chart = page.get_by_role('group', name='Interactive daily item value chart', exact=True).bounding_box()
    for index, box in enumerate(boxes):
        assert box['x'] >= chart['x']-1 and box['x']+box['width'] <= chart['x']+chart['width']+1, (box, chart)
        for other in boxes[index+1:]:
            assert box['x']+box['width'] <= other['x'] or other['x']+other['width'] <= box['x'] or box['y']+box['height'] <= other['y'] or other['y']+other['height'] <= box['y'], (box, other)
    expect(page.get_by_role('button', name='Close chart details', exact=True)).to_have_count(1)


ZERO_VALUES = {'Outerwear': '₱0.00', 'Denim': '₱0.00', 'Tops': '₱0.00', 'Uncategorized / archived': '₱0.00'}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    sign_in(page)
    plot = page.get_by_role('group', name='Interactive daily item value chart', exact=True)
    bubbles = page.get_by_role('tooltip')
    expect(bubbles).to_have_count(0)
    expect(plot.locator('svg polyline')).to_have_count(4)
    # Distinct points retain their individual floating bubble and before-tax values.
    page.mouse.move(**point(plot, 27, 1240))
    expect_bubbles(page, DAY, {'Outerwear': '₱1,240.00'})
    page.mouse.move(**point(plot, 27, 680))
    expect_bubbles(page, DAY, {'Denim': '₱680.00'})
    page.mouse.move(30, 30)
    expect(bubbles).to_have_count(0)
    # Equal positive values show both colors, while other points on that day are excluded.
    page.mouse.move(**point(plot, 26, 100))
    expect_bubbles(page, TODAY-datetime.timedelta(days=3), {'Outerwear': '₱100.00', 'Denim': '₱100.00'})
    group = page.get_by_role('group', name='Overlapping chart points', exact=True)
    group.get_by_text('2 categories at this point', exact=True).hover()
    expect(bubbles).to_have_count(2)
    page.get_by_role('button', name='Close chart details', exact=True).click()
    expect(bubbles).to_have_count(0)
    expect(plot).to_be_focused()
    # All four zero points remain separate; visually touching non-equal values stay exact.
    page.keyboard.press('End')
    expect_bubbles(page, TODAY, ZERO_VALUES)
    assert plot.evaluate('(node)=>node.getAttribute("aria-describedby").split(" ").every(id=>document.getElementById(id))')
    page.keyboard.press('ArrowLeft')
    expect_bubbles(page, YESTERDAY, {'Outerwear': '₱50.00', 'Denim': '₱0.00', 'Uncategorized / archived': '₱0.00'})
    page.keyboard.press('ArrowLeft')
    expect_bubbles(page, DAY, {'Outerwear': '₱1,240.00'})
    page.keyboard.press('ArrowDown')
    expect_bubbles(page, DAY, {'Denim': '₱680.00'})
    page.keyboard.press('ArrowDown')
    expect_bubbles(page, DAY, {'Tops': '₱0.00'})
    page.get_by_role('button', name='Inspect Uncategorized / archived', exact=True).click()
    expect_bubbles(page, DAY, {'Uncategorized / archived': '₱245.00'})
    page.keyboard.press('Escape')
    expect(bubbles).to_have_count(0)
    expect(plot).to_be_focused()
    page.keyboard.press('Home')
    expect_bubbles(page, TODAY-datetime.timedelta(days=29), ZERO_VALUES)
    page.keyboard.press('ArrowLeft')
    expect_bubbles(page, TODAY-datetime.timedelta(days=29), ZERO_VALUES)
    # The shared close button remains keyboard-accessible outside the plot.
    page.keyboard.press('Tab')
    expect(page.get_by_role('button', name='Close chart details', exact=True)).to_be_focused()
    page.keyboard.press('Enter')
    expect(bubbles).to_have_count(0)
    expect(plot).to_be_focused()
    page.get_by_role('button', name='Inspect Tops', exact=True).click()
    expect_bubbles(page, YESTERDAY, {'Tops': '₱320.00'})
    assert bubbles.evaluate('(node)=>getComputedStyle(node).color') == 'rgb(17, 17, 17)'
    page.get_by_role('heading', name='Overview Dashboard', exact=True).click()
    expect(bubbles).to_have_count(0)
    # Clicks pin every bubble in the overlapping group.
    page.mouse.click(**point(plot, 26, 100))
    page.mouse.move(30, 30)
    expect_bubbles(page, TODAY-datetime.timedelta(days=3), {'Outerwear': '₱100.00', 'Denim': '₱100.00'})
    page.get_by_role('button', name='Close chart details', exact=True).click()
    # Grouped bubbles wrap without overlapping each other or overflowing the chart.
    artifact_dir = os.environ.get('ADMIN_TEST_ARTIFACT_DIR')
    if artifact_dir: Path(artifact_dir).mkdir(parents=True, exist_ok=True)
    for width in [1920, 1440, 768, 390]:
        page.set_viewport_size({'width': width, 'height': 1000})
        plot.scroll_into_view_if_needed()
        plot.focus()
        for key, day in [('Home', TODAY-datetime.timedelta(days=29)), ('End', TODAY)]:
            page.keyboard.press(key)
            expect_bubbles(page, day, ZERO_VALUES)
        if artifact_dir and width == 1920:
            plot.locator('../..').screenshot(path=str(Path(artifact_dir)/'chart-overlap-desktop.png'))
        page.keyboard.press('Escape')
        expect(bubbles).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors, errors
    print('PASS desktop overlap groups, exact values/colors, hover, pinning, keyboard, shared dismissal, and responsive card placement.', flush=True)
    # Touch can select a single series, two positive overlaps, and all zero overlaps.
    touch = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    touch.on('pageerror', lambda error: errors.append(str(error)))
    sign_in(touch)
    touch_plot = touch.get_by_role('group', name='Interactive daily item value chart', exact=True)
    touch_plot.scroll_into_view_if_needed()
    touch.touchscreen.tap(**point(touch_plot, 27, 1240))
    expect_bubbles(touch, DAY, {'Outerwear': '₱1,240.00'})
    touch.get_by_role('button', name='Inspect Denim', exact=True).tap()
    expect_bubbles(touch, DAY, {'Denim': '₱680.00'})
    touch.get_by_role('button', name='Close chart details', exact=True).tap()
    touch_plot.scroll_into_view_if_needed()
    touch.touchscreen.tap(**point(touch_plot, 26, 100))
    expect_bubbles(touch, TODAY-datetime.timedelta(days=3), {'Outerwear': '₱100.00', 'Denim': '₱100.00'})
    touch_plot.scroll_into_view_if_needed()
    touch.touchscreen.tap(**point(touch_plot, 29, 0))
    expect_bubbles(touch, TODAY, ZERO_VALUES)
    if artifact_dir: touch_plot.locator('../..').screenshot(path=str(Path(artifact_dir)/'chart-overlap-mobile.png'))
    touch.get_by_role('button', name='Close chart details', exact=True).tap()
    expect(touch.get_by_role('tooltip')).to_have_count(0)
    assert not errors, errors
    browser.close()
    print('PASS touch selection of single points, matching positive points and four zero-value points, with separate readable bubbles.')
