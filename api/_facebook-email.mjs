// Facebook's seller order links changed in late 2026. Keep both formats.
const clean = (value = '') => String(value ?? '').replace(/\r/g, '').trim();
function sizeFromTitle(title = '') {
  const match = clean(title).match(/\b(\d{1,2}(?:\.\d+)?)\s*[x×]\s*(\d{1,2}(?:\.\d+)?)\b/i);
  return match ? `${match[1]}x${match[2]}` : 'Other';
}

export function facebookMarketplaceRows(subject = '', text = '') {
  const normalizedSubject = clean(subject).replace(/^(?:(?:fwd?|fw):\s*)+/i, '');
  const subjectMatch = normalizedSubject.match(/^New Marketplace order for\s+(.+?)\s*$/i);
  const shippingLabel = /^Shipping label for your Marketplace order$/i.test(normalizedSubject);
  if (!subjectMatch && !shippingLabel) return [];

  // Facebook sometimes sends the shipping label as the only seller-side sale
  // email. Accept that format only when it contains the same durable order
  // link, price, fulfillment state, and recent-sale footer as a confirmation.
  const sellerOrderId = clean(String(text).match(/https?:\/\/seller\.facebook\.com\/open\/order\/(\d+)(?=[/?#\s]|$)/i)?.[1] || '');
  const orderId = sellerOrderId || clean(
    String(text).match(/facebook\.com\/marketplace\/you\/shipping_orders\/(\d+)/i)?.[1]
      || String(text).match(/\/marketplace\/you\/shipping_orders\/(\d+)/i)?.[1]
      || ''
  );
  const sellerSale = /Congrats on your Marketplace order!/i.test(text) || /recent sale on Facebook/i.test(text);
  // New labels do not include the former "recent sale" footer. The seller
  // order link, explicit label referral, and fulfillment text verify the format.
  const sellerLabelLink = Boolean(sellerOrderId)
    && /seller\.facebook\.com\/open\/order\/\d+\/\?[^\s]*referral_surface=c2c_seller_shipping_label_created_email/i.test(text);
  const verifiedShippingLabel = shippingLabel
    && Boolean(orderId)
    && /prepaid shipping label for .+?'s order is attached/i.test(text)
    && /To be shipped/i.test(text)
    && (sellerSale || sellerLabelLink);
  if (shippingLabel ? !verifiedShippingLabel : !sellerSale) {
    return [];
  }

  const title = clean(
    subjectMatch?.[1]
      || String(text).match(/={3,}\s*\n+\s*([^\n$]+?)\s*\$[\d,]+(?:\.\d{2})?\s*To be shipped/i)?.[1]
      || String(text).match(/\n\s*([^\n$]+?)\s*\$[\d,]+(?:\.\d{2})?\s*To be shipped/i)?.[1]
      || ''
  ).replace(/[.!]+$/, '');
  if (!title) return [];

  const titleIndex = String(text).toLowerCase().indexOf(title.toLowerCase());
  const nearbyText = titleIndex >= 0
    ? String(text).slice(titleIndex + title.length, titleIndex + title.length + 240)
    : String(text);
  const priceText =
    nearbyText.match(/(?:US\s*)?\$\s*([\d,]+(?:\.\d{2})?)/i)?.[1]
    || String(text).match(/(?:US\s*)?\$\s*([\d,]+(?:\.\d{2})?)/i)?.[1]
    || '';
  const saleTotal = Number(String(priceText).replace(/,/g, '')) || 0;
  if (saleTotal <= 0) return [];

  const sourceUrl = orderId
    ? (sellerOrderId ? `https://seller.facebook.com/open/order/${orderId}/` : `https://www.facebook.com/marketplace/you/shipping_orders/${orderId}/`)
    : '';
  const buyer = shippingLabel
    ? clean(String(text).match(/prepaid shipping label for\s+(.+?)'s order is attached/i)?.[1] || '')
    : '';

  return [{
    platform: 'Facebook Marketplace',
    product_name: title,
    quantity: 1,
    size: sizeFromTitle(title),
    sale_total: saleTotal,
    unit_price: saleTotal,
    buyer,
    order_id: orderId || null,
    source_url: sourceUrl,
    facebook_receipt_kind: shippingLabel ? 'label' : 'confirmation',
  }];
}

