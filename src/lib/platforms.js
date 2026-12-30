export const PLATFORMS = ["Vinted", "Depop", "eBay", "Poshmark", "Facebook Marketplace", "Mercari"]; 

export const PLATFORM_TONE = {
  Vinted: "pastel-lavender text-[hsl(var(--primary))]",
  Depop: "pastel-mint text-slate-600",
  eBay: "pastel-blue text-slate-600",
  Poshmark: "bg-pink-100 text-pink-700",
  "Facebook Marketplace": "bg-blue-100 text-blue-700",
  Mercari: "bg-red-100 text-red-700",
  Legacy: "bg-muted text-muted-foreground",
};

export const PLATFORM_BAR = {
  Vinted: "bg-[hsl(var(--primary))]",
  Depop: "bg-slate-400",
  eBay: "bg-blue-400",
  Poshmark: "bg-pink-400",
  "Facebook Marketplace": "bg-blue-600",
  Mercari: "bg-red-500",
  Legacy: "bg-slate-300",
};

const SUPPORTED = new Set(PLATFORMS);
export const UNASSIGNED_PLATFORM = "Sale site not recorded";

// Preserve old sales records without continuing to advertise retired seller
// platforms. Historical unsupported rows appear only as Legacy in the UI.
export function displayPlatform(value) {
  const raw = String(value || "").trim();
  if (SUPPORTED.has(raw) || raw === UNASSIGNED_PLATFORM) return raw;
  const lowered = raw.toLowerCase();
  if (["facebook", "facebook marketplace", "seller", "seller app"].includes(lowered)) return "Facebook Marketplace";
  const canonical = PLATFORMS.find((platform) => platform.toLowerCase() === lowered);
  return canonical || "Legacy";
}

// Old imports may have saved "Bundle" instead of the originating marketplace.
// Respect every explicitly stored marketplace; recover only unclassified rows
// from marketplace-owned source URLs or explicitly saved receipt metadata.
export function resolveOrderPlatform(order) {
  const recorded = displayPlatform(order?.platform);
  if (recorded !== "Legacy" && recorded !== UNASSIGNED_PLATFORM) return recorded;
  const raw = String(order?.platform || "").trim();
  const labeledSite = displayPlatform(raw.replace(/^bundles?\s*[-:–—]?\s*/i, "").replace(/\s*[-:–—]?\s*bundles?$/i, ""));
  if (SUPPORTED.has(labeledSite)) return labeledSite;
  if (raw && !/^(?:bundles?|legacy|unknown|other|sale site not recorded|n\/?a)$/i.test(raw)) return "Legacy";

  for (const candidate of [order?.data?.platform, order?.data?.marketplace, order?.data?.sale_site]) {
    const platform = displayPlatform(candidate);
    if (SUPPORTED.has(platform)) return platform;
  }

  const source = String(order?.source_url || order?.data?.source_url || "").trim();
  try {
    const url = new URL(source);
    if (url.protocol === "https:" || url.protocol === "http:") {
      const host = url.hostname.toLowerCase();
      const isDomain = (domain) => host === domain || host.endsWith("." + domain);
      if (isDomain("depop.com")) return "Depop";
      if (isDomain("vinted.com")) return "Vinted";
      if (isDomain("poshmark.com")) return "Poshmark";
      if (isDomain("ebay.com")) return "eBay";
      if (isDomain("mercari.com")) return "Mercari";
      if (isDomain("facebook.com") && url.pathname.startsWith("/marketplace")) return "Facebook Marketplace";
    }
  } catch {
    // No usable source URL: do not guess.
  }
  return recorded === UNASSIGNED_PLATFORM || /bundles?/i.test(raw) || bundleDetails(order) ? UNASSIGNED_PLATFORM : "Legacy";
}

// Display groups use original financial orders exactly once; never reallocate
// the bundle's gross sale or manufacture one transaction per item.
export function groupOrdersByMarketplace(records, preferredOrder = PLATFORMS) {
  const grouped = new Map();
  for (const order of records) {
    const platform = resolveOrderPlatform(order);
    if (platform === "Legacy") continue;
    if (!grouped.has(platform)) grouped.set(platform, []);
    grouped.get(platform).push(order);
  }
  return [...new Set([...preferredOrder, ...grouped.keys()])]
    .filter((platform) => grouped.has(platform))
    .map((platform) => ({ platform, orders: grouped.get(platform) }));
}

// Recovery for sale emails imported before the Mercari product-photo parser.
export function mercariArtworkUrl(order, imageUrl = '') {
  const direct = String(imageUrl || order?.image_url || order?.data?.image_url || '').trim();
  if (displayPlatform(order?.platform) !== 'Mercari') return direct;
  const itemId = String(order?.order_id || '').trim();
  if (/^https:\/\/u-mercari-images\.mercdn\.net\//i.test(direct)) {
    const photoId = direct.match(/\/thumb\/photos\/(m\d{8,})_\d+\.(?:jpe?g|png|webp)/i)?.[1];
    if (photoId && photoId.toLowerCase() === itemId.toLowerCase()) return direct;
  } else if (direct && !/^https:\/\/(?:(?:[^/]+\.)?braze-images\.com|(?:[^/]+\.)?appboy-images\.com|ablink\.links\.us\.mercari\.com)\//i.test(direct)) {
    return direct;
  }
  if (!/^m\d{8,}$/i.test(itemId)) return '';
  return `https://u-mercari-images.mercdn.net/thumb/photos/${itemId}_1.jpg`;
}

// Keep a marketplace purchase as one financial order. The original receipt
// may include individual titles; never create duplicate sales or invent titles.
export function bundleDetails(order) {
  const name = String(order?.product_name || "").trim();
  const data = order?.data || {};
  const storedTitles = order?.bundle_item_titles ?? data.bundle_item_titles;
  const titles = Array.isArray(storedTitles)
    ? storedTitles.filter((title) => typeof title === "string" && title.trim()).map((title) => title.trim())
    : [];
  const generic = /^(?:(?:\d+\s+)?bundle(?:\s+of)?(?:\s+\d+\s+items?)?|\d+\s+items?)$/i.test(name);
  const more = name.match(/^(.*?)\s+and\s+(\d+)\s+more\s+items?\.?$/i);
  const namedCount = Number(name.match(/\bbundle(?:\s+of)?\s+(\d+)\s+items?/i)?.[1] || 0);
  const quantity = Math.max(1, Number(order?.quantity) || 1, Number(order?.bundle_item_count ?? data.bundle_item_count) || 1, namedCount, more ? 1 + Number(more[2]) : 1, titles.length);
  const isBundle = generic || Boolean(more) || Boolean(data.depop_bundle) || Boolean(order?.depop_bundle) || (titles.length > 0 && quantity > 1) || (/^bundle\s+of\b/i.test(name) && quantity > 1);
  if (!isBundle) return null;
  if (!titles.length && more && more[1].trim()) titles.push(more[1].replace(/^bundle\s+of\s+/i, "").trim());
  return { quantity, titles, missing: Math.max(0, quantity - titles.length) };
}

export function displayProductName(order) {
  const name = String(order?.product_name || "").trim();
  const bundle = bundleDetails(order);
  if (bundle) return `${resolveOrderPlatform(order)} order · ${bundle.quantity} item${bundle.quantity === 1 ? "" : "s"}`;
  return name || `${displayPlatform(order?.platform)} sale`;
}

export function orderSourceUrl(order) {
  const platform = displayPlatform(order?.platform);
  const orderId = String(order?.order_id || "").trim();

  if (platform === "Poshmark" && /^[a-f0-9]{24}$/i.test(orderId)) {
    return `https://poshmark.com/order/sales/${orderId}`;
  }
  if (platform === "Mercari" && /^[mb]\d{8,}$/i.test(orderId)) {
    return `https://www.mercari.com/us/item/${encodeURIComponent(orderId)}/`;
  }
  if (platform === "eBay" && /^\d{2}-\d{5}-\d{5}$/.test(orderId)) {
    return `https://www.ebay.com/sh/ord/details?orderid=${encodeURIComponent(orderId)}`;
  }

  const direct = String(order?.source_url || order?.data?.source_url || "").trim();
  if (/^https:\/\//i.test(direct) && !/support\.poshmark\.com/i.test(direct)) {
    return direct;
  }

  // Historical Sheet imports often do not contain the original order URL.
  // Keep the action useful without pretending we know a specific order page:
  // newer records still use their exact source URL, while old records fall
  // back to the marketplace itself.
  const fallback = {
    Vinted: "https://www.vinted.com/",
    Depop: "https://www.depop.com/",
    eBay: "https://www.ebay.com/",
    Poshmark: "https://poshmark.com/",
    "Facebook Marketplace": "https://www.facebook.com/marketplace/",
    Mercari: "https://www.mercari.com/",
  };
  return fallback[platform] || "";
}
