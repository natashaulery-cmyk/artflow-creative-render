import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSaleEmail as gmailParser, gmailQueriesForPeriod } from '../api/_gmail-sales-core.mjs';
import { parseSaleEmail as inboundParser } from '../api/inbound-orders.mjs';

const sender = 'Depop <sold@alerts.depop.com>';
const subject = 'You’ve made a sale on Depop! Here’s your USPS shipping label for @artbuyer';
const intro = 'You’ve made a sale!\nNow it’s time to ship – here’s your prepaid shipping label.\nSale details\n';

test('new Depop shipping-label sale receipt imports gross item price, not payout or fees', () => {
  const text = intro + '8x8 Framed Forest Art...\n8x8 Framed Forest Art...\n\n$10.18\n\nShip to\nBuyer\nPayment details\nItem price\n$10.18\nPayment processing fee −$0.88\nBoosting fee −$1.22\nWhat you’ll receive $8.08';
  for (const parser of [gmailParser, inboundParser]) {
    const [row, ...other] = parser(sender, subject, text);
    assert.equal(other.length, 0);
    assert.equal(row.platform, 'Depop');
    assert.equal(row.product_name, '8x8 Framed Forest Art...');
    assert.equal(row.size, '8x8');
    assert.equal(row.sale_total, 10.18);
    assert.equal(row.buyer, 'artbuyer');
  }
});

test('new Depop multi-item receipt counts one bundle, not duplicate titles or payment lines', () => {
  const text = intro + [
    '8x8 Forest Art...', '8x8 Forest Art...', '$9.16',
    '8x10 Desert Art...', '8x10 Desert Art...', '$11.70',
    '8x8 Iris Art...', '8x8 Iris Art...', '$9.16',
    'Ship to', 'Buyer', 'Payment details', 'Item price', '$9.16',
    'Item price', '$11.70', 'Item price', '$9.16', 'Subtotal', '$30.02',
    'Payment processing fee −$1.72', 'What you’ll receive $27.20',
  ].join('\n');
  for (const parser of [gmailParser, inboundParser]) {
    const rows = parser(sender, subject, text);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].product_name, 'Bundle of 3 items');
    assert.equal(rows[0].quantity, 3);
    assert.equal(rows[0].sale_total, 30.02);
    assert.equal(rows[0].bundle_item_titles.length, 3);
  }
});

test('shipping reminders and delivery notices do not become sales', () => {
  const text = intro + '5x7 Art\n$8.00\nShip to\nPayment details';
  for (const parser of [gmailParser, inboundParser]) {
    assert.deepEqual(parser('Depop <you@alerts.depop.com>', 'Don’t forget to ship ⏰', text), []);
    assert.deepEqual(parser('Depop <you@alerts.depop.com>', 'Your sale to @buyer was delivered', text), []);
  }
});

test('Gmail searches old and new Depop subjects and can backfill December 2026 in 2027', () => {
  const query = gmailQueriesForPeriod({ year: 2026, month: 12 }, new Date(2027, 0, 3, 12))
    .find((q) => q.includes('depop.com'));
  assert.match(query, /subject:"Sale confirmation for"/);
  assert.match(query, /subject:"made a sale on Depop"/);
  assert.match(query, /after:2026\/11\/30/);
  assert.match(query, /before:2027\/01\/02/);
  const januaryQuery = gmailQueriesForPeriod({}, new Date(2027, 0, 3, 12)).find((q) => q.includes('depop.com'));
  assert.match(januaryQuery, /after:2026\/11\/30/);
});
