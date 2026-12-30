import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTotal, isNonExpenseNotice, amazonOrderId, amazonForwardedTimestamp } from '../api/_expense-receipt-parser.mjs';

test('Amazon modern receipt uses trailing USD and line breaks; the final charge wins over item price', () => {
  const email = 'Ordered: picture frames\r\n* 18 pack black picture frames\r\nQuantity: 1\r\n30.86 USD\r\n\r\nGrand Total:\r\n29.71 USD';
  assert.equal(extractTotal(email), 29.71);
  assert.equal(extractTotal('Grand Total:\n18.29 USD'), 18.29);
  assert.equal(extractTotal('Grand Total:\n48.14 USD'), 48.14);
  assert.equal(extractTotal('Grand Total:\n66.55 USD'), 66.55);
  assert.equal(extractTotal('Order total: 1,234.56 USD'), 1234.56);
  assert.equal(extractTotal('Grand Total:\u034f\u00a029.71 USD'), 29.71);
  assert.equal(extractTotal('Grand Total: USD 29.71'), 29.71);
  assert.equal(extractTotal('Grand Total: $29.71'), 29.71);
  assert.equal(extractTotal('An item costs 30.86 USD'), 0);
});

test('Amazon status notices and cancellations are not new expenses', () => {
  for (const subject of ['Shipped: "Picture Frames"', 'Delivered 1 item: Picture Frames', 'Item cancelled successfully: picture frames', 'Order canceled: Picture Frames']) {
    assert.equal(isNonExpenseNotice(subject), true, subject);
  }
  for (const subject of ['Ordered: "Picture Frames"', 'Ordered 2 items: Picture Frames', 'Your shipping label is ready', 'Invoice for delivery services']) {
    assert.equal(isNonExpenseNotice(subject), false, subject);
  }
});

test('stable Amazon order identity deduplicates forwarded confirmations without merging unrelated receipts', () => {
  const sender = 'auto-confirm@amazon.com';
  const order = '111-1111111-1111111';
  assert.equal(amazonOrderId(sender, `Order # ${order}\nhttps://example.com/?orderID=${order}`), order);
  assert.equal(amazonOrderId(sender, `${order} and 111-2222222-2222222`), '');
  assert.equal(amazonOrderId('receipt@example.com', order), '');
  assert.equal(amazonOrderId(sender, 'No order number'), '');
});

test('forwarded Amazon receipts retain the original purchase date', () => {
  const receivedAt = '2027-01-03T13:00:00.000Z';
  assert.equal(amazonForwardedTimestamp('2026-12-28T19:16:03+00:00', receivedAt), '2026-12-28T19:16:03.000Z');
  assert.equal(amazonForwardedTimestamp('', receivedAt), receivedAt);
  assert.equal(amazonForwardedTimestamp('2028-01-01', receivedAt), receivedAt);
});
