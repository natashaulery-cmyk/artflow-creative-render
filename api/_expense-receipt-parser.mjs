function parseMoney(value = '') {
  const amount = Number(String(value).replace(/[$,\s]/g, ''));
  return Number.isFinite(amount) && amount > 0 ? Number(amount.toFixed(2)) : 0;
}

export function extractTotal(text = '') {
  const normalized = String(text || '').replace(/[\u034f\u200b-\u200f\u2060-\u206f\ufeff]/g, '').replace(/[\u00a0\u202f]/g, ' ');
  const patterns = [
    /(?:order\s+total|grand\s+total|payment\s+total|purchase\s+total)\s*[:\-]?\s*(?:US(?:D)?\s*)?\$\s*([\d,]+\.\d{2})/i,
    /(?:amount\s+(?:paid|charged)|total\s+(?:paid|charged)|you\s+(?:paid|were\s+charged))\s*[:\-]?\s*(?:US(?:D)?\s*)?\$\s*([\d,]+\.\d{2})/i,
    /(?:order\s+total|grand\s+total|payment\s+total|purchase\s+total)\s*[:\-]?\s*USD\s*([\d,]+\.\d{2})/i,
    /(?:order\s+total|grand\s+total|payment\s+total|purchase\s+total)\s*[:\-]?\s*([\d,]+\.\d{2})\s*USD\b/i,
    /(?:seller\s+fees?|selling\s+fees?|total\s+fees?|transaction\s+fees?|service\s+fees?|ad\s+fees?|promoted\s+listing\s+fees?)\s*[:\-]?\s*(?:US(?:D)?\s*)?\$\s*([\d,]+\.\d{2})/i,
    /(?:shipping\s+label(?:\s+cost)?|postage|shipping\s+charge|label\s+cost)\s*[:\-]?\s*(?:US(?:D)?\s*)?\$\s*([\d,]+\.\d{2})/i,
    /(?:fee|fees|postage|shipping)\s+(?:charged|paid)\s*[:\-]?\s*(?:US(?:D)?\s*)?\$\s*([\d,]+\.\d{2})/i,
    /(?:^|\n)\s*total\s*[:\-]?\s*(?:US(?:D)?\s*)?\$\s*([\d,]+\.\d{2})\b/im,
    /(?:^|\n)\s*total\s*[:\-]?\s*USD\s*([\d,]+\.\d{2})\b/im,
    /(?:^|\n)\s*total\s*[:\-]?\s*([\d,]+\.\d{2})\s*USD\b/im,
    /(?:^|\n)\s*(?:amount|charged|paid)\s*[:\-]?\s*\$\s*([\d,]+\.\d{2})\b/im,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    const amount = parseMoney(match?.[1] || '');
    if (amount) return amount;
  }
  return 0;
}

export function isNonExpenseNotice(subject = '') {
  const value = String(subject || '').toLowerCase();
  return /\bcredit invoice\b|\brefund(?:ed)?\b|\bpayment (?:failed|declined|unsuccessful)\b/.test(value)
    || /^(?:\s|[^\p{L}\p{N}])*(?:shipped|delivered|arriving|item cancel(?:led|ed)|order cancel(?:led|ed))\b/iu.test(value)
    || /\b(?:out for delivery|order delivered|package delivered|your (?:order|package|item) (?:has been |was |is )?(?:delivered|shipped|dispatched)|delivery update|tracking update)\b/.test(value);
}

// Amazon's purchase confirmation can also appear as a forwarded copy.
export function amazonOrderId(sender = '', text = '') {
  const source = String(sender || '').trim().toLowerCase();
  if (!/@amazon\.com$/.test(source)) return '';
  const ids = new Set(String(text || '').match(/\b\d{3}-\d{7}-\d{7}\b/g) || []);
  return ids.size === 1 ? [...ids][0] : '';
}

// Preserve the original date of a forwarded purchase, not the forwarding day.
export function amazonForwardedTimestamp(date, receivedAt) {
  const parsed = Date.parse(String(date || '').replace(/\s+at\s+/i, ' '));
  const received = Date.parse(receivedAt);
  if (Number.isFinite(parsed) && Number.isFinite(received) &&
      parsed <= received + 24 * 60 * 60 * 1000) {
    return new Date(parsed).toISOString();
  }
  return receivedAt;
}
