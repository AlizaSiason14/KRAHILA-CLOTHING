import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
const patch = await readFile(new URL('../../supabase/admin-order-status.sql', import.meta.url), 'utf8')
test('deployed admin status flow updates one row; anonymous/customer writes and order-content edits remain blocked', async () => {
  const db = new PGlite()
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
      create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
      create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
      grant usage on schema auth to anon,authenticated;
      create table orders(id text primary key,status text,items jsonb);
      insert into orders values('WEB-test','Pending','[]');alter table orders enable row level security;
      grant select,update on orders to anon,authenticated;
      create policy deployed_read on orders for select using(true);
      set role authenticated;select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000099","app_metadata":{"role":"admin"}}',false);`)
    assert.equal((await db.query("update orders set status='Processing' where id='WEB-test' returning id")).rows.length,0)
    await db.exec('reset role');await db.exec(patch);await db.exec(patch)
    await db.exec('set role authenticated')
    assert.equal((await db.query("update orders set status='Processing' where id='WEB-test' returning id")).rows.length,1)
    await assert.rejects(db.query("update orders set items='[{}]' where id='WEB-test'"),/permission denied/)
    await assert.rejects(db.query("update orders set status='Invalid' where id='WEB-test'"),/row-level security/)
    await db.exec(`select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","app_metadata":{"role":"customer"}}',false)`)
    assert.equal((await db.query("update orders set status='Delivered' returning id")).rows.length,0)
    await db.exec('reset role;set role anon')
    await assert.rejects(db.query("update orders set status='Delivered'"),/permission denied/)
    await db.exec('reset role')
    assert.equal((await db.query("select status from orders where id='WEB-test'")).rows[0].status,'Processing')
  } finally { await db.close() }
})
