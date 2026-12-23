import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { PGlite } from "@electric-sql/pglite"
test("reconstructed purchase history aggregates sales, preserves stock and is safe to rerun", async () => {
  const db = new PGlite()
  try {
    await db.exec(`create table suppliers(id uuid primary key,name text,email text,active boolean);
 create table inventory(sku text primary key,product_id text,size text,color text,qty int);
 create table orders(id text,status text,created_at timestamptz,items jsonb);
 create table purchase_orders(id uuid primary key,supplier_id uuid references suppliers(id),sku text references inventory(sku),quantity int,unit_cost numeric,created_at timestamptz,received_at timestamptz);
 insert into inventory values ('SKU','p1','M','Green',12);`)
    const item = JSON.stringify([
      { productId: "p1", size: "M", color: "Green", qty: 2, unitPrice: 100 },
    ])
    for (const [id, status, date] of [
      ["SAMPLE-1", "Delivered", "2026-02-15"],
      ["SAMPLE-2", "Delivered", "2026-02-20"],
      ["ORD-REAL", "Delivered", "2026-02-20"],
      ["SAMPLE-VOID", "Voided", "2026-02-20"],
      ["SAMPLE-OLD", "Delivered", "2026-01-20"],
    ])
      await db.query("insert into orders values ($1,$2,$3,$4)", [
        id,
        status,
        date,
        item,
      ])
    const sql = await readFile(
      new URL(
        "../../supabase/reconstructed-purchase-history.sql",
        import.meta.url,
      ),
      "utf8",
    )
    await db.exec(sql)
    await db.exec(sql)
    const rows = (await db.query("select * from purchase_orders")).rows
    assert.equal(rows.length, 1)
    assert.equal(rows[0].quantity, 2)
    assert.equal(Number(rows[0].unit_cost), 60)
    assert.equal((await db.query("select qty from inventory")).rows[0].qty, 12)
    assert.ok(rows[0].received_at)
  } finally {
    await db.close()
  }
})
