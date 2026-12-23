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


ORDERS += [order('LEAP-DAY', datetime.date(2024, 2, 29), 'outer', 77), order('MARCH', datetime.date(2024, 3, 1), 'outer', 88)]


HOLD_ORDERS = False
PENDING_ORDERS = []

def backend(route):
    request = route.request
    path = urlparse(request.url).path
    if path == '/rest/v1/orders' and HOLD_ORDERS:
        PENDING_ORDERS.append(route)
        return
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


def point(plot, index, value, maximum=1240, days=30):
    bounds = plot.bounding_box()
    return {'x': bounds['x']+(8+index*577/(days-1))/600*bounds['width'], 'y': bounds['y']+(125-value/maximum*98)/135*bounds['height']}


def date_text(day):
    return day.strftime('%b')+' '+str(day.day)+', '+str(day.year)



def expect_bubbles(page, day, values):
    popup = page.get_by_role('group', name='Chart point popup', exact=True)
    expect(popup).to_be_visible()
    bubbles = popup.get_by_role('group')
    expect(bubbles).to_have_count(len(values))
    for category, value in values.items():
        bubble = popup.get_by_role('group', name=category+' item value', exact=True)
        expect(bubble).to_contain_text(date_text(day))
        expect(bubble).to_contain_text(value)
        expect(bubble).to_contain_text('UTC')
        color = page.get_by_role('button', name='Inspect '+category, exact=True).locator('span').first.evaluate('(node)=>getComputedStyle(node).backgroundColor')
        assert bubble.evaluate('(node)=>getComputedStyle(node).backgroundColor') == color
    # Measure the cloud and marker in one browser turn, so background refreshes
    # cannot mix positions from different layout frames.
    page.wait_for_function("""cloud => {
        const marker = document.querySelector('[aria-roledescription="interactive line chart"] span.shadow-md');
        if (!cloud.isConnected || !marker) return false;
        const box = cloud.getBoundingClientRect(), dot = marker.getBoundingClientRect();
        const center = dot.y + dot.height / 2;
        if (box.height > Math.max(center-26, innerHeight-center-26)) return true;
        return Math.abs(Math.min(Math.abs(box.bottom-center), Math.abs(box.top-center))-14)<2;
    }""", arg=popup.element_handle())
    metrics = popup.evaluate("""node => {
        const rect = element => { const r=element.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; };
        return {bounds:rect(node),marker:rect(document.querySelector('[aria-roledescription="interactive line chart"] span.shadow-md')),
            boxes:Array.from(node.querySelectorAll('[role="group"]')).map(rect), width:innerWidth,height:innerHeight};
    }""")
    bounds = metrics['bounds']
    assert bounds['x'] >= 0 and bounds['x']+bounds['width'] <= metrics['width']
    assert bounds['y'] >= 0 and bounds['y']+bounds['height'] <= metrics['height']
    expect(page.get_by_role('button', name='Close chart details', exact=True)).to_have_count(1)
    expect(page.locator('dialog[open]')).to_have_count(0)
    assert page.evaluate('document.body.style.overflow') != 'hidden'
    assert popup.evaluate('(node)=>getComputedStyle(node).position') == 'fixed'
    marker = metrics['marker']
    center_y = marker['y'] + marker['height']/2
    if bounds['height'] <= max(center_y-26, metrics['height']-center_y-26):
        gap = min(abs(bounds['y']+bounds['height']-center_y), abs(bounds['y']-center_y))
        assert abs(gap-14) < 2, (bounds, marker, gap)
    boxes = metrics['boxes']
    for index, box in enumerate(boxes):
        for other in boxes[index+1:]:
            assert box['x']+box['width'] <= other['x'] or other['x']+other['width'] <= box['x'] or box['y']+box['height'] <= other['y'] or other['y']+other['height'] <= box['y'], (box, other)


ZERO_VALUES = {'Outerwear': '₱0.00', 'Denim': '₱0.00', 'Tops': '₱0.00', 'Uncategorized / archived': '₱0.00'}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    sign_in(page)
    plot = page.get_by_role('group', name='Interactive daily item value chart', exact=True)
    popup = page.get_by_role('group', name='Chart point popup', exact=True)
    expect(popup).to_have_count(0)
    expect(plot.locator('svg polyline')).to_have_count(4)
    # Hover previews appear immediately and update as the pointer changes points.
    page.mouse.move(**point(plot, 27, 1240))
    expect_bubbles(page, DAY, {'Outerwear': '₱1,240.00'})
    page.mouse.move(**point(plot, 27, 680))
    expect_bubbles(page, DAY, {'Denim': '₱680.00'})
    page.mouse.move(5, 5)
    expect(popup).to_have_count(0)
    # Hovered zero-value overlaps show every category and clear after leaving.
    page.mouse.move(**point(plot, 29, 0))
    expect_bubbles(page, TODAY, ZERO_VALUES)
    page.mouse.move(5, 5)
    expect(popup).to_have_count(0)
    plot.click(position={'x': 50, 'y': 15})
    expect(popup).to_have_count(0)
    page.get_by_role('button', name='Inspect Tops', exact=True).click()
    expect(popup).to_have_count(0)
    plot.focus()
    expect(popup).to_have_count(0)
    page.mouse.click(**point(plot, 27, 1240))
    expect_bubbles(page, DAY, {'Outerwear': '₱1,240.00'})
    # Pinning freezes the selected point even when another point is hovered.
    page.mouse.move(**point(plot, 27, 680))
    expect_bubbles(page, DAY, {'Outerwear': '₱1,240.00'})
    page.mouse.move(5, 5)
    page.wait_for_timeout(180)
    expect_bubbles(page, DAY, {'Outerwear': '₱1,240.00'})
    page.get_by_role('button', name='Close chart details', exact=True).click()
    expect(popup).to_have_count(0)
    expect(plot).to_be_focused()
    page.mouse.click(**point(plot, 26, 100))
    expect_bubbles(page, TODAY-datetime.timedelta(days=3), {'Outerwear': '₱100.00', 'Denim': '₱100.00'})
    page.keyboard.press('Escape')
    expect(popup).to_have_count(0)
    expect(plot).to_be_focused()
    plot_height = plot.bounding_box()['height']
    legend_top = page.get_by_role('list', name='Daily item value legend', exact=True).bounding_box()['y']
    page.mouse.click(**point(plot, 29, 0))
    expect_bubbles(page, TODAY, ZERO_VALUES)
    assert plot.bounding_box()['height'] == plot_height
    # Background refresh banners can move the chart without resizing its plot.
    HOLD_ORDERS = True
    page.evaluate('window.dispatchEvent(new Event("focus"))')
    expect(page.get_by_role('status').filter(has_text='Syncing transactions')).to_be_visible()
    expect_bubbles(page, TODAY, ZERO_VALUES)
    HOLD_ORDERS = False
    for request in PENDING_ORDERS: request.fulfill(status=200, json=ORDERS)
    PENDING_ORDERS.clear()
    expect(page.get_by_role('status').filter(has_text='Syncing transactions')).to_have_count(0)
    expect_bubbles(page, TODAY, ZERO_VALUES)
    assert page.get_by_role('list', name='Daily item value legend', exact=True).bounding_box()['y'] == legend_top
    expect(plot).to_be_focused()
    page.keyboard.press('Tab')
    expect(page.get_by_role('button', name='Close chart details', exact=True)).to_be_focused()
    page.keyboard.press('Tab')
    expect(page.get_by_role('button', name='Inspect Outerwear', exact=True)).to_be_focused()
    assert not popup.evaluate('(node)=>node.contains(document.activeElement)')
    page.keyboard.press('Shift+Tab')
    expect(page.get_by_role('button', name='Close chart details', exact=True)).to_be_focused()
    page.mouse.click(5, 5)
    expect(popup).to_have_count(0)
    plot.focus()
    page.keyboard.press('Home')
    expect(popup).to_have_count(0)
    page.keyboard.press('Enter')
    expect_bubbles(page, TODAY-datetime.timedelta(days=29), ZERO_VALUES)
    page.keyboard.press('Escape')
    page.keyboard.press('End')
    page.keyboard.press('Space')
    expect_bubbles(page, TODAY, ZERO_VALUES)
    page.keyboard.press('Escape')
    artifact_dir = os.environ.get('ADMIN_TEST_ARTIFACT_DIR')
    if artifact_dir: Path(artifact_dir).mkdir(parents=True, exist_ok=True)
    for width in [1920, 1440, 768, 390]:
        page.set_viewport_size({'width': width, 'height': 1000})
        plot.scroll_into_view_if_needed()
        page.mouse.move(**point(plot, 29, 0))
        expect_bubbles(page, TODAY, ZERO_VALUES)
        page.mouse.click(**point(plot, 29, 0))
        expect_bubbles(page, TODAY, ZERO_VALUES)
        if artifact_dir and width in [1440, 390]:
            page.screenshot(path=str(Path(artifact_dir)/f'chart-cloud-{width}.png'))
        page.keyboard.press('Escape')
        expect(popup).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate('document.body.style.overflow') != 'hidden'
    # The cloud follows scrolling and closes when its point moves off screen.
    page.set_viewport_size({'width':1440, 'height':600})
    plot.scroll_into_view_if_needed()
    page.mouse.click(**point(plot, 27, 1240))
    expect_bubbles(page, DAY, {'Outerwear':'₱1,240.00'})
    page.evaluate('window.scrollBy(0, 60)')
    page.wait_for_function("(cloud)=>{const marker=document.querySelector('[aria-roledescription=\"interactive line chart\"] span.shadow-md').getBoundingClientRect();const box=cloud.getBoundingClientRect();return Math.abs(Math.min(Math.abs(box.bottom-marker.y-marker.height/2),Math.abs(box.top-marker.y-marker.height/2))-14)<2}", arg=popup.element_handle())
    expect_bubbles(page, DAY, {'Outerwear':'₱1,240.00'})
    page.evaluate('window.scrollBy(0, 1500)')
    expect(popup).to_have_count(0)
    page.set_viewport_size({'width':1440, 'height':1000})
    page.evaluate('window.scrollTo(0, 0)')
    # Page controls stay usable directly; opening the year selector dismisses the cloud.
    plot.scroll_into_view_if_needed()
    page.mouse.click(**point(plot, 29, 0))
    expect_bubbles(page, TODAY, ZERO_VALUES)
    year = page.get_by_label('Chart year', exact=True)
    year.click()
    expect(popup).to_have_count(0)
    page.keyboard.press('Escape')
    month = page.get_by_label('Chart month', exact=True)
    expect(month).to_be_disabled()
    year.select_option('2024')
    expect(month).to_be_enabled()
    month.select_option('02')
    expect(page.get_by_text('Daily Item Value (February 2024, UTC)', exact=True)).to_be_visible()
    expect(page.get_by_text('2024-02-01', exact=True)).to_be_visible()
    expect(page.get_by_text('2024-02-29', exact=True)).to_be_visible()
    assert len(plot.locator('svg polyline').first.get_attribute('points').split()) == 29
    page.mouse.click(**point(plot, 28, 77, maximum=77, days=29))
    expect_bubbles(page, datetime.date(2024, 2, 29), {'Outerwear': '₱77.00'})
    page.keyboard.press('Escape')
    month.select_option('03')
    expect(popup).to_have_count(0)
    assert len(plot.locator('svg polyline').first.get_attribute('points').split()) == 31
    page.mouse.click(**point(plot, 0, 88, maximum=88, days=31))
    expect_bubbles(page, datetime.date(2024, 3, 1), {'Outerwear': '₱88.00'})
    page.keyboard.press('Escape')
    month.select_option('04')
    expect(page.get_by_text('No item sales in this period.', exact=True)).to_be_visible()
    month.select_option('')
    expect(page.get_by_text('2024-01-01', exact=True)).to_be_visible()
    expect(page.get_by_text('2024-12-31', exact=True)).to_be_visible()
    assert len(plot.locator('svg polyline').first.get_attribute('points').split()) == 366
    year.select_option('')
    expect(month).to_be_disabled()
    assert len(plot.locator('svg polyline').first.get_attribute('points').split()) == 30
    touch = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    touch.on('pageerror', lambda error: errors.append(str(error)))
    sign_in(touch)
    touch_plot = touch.get_by_role('group', name='Interactive daily item value chart', exact=True)
    touch_plot.scroll_into_view_if_needed()
    touch.touchscreen.tap(**point(touch_plot, 27, 1240))
    expect_bubbles(touch, DAY, {'Outerwear': '₱1,240.00'})
    touch.get_by_role('button', name='Close chart details', exact=True).tap()
    touch_plot.scroll_into_view_if_needed()
    touch.touchscreen.tap(**point(touch_plot, 29, 0))
    expect_bubbles(touch, TODAY, ZERO_VALUES)
    touch.get_by_role('button', name='Close chart details', exact=True).tap()
    expect(touch.get_by_role('group', name='Chart point popup', exact=True)).to_have_count(0)
    assert not errors, errors
    browser.close()
    print('PASS hover previews and hover dismissal, click-pinned details that ignore other hovered points, overlapping colored clouds, outside/Escape dismissal, scroll tracking, keyboard, year/month filters, desktop/mobile layouts, and touch.')
