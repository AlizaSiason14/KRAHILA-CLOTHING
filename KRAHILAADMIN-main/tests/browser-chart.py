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
ORDERS = [order('A', DAY, 'outer', 1240), order('B', DAY, 'denim', 680), order('C', DAY, 'archived', 245), order('D', YESTERDAY, 'outer', 50), order('E', YESTERDAY, 'tops', 320), order('SAMPLE-CHART', TODAY, 'outer', 9999), order('VOID-CHART', TODAY, 'outer', 8200, 'Voided')]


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


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    sign_in(page)
    plot = page.get_by_role('group', name='Interactive daily item value chart', exact=True)
    tooltip = page.get_by_role('tooltip')
    expect(tooltip).to_have_count(0)
    expect(plot.locator('svg polyline')).to_have_count(4)
    # Hover values are category item values before tax, rather than order grand totals.
    page.mouse.move(**point(plot, 27, 1240))
    expect(tooltip).to_contain_text('Outerwear')
    expect(tooltip).to_contain_text('₱1,240.00')
    expect(tooltip).to_contain_text(date_text(DAY))
    expect(tooltip).to_contain_text('UTC')
    assert tooltip.evaluate('(node)=>getComputedStyle(node).backgroundColor') == 'rgb(0, 107, 71)'
    # The bubble cannot block hovering a different series underneath it.
    page.mouse.move(**point(plot, 27, 680))
    expect(tooltip).to_contain_text('Denim')
    expect(tooltip).to_contain_text('₱680.00')
    assert tooltip.evaluate('(node)=>getComputedStyle(node).backgroundColor') == 'rgb(60, 59, 110)'
    page.mouse.move(30, 30)
    expect(tooltip).to_have_count(0)
    # A clicked point remains selected after the pointer leaves the graph.
    page.mouse.click(**point(plot, 27, 1240))
    page.mouse.move(30, 30)
    expect(tooltip).to_contain_text('₱1,240.00')
    page.get_by_role('button', name='Close chart details', exact=True).click()
    expect(tooltip).to_have_count(0)
    expect(plot).to_be_focused()
    # Keyboard navigation reaches all dates and categories, including coincident zero values.
    page.keyboard.press('End')
    expect(tooltip).to_contain_text(date_text(TODAY))
    expect(tooltip).to_contain_text('₱0.00')
    page.keyboard.press('ArrowLeft')
    expect(tooltip).to_contain_text(date_text(YESTERDAY))
    expect(tooltip).to_contain_text('₱50.00')
    page.keyboard.press('ArrowLeft')
    expect(tooltip).to_contain_text('₱1,240.00')
    page.keyboard.press('ArrowDown')
    expect(tooltip).to_contain_text('Denim')
    expect(tooltip).to_contain_text('₱680.00')
    page.keyboard.press('ArrowDown')
    expect(tooltip).to_contain_text('Tops')
    expect(tooltip).to_contain_text('₱0.00')
    page.get_by_role('button', name='Inspect Uncategorized / archived', exact=True).click()
    expect(tooltip).to_contain_text('₱245.00')
    page.keyboard.press('Escape')
    expect(tooltip).to_have_count(0)
    expect(plot).to_be_focused()
    page.keyboard.press('Home')
    expect(tooltip).to_contain_text(date_text(TODAY-datetime.timedelta(days=29)))
    page.keyboard.press('ArrowLeft')
    expect(tooltip).to_contain_text(date_text(TODAY-datetime.timedelta(days=29)))
    page.keyboard.press('Escape')
    # Legend selection can inspect an orange series with readable dark text.
    page.get_by_role('button', name='Inspect Tops', exact=True).click()
    expect(tooltip).to_contain_text('₱320.00')
    expect(tooltip).to_contain_text(date_text(YESTERDAY))
    assert tooltip.evaluate('(node)=>getComputedStyle(node).color') == 'rgb(17, 17, 17)'
    page.get_by_role('heading', name='Overview Dashboard', exact=True).click()
    expect(tooltip).to_have_count(0)
    # Bubbles remain within the chart horizontally at both ends and on mobile.
    for width in [1440, 768, 390]:
        page.set_viewport_size({'width': width, 'height': 1000})
        plot.scroll_into_view_if_needed()
        plot.focus()
        for key in ['Home', 'End']:
            page.keyboard.press(key)
            expect(tooltip).to_be_visible()
            box, chart = tooltip.bounding_box(), plot.bounding_box()
            assert box['x'] >= chart['x']-1 and box['x']+box['width'] <= chart['x']+chart['width']+1, (width, key, box, chart)
        page.keyboard.press('Escape')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('PASS desktop hover, keyboard controls, and responsive bubble bounds.', flush=True)
    artifact_dir = os.environ.get('ADMIN_TEST_ARTIFACT_DIR')
    if artifact_dir:
        Path(artifact_dir).mkdir(parents=True, exist_ok=True)
        page.set_viewport_size({'width': 1440, 'height': 1000})
        plot.focus(); page.keyboard.press('End'); page.keyboard.press('ArrowLeft'); page.keyboard.press('ArrowLeft')
        page.screenshot(path=str(Path(artifact_dir)/'chart-bubble-desktop.png'))
    assert not errors, errors
    # Touch interactions use taps, without relying on hover events.
    touch = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    sign_in(touch)
    touch_plot = touch.get_by_role('group', name='Interactive daily item value chart', exact=True)
    touch_plot.scroll_into_view_if_needed()
    location = point(touch_plot, 27, 1240)
    touch.touchscreen.tap(**location)
    expect(touch.get_by_role('tooltip')).to_contain_text('₱1,240.00')
    touch.get_by_role('button', name='Inspect Denim', exact=True).tap()
    expect(touch.get_by_role('tooltip')).to_contain_text('₱680.00')
    if artifact_dir: touch.screenshot(path=str(Path(artifact_dir)/'chart-bubble-mobile.png'))
    touch.get_by_role('button', name='Close chart details', exact=True).tap()
    expect(touch.get_by_role('tooltip')).to_have_count(0)
    browser.close()
    print('PASS exact chart dates/values/colors, hover switching beneath bubbles, pinned clicks, keyboard date/category navigation, overlapping points, close/Escape/outside dismissal, bubble bounds on desktop/tablet/mobile, and touch selection.')
