// Run: node tests/logic.test.js  (checks data integrity + core logic)
const assert = require("assert");
global.window = global; global.self = global;
require("../data.js");
const RB = require("../logic.js")(global.RECIPE_DATA);
const have = RB.haveFn(["mashed potatoes"], true);
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log("✓", name); };

t("83 recipes, unique ids", () => { assert.strictEqual(RB.RECIPES.length, 83); assert.strictEqual(new Set(RB.RECIPES.map(r => r.id)).size, RB.RECIPES.length); });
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
t("sweet flavor matches desserts, breakfast and sides", () => {
  const f = RB.feeling({ flav: ["sweet"] }, have);
  assert(f.matches.length >= 5, "sweet should find dessert/breakfast recipes");
  assert(f.matches.every(r => r.flav.includes("sweet")));
  assert(f.matches.some(r => r.food === "Desserts & Breads"));
  assert(f.matches.some(r => r.food === "Breakfast"));
});
t("no rendered option has zero matches", () => {
  const o = RB.catalogOptions();
  const check = (rows, label, key = "key") => rows.forEach(x => assert(x.n > 0, `${label} ${x[key]} has 0`));
  check(o.food, "food"); check(o.pro, "pro"); check(o.flav, "flav"); check(o.src, "src"); check(o.time, "time", "value");
  assert(o.food.length && o.pro.length && o.flav.length && o.src.length && o.time.length);
  // default picker chips all have hits (sweet included, because desserts now match)
  const chips = RB.feelingChips({ food: [], pro: [], flav: [] });
  ["flav", "pro", "food"].forEach(g => chips[g].forEach(c => assert(c.n > 0 && !c.disabled, `default ${g} ${c.key} is ${c.n}`)));
  // options are derived from data, not a stale hardcoded list: every used tag appears, unused ones don't
  const usedFlav = new Set(RB.RECIPES.flatMap(r => r.flav));
  assert.strictEqual(o.flav.length, usedFlav.size);
  o.flav.forEach(x => assert(usedFlav.has(x.key)));
  const usedFood = new Set(RB.RECIPES.map(r => r.food));
  assert.strictEqual(o.food.length, usedFood.size);
});
t("picker disables chips that would be empty with the current selection", () => {
  const chips = RB.feelingChips({ food: [], pro: ["Chicken"], flav: [] });
  const sweet = chips.flav.find(c => c.key === "sweet");
  assert(sweet && sweet.n === 0 && sweet.disabled, "sweet + chicken should be 0");
  const cheesy = chips.flav.find(c => c.key === "cheesy");
  assert(cheesy.n > 0 && !cheesy.disabled);
  const desserts = chips.food.find(c => c.key === "Desserts & Breads");
  assert(desserts && desserts.n === 0 && desserts.disabled);
});
t("blend breaks out into spices on shopping list", () => {
  const r = RB.RECIPES.find(x => RB.blendIdsOf(x).includes("southwest"));
  const s = RB.shopping([r.id], RB.haveFn([], false));
  assert(s.items.some(i => i.blends.length));
  const s2 = RB.shopping([r.id], RB.haveFn(["southwest spice blend", ...RB.BLEND_BY_ID.southwest.comps.map(c => RB.keyOf(c))], false));
  assert(!s2.items.some(i => i.blends.includes(RB.BLEND_BY_ID.southwest.name)));
});
t("browse filters + sort", () => {
  const gb = RB.browse({ q: "ground beef" }, have).list;
  assert(gb.length > 0 && gb.every(r => RB.queryMatchesRecipe(r, "ground beef")));
  assert(gb.some(r => JSON.stringify(r).toLowerCase().includes("ground beef")));
  assert(RB.browse({ time: "30" }, have).list.every(r => r.min <= 30));
  assert(RB.browse({ src: "Family" }, have).list.every(r => r.src === "Family"));
});
t("ham does not match pistachio salad or beer bread, but does match ham recipes", () => {
  const names = RB.browse({ q: "ham" }, have).list.map(r => r.t);
  const ranked = RB.ranked(have, 20, "ham").map(o => o.x.t);
  assert(!names.some(t => /pistachio|beer bread/i.test(t)), "browse: " + names.join(", "));
  assert(!ranked.some(t => /pistachio|beer bread/i.test(t)), "ranked: " + ranked.join(", "));
  assert(names.some(t => /ham pasta/i.test(t)));
  assert(names.includes("Egg Casserole (Egg Bake)"));
  assert(names.some(t => /potato soup/i.test(t)));
  assert.strictEqual(names.length, 3);
  assert.deepStrictEqual([...names].sort(), [...ranked].sort());
});
t("ingredient search uses whole words and sensible plurals", () => {
  assert(RB.queryMatchesText("egg", "2 large eggs"));
  assert(RB.queryMatchesText("eggs", "1 egg"));
  assert(RB.queryMatchesText("tomato", "diced tomatoes"));
  assert(RB.queryMatchesText("tomatoes", "tomato paste"));
  assert(RB.queryMatchesText("pea", "green peas"));
  assert(RB.queryMatchesText("corn", "creamed corn"));
  assert(RB.queryMatchesText("rice", "jasmine rice"));
  assert(RB.queryMatchesText("oil", "olive oil"));
  assert(RB.queryMatchesText("ham", "1/2 lb ham, small chunks"));
  assert(!RB.queryMatchesText("ham", "graham crackers"));
  assert(!RB.queryMatchesText("ham", "pistachio pudding"));
  assert(!RB.queryMatchesText("ham", "beer"));
  assert(!RB.queryMatchesText("pea", "peach jam"));
  assert(!RB.queryMatchesText("pea", "peanuts"));
  assert(!RB.queryMatchesText("corn", "cornstarch"));
  assert(!RB.queryMatchesText("rice", "rice vinegar"));
  assert(!RB.queryMatchesKey("graham crackers", "ham"));
  assert(RB.queryMatchesKey("ham", "HAM"));
  const udon = RB.RECIPES.find(r => /udon/i.test(r.t));
  assert(udon && !RB.queryMatchesRecipe(udon, "rice"));
});
t("norm stems each word so pantry plurals work and cheese is not chopped", () => {
  assert.strictEqual(RB.norm("mashed potatoes"), RB.norm("mashed potato"));
  assert.strictEqual(RB.norm("cheese"), "cheese");
  assert(RB.haveFn(["eggs"], false)("egg"));
  assert(RB.haveFn(["tomato"], false)("tomatoes"));
});
t("spice pantry + taste", () => {
  const sp = RB.spicePantry(); assert(sp.length > 20); assert(sp.some(s => s.tier === RB.TIERS[0]));
  ["food", "flavor", "protein"].forEach(v => assert(RB.taste(v).length > 2));
});
t("Creamy Dijon Dill Chicken has its two permanent notes", () => {
  const r = RB.BY_ID["hf-creamy-dijon-dill-chicken"];
  assert(r, "recipe id exists");
  assert.strictEqual(r.t, "Creamy Dijon Dill Chicken");
  assert.deepStrictEqual(r.notes, ["Add extra flavor/seasoning to the potatoes.", "The chicken takes a while if cooking it in the pan."]);
  assert.deepStrictEqual(RB.RECIPES.filter(x => x.notes).map(x => x.id), ["hf-creamy-dijon-dill-chicken", "instant-pot-tex-mex-cheesy-beef-rice", "spice-mix-southwest", "spice-mix-fry"]);
});
t("recipe notes: combine permanent + local, normalize, add, remove", () => {
  const r = RB.BY_ID["hf-creamy-dijon-dill-chicken"];
  const plain = RB.combineNotes(RB.BY_ID["lasagna"] || RB.RECIPES.find(x => !x.notes), {});
  assert.strictEqual(plain.count, 0);
  let store = RB.addUserNote({}, r.id, "  Use   more dill  ");
  store = RB.addUserNote(store, r.id, "use more dill"); // duplicate ignored
  store = RB.addUserNote(store, r.id, "   ");            // blank ignored
  store = RB.addUserNote(store, r.id, "Add extra flavor/seasoning to the potatoes."); // same as permanent
  store = RB.addUserNote(store, "other-recipe", "Only for another recipe");
  const c = RB.combineNotes(r, store);
  assert.strictEqual(c.permanent.length, 2);
  assert.deepStrictEqual(c.user, ["Use more dill"]);
  assert.strictEqual(c.count, 3);
  assert.deepStrictEqual(RB.cleanNotes(["a", 3, null, "", " a "]), ["a"]);
  store = RB.removeUserNote(store, r.id, 0);
  assert.strictEqual(RB.combineNotes(r, store).user.length, 0);
  assert.deepStrictEqual(RB.combineNotes(r, store).permanent, r.notes); // permanent notes untouched
  assert.deepStrictEqual(store["other-recipe"], ["Only for another recipe"]);
});
t("Instant Pot Tex-Mex Cheesy Beef & Rice is present, noted, and searchable", () => {
  const r = RB.BY_ID["instant-pot-tex-mex-cheesy-beef-rice"];
  assert(r, "new recipe id exists");
  assert.strictEqual(r.t, "Instant Pot Tex-Mex Cheesy Beef & Rice");
  assert.strictEqual(r.notes.length, 3);
  assert.strictEqual(RB.combineNotes(r, {}).permanent.length, 3);
  assert.strictEqual(r.food, "Tacos & Mexican"); assert.strictEqual(r.pro, "Beef"); assert.strictEqual(r.serv, "4");
  const rows = RB.layoutTree(r.ing.length, r.tree);
  const leaves = rows.flat().filter(c => c.kind === "leaf").map(c => c.idx);
  assert.strictEqual(leaves.length, r.ing.length); assert.strictEqual(new Set(leaves).size, r.ing.length);
  ["beef", "minute steak", "instant pot", "rice"].forEach(q => assert(RB.browse({ q }, have).list.some(x => x.id === r.id), "search: " + q));
});

t("every blend reference points at a blend with ingredients", () => {
  let refs = 0;
  RB.RECIPES.forEach(r => r.ing.forEach(i => {
    const k = RB.keyOf(i);
    if (!k.startsWith("blend:")) return;
    refs++;
    const b = RB.BLEND_BY_ID[k.slice(6)];
    assert(b, r.id + " references missing " + k);
    assert(Array.isArray(b.comps) && b.comps.length > 0, b.id + " has no ingredients");
    b.comps.forEach(c => assert(c[1] && String(c[1]).trim(), b.id + " has an empty component"));
  }));
  assert(refs > 0);
  assert.strictEqual(new Set(RB.BLENDS.map(b => b.id)).size, RB.BLENDS.length, "blend ids are unique");
});

t("Instant Pot Tex-Mex Cheesy Beef & Rice spells out its spice blend", () => {
  const r = RB.BY_ID["instant-pot-tex-mex-cheesy-beef-rice"];
  assert(r.ing.some(i => RB.keyOf(i) === "blend:tex-mex-beef-rice"), "recipe links the blend");
  const b = RB.BLEND_BY_ID["tex-mex-beef-rice"];
  assert.strictEqual(b.name, "Tex-Mex Beef & Rice Spice Blend");
  assert.deepStrictEqual(b.comps.map(c => c[1]), ["garlic powder", "ground cumin", "chili powder", "smoked paprika", "onion powder", "¼ tsp ancho chile powder or pinch red pepper flakes"]);
  assert(!r.ing.some(i => ["garlic powder", "ground cumin", "chili powder", "smoked paprika", "onion powder"].includes(i[1])), "spices are only inside the blend row");
  const text = r.steps.join(" ") + " " + JSON.stringify(r.tree);
  assert(!/Southwest spice blend/i.test(text), "no stale Southwest blend reference");
  assert(!/\bthe spice blend\b/i.test(text), "steps name the blend instead of 'the spice blend'");
  assert((text.match(/Tex-Mex Beef & Rice Spice Blend/g) || []).length >= 3);
  ["beef", "minute steak", "instant pot", "rice", "cumin", "smoked paprika"].forEach(q => assert(RB.browse({ q }, have).list.some(x => x.id === r.id), "search: " + q));
  const shop = RB.shopping([r.id], RB.haveFn([], false)).text.toLowerCase();
  ["garlic powder", "cumin", "chili powder", "smoked paprika", "onion powder"].forEach(x => assert(shop.includes(x), "shopping lists " + x));
});

t("taco seasoning, ranch mix, queso blanco and Mexican crema have how-to-make dropdowns", () => {
  const want = { "egg-bake": ["taco-seasoning"], "taco-casserole": ["taco-seasoning"], "taco-soup": ["taco-seasoning", "ranch-mix"], "hf-southwest-corn-zucchini-flautas": ["queso-blanco"], "ba-mole-bowls": ["mexican-crema"], "ba-empanadas": ["mexican-crema"] };
  Object.entries(want).forEach(([id, bids]) => bids.forEach(bid => {
    assert(RB.BY_ID[id].ing.some(i => RB.keyOf(i) === "blend:" + bid), id + " links " + bid);
    assert(RB.BLEND_BY_ID[bid].comps.length > 0);
  }));
});
t("Spice Mixes jar recipes exist, match their blends, and cross-reference the recipes that use them", () => {
  assert(RB.DATA.foods.some(([k, e]) => k === "Spice Mixes" && e === "🧂"));
  assert(RB.DATA.nonMain.includes("Spice Mixes"), "spice mixes are not dinner recommendations");
  const cases = [["spice-mix-southwest", "southwest", 13, "Southwest Spice Blend (Pantry Jar Batch)"], ["spice-mix-fry", "fry", 5, "Fry Seasoning (Pantry Jar Batch)"]];
  cases.forEach(([id, blend, n, title]) => {
    const r = RB.BY_ID[id];
    assert(r, id + " exists");
    assert.strictEqual(r.t, title);
    assert.strictEqual(r.food, "Spice Mixes");
    assert.strictEqual(r.src, "Family");
    assert.strictEqual(r.makesBlend, blend);
    assert.strictEqual(r.notes.length, 2);
    const used = RB.blendUsedIn(RB.BLEND_BY_ID[blend]).filter(x => x.id !== id);
    assert.strictEqual(used.length, n, id + " used in " + used.length);
    const rows = RB.layoutTree(r.ing.length, r.tree);
    const leaves = rows.flat().filter(c => c.kind === "leaf").map(c => c.idx);
    assert.strictEqual(new Set(leaves).size, r.ing.length);
  });
  assert.deepStrictEqual(RB.BY_ID["spice-mix-southwest"].ing.map(i => [i[0], i[2]]), [["¼ cup (4 Tbsp)", "garlic powder"], ["2 Tbsp", "cumin"], ["2 Tbsp", "chili powder"]]);
  assert.deepStrictEqual(RB.BY_ID["spice-mix-fry"].ing.map(i => [i[0], i[2]]), [["3 Tbsp", "paprika"], ["3 Tbsp", "garlic powder"], ["3 Tbsp", "onion powder"]]);
  assert.strictEqual(RB.BY_ID["spice-mix-southwest"].serv, "½ cup (8 Tbsp · 8 recipe packets)");
  assert.strictEqual(RB.BY_ID["spice-mix-fry"].serv, "9 Tbsp (just over ½ cup · 9 recipe packets)");
  const h = RB.haveFn([], false);
  assert(!RB.feeling({}, h).matches.some(r => r.food === "Spice Mixes"), "default picker hides spice mixes");
  assert(!RB.feeling({ flav: ["spicy"] }, h).matches.some(r => r.food === "Spice Mixes"));
  assert(!RB.feeling({ pro: ["Vegetarian"] }, h).matches.some(r => r.food === "Spice Mixes"));
  assert.deepStrictEqual(RB.feeling({ food: ["Spice Mixes"] }, h).matches.map(r => r.id).sort(), ["spice-mix-fry", "spice-mix-southwest"]);
  assert.strictEqual(RB.browse({ food: "Spice Mixes" }, h).list.length, 2);
  assert.strictEqual(RB.catalogOptions().food.find(o => o.key === "Spice Mixes").n, 2);
});
console.log(`\n${ok} checks passed`);
console.log("counts:", { recipes: RB.RECIPES.length, favorites: RB.RECIPES.filter(r => r.n >= 2).length, fix: RB.RECIPES.filter(r => r.fix && r.fix.length).length, blends: RB.BLENDS.length, spices: RB.spicePantry().length, tiers: RB.TIERS.map(t => RB.spicePantry().filter(s => s.tier === t).length) });
console.log("taste food:", RB.taste("food").slice(0, 4).map(x => x.join(" ")).join(" | "));
console.log("best for {}:", RB.feeling({}, have).best.t);
