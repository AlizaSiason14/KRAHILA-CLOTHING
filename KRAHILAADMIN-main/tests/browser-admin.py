"""Headless admin integration checks. All Supabase requests are synthetic; no live writes.
Run against a local configured Vite server with Python Playwright and Chromium installed.
"""
import base64
import json
import os
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

expect.set_options(timeout=30000)

BASE_URL = os.environ.get('ADMIN_TEST_URL', 'http://127.0.0.1:5173')
USER_ID = '00000000-0000-4000-8000-000000000099'


def encoded(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')


class Backend:
    def __init__(self):
        self.user = {'id': USER_ID, 'email': 'admin@example.invalid', 'app_metadata': {'role': 'admin'}, 'user_metadata': {}, 'aud': 'authenticated', 'role': 'authenticated', 'factors': []}
        self.aal = 'aal1'
        self.inventory = [{'sku': 'SKU1', 'product_id': 'p1', 'product_name': 'Test shirt', 'size': 'XS', 'color': 'Green', 'warehouse': 'Main', 'qty': 5, 'reorder_level': 10, 'image': ''}]
        self.products = [{'id': 'p1', 'sku_prefix': 'T', 'name': 'Test shirt', 'category': 'Tops', 'price': 100, 'sizes': ['XS', 'M'], 'colors': ['Green'], 'created_at': '2026-01-01T00:00:00Z', 'image': ''}]
        self.orders = []
        for identifier, date, size, qty, status in [('ORD-A', '2026-02-01T00:00:00Z', 'XS', 1, 'Delivered'), ('ORD-B', '2026-03-01T00:00:00Z', 'M', 2, 'Pending'), ('SAMPLE-1', '2026-02-02T00:00:00Z', 'S', 9, 'Delivered'), ('ORD-VOID', '2026-02-28T23:59:59Z', 'M', 1, 'Voided')]:
            self.orders.append({'id': identifier, 'created_at': date, 'customer_name': '=SUM(1,1)', 'customer_email': 'buyer@example.invalid', 'shipping_address': 'Sample street', 'phone': '', 'items': [{'productId': 'p1', 'sku': 'SKU1', 'name': 'Test shirt', 'size': size, 'color': 'Green', 'qty': qty, 'unitPrice': 100, 'image': ''}], 'subtotal': qty*100, 'tax': qty*12, 'total': qty*112, 'status': status, 'channel': 'Online', 'payment_method': 'Demo'})
        self.categories = ['Tops']
        self.suppliers = []
        self.purchases = []
        self.create_ids = []
        self.fail_catalog = False
        self.fail_history = False
        self.fail_supplier = False
        self.uncertain_purchase = False
        self.fail_receipt = False
        self.fail_stock = False
        self.uncertain_stock = False
        self.adjustments = {}
        self.adjustment_ids = []
        self.recovery_error = False
        self.recoveries = 0
        self.passwords = []
        self.unhandled = []
        self.pending_orders = []

    def session(self):
        token = encoded({'alg': 'HS256', 'typ': 'JWT'})+'.'+encoded({'sub': USER_ID, 'exp': int(time.time())+3600, 'iat': int(time.time()), 'role': 'authenticated', 'aal': self.aal})+'.synthetic-signature'
        return {'access_token': token, 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time())+3600, 'refresh_token': 'synthetic-refresh', 'user': self.user}

    def route(self, route):
        request = route.request
        path = urlparse(request.url).path
        method = request.method
        body = request.post_data_json if request.post_data else {}
        def ok(value): return route.fulfill(status=200, json=value)
        def fail(message): return route.fulfill(status=400, json={'code': 'test_error', 'message': message, 'msg': message})
        if path == '/auth/v1/token': return ok(self.session())
        if path == '/auth/v1/logout': return ok({})
        if path == '/auth/v1/recover':
            self.recoveries += 1
            return fail('Recovery request rejected') if self.recovery_error else ok({})
        if path == '/auth/v1/user':
            if method == 'PUT' and body.get('password'): self.passwords.append(body['password'])
            return ok(self.user)
        if path == '/auth/v1/factors' and method == 'POST':
            self.user['factors'].append({'id': 'factor-1', 'factor_type': 'totp', 'status': 'unverified', 'friendly_name': body.get('friendly_name', 'Test authenticator')})
            return ok({'id': 'factor-1', 'type': 'totp', 'totp': {'qr_code': '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"></svg>', 'secret': 'SYNTHETICSETUPKEY', 'uri': 'otpauth://totp/synthetic'}})
        if path.endswith('/challenge'): return ok({'id': 'challenge-1', 'type': 'totp', 'expires_at': int(time.time())+60})
        if path.endswith('/verify'):
            if body.get('code') != '123456': return fail('Invalid verification code')
            self.aal = 'aal2'
            for factor in self.user['factors']: factor['status'] = 'verified'
            return ok(self.session())
        if path.startswith('/auth/v1/factors/') and method == 'DELETE':
            self.user['factors'] = []
            return ok({'id': 'factor-1'})
        if path == '/rest/v1/rpc/save_catalog_product':
            if self.fail_catalog: return fail('Catalog save rejected')
            self.products = [value for value in self.products if value['id'] != body['product']['id']]+[body['product']]
            self.inventory = [value for value in self.inventory if value['sku'] not in [variant['sku'] for variant in body['variants']]]+body['variants']
            return ok(None)
        if path == '/rest/v1/rpc/create_sales_order':
            details = body['details']
            items = [{**item, 'sku': 'TEST-'+item['size'], 'name': 'Test shirt', 'unitPrice': 100, 'image': ''} for item in body['requested_items']]
            subtotal = sum(item['qty']*item['unitPrice'] for item in items)
            order = {'id': 'SALE-'+body['request_id'], 'customer_name': details['customerName'], 'customer_email': details['customerEmail'], 'shipping_address': details['shippingAddress'], 'phone': details['phone'], 'items': items, 'subtotal': subtotal, 'tax': subtotal*.12, 'total': subtotal*1.12, 'payment_method': details['paymentMethod'], 'status': 'Delivered', 'channel': details['channel'], 'created_at': '2026-12-23T00:00:00Z'}
            self.pending_orders.append((route, order))
            return
        if path == '/rest/v1/rpc/set_sales_order_status':
            order = next(value for value in self.orders if value['id'] == body['order_id'])
            order['status'] = body['new_status']
            return ok(order)
        if path == '/rest/v1/products': return ok(self.products)
        if path == '/rest/v1/inventory': return ok(self.inventory)
        if path == '/rest/v1/categories': return ok([{'name': name} for name in self.categories])
        if path == '/rest/v1/orders':
            if method == 'POST':
                self.pending_orders.append((route, body))
                return
            return ok(self.orders)
        if path == '/rest/v1/suppliers':
            if method == 'POST':
                if self.fail_supplier: return fail('Supplier save rejected')
                self.suppliers = [value for value in self.suppliers if value['id'] != body['id']]+[body]
                return ok({'id': body['id']})
            return ok(self.suppliers)
        if path == '/rest/v1/purchase_orders': return fail('History unavailable') if self.fail_history else ok(self.purchases)
        if path == '/rest/v1/rpc/save_catalog_category':
            name = body['category_name'].strip()
            if name not in self.categories: self.categories.append(name)
            return ok(name)
        if path == '/rest/v1/rpc/create_purchase_order':
            self.create_ids.append(body['purchase_id'])
            purchase = next((value for value in self.purchases if value['id'] == body['purchase_id']), None)
            if not purchase:
                purchase = {'id': body['purchase_id'], 'supplier_id': body['supplier_id'], 'sku': body['variant_sku'], 'quantity': body['quantity'], 'unit_cost': body['unit_cost'], 'created_at': '2026-12-20T00:00:00Z', 'received_at': None}
                self.purchases.append(purchase)
            if self.uncertain_purchase:
                self.uncertain_purchase = False
                return fail('Uncertain purchase response')
            return ok(purchase)
        if path == '/rest/v1/rpc/receive_purchase':
            if self.fail_receipt: return fail('Receipt rejected')
            purchase = next(value for value in self.purchases if value['id'] == body['purchase_id'])
            if not purchase['received_at']:
                purchase['received_at'] = '2026-12-21T00:00:00Z'
                self.inventory[0]['qty'] += purchase['quantity']
            return ok(purchase)
        if path == '/rest/v1/rpc/add_inventory_stock':
            if self.fail_stock: return fail('Stock adjustment rejected')
            identifier = body['adjustment_id']
            self.adjustment_ids.append(identifier)
            if identifier not in self.adjustments:
                self.inventory[0]['qty'] += body['quantity']
                self.adjustments[identifier] = body
            if self.uncertain_stock:
                self.uncertain_stock = False
                return fail('Uncertain stock response')
            return ok(None)
        if path == '/rest/v1/customers': return ok([{'id': 'customer-photo', 'name': 'Photo Customer', 'email': 'photo@example.invalid', 'avatar': 'https://images.example.invalid/customer.png'}])
        if path == '/rest/v1/staff': return ok([{'id': 'staff-photo', 'name': 'Photo Staff', 'email': 'staff@example.invalid', 'avatar': 'https://images.example.invalid/staff.png'}])
        self.unhandled.append((method, path))
        return fail('Unhandled synthetic endpoint')


def open_page(browser, backend):
    page = browser.new_page(viewport={'width': 1440, 'height': 1000})
    page.set_default_timeout(30000)
    page.route('https://*.supabase.co/**', backend.route)
    page.goto(BASE_URL, wait_until='domcontentloaded', timeout=60000)
    return page


def sign_in(page):
    page.locator('input[type=email]').fill('admin@example.invalid')
    page.locator('input[type=password]').fill('synthetic-password')
    page.get_by_role('button', name='Sign In to Admin Dashboard', exact=True).click()


def nav(page, name):
    page.get_by_role('button', name=name, exact=True).first.click()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox'])
    backend = Backend()
    page = open_page(browser, backend)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # Recovery submits real provider calls, and reports provider failures.
    page.get_by_role('button', name='Forgot Password?', exact=True).click()
    expect(page.get_by_role('alert')).to_contain_text('email address first')
    page.locator('input[type=email]').fill('admin@example.invalid')
    page.get_by_role('button', name='Forgot Password?', exact=True).click()
    expect(page.get_by_role('status').filter(has_text='check its inbox')).to_be_visible()
    backend.recovery_error = True
    page.get_by_role('button', name='Forgot Password?', exact=True).click()
    expect(page.get_by_role('alert')).to_contain_text('Recovery request rejected')
    assert backend.recoveries == 2
    print('PASS recovery requests and errors', flush=True)
    sign_in(page)
    expect(page.get_by_role('heading', name='Overview Dashboard', exact=True)).to_be_visible()
    expect(page.get_by_text('TOTAL SALES', exact=True)).to_have_count(0)
    expect(page.get_by_text('₱336', exact=True)).to_be_visible()
    summary_value = page.locator('.card').filter(has=page.get_by_text('NON-VOID ORDER VALUE', exact=True))
    page.get_by_label('Summary year', exact=True).select_option('2026')
    page.get_by_label('Summary month', exact=True).select_option('02')
    expect(summary_value).to_contain_text('₱112')
    page.get_by_label('Summary month', exact=True).select_option('01')
    expect(summary_value).to_contain_text('₱0')
    page.get_by_label('Summary year', exact=True).select_option('')
    expect(page.get_by_label('Summary month', exact=True)).to_be_disabled()
    expect(summary_value).to_contain_text('₱336')

    nav(page, 'Inventory')
    calculated_card = page.locator('.card').filter(has=page.get_by_role('heading', name='Test shirt', exact=True))
    expect(calculated_card.get_by_text('₱60.00', exact=True)).to_be_visible()
    expect(calculated_card.get_by_text('Average unit cost', exact=True)).to_be_visible()
    calculated_card.get_by_text('Cost basis', exact=True).click()
    expect(calculated_card.get_by_text('60% of quantity-weighted historical selling price. Calculated value; no supplier receipt or stock movement is created.', exact=True)).to_be_visible()

    nav(page, 'Reports')
    table = page.locator('table')
    expect(table).to_contain_text('ORD-A')
    expect(table).not_to_contain_text('SAMPLE-1')
    nav(page, 'Size Demands Analytics')
    expect(table).to_contain_text('XS')
    expect(table.locator('tbody tr')).to_have_count(2)
    nav(page, 'Seasonal Trends')
    expect(table).to_contain_text('2026-02')
    expect(table).to_contain_text('112.00')
    expect(table).to_contain_text('224.00')
    nav(page, 'Sales & Rev Reports')
    page.get_by_label('Dataset').select_option('All')
    expect(table).to_contain_text('SAMPLE-1')
    page.get_by_label('Dataset').select_option('Operational')
    page.get_by_label('From (UTC)', exact=True).fill('2026-02-01')
    page.get_by_label('Through (UTC)', exact=True).fill('2026-02-28')
    expect(table).not_to_contain_text('ORD-B')
    nav(page, 'Returns & Defect Analysis')
    expect(table).to_contain_text('ORD-VOID')
    expect(page.get_by_text('50.0%', exact=True)).to_be_visible()
    nav(page, 'Sales & Rev Reports')
    with tempfile.TemporaryDirectory() as temp:
        with page.expect_download() as downloaded: nav(page, 'Export Clean CSV')
        csv_path = Path(temp)/'report.csv'
        downloaded.value.save_as(str(csv_path))
        csv = csv_path.read_text()
        assert "'=SUM(1,1)" in csv and 'ORD-B' not in csv and 'SAMPLE-1' not in csv
        with page.expect_download() as downloaded: nav(page, 'Download Summary PDF')
        pdf_path = Path(temp)/'report.pdf'
        downloaded.value.save_as(str(pdf_path))
        assert pdf_path.read_bytes().startswith(b'%PDF-')
        text = subprocess.check_output(['pdftotext', str(pdf_path), '-'], text=True)
        assert 'ORD-A' in text and 'ORD-B' not in text and 'Payment' in text
    print("PASS report UI and filtered PDF/CSV", flush=True)
    # Shared category persistence after a fresh application load.
    nav(page, 'Products')
    page.get_by_label('New category', exact=True).fill('Studio wear')
    nav(page, 'Add')
    expect(page.get_by_role('status').filter(has_text='Category saved in Supabase')).to_be_visible()
    page.reload(wait_until='domcontentloaded')
    sign_in(page)
    nav(page, 'Products')
    expect(page.get_by_label('Product category', exact=True).locator('option', has_text='Studio wear')).to_have_count(1)
    # Failed saves retain edits. Retrying an uncertain purchase uses the same ID.
    nav(page, 'Suppliers')
    nav(page, 'Add supplier')
    page.get_by_label('Supplier name', exact=True).fill('Synthetic supplier')
    page.get_by_label('Supplier email', exact=True).fill('supplier@example.invalid')
    backend.fail_supplier = True
    nav(page, 'Save supplier')
    expect(page.get_by_role('alert')).to_contain_text('Supplier save rejected')
    expect(page.get_by_label('Supplier name', exact=True)).to_have_value('Synthetic supplier')
    backend.fail_supplier = False
    nav(page, 'Save supplier')
    expect(page.get_by_role('alert')).to_have_count(0)
    page.locator('select[name=supplier]').select_option(backend.suppliers[0]['id'])
    page.locator('select[name=sku]').select_option('SKU1')
    page.locator('input[name=quantity]').fill('7')
    page.locator('input[name=cost]').fill('12.50')
    backend.uncertain_purchase = True
    nav(page, 'Create purchase order')
    expect(page.get_by_role('alert')).to_contain_text('Uncertain purchase response')
    nav(page, 'Create purchase order')
    expect(page.get_by_role('button', name='Receive stock', exact=True)).to_be_visible()
    assert backend.create_ids[0] == backend.create_ids[1] and len(backend.purchases) == 1
    backend.fail_receipt = True
    nav(page, 'Receive stock')
    expect(page.get_by_role('alert')).to_contain_text('Receipt rejected')
    assert backend.inventory[0]['qty'] == 5
    backend.fail_receipt = False
    nav(page, 'Receive stock')
    expect(page.get_by_role('button', name='Receive stock', exact=True)).to_have_count(0)
    assert backend.inventory[0]['qty'] == 12
    # Purchase navigation cannot silently add stock. Manual adjustments require confirmation.
    nav(page, 'Inventory')
    nav(page, 'Create Purchase Order')
    expect(page.get_by_role('heading', name='Supplier Dashboard', exact=True)).to_be_visible()
    assert backend.inventory[0]['qty'] == 12
    nav(page, 'Inventory')
    nav(page, 'Variant table')
    backend.fail_stock = True
    nav(page, '+10 Restock')
    expect(page.get_by_role('status').filter(has_text='Stock adjustment rejected')).to_be_visible()
    assert backend.inventory[0]['qty'] == 12
    backend.fail_stock = False
    nav(page, '+10 Restock')
    expect(page.get_by_role('status').filter(has_text='confirmed SKU1')).to_be_visible()
    assert backend.inventory[0]['qty'] == 22
    print("PASS shared purchasing and stock", flush=True)
    backend.uncertain_stock = True
    nav(page, '+10 Restock')
    expect(page.get_by_role('status').filter(has_text='Uncertain stock response')).to_be_visible()
    nav(page, '+10 Restock')
    expect(page.get_by_role('status').filter(has_text='confirmed SKU1')).to_be_visible()
    assert backend.inventory[0]['qty'] == 32
    assert backend.adjustment_ids[-1] == backend.adjustment_ids[-2]
    # Inventory cards use shared receipts and sales and preserve edits on failed saves.
    nav(page, 'Product cards')
    card = page.locator('.card').filter(has=page.get_by_role('heading', name='Test shirt', exact=True))
    expect(card.get_by_text('₱12.50', exact=True)).to_be_visible()
    expect(card.get_by_text('3', exact=True)).to_be_visible()  # excludes samples and voids
    nav(page, 'Adjust stock for Test shirt')
    adjustment = page.get_by_role('form', name='Adjust stock for Test shirt', exact=True)
    adjustment.get_by_label('New stock quantity', exact=True).fill('41')
    backend.fail_catalog = True
    nav(page, 'Save stock')
    expect(adjustment.get_by_role('alert')).to_contain_text('Catalog save rejected')
    expect(adjustment.get_by_label('New stock quantity', exact=True)).to_have_value('41')
    assert backend.inventory[0]['qty'] == 32
    backend.fail_catalog = False
    nav(page, 'Save stock')
    expect(adjustment).to_have_count(0)
    assert backend.inventory[0]['qty'] == 41 and len(backend.purchases) == 1
    nav(page, 'Edit Test shirt')
    editor = page.get_by_role('form', name='Edit product', exact=True)
    editor.get_by_label('Product price (₱)', exact=True).fill('110')
    backend.fail_catalog = True
    nav(page, 'Save product')
    expect(editor.get_by_role('alert')).to_contain_text('Catalog save rejected')
    backend.fail_catalog = False
    nav(page, 'Save product')
    expect(editor).to_have_count(0)
    expect(card.get_by_text('₱110.00', exact=True)).to_be_visible()
    page.set_viewport_size({'width': 390, 'height': 844})
    expect(card).to_be_visible()
    assert card.bounding_box()['width'] <= 390
    page.set_viewport_size({'width': 1440, 'height': 1000})
    nav(page, 'Suppliers')
    page.get_by_placeholder('Search catalog, orders, SKUs...').fill('SKU1')
    expect(page.locator('tr').filter(has_text='PO '+backend.purchases[0]['id'])).to_be_visible()
    page.get_by_placeholder('Search catalog, orders, SKUs...').fill('no-such-sku')
    expect(page.get_by_text('No purchases match your search.', exact=True)).to_be_visible()
    page.get_by_placeholder('Search catalog, orders, SKUs...').fill('')
    backend.fail_history = True
    nav(page, 'Refresh purchasing')
    expect(page.get_by_role('alert')).to_contain_text('History unavailable')
    nav(page, 'Inventory')
    expect(card.get_by_text('Unavailable', exact=True)).to_be_visible()
    backend.fail_history = False
    nav(page, 'Retry purchasing')
    expect(card.get_by_text('₱12.50', exact=True)).to_be_visible()
    # Synthetic historical purchases must never change real inventory cost or expose receipt actions.
    backend.purchases.append({'id': 'sample-history-test', 'supplier_id': '00000000-0000-4000-8000-000000002026', 'sku': 'SKU1', 'quantity': 1000, 'unit_cost': 9999, 'created_at': '2026-02-01T00:00:00Z', 'received_at': '2026-02-01T00:00:00Z'})
    backend.purchases.append({'id': 'historical-test', 'supplier_id': '00000000-0000-4000-8000-000000002027', 'sku': 'SKU1', 'quantity': 1000, 'unit_cost': 9999, 'created_at': '2026-02-01T00:00:00Z', 'received_at': '2026-02-01T00:00:00Z'})
    nav(page, 'Suppliers')
    nav(page, 'Refresh purchasing')
    sample_row = page.locator('tr').filter(has_text='PO sample-history-test')
    historical_row = page.locator('tr').filter(has_text='PO historical-test')
    expect(historical_row).to_contain_text('Historical record · Cost basis')
    expect(historical_row.get_by_role('button', name='Receive stock')).to_have_count(0)
    expect(sample_row).to_have_count(0)
    expect(sample_row.get_by_role('button', name='Receive stock')).to_have_count(0)
    nav(page, 'Inventory')
    expect(card.get_by_text('₱12.50', exact=True)).to_be_visible()
    expect(card.get_by_text('Average received cost / unit', exact=True)).to_be_visible()
    expect(card.get_by_text('Based on 7 units received · quantity-weighted', exact=True)).to_be_visible()
    assert backend.inventory[0]['qty'] == 41
    backend.purchases.pop()
    backend.purchases.pop()
    print('PASS inventory receipt costs, real sales counts, shared edit confirmation/errors, mobile cards, history search and retry', flush=True)
    # Authenticator enrollment is only enabled after provider verification.
    nav(page, 'Settings')
    nav(page, 'Set up authenticator')
    expect(page.get_by_label('Manual setup key', exact=True)).to_have_value('SYNTHETICSETUPKEY')
    page.wait_for_function("() => { const image = document.querySelector('img[alt=\"Authenticator setup QR code\"]'); return image && image.complete && image.naturalWidth > 0 }")
    page.get_by_label('Verification code', exact=True).fill('000000')
    nav(page, 'Verify authenticator')
    expect(page.get_by_role('alert')).to_contain_text('Invalid verification code')
    page.get_by_label('Verification code', exact=True).fill('123456')
    nav(page, 'Verify authenticator')
    expect(page.get_by_role('status').filter(has_text='Authenticator verified')).to_be_visible()
    page.set_viewport_size({'width':390, 'height':800})
    nav(page, 'Reports')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert not errors, errors
    assert not backend.unhandled, backend.unhandled
    page.close()
    # New sign-in with a verified factor cannot open the dashboard until MFA succeeds.
    backend.aal = 'aal1'
    page = open_page(browser, backend)
    sign_in(page)
    expect(page.get_by_role('heading', name='Verify your admin sign-in', exact=True)).to_be_visible()
    expect(page.get_by_role('heading', name='Overview Dashboard', exact=True)).to_have_count(0)
    page.get_by_label('Authenticator code', exact=True).fill('000000')
    nav(page, 'Verify and sign in')
    expect(page.get_by_role('alert')).to_contain_text('Invalid verification code')
    page.get_by_label('Authenticator code', exact=True).fill('123456')
    nav(page, 'Verify and sign in')
    expect(page.get_by_role('heading', name='Overview Dashboard', exact=True)).to_be_visible()
    page.close()
    # Recovery session presents a real password update form and returns to sign-in.
    backend.user['factors'] = []
    page = browser.new_page()
    page.set_default_timeout(30000)
    page.route('https://*.supabase.co/**', backend.route)
    from urllib.parse import urlencode
    recovery = backend.session()
    fragment = urlencode({key: recovery[key] for key in ['access_token', 'refresh_token', 'expires_in', 'token_type']} | {'type': 'recovery'})
    page.goto(BASE_URL+'/#'+fragment, wait_until='domcontentloaded', timeout=60000)
    expect(page.get_by_role('heading', name='Set a new password', exact=True)).to_be_visible()
    page.get_by_label('New password', exact=True).fill('synthetic-new-password')
    page.get_by_label('Confirm password', exact=True).fill('synthetic-new-password')
    nav(page, 'Save password and return to sign-in')
    expect(page.get_by_role('button', name='Sign In to Admin Dashboard', exact=True)).to_be_visible()
    assert backend.passwords == ['synthetic-new-password']
    # A catalog refresh must update the variant actually submitted, not just the select's display.
    page.on('pageerror', lambda error: errors.append(str(error)))
    sign_in(page)
    nav(page, 'Sales')
    # Registry filters combine with each other and the global search.
    prior_order = dict(backend.orders[0], id='ORD-PRIOR', created_at='2025-12-31T23:30:00-01:00', status='Shipped')
    backend.orders.append(prior_order)
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    registry = page.get_by_role('region', name='Scrollable order registry')
    expect(registry).to_contain_text('ORD-PRIOR')
    page.get_by_label('Order year', exact=True).select_option('2026')
    page.get_by_label('Order month', exact=True).select_option('01')
    expect(registry).to_contain_text('ORD-PRIOR')  # UTC January, not local December.
    expect(registry).not_to_contain_text('ORD-A')
    page.get_by_label('Order status', exact=True).select_option('Pending')
    expect(registry).to_contain_text('No matching orders found.')
    page.get_by_label('Order month', exact=True).select_option('03')
    expect(registry).to_contain_text('ORD-B')
    search = page.get_by_placeholder('Search catalog, orders, SKUs...')
    search.fill('ORD-A')
    expect(registry).to_contain_text('No matching orders found.')
    search.fill('ORD-B')
    expect(registry).to_contain_text('ORD-B')
    nav(page, 'Clear filters')
    expect(page.get_by_label('Order year', exact=True)).to_have_value('')
    expect(page.get_by_label('Order month', exact=True)).to_have_value('')
    expect(page.get_by_label('Order status', exact=True)).to_have_value('')
    expect(registry).not_to_contain_text('ORD-A')  # Clearing filters preserves search.
    search.fill('')
    page.get_by_label('Order status', exact=True).select_option('Voided')
    expect(registry).to_contain_text('ORD-VOID')
    expect(registry).not_to_contain_text('ORD-B')
    nav(page, 'Clear filters')
    prior_order['created_at'] = '2025-12-31T23:30:00Z'
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(page.get_by_label('Order year', exact=True).locator('option[value="2025"]')).to_have_count(1)
    page.get_by_label('Order year', exact=True).select_option('2025')
    expect(registry).to_contain_text('ORD-PRIOR')
    expect(registry).not_to_contain_text('ORD-B')
    nav(page, 'Clear filters')
    backend.orders.remove(prior_order)
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(page.get_by_role('combobox', name='SIZE', exact=True)).to_have_value('XS')
    backend.products[0]['sizes'] = ['L']
    backend.products[0]['colors'] = ['Blue']
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(page.get_by_role('combobox', name='SIZE', exact=True)).to_have_value('L')
    expect(page.get_by_role('combobox', name='COLOR', exact=True)).to_have_value('Blue')
    nav(page, 'Add Item to Basket')
    nav(page, 'Finalize Transaction & Place Order')
    deadline = time.monotonic()+10
    while not backend.pending_orders and time.monotonic() < deadline:
        page.wait_for_timeout(50)
    assert len(backend.pending_orders) == 1
    route, submitted = backend.pending_orders.pop()
    assert submitted['items'][0]['size'] == 'L', submitted['items']
    assert submitted['items'][0]['color'] == 'Blue', submitted['items']
    expect(page.get_by_role('button', name='Placing order…', exact=True)).to_be_disabled()
    expect(page.get_by_role('button', name='Add Item to Basket', exact=True)).to_be_disabled()
    expect(page.get_by_role('button', name='Clear', exact=True)).to_be_disabled()
    backend.orders.insert(0, submitted)
    route.fulfill(status=200, json=submitted)
    expect(page.get_by_role('heading', name='Order details · '+submitted['id'], exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    nav(page, 'Add Item to Basket')
    backend.products[0]['sizes'] = ['S']
    backend.products[0]['colors'] = ['Red']
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(page.get_by_role('combobox', name='SIZE', exact=True)).to_have_value('S')
    nav(page, 'Finalize Transaction & Place Order')
    expect(page.get_by_role('alert')).to_have_text('The catalog changed. Clear the basket and select the available products and variants again.')
    assert not backend.pending_orders
    nav(page, 'Clear')
    # Resetting local preferences must preserve the loaded shared catalog.
    nav(page, 'Settings')
    brand = page.get_by_role('textbox', name='COMPANY NAME', exact=True)
    original_brand = brand.input_value()
    brand.fill('Temporary local brand')
    nav(page, 'Save Brand Profile')
    nav(page, 'Reset Local Preferences')
    expect(brand).to_have_value(original_brand)
    nav(page, 'Products')
    expect(page.get_by_text('Test shirt', exact=True).first).to_be_visible()
    expect(page.get_by_text('Chelsea Wool Trench', exact=True)).to_have_count(0)
    # Directory images accept remote uploads as well as bundled asset names.
    nav(page, 'Customers')
    row = page.get_by_role('row').filter(has_text='Photo Customer')
    expect(row.locator('img')).to_have_attribute('src', 'https://images.example.invalid/customer.png')
    row.click()
    expect(page.locator('img[src="https://images.example.invalid/customer.png"]')).to_have_count(2)
    nav(page, 'Staff')
    row = page.get_by_role('row').filter(has_text='Photo Staff')
    expect(row.locator('img')).to_have_attribute('src', 'https://images.example.invalid/staff.png')
    row.click()
    expect(page.locator('img[src="https://images.example.invalid/staff.png"]')).to_have_count(2)
    nav(page, 'Suppliers')
    stock_before = backend.inventory[0]['qty']
    purchases_before = len(backend.purchases)
    backend.uncertain_purchase = True
    nav(page, 'Add purchase records')
    expect(page.get_by_role('status').filter(has_text='0 records confirmed.')).to_contain_text('Uncertain purchase response')
    first_id = backend.create_ids[-1]
    nav(page, 'Add purchase records')
    expect(page.get_by_role('status').filter(has_text='1 purchase records saved in Supabase. Stock unchanged.')).to_be_visible()
    assert backend.create_ids[-1] == first_id
    assert len(backend.purchases) == purchases_before + 1
    assert backend.inventory[0]['qty'] == stock_before
    assert not next(supplier for supplier in backend.suppliers if supplier['id'] == '00000000-0000-4000-8000-000000002027')['active']
    generated_row = page.locator('tr').filter(has_text='PO '+first_id)
    expect(generated_row).to_contain_text('Purchase record · Cost basis')
    expect(generated_row.get_by_role('button', name='Receive stock')).to_have_count(0)
    nav(page, 'Add purchase records')
    expect(page.get_by_role('status').filter(has_text='Purchase records already exist')).to_be_visible()
    assert len(backend.purchases) == purchases_before + 1
    assert backend.inventory[0]['qty'] == stock_before
    assert not backend.unhandled, backend.unhandled
    assert not errors, errors
    print('PASS refreshed POS variants, pending checkout controls, safe local reset, and uploaded directory photos', flush=True)
    browser.close()
    print('PASS reports, filtered CSV/PDF, UTC date ranges, samples, categories across reload, supplier save errors, purchase retries, receipt errors, shared stock adjustments, mobile layout, password recovery, MFA enrollment and MFA sign-in.')
