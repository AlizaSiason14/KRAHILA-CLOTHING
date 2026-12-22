import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { PGlite } from "@electric-sql/pglite"

const migration = await readFile(
  new URL("../../supabase/admin-operations.sql", import.meta.url),
  "utf8",
)
const legacy = await readFile(
  new URL(
    "../../supabase/migrations/20260201000000_supplier_purchasing.sql",
    import.meta.url,
  ),
  "utf8",
)
const supplierId = "00000000-0000-4000-8000-000000000001"
const purchaseId = "00000000-0000-4000-8000-000000000002"
const claims = (role) =>
  JSON.stringify({
    sub: "00000000-0000-4000-8000-000000000099",
    app_metadata: { role },
  })

for (const withLegacy of [false, true])
  test(`purchasing SQL works ${
    withLegacy ? "after legacy migration" : "on existing catalog"
  } and is safe to rerun`, async () => {
    const db = new PGlite()
    try {
      await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      create table public.products(id text primary key, category text);
      insert into public.products values ('p1','Custom collection');
    `)
      if (withLegacy) await db.exec(legacy)
      else
        await db.exec(
          `create table public.inventory(sku text primary key,product_id text,qty integer not null default 0 check(qty>=0));`,
        )
      await db.exec(migration)
      await db.exec(migration)
      if (withLegacy) await db.exec(`
        insert into auth.users values ('00000000-0000-4000-8000-000000000099');
        insert into public.app_admins values ('00000000-0000-4000-8000-000000000099');
      `)
      if (withLegacy)
        await db.exec(
          `insert into public.inventory(sku,product_id,product_name,size,color,warehouse,qty) values('SKU1','p1','Test','XS','Green','Main',5)`,
        )
      else await db.exec(`insert into public.inventory values('SKU1','p1',5)`)

      async function login(role) {
        await db.exec("reset role; set role authenticated")
        await db.query(`select set_config('request.jwt.claims', $1, false)`, [
          claims(role),
        ])
      }
      await login("customer")
      await assert.rejects(
        db.query(`select public.save_catalog_category('Unauthorized')`),
        /Administrator access required/,
      )
      await assert.rejects(
        db.query(
          `insert into public.suppliers(id,name) values($1,'Unauthorized')`,
          [supplierId],
        ),
        /row-level security/,
      )
      await assert.rejects(
        db.query(
          `select public.add_inventory_stock('SKU1',10,'00000000-0000-4000-8000-000000000020')`,
        ),
        /Administrator access required/,
      )
      await login("admin")
      await db.query(
        `insert into public.suppliers(id,name) values($1,'Test supplier')`,
        [supplierId],
      )
      assert.equal(
        (
          await db.query(
            `select public.save_catalog_category('  Jackets  ') as name`,
          )
        ).rows[0].name,
        "Jackets",
      )
      assert.equal(
        (
          await db.query(
            `select public.save_catalog_category('jackets') as name`,
          )
        ).rows[0].name,
        "Jackets",
      )
      const params = [purchaseId, supplierId]
      await db.query(
        `select public.create_purchase_order($1,$2,'SKU1',7,12.50)`,
        params,
      )
      await db.query(
        `select public.create_purchase_order($1,$2,'SKU1',7,12.50)`,
        params,
      )
      await assert.rejects(
        db.query(
          `select public.create_purchase_order($1,$2,'SKU1',8,12.50)`,
          params,
        ),
        /different terms/,
      )
      await assert.rejects(
        db.query(
          `update public.purchase_orders set received_at=now() where id=$1`,
          [purchaseId],
        ),
        /permission denied/,
      )
      await db.query(`select public.receive_purchase($1)`, [purchaseId])
      await db.query(`select public.receive_purchase($1)`, [purchaseId])
      await db.exec("reset role")
      assert.equal(
        (await db.query(`select qty from public.inventory where sku='SKU1'`))
          .rows[0].qty,
        12,
      )
      assert.ok(
        (
          await db.query(
            `select received_at from public.purchase_orders where id=$1`,
            [purchaseId],
          )
        ).rows[0].received_at,
      )
      assert.equal(
        (await db.query(`select count(*) from public.purchase_orders`)).rows[0]
          .count,
        1,
      )
      await login("customer")
      await assert.rejects(db.exec("truncate public.inventory_adjustments"), /permission denied/)
      assert.equal((await db.query("select * from public.inventory_adjustments")).rows.length, 0)
      assert.equal(
        (await db.query(`select * from public.suppliers`)).rows.length,
        0,
      )
      assert.equal(
        (await db.query(`select * from public.purchase_orders`)).rows.length,
        0,
      )
      await assert.rejects(
        db.query(`select public.receive_purchase($1)`, [purchaseId]),
        /Administrator access required/,
      )

      await login("admin")
      await db.query(
        "select public.add_inventory_stock('SKU1',10,'00000000-0000-4000-8000-000000000020')",
      )
      await db.query(
        "select public.add_inventory_stock('SKU1',10,'00000000-0000-4000-8000-000000000020')",
      )
      await assert.rejects(
        db.query(
          "select public.add_inventory_stock('SKU1',11,'00000000-0000-4000-8000-000000000020')",
        ),
        /different terms/,
      )
      assert.equal(
        (await db.query("select count(*) from public.inventory_adjustments"))
          .rows[0].count,
        1,
      )
      await db.exec("reset role")
      assert.equal(
        (await db.query("select qty from public.inventory where sku='SKU1'"))
          .rows[0].qty,
        22,
      )
      // A failed receipt must roll back both the stock change and timestamp.
      await db.exec("reset role")
      await db.exec(
        `update public.inventory set qty=2147483647 where sku='SKU1'`,
      )
      await login("admin")
      const second = "00000000-0000-4000-8000-000000000003"
      await db.query(`select public.create_purchase_order($1,$2,'SKU1',1,1)`, [
        second,
        supplierId,
      ])
      await assert.rejects(
        db.query(`select public.receive_purchase($1)`, [second]),
        /out of range/,
      )
      assert.equal(
        (
          await db.query(
            `select received_at from public.purchase_orders where id=$1`,
            [second],
          )
        ).rows[0].received_at,
        null,
      )
      await db.query(`update public.suppliers set active=false where id=$1`, [
        supplierId,
      ])
      await assert.rejects(
        db.query(
          `select public.create_purchase_order('00000000-0000-4000-8000-000000000004',$1,'SKU1',1,1)`,
          [supplierId],
        ),
        /active supplier/,
      )
    } finally {
      await db.close()
    }
  })
