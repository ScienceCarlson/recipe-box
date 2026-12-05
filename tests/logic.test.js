// Run: node tests/logic.test.js  (checks data integrity + core logic)
const assert = require("assert");
global.window = global; global.self = global;
require("../data.js");
const RB = require("../logic.js")(global.RECIPE_DATA);
const have = RB.haveFn(["mashed potatoes"], true);
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log("✓", name); };

t("80+ recipes, unique ids", () => { assert(RB.RECIPES.length >= 80); assert.strictEqual(new Set(RB.RECIPES.map(r => r.id)).size, RB.RECIPES.length); });
t("every CFE tree covers every ingredient once", () => RB.RECIPES.forEach(r => {
  const rows = RB.layoutTree(r.ing.length, r.tree);
  const leaves = rows.flat().filter(c => c.kind === "leaf").map(c => c.idx);
  assert.strictEqual(leaves.length, r.ing.length, r.id); assert.strictEqual(new Set(leaves).size, r.ing.length, r.id);
  assert.strictEqual(rows.length, r.ing.length, r.id);
}));
t("blend keys resolve", () => RB.RECIPES.forEach(r => r.ing.forEach(i => { const k = RB.keyOf(i); if (k.startsWith("blend:")) assert(RB.BLEND_BY_ID[k.slice(6)], r.id + " " + k); })));
t("links are clean URLs", () => RB.RECIPES.forEach(r => r.links.forEach(l => assert(/^https?:\/\/[^\s]+$/.test(l.href), r.id + " " + l.href))));
t("no personal docs", () => assert(!/covid|vaccin|1sOyDEz1GgPQvH/i.test(JSON.stringify(RB.DATA))));
t("parseQty / fmtQty", () => {
  assert.deepStrictEqual(RB.parseQty("1 1/2 cups"), { n: 1.5, unit: "cup" });
  assert.deepStrictEqual(RB.parseQty("½ tsp"), { n: 0.5, unit: "tsp" });
  assert.strictEqual(RB.parseQty("2–3"), null);
  assert.strictEqual(RB.fmtQty(2.5, "cup"), "2½ cups");
});
t("shepherd's pie tonight: mashed potatoes + staples on hand", () => {
  const s = RB.shopping(["shepherds-pie-tonight"], have);
  const items = s.items.map(i => i.item.toLowerCase());
  assert(!items.includes("mashed potatoes")); assert(!items.includes("salt & pepper")); assert(items.includes("ground beef"));
});
t("feeling picker: favorites first, best match exists", () => {
  const f = RB.feeling({ flav: ["cheesy"], pro: ["Chicken"] }, have);
  assert(f.matches.length > 0 && f.best);
  for (let i = 1; i < f.matches.length; i++) assert(f.matches[i - 1].n >= f.matches[i].n);
  const all = RB.feeling({}, have); assert(all.matches.every(r => !RB.DATA.nonMain.includes(r.food)));
});
t("blend breaks out into spices on shopping list", () => {
  const r = RB.RECIPES.find(x => RB.blendIdsOf(x).includes("southwest"));
  const s = RB.shopping([r.id], RB.haveFn([], false));
  assert(s.items.some(i => i.blends.length));
  const s2 = RB.shopping([r.id], RB.haveFn(["southwest spice blend", ...RB.BLEND_BY_ID.southwest.comps.map(c => RB.keyOf(c))], false));
  assert(!s2.items.some(i => i.blends.includes(RB.BLEND_BY_ID.southwest.name)));
});
t("browse filters + sort", () => {
  assert(RB.browse({ q: "ground beef" }, have).list.every(r => JSON.stringify(r).toLowerCase().includes("ground beef")));
  assert(RB.browse({ time: "30" }, have).list.every(r => r.min <= 30));
  assert(RB.browse({ src: "Family" }, have).list.every(r => r.src === "Family"));
});
t("spice pantry + taste", () => {
  const sp = RB.spicePantry(); assert(sp.length > 20); assert(sp.some(s => s.tier === RB.TIERS[0]));
  ["food", "flavor", "protein"].forEach(v => assert(RB.taste(v).length > 2));
});
console.log(`\n${ok} checks passed`);
console.log("counts:", { recipes: RB.RECIPES.length, favorites: RB.RECIPES.filter(r => r.n >= 2).length, fix: RB.RECIPES.filter(r => r.fix && r.fix.length).length, blends: RB.BLENDS.length, spices: RB.spicePantry().length, tiers: RB.TIERS.map(t => RB.spicePantry().filter(s => s.tier === t).length) });
console.log("taste food:", RB.taste("food").slice(0, 4).map(x => x.join(" ")).join(" | "));
console.log("best for {}:", RB.feeling({}, have).best.t);
