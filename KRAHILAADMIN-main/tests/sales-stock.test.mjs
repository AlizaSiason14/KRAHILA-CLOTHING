import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const statusCompatibility = await readFile(new URL('../../supabase/admin-order-status.sql',import.meta.url),'utf8')
const migration = await readFile(new URL('../../supabase/sales-stock.sql',import.meta.url),'utf8')
const fixture = await readFile(new URL('./fixtures/sales-base.sql',import.meta.url),'utf8')
const uid='00000000-0000-4000-8000-000000000001'
const request='00000000-0000-4000-8000-000000000010'
const line={productId:'p1',size:'S',color:'Green',qty:2}
const details={customerName:'Test Customer',phone:'Test phone',shippingAddress:'Test address',paymentMethod:'Demo · GCash',channel:'Online'}
async function login(db,id=uid,role='customer') {
 await db.exec('reset role; set role authenticated')
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,email:id===uid?'one@example.invalid':'two@example.invalid',app_metadata:{role}})])
}
async function sale(db,id=request,items=[line],contact=details) {
 return (await db.query('select (public.create_sales_order($1,$2,$3)).*',[id,JSON.stringify(items),JSON.stringify(contact)])).rows[0]
}
test('atomic sales preserve variants, owner isolation, exact stock, retries and one-time void restoration',async()=>{
 const db=new PGlite()
 try {
  await db.exec(fixture); await db.exec(statusCompatibility); await db.exec(migration); await db.exec(migration)
  await login(db)
  const order=await sale(db)
  assert.equal(order.items[0].sku,'S-G');assert.equal(order.items[0].size,'S');assert.equal(order.items[0].color,'Green');assert.equal(order.items[0].unitPrice,100)
  assert.equal(order.customer_id,uid);assert.equal(Number(order.total),380)
  assert.equal((await db.query("select qty from inventory where sku='S-G'")).rows[0].qty,8)
  assert.equal((await sale(db)).id,order.id)
  assert.equal((await db.query("select qty from inventory where sku='S-G'")).rows[0].qty,8)
  await assert.rejects(sale(db,request,[{...line,qty:1}]),/different details/)
  const visible=await db.query('select id from orders');assert.deepEqual(visible.rows.map(x=>x.id),[order.id])
  await login(db,'00000000-0000-4000-8000-000000000002')
  assert.equal((await db.query('select count(*) from orders')).rows[0].count,0)
  await assert.rejects(db.query('select public.set_sales_order_status($1,\'Voided\')',[order.id]),/Administrator/)
  await assert.rejects(db.query('update orders set status=\'Voided\''),/permission denied/)
  await assert.rejects(db.query("insert into orders(id) values('forged')"),/row-level security/)
  await assert.rejects(sale(db,'00000000-0000-4000-8000-000000000011',[line],{...details,channel:'POS'}),/channel/)
  await login(db)
  await assert.rejects(sale(db,'00000000-0000-4000-8000-000000000012',[{...line,color:'Invalid'}]),/no longer available/)
  await assert.rejects(sale(db,'00000000-0000-4000-8000-000000000013',[{...line,qty:99},{...line,size:'M',color:'Blue',qty:1}]),/Insufficient stock/)
  assert.equal((await db.query("select qty from inventory where sku='S-G'")).rows[0].qty,8,'failed multi-line order rolls back every deduction')
  assert.equal((await db.query("select qty from inventory where sku='M-B'")).rows[0].qty,1,'earlier successful allocation is rolled back too')
  await login(db,'00000000-0000-4000-8000-000000000099','admin')
  await db.query("insert into orders(id,items) values('SAMPLE-TEST','[]') on conflict(id) do nothing")
  await db.query("select public.set_sales_order_status($1,'Voided')",[order.id]);await db.query("select public.set_sales_order_status($1,'Voided')",[order.id])
  assert.equal((await db.query("select qty from inventory where sku='S-G'")).rows[0].qty,10)
  await assert.rejects(db.query("select public.set_sales_order_status($1,'Delivered')",[order.id]),/cannot be reopened/)
  await db.exec('reset role;set role anon')
  await assert.rejects(db.query('select * from orders'),/permission denied/)
  await assert.rejects(sale(db),/permission denied/)
 } finally {await db.close()}
})

test('different variants and split warehouse allocations retain exact SKUs; legacy status changes do not invent stock',async()=>{
 const db=new PGlite()
 try {
  await db.exec(fixture);await db.exec(migration);await login(db)
  await db.exec('reset role')
  await db.exec("update inventory set qty=1 where sku='S-G';insert into inventory values('S-G-2','p1','Test shirt','S','Green','Hub',3,2,'')")
  await login(db)
  const order=await sale(db,request,[line,{...line,size:'M',color:'Blue',qty:1}])
  assert.deepEqual(order.items.map(item=>[item.sku,item.size,item.color,item.qty]).sort((a,b)=>a[1].localeCompare(b[1])),[['S-G','S','Green',1],['S-G-2','S','Green',1],['M-B','M','Blue',1]].sort((a,b)=>a[1].localeCompare(b[1])))
  assert.equal(order.items.reduce((sum,item)=>sum+item.qty,0),3)
  await login(db,'00000000-0000-4000-8000-000000000099','admin')
  await db.query("select public.set_sales_order_status('legacy','Voided')")
  assert.equal((await db.query("select qty from inventory where sku='S-G-2'")).rows[0].qty,2)
  await db.query("select public.set_sales_order_status($1,'Voided')",[order.id])
  assert.equal((await db.query("select qty from inventory where sku='S-G-2'")).rows[0].qty,3)
 }finally{await db.close()}
})
