import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { insertRows } from '../api/_gmail-sales-core.mjs';

test('Facebook confirmations and labels merge by order ID while preserving sale date and distinct orders', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE SCHEMA artflow;
      CREATE TABLE artflow.orders (
        base44_id text, business_id text, sale_date text, platform text,
        archived boolean, order_id text, source_email_id text, created_by_id text,
        created_date timestamptz, updated_date timestamptz, data jsonb,
        product_name text, quantity int, size text, unit_price numeric,
        sale_total numeric, buyer text, base_item_cost numeric, paper_ink_cost numeric,
        packaging_cost numeric, total_cost numeric, estimated_profit numeric, sync_source text
      )`);
    const client = { query: (sql, values) => db.query(sql, values) };
    const product = { platform: 'Facebook Marketplace', product_name: '8x8 Blue Print', quantity: 1, size: '8x8',
      unit_price: 13, sale_total: 13, buyer: '', facebook_receipt_kind: 'confirmation' };
    const order = { ...product, order_id:'11111', source_url:'https://seller.facebook.com/open/order/11111/' };
    // Pre-update records could retain the seller URL, but not recognize its ID.
    await db.query(`INSERT INTO artflow.orders (base44_id,business_id,platform,sale_date,source_email_id,product_name,sale_total,data,sync_source)
      VALUES ('legacy','business','Facebook Marketplace','2026-12-30','old','8x8 Blue Print',13,
      '{"source_url":"https://seller.facebook.com/open/order/11111/?referral_surface=c2c_seller_order_placed_email"}','gmail_direct_sales')`);
    await insertRows(client, 'business', 'confirmation', '2026-12-30T15:00:00Z', [order]);
    await insertRows(client, 'business', 'label', '2027-01-02T15:00:00Z', [{...order, buyer:'Buyer', facebook_receipt_kind:'label'}]);
    await insertRows(client, 'business', 'confirmation', '2026-12-30T15:00:00Z', [order]);
    // A second distinct order of the exact same product, date and price is a sale.
    await insertRows(client, 'business', 'second', '2026-12-30T16:00:00Z', [{...product, order_id:'22222', source_url:'https://seller.facebook.com/open/order/22222/'}]);
    // A shipping-label-only email can be recovered and later upgraded by the confirmation.
    const third = {...order, order_id:'33333', source_url:'https://seller.facebook.com/open/order/33333/'};
    await insertRows(client, 'business', 'label3', '2027-01-01T15:00:00Z', [{...third, facebook_receipt_kind:'label'}]);
    await insertRows(client, 'business', 'confirmation3', '2026-12-31T16:00:00Z', [third]);
    const { rows } = await db.query('SELECT * FROM artflow.orders ORDER BY order_id');
    assert.equal(rows.length,3);
    assert.equal(rows[0].base44_id,'legacy');
    assert.equal(rows[0].sale_date,'2026-12-30');
    assert.equal(rows[0].source_email_id,'confirmation');
    assert.equal(rows[0].buyer,'Buyer');
    assert.equal(rows[0].data.facebook_confirmation_email_id,'confirmation');
    assert.equal(rows[0].data.facebook_label_email_id,'label');
    assert.equal(rows[2].sale_date,'2026-12-31');
    assert.equal(rows[2].data.facebook_label_email_id,'label3');
    assert.equal(rows[2].data.facebook_confirmation_email_id,'confirmation3');
  } finally { await db.close(); }
});
