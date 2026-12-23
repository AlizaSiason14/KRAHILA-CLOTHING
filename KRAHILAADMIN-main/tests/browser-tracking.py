"""Order tracking UI checks with synthetic API responses; no live reads or writes."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get('CUSTOMER_TEST_URL','http://127.0.0.1:3000')
reference='WEB-00000000-0000-4000-8000-000000000001-00000000-0000-4000-8000-000000000010'
state={'status':'Pending','error':0,'requests':0}
product={'id':'p1','name':'Test shirt','category':'Tops','audience':'Female','price':100,'image':'/assets/linen-ivory.jpg','colors':'Green','sizes':['S'],'variants':[{'sku':'S-G','size':'S','color':'Green','qty':10}],'rating':0,'reviewCount':0,'review':{'quote':'','author':'','location':''}}

def orders(route):
 state['requests']+=1
 if state['error']:
  return route.fulfill(status=state['error'],json={'error':'Sign in to view your orders.' if state['error']==401 else 'Tracking temporarily unavailable.'})
 return route.fulfill(json={'orders':[{'id':reference,'placed':'12/23/2026','status':state['status'],'total':200,'arrival':'','paymentMethod':'Demo','items':[{'productId':'p1','name':'Test shirt','sku':'S-G','quantity':2,'size':'S','color':'Green'}]}]})

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':1000})
 errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
 page.route('**/api/products',lambda route:route.fulfill(json={'products':[product]}))
 page.route('**/api/orders',orders)
 page.route('**/api/session',lambda route:route.fulfill(json={'authenticated':False}))
 page.clock.install()
 page.goto(BASE+'/',wait_until='domcontentloaded')
 page.get_by_role('button',name='Track Order',exact=True).first.click()
 card=page.locator('.tracking-card')
 expect(card.locator('h2')).to_have_text(reference)
 expect(card.locator('li[aria-current=step]')).to_contain_text('Order placed')
 expect(card).to_contain_text('awaiting processing')
 expect(card).to_contain_text('2 × Test shirt · S · Green')
 state['status']='Processing'
 card.get_by_role('button',name='Refresh status',exact=True).click()
 expect(card.locator('li[aria-current=step]')).to_contain_text('Processing')
 state['status']='Shipped'
 page.clock.fast_forward(15000)
 expect(card.locator('li[aria-current=step]')).to_contain_text('Shipped')
 expect(card).to_contain_text('Last checked')
 state['error']=503
 card.get_by_role('button',name='Refresh status',exact=True).click()
 expect(card.get_by_role('alert')).to_contain_text('temporarily unavailable')
 expect(card).to_contain_text('Showing the last loaded status')
 state['error']=0
 page.get_by_role('textbox',name='Order number',exact=True).fill('not-my-order')
 page.get_by_role('button',name='Track order',exact=True).click()
 expect(card).to_contain_text('No matching order in this account')
 page.get_by_role('textbox',name='Order number',exact=True).fill('  '+reference.lower()+'  ')
 page.get_by_role('button',name='Track order',exact=True).click()
 expect(card.locator('h2')).to_have_text(reference)
 state['status']='Voided'
 card.get_by_role('button',name='Refresh status',exact=True).click()
 expect(card).to_contain_text('has been voided')
 expect(card.get_by_role('list',name='Order progress')).to_have_count(0)
 page.set_viewport_size({'width':390,'height':844})
 box=card.bounding_box();assert box['x']+box['width']<=391,box
 Path('/workspace/shared/order-tracking').mkdir(parents=True,exist_ok=True)
 page.screenshot(path='/workspace/shared/order-tracking/tracking-mobile.png',full_page=True)
 state['error']=401
 card.get_by_role('button',name='Refresh status',exact=True).click()
 expect(card.get_by_role('alert')).to_contain_text('Sign in')
 expect(card.locator('h2')).to_have_count(0)
 assert not errors,errors
 print('PASS tracking: pending/progress, manual and 15-second refresh, lookup, transient errors, voided state, expired session, long references and mobile layout')
 browser.close()
