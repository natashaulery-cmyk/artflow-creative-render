// Both Depop email ingestion paths use the same sale parser. A new shipping
// label is sent once a sale is made; subsequent shipping reminders and
// delivery notices must never become new sales.
const clean = (value = '') => String(value ?? '').replace(/\r/g, '').replace(/[\u034f\u200b\u200c\u200d\u00ad]/g, '').trim();
const amount = (value) => Number(String(value || '').replace(/[$,]/g, '')) || 0;
const sizeFromTitle = (title) => {
  const match = title.match(/\b(\d{1,2}(?:\.\d+)?)\s*[x×]\s*(\d{1,2}(?:\.\d+)?)\b/i);
  return match ? `${match[1]}x${match[2]}` : 'Other';
};

export function parseDepopSaleEmail(subject = '', body = '') {
  const normalizedSubject = clean(subject).replace(/^(?:(?:fwd?|fw):\s*)+/i, '').replace(/[’‘]/g, "'");
  const oldSubject = normalizedSubject.match(/Sale confirmation for\s+@([\w.-]+)/i);
  const newSubject = normalizedSubject.match(/^You've made a sale on Depop!.*?shipping label for\s+@([\w.-]+)/i);
  if (!oldSubject && !newSubject) return [];
  const text = clean(body).replace(/[’‘]/g, "'");
  if (!/you've made a sale!/i.test(text)) return [];
  const buyer = (oldSubject || newSubject)[1].replace(/\.+$/, '');

  // The new receipt says Sale details, duplicates the title as image alt
  // text, and repeats the price under Payment details. Restrict extraction
  // to the first item section so fees, shipping, payout and addresses cannot
  // be mistaken for products or counted as additional orders.
  const block = text.match(/(?:Order|Sale) details\s*\n([\s\S]*?)\n\s*(?:Ship to\b|Payment details\b)/i)?.[1] || '';
  if (!block) return [];
  const lines = block.split('\n').map(clean).filter(Boolean);
  const items = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!/^\$[\d,.]+$/.test(lines[i + 1]) || /^\$/.test(lines[i])) continue;
    const title = lines[i].replace(/^image\s+/i, '').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').trim();
    const price = amount(lines[i + 1]);
    if (!title || !price || /^(?:subtotal|item price|shipping|total|payment processing fee|boosting fee)$/i.test(title)) continue;
    items.push({ title, price });
    i += 1;
  }
  if (!items.length) return [];

  // Each bundle email is one order, not an order for each title.
  if (items.length > 1) {
    const subtotal = amount(text.match(/\bSubtotal\s*\n?\s*\$([\d,.]+)/i)?.[1]);
    const saleTotal = subtotal || Number(items.reduce((sum, item) => sum + item.price, 0).toFixed(2));
    const quantity = items.length;
    return [{
      platform: 'Depop',
      product_name: `Bundle of ${quantity} items`,
      quantity,
      size: 'Other',
      sale_total: saleTotal,
      unit_price: Number((saleTotal / quantity).toFixed(2)),
      buyer,
      order_id: null,
      depop_bundle: true,
      bundle_item_count: quantity,
      bundle_item_titles: items.map((item) => item.title),
    }];
  }

  const item = items[0];
  return [{
    platform: 'Depop',
    product_name: item.title,
    quantity: 1,
    size: sizeFromTitle(item.title),
    sale_total: item.price,
    unit_price: item.price,
    buyer,
    order_id: null,
  }];
}
