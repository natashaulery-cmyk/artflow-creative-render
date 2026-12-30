import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveOrderPlatform, groupOrdersByMarketplace, bundleDetails, UNASSIGNED_PLATFORM } from "../src/lib/platforms.js";

test("bundles are grouped in their actual marketplaces with each order counted once", () => {
  const orders = [
    { id: 1, platform: "Depop", product_name: "Bundle of 2 items", quantity: 2, sale_total: 20 },
    { id: 2, platform: "Vinted", product_name: "Framed print", sale_total: 10 },
    { id: 3, platform: "Bundles", source_url: "https://links.vinted.com/t/receipt", product_name: "Bundle of 3 items", sale_total: 25 },
    { id: 4, platform: "Poshmark Bundle", product_name: "Bundle of 4 items", sale_total: 40 },
    { id: 5, platform: "Bundles", product_name: "Bundle of 2 items", sale_total: 15, source_url: "https://depop.com.example.com/sale" },
    { id: 6, platform: "Etsy", product_name: "Bundle of 2 items", sale_total: 30 },
    { id: 7, platform: "Bundles", data: { marketplace: "Mercari" }, sale_total: 12 },
  ];
  const groups = groupOrdersByMarketplace(orders);
  assert.deepEqual(groups.map(g => [g.platform, g.orders.map(o => o.id)]), [["Vinted",[2,3]],["Depop",[1]],["Poshmark",[4]],["Mercari",[7]],[UNASSIGNED_PLATFORM,[5]]]);
  assert.equal(groups.flatMap(g => g.orders).reduce((s,o) => s + o.sale_total, 0), 122);
  assert.equal(resolveOrderPlatform({ platform: "Depop", source_url: "https://poshmark.com" }), "Depop");
  assert.equal(resolveOrderPlatform({ platform: UNASSIGNED_PLATFORM }), UNASSIGNED_PLATFORM);
});

test("API returns only selected bundle metadata so actual recorded titles are displayed", () => {
  const api = readFileSync(new URL("../api/neon-data.mjs", import.meta.url), "utf8");
  assert.ok(api.includes("'bundle_item_titles', CASE WHEN jsonb_typeof(data->'bundle_item_titles')='array' THEN data->'bundle_item_titles' END"));
  assert.deepEqual(bundleDetails({platform:"Depop", product_name:"Bundle of 2 items", quantity:2, data:{bundle_item_titles:["Moth art","Flower art"],depop_bundle:true}}), {quantity:2,titles:["Moth art","Flower art"],missing:0});
  assert.deepEqual(bundleDetails({platform:"Poshmark", product_name:"Bundle of Cat art and 2 more items", quantity:3}), {quantity:3,titles:["Cat art"],missing:2});
});
