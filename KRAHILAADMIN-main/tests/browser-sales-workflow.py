"""Both apps and their HTTP order API against isolated PostgreSQL, with fixture Auth transport.
Run sales-workflow.py --serve, Vite on 5173 and Next on 3000 with localhost:5440 as Supabase URL.
"""
import base64
import importlib.util
import json
from pathlib import Path
import re
import time
import uuid
from playwright.sync_api import sync_playwright, expect

spec=importlib.util.spec_from_file_location('sales_fixture',Path(__file__).with_name('sales-workflow.py'));fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
fixture.sql("delete from order_stock_movements;delete from orders where id<>'legacy';delete from purchase_orders;delete from inventory_adjustments;update inventory set qty=case when sku='S-G' then 10 else 1 end")
expect.set_options(timeout=30000)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 admin=browser.new_page(viewport={'width':1440,'height':1000})
 admin.goto('http://127.0.0.1:5173/')
 admin.locator('input[type=email]').fill('admin@example.invalid');admin.locator('input[type=password]').fill('synthetic-password')
 admin.get_by_role('button',name='Sign In to Admin Dashboard',exact=True).click()
 admin.get_by_role('button',name='Suppliers',exact=True).click()
 admin.locator('select[name=supplier]').select_option(fixture.SUPPLIER)
 admin.locator('select[name=sku]').select_option('S-G')
 admin.locator('input[name=quantity]').fill('5');admin.locator('input[name=cost]').fill('50')
 admin.get_by_role('button',name='Create purchase order',exact=True).click()
 admin.get_by_role('button',name='Receive stock',exact=True).click()
 expect(admin.get_by_role('button',name='Receive stock',exact=True)).to_have_count(0)
 assert fixture.stock('S-G')==15
 context=browser.new_context(viewport={'width':1440,'height':1000})
 session={'id':fixture.ONE,'email':fixture.email(fixture.ONE),'fullName':'Customer One','accessToken':fixture.token(fixture.ONE),'refreshToken':'fixture-refresh','expiresAt':int(time.time())+3600,'lastActivity':int(time.time()*1000)}
 cookie=base64.urlsafe_b64encode(json.dumps(session).encode()).decode().rstrip('=')
 context.add_cookies([{'name':'app-session','value':cookie,'url':'http://127.0.0.1:3000','httpOnly':True,'sameSite':'Lax'}])
 customer=context.new_page();customer.goto('http://127.0.0.1:3000/')
 customer.get_by_role('button',name='Shop',exact=True).click()
 customer.get_by_role('button',name='Quick add',exact=True).click()
 expect(customer.get_by_role('heading',name='Test shirt',exact=True)).to_be_visible()
 customer.get_by_role('button',name='S',exact=True).click();customer.get_by_role('button',name='Select Green',exact=True).click()
 customer.get_by_role('button',name='+',exact=True).click()
 customer.get_by_role('button',name=re.compile('Add to bag')).click()
 customer.get_by_role('button',name=re.compile('CART \\(')).click()
 expect(customer.get_by_role('heading',name='Shopping bag',exact=True)).to_be_visible()
 expect(customer.get_by_label('Size for Test shirt',exact=True)).to_have_value('S')
 expect(customer.get_by_label('Color for Test shirt',exact=True)).to_have_value('Green')
 customer.reload();customer.get_by_role('button',name=re.compile('CART \\(')).click()
 expect(customer.get_by_label('Size for Test shirt',exact=True)).to_have_value('S')
 # A second variant of the same product occupies a separate line and survives storage.
 customer.get_by_role('button',name='Shop',exact=True).click();customer.get_by_role('button',name='Quick add',exact=True).click()
 customer.get_by_role('button',name='M',exact=True).click();customer.get_by_role('button',name='Select Blue',exact=True).click()
 customer.get_by_role('button',name=re.compile('Add to bag')).click();customer.get_by_role('button',name=re.compile('CART \\(')).click()
 expect(customer.locator('.cart-items article')).to_have_count(2)
 expect(customer.get_by_label('Size for Test shirt',exact=True).nth(1)).to_have_value('M')
 customer.locator('.cart-items article').nth(1).get_by_role('button',name='Remove',exact=True).click()
 customer.get_by_role('button',name='Secure checkout →',exact=True).click()
 expect(customer.locator('.checkout-item')).to_contain_text('S · Green · Qty 2')
 for field,value in {'firstName':'Customer','lastName':'One','phone':'Test phone','street':'Test street','city':'Test city','postalCode':'1234'}.items(): customer.locator('input[name='+field+']').fill(value)
 customer.get_by_label('Cash on delivery',exact=True).check();customer.locator('.check-label input').check()
 submitted=[]
 customer.on('request',lambda request:submitted.append(request.post_data_json) if request.method=='POST' and request.url.endswith('/api/orders') else None)
 customer.get_by_role('button',name='Continue to demo payment',exact=True).click()
 customer.get_by_role('button',name='Confirm demo cash on delivery',exact=True).click()
 customer.get_by_role('button',name='Continue to save order',exact=True).click()
 expect(customer.get_by_role('heading',name='Order confirmed',exact=True)).to_be_visible()
 assert fixture.stock('S-G')==13
 assert submitted[0]['items']==[{'productId':'p1','size':'S','color':'Green','quantity':2}],submitted
 retry=context.request.post('http://127.0.0.1:3000/api/orders',data=submitted[0]);assert retry.ok,retry.text()
 order=retry.json()['order'];assert order['items'][0]['sku']=='S-G' and fixture.stock('S-G')==13
 invalid={**submitted[0],'requestId':str(uuid.uuid4()),'items':[{'productId':'p1','size':'BAD','color':'Green','quantity':1}]}
 assert context.request.post('http://127.0.0.1:3000/api/orders',data=invalid).status==400
 assert fixture.stock('S-G')==13
 other=browser.new_context()
 other_session={**session,'id':fixture.TWO,'email':fixture.email(fixture.TWO),'accessToken':fixture.token(fixture.TWO)}
 other.add_cookies([{'name':'app-session','value':base64.urlsafe_b64encode(json.dumps(other_session).encode()).decode().rstrip('='),'url':'http://127.0.0.1:3000','httpOnly':True,'sameSite':'Lax'}])
 assert other.request.get('http://127.0.0.1:3000/api/orders').json()['orders']==[]
 assert other.request.get('http://127.0.0.1:5440/rest/v1/orders?id=eq.'+order['id'],headers={'Authorization':'Bearer '+fixture.token(fixture.TWO)}).json()==[]
 assert browser.new_context().request.get('http://127.0.0.1:5440/rest/v1/orders').status==403
 customer.goto('http://127.0.0.1:3000/account')
 expect(customer.get_by_text(re.compile('2 × Test shirt · S · Green · S-G'))).to_be_visible()
 # A separately signed-in customer cannot read the order even by requesting its ID directly.
 assert fixture.sql('select count(*) from orders where id='+fixture.literal(order['id']),fixture.TWO)=='0'
 admin.reload();admin.locator('input[type=email]').fill('admin@example.invalid');admin.locator('input[type=password]').fill('synthetic-password');admin.get_by_role('button',name='Sign In to Admin Dashboard',exact=True).click()
 admin.get_by_role('button',name='Sales',exact=True).click()
 expect(admin.locator('tr').filter(has_text=order['id'])).to_be_visible()
 admin.locator('tr').filter(has_text=order['id']).click()
 expect(admin.get_by_role('dialog')).to_contain_text('Green')
 expect(admin.get_by_role('dialog')).to_contain_text('S')
 admin.get_by_role('dialog').get_by_role('button',name='Processing',exact=True).click()
 expect(admin.get_by_role('dialog').get_by_role('status')).to_contain_text('marked as Processing')
 customer.reload()
 expect(customer.locator('article').filter(has_text=order['id'])).to_contain_text('Processing')
 admin.keyboard.press('Escape')
 admin.get_by_role('button',name='Inventory',exact=True).click()
 expect(admin.locator('[role=meter]').first).to_have_attribute('aria-valuenow','14') # 13 Green + 1 Blue
 Path('/workspace/shared/sales-workflow').mkdir(exist_ok=True)
 admin.screenshot(path='/workspace/shared/sales-workflow/admin-inventory.png',full_page=True)
 customer.screenshot(path='/workspace/shared/sales-workflow/customer-variant.png',full_page=True)
 # POS uses the same stock transaction and restores it only once on a void.
 pos_requests=[]
 admin.on('request',lambda request:pos_requests.append(request.post_data_json) if request.method=='POST' and request.url.endswith('/rpc/create_sales_order') else None)
 admin.get_by_role('button',name='Sales',exact=True).click()
 admin.get_by_role('combobox',name='SIZE',exact=True).select_option('S')
 admin.get_by_role('combobox',name='COLOR',exact=True).select_option('Green')
 admin.get_by_role('button',name='Finalize Transaction & Place Order',exact=True).click()
 expect(admin.get_by_role('dialog')).to_be_visible()
 assert fixture.stock('S-G')==12
 fixture.rpc('create_sales_order',pos_requests[0],fixture.DIRECTOR)
 assert fixture.stock('S-G')==12
 admin.get_by_role('dialog').get_by_role('button',name='Void Order',exact=True).click()
 expect(admin.get_by_role('dialog').get_by_role('status')).to_contain_text('marked as Voided')
 admin.get_by_role('dialog').get_by_role('button',name='Void Order',exact=True).click()
 expect(admin.get_by_role('dialog').get_by_role('status')).to_contain_text('marked as Voided')
 assert fixture.stock('S-G')==13
 catalog=context.request.get('http://127.0.0.1:3000/api/products').json()['products'][0]
 assert next(item for item in catalog['variants'] if item['sku']=='S-G')['qty']==13
 print('PASS both app UIs and customer HTTP checkout → PostgreSQL: receive5, persisted variant, sale2, stock13, retry13, customer history, admin order detail and refreshed stock',flush=True)
 browser.close()
