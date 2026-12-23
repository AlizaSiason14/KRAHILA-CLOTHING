"""Synthetic tracking refresh regression; no live database writes.
Run CUSTOMER_TEST_URL=http://localhost:3001 python tests/browser-tracking-refresh.py.
"""
import os
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('CUSTOMER_TEST_URL', 'http://localhost:3001')
reference = 'WEB-00000000-0000-4000-8000-000000000001-00000000-0000-4000-8000-000000000010'
state = {'status': 'Pending', 'error': 0, 'requests': 0, 'hold': False, 'pending': None}
product = {'id': 'p1', 'name': 'Test shirt', 'category': 'Tops', 'audience': 'Female', 'price': 100, 'image': '/assets/linen-ivory.jpg', 'colors': 'Green', 'sizes': ['S'], 'rating': 0, 'reviewCount': 0, 'review': {'quote': '', 'author': '', 'location': ''}}

def answer(route):
    if state['error']:
        route.fulfill(status=state['error'], json={'error': 'Sign in to view your orders.' if state['error'] == 401 else 'Order service unavailable.'})
    else:
        route.fulfill(json={'orders': [{'id': reference, 'placed': '12/23/2026', 'status': state['status'], 'total': 200, 'arrival': '', 'paymentMethod': 'Demo', 'items': [{'productId': 'p1', 'quantity': 2}]}]})

def orders(route):
    state['requests'] += 1
    if state['hold']:
        state['pending'] = route
    else:
        answer(route)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    page.add_init_script("const originalFetch = window.fetch; window.orderFetchModes = []; window.fetch = function(url, options) { if (url === '/api/orders') window.orderFetchModes.push(options?.cache); return originalFetch.apply(this, arguments); };")
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/api/products', lambda route: route.fulfill(json={'products': [product]}))
    page.route('**/api/orders', orders)
    page.route('**/api/session', lambda route: route.fulfill(json={'authenticated': False}))
    page.goto(BASE+'/', wait_until='domcontentloaded')
    page.get_by_role('button', name='Track Order', exact=True).first.click()
    card = page.locator('.tracking-card')
    expect(card).to_contain_text('Status Pending')
    query = page.get_by_role('textbox', name='Order number', exact=True)
    query.fill('  '+reference.lower()+'  ')
    initial = state['requests']
    state['status'] = 'Processing'
    state['hold'] = True
    page.get_by_role('button', name='Track order', exact=True).click()
    expect(page.get_by_role('button', name='Checking…')).to_be_disabled()
    expect(card).to_have_count(0)
    expect(page.get_by_text('Fetching the latest order information…')).to_be_visible()
    page.wait_for_timeout(100)
    assert state['requests'] == initial + 1
    state['hold'] = False
    answer(state['pending'])
    expect(card).to_contain_text('Status Processing')
    state['status'] = 'Shipped'
    page.get_by_role('button', name='Track order', exact=True).click()
    expect(card).to_contain_text('Status Shipped')
    assert state['requests'] == initial + 2
    state['error'] = 503
    page.get_by_role('button', name='Track order', exact=True).click()
    expect(page.get_by_text('Order service unavailable.', exact=False)).to_be_visible()
    expect(card).to_have_count(0)
    state['error'] = 0
    query.fill('another-order')
    page.get_by_role('button', name='Track order', exact=True).click()
    expect(page.get_by_text('No matching order in your account.')).to_be_visible()
    query.fill(reference)
    state['status'] = 'Delivered'
    query.press('Enter')
    expect(card).to_contain_text('Status Delivered')
    page.set_viewport_size({'width': 390, 'height': 844})
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    state['error'] = 401
    page.get_by_role('button', name='Track order', exact=True).click()
    expect(card).to_have_count(0)
    expect(page.get_by_text('Sign in to view your orders.', exact=False)).to_be_visible()
    assert all(mode == 'no-store' for mode in page.evaluate('window.orderFetchModes'))
    assert not errors, errors
    print('PASS fresh tracking requests, loading, repeated lookup, errors, recovery, Enter submit, session expiry and mobile layout')
    browser.close()
