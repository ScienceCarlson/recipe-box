/* Carlson Recipe Box — pure logic (no DOM). Works in the browser (window.RB) and in node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory;
  else root.RB = factory(root.RECIPE_DATA);
})(typeof self !== "undefined" ? self : this, function (DATA) {
  "use strict";
  const RECIPES = DATA.recipes;
  const BLENDS = DATA.blends;
  const STAPLES = new Set(DATA.staples);
  const NON_MAIN = new Set(DATA.nonMain);
  const FRESH_IN_BLENDS = new Set(DATA.freshInBlends);
  const BLEND_BY_ID = Object.fromEntries(BLENDS.map((b) => [b.id, b]));
  const BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
  const FOOD_EMOJI = Object.fromEntries(DATA.foods);
  const FLAV_EMOJI = Object.fromEntries(DATA.flavors);
  const PRO_EMOJI = Object.fromEntries(DATA.proteins);

  RECIPES.forEach((r) => { r.flav = r.flav || []; r.n = r.n || 1; r.links = r.links || []; r.steps = r.steps || []; });

  // Token helpers: whole words, with simple English plurals (egg/eggs, tomato/tomatoes).
  // Short words (ham, oil, pea, egg) are never stemmed, so "ham" will not match "graham".
  function words(s) {
    return (String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/g) || []);
  }
  function stemWord(w) {
    const x = String(w).toLowerCase();
    if (x.length <= 3) return x;
    if (x.endsWith("ies") && x.length > 4 && !/[aeiou]ies$/.test(x)) return x.slice(0, -3) + "y";
    if (x.endsWith("oes") && x.length > 4) return x.slice(0, -2);
    if (/(?:ches|shes|sses|xes|zes)$/.test(x) && x.length > 4) return x.slice(0, -2);
    if (x.endsWith("s") && !x.endsWith("ss") && !x.endsWith("us") && !x.endsWith("is")) return x.slice(0, -1);
    return x;
  }
  // Don't treat the modifiers in "rice vinegar" / "vanilla extract" as the food itself.
  const SKIP_BEFORE = new Set(["vinegar", "extract"]);
  function indexTokens(text) {
    const raw = words(text);
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      let skip = false;
      for (let j = i + 1; j < raw.length && j <= i + 2; j++) {
        if (SKIP_BEFORE.has(raw[j])) { skip = true; break; }
      }
      if (skip) continue;
      out.push(stemWord(raw[i]));
    }
    raw.forEach((w) => { if (SKIP_BEFORE.has(w)) out.push(stemWord(w)); });
    return out;
  }
  function queryMatchesText(query, text) {
    const q = words(query).map(stemWord);
    if (!q.length) return false;
    const t = new Set(indexTokens(text));
    return q.every((w) => t.has(w));
  }
  function recipeSearchText(r) {
    const blendParts = (r.ing || []).map(keyOf).filter((k) => k.startsWith("blend:")).flatMap((k) => { const b = BLEND_BY_ID[k.slice(6)]; return b ? b.comps.map((c) => `${c[1]} ${c[2] || ""}`) : []; });
    return [r.t, r.sub || "", r.pro, r.src, ...(r.flav || []), ...(r.ing || []).map((i) => `${i[0] || ""} ${i[1]} ${i[2] || ""}`), ...blendParts].join(" ");
  }
  function queryMatchesRecipe(r, query) { return queryMatchesText(query, recipeSearchText(r)); }
  function queryMatchesKey(key, query) { return queryMatchesText(query, key); }

  const norm = (s) => words(s).map(stemWord).join(" ");
  const keyOf = (i) => String(i[2] != null ? i[2] : i[1]).toLowerCase();
  const isOptional = (i) => /optional/i.test(i[0]) || /optional|crossed out/i.test(i[1]);
  const hasPro = (r, p) => r.pro.toLowerCase().includes(p.toLowerCase().slice(0, 3));

  const FRAC = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
  const UNIT = { cups: "cup", lbs: "lb", cloves: "clove", cans: "can", slices: "slice", tbsps: "Tbsp", tbsp: "Tbsp", tsps: "tsp", ears: "ear", wedges: "wedge", sprigs: "sprig", sticks: "stick" };
  function parseQty(q) {
    const m = String(q).trim().match(/^(\d+)?\s*([½¼¾⅓⅔⅛])?(?:\s*(\d+)\/(\d+))?(?:\s|$)(.*)$|^(\d+)?([½¼¾⅓⅔⅛])(.*)$/);
    if (!m) return null;
    const whole = m[1] != null ? m[1] : m[6];
    const fr = m[2] != null ? m[2] : m[7];
    const rest = (m[5] != null ? m[5] : m[8] != null ? m[8] : "").trim();
    if (!whole && !fr && !m[3]) return null;
    if (/^[–-]/.test(rest)) return null;
    let n = whole ? parseInt(whole, 10) : 0;
    if (fr) n += FRAC[fr];
    if (m[3] && m[4]) n += parseInt(m[3], 10) / parseInt(m[4], 10);
    const words = rest.split(" ");
    const first = words[0] || "";
    words[0] = UNIT[first.toLowerCase()] || first;
    return { n, unit: words.join(" ").trim() };
  }
  function fmtNum(n) {
    const w = Math.floor(n + 1e-9); const f = n - w;
    const opts = [[0, ""], [0.125, "⅛"], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"], [1, ""]];
    let best = opts[0];
    for (const o of opts) if (Math.abs(o[0] - f) < Math.abs(best[0] - f)) best = o;
    const ww = best[0] === 1 ? w + 1 : w;
    if (Math.abs(best[0] - f) > 0.04) return String(Math.round(n * 100) / 100);
    return `${ww > 0 ? ww : ""}${best[1]}` || "0";
  }
  const PLURAL = new Set(["cup", "can", "clove", "slice", "ear", "wedge", "sprig", "stick"]);
  const fmtQty = (n, unit) => `${fmtNum(n)}${unit ? " " + (n > 1 && PLURAL.has(unit) ? unit + "s" : unit) : ""}`;

  // A "have" test from a pantry list + staples flag
  function haveFn(pantry, staples) {
    const set = new Set(pantry.map(norm));
    return (k) => set.has(norm(k)) || (staples && STAPLES.has(k));
  }

  // Everything a recipe needs, with copycat blends broken out into their spices.
  function needsOf(r, have) {
    const out = []; const seenBlend = new Set();
    r.ing.forEach((i) => {
      if (isOptional(i)) return;
      const k = keyOf(i);
      if (k.startsWith("blend:")) {
        const b = BLEND_BY_ID[k.slice(6)];
        if (!b || seenBlend.has(b.id)) return;
        seenBlend.add(b.id);
        if (have(b.name)) return;
        b.comps.forEach((c) => out.push({ key: keyOf(c), qty: c[0], label: `${c[1]} (for ${b.name})`, blend: b.name }));
        return;
      }
      out.push({ key: k, qty: i[3] !== undefined && i[3] !== null ? i[3] : i[0], label: i[1] });
    });
    return out;
  }
  function missingOf(r, have) {
    const seen = new Set();
    return needsOf(r, have).filter((n) => { if (have(n.key) || seen.has(n.key)) return false; seen.add(n.key); return true; });
  }

  // Cooking For Engineers layout: ingredient rows on the left, each operation spans the rows it combines.
  function layoutTree(n, tree) {
    const seen = new Set();
    const walk = (x) => { if (typeof x === "number") seen.add(x); else x.slice(1).forEach(walk); };
    walk(tree);
    const extra = [];
    for (let i = 0; i < n; i++) if (!seen.has(i)) extra.push(i);
    const root = extra.length ? [tree[0], ...tree.slice(1), ...extra] : tree;
    const h = (x) => (typeof x === "number" ? 0 : 1 + Math.max(0, ...x.slice(1).map(h)));
    const rootCol = h(root);
    const cells = []; let row = 0;
    const place = (x, parentCol) => {
      if (typeof x === "number") { cells.push({ row, col: 0, rs: 1, cs: parentCol, kind: "leaf", text: "", idx: x }); row++; return 1; }
      const col = h(x); const start = row; let cnt = 0;
      x.slice(1).forEach((c) => { cnt += place(c, col); });
      cells.push({ row: start, col, rs: Math.max(cnt, 1), cs: parentCol - col, kind: "op", text: String(x[0]), idx: -1 });
      return cnt;
    };
    const total = place(root, rootCol + 1);
    cells.push({ row: 0, col: rootCol + 1, rs: total, cs: 1, kind: "final", text: "", idx: -1 });
    const rows = Array.from({ length: total }, () => []);
    cells.forEach((c) => rows[c.row].push(c));
    rows.forEach((r) => r.sort((a, b) => a.col - b.col));
    return rows;
  }

  function classifyOp(text) {
    const t = text.toLowerCase();
    if (/\bbake|\broast|\bbroil|\boven\b/.test(t)) return "bake";
    if (/\brest\b|\bserve|\bchill|\brefrigerat|\bgarnish|\bplate\b|\bcool\b|\bfreez|\bovernight/.test(t)) return "rest";
    if (/\bcook|\bbrown|\bsaut|é|\bsear|\bsimmer|\bboil|\bfry|\bwilt|\btoast|\bheat|\bmelt|\bthicken|\bblanch|\bcrisp|\bslow cooker|\bwarm\b/.test(t)) return "cook";
    if (/\bmix|\bstir|\bcombin|\bwhisk|\bfold|\btoss|\bmash|\bblend|\bcream\b|\bbeat|\bsprinkle|\btop |\bpour|\bfill|\broll|\blayer|\bassembl|\bdress|\bdot |\bswirl|\bsoften|\bfluff|\bcoat|\bdip /.test(t)) return "mix";
    if (/\bdice|\bchop|\bslice|\bcut\b|\bpeel|\bgrate|\bmince|\bstem|\bhusk|\brinse|\btrim|\bhalve|\bquarter|\btear|\bform\b|\bprep|\bpat |\bdrain|\bseed/.test(t)) return "prep";
    return "mix";
  }

  const catEmoji = (r) => FOOD_EMOJI[r.food] || "";
  function proEmoji(r) {
    const first = r.pro.split(/ or /i)[0].toLowerCase();
    if (first.includes("beef")) return "🥩";
    if (first.includes("chicken")) return "🍗";
    if (first.includes("pork")) return "🐷";
    if (first.includes("turkey")) return "🦃";
    if (first.includes("veg") && !["Dessert", "Bread", "Condiment", "Salad"].includes(r.cat)) return "🥦";
    return "";
  }
  function recipeEmoji(r) {
    const parts = Array.from(new Set([catEmoji(r), proEmoji(r)])).filter((x) => x);
    return parts.length ? parts.join(" ") : "🍽️";
  }
  const blendIdsOf = (r) => Array.from(new Set(r.ing.map(keyOf).filter((k) => k.startsWith("blend:")).map((k) => k.slice(6)))).filter((id) => BLEND_BY_ID[id]).sort();

  // Catalog options: only values that appear on at least one recipe, in the data-file order.
  const SRC_LABEL = { Family: "🏠 Family", "Blue Apron": "💙 Blue Apron", HelloFresh: "🌱 HelloFresh", Web: "🌐 Web" };
  const SRC_ORDER = ["Family", "Blue Apron", "HelloFresh", "Web"];
  const TIME_OPTS = [
    { value: "any", label: "Any time" },
    { value: "30", label: "30 min or less" },
    { value: "45", label: "45 min or less" },
    { value: "60", label: "1 hour or less" },
    { value: "long", label: "Over 1 hour" },
  ];
  function timeMatches(r, time) {
    if (!time || time === "any") return true;
    if (r.min === null || r.min === undefined) return false;
    return time === "long" ? r.min > 60 : r.min <= parseInt(time, 10);
  }
  // ---------- recipe notes ----------
  // Permanent notes live in data.js (recipe.notes). User notes are saved per device, keyed by recipe id:
  // { "<recipeId>": ["note", ...] }. cleanNotes trims, drops empties/non-strings, and removes duplicates.
  function cleanNotes(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const seen = new Set();
    list.forEach((n) => { if (typeof n !== "string") return; const v = n.trim().replace(/\s+/g, " "); const k = v.toLowerCase(); if (v && !seen.has(k)) { seen.add(k); out.push(v); } });
    return out;
  }
  function combineNotes(r, userStore) {
    const permanent = cleanNotes(r && r.notes);
    const raw = userStore && r && typeof userStore === "object" ? userStore[r.id] : [];
    const permKeys = new Set(permanent.map((n) => n.toLowerCase()));
    const user = cleanNotes(raw).filter((n) => !permKeys.has(n.toLowerCase()));
    return { permanent, user, all: [...permanent, ...user], count: permanent.length + user.length };
  }
  function addUserNote(userStore, id, text) {
    const store = userStore && typeof userStore === "object" && !Array.isArray(userStore) ? { ...userStore } : {};
    const v = typeof text === "string" ? text.trim().replace(/\s+/g, " ") : "";
    if (!v) return store;
    store[id] = cleanNotes([...(Array.isArray(store[id]) ? store[id] : []), v]);
    return store;
  }
  function removeUserNote(userStore, id, index) {
    const store = userStore && typeof userStore === "object" && !Array.isArray(userStore) ? { ...userStore } : {};
    const list = cleanNotes(store[id]);
    list.splice(index, 1);
    if (list.length) store[id] = list; else delete store[id];
    return store;
  }

  function catalogOptions() {
    const food = DATA.foods.filter(([k]) => RECIPES.some((r) => r.food === k)).map(([k, e]) => ({ key: k, emoji: e, n: RECIPES.filter((r) => r.food === k).length }));
    const pro = DATA.proteins.filter(([k]) => RECIPES.some((r) => hasPro(r, k))).map(([k, e]) => ({ key: k, emoji: e, n: RECIPES.filter((r) => hasPro(r, k)).length }));
    const flav = DATA.flavors.filter(([k]) => RECIPES.some((r) => r.flav.includes(k))).map(([k, e]) => ({ key: k, emoji: e, n: RECIPES.filter((r) => r.flav.includes(k)).length }));
    const present = new Set(RECIPES.map((r) => r.src));
    const srcKeys = [...SRC_ORDER.filter((s) => present.has(s)), ...[...present].filter((s) => !SRC_ORDER.includes(s)).sort()];
    const src = srcKeys.map((k) => ({ key: k, label: SRC_LABEL[k] || k, n: RECIPES.filter((r) => r.src === k).length }));
    const time = TIME_OPTS.filter((o) => o.value === "any" || RECIPES.some((r) => timeMatches(r, o.value)))
      .map((o) => ({ ...o, n: o.value === "any" ? RECIPES.length : RECIPES.filter((r) => timeMatches(r, o.value)).length }));
    return { food, pro, flav, src, time };
  }

  // ---------- "I'm feeling like eating…" ----------
  // Default list is dinners only. Sides, breakfast and desserts join in when you pick
  // their food type, or a flavor/protein that actually appears on them (e.g. sweet).
  function feelingMatch(r, fFood, fPro, fFlav) {
    const flavHits = fFlav.filter((f) => r.flav.includes(f)).length;
    if (fFood.length) { if (!fFood.includes(r.food)) return false; }
    else if (NON_MAIN.has(r.food) && !fFlav.length && !fPro.length) return false;
    if (fPro.length && !fPro.some((p) => hasPro(r, p))) return false;
    if (fFlav.length && flavHits === 0) return false;
    return true;
  }
  function feeling(sel, have) {
    const fFood = sel.food || [], fPro = sel.pro || [], fFlav = sel.flav || [];
    const flavHits = (r) => fFlav.filter((f) => r.flav.includes(f)).length;
    const matches = RECIPES.filter((r) => feelingMatch(r, fFood, fPro, fFlav));
    const miss = {};
    matches.forEach((r) => { miss[r.id] = missingOf(r, have).length; });
    const byFav = [...matches].sort((a, b) => b.n - a.n || flavHits(b) - flavHits(a) || (b.hof ? 1 : 0) - (a.hof ? 1 : 0) || miss[a.id] - miss[b.id] || a.t.localeCompare(b.t));
    const score = (r) => (r.n - 1) * 4 + (r.hof ? 1 : 0) + flavHits(r) * 2 - miss[r.id];
    const best = [...matches].sort((a, b) => score(b) - score(a) || miss[a.id] - miss[b.id] || a.t.localeCompare(b.t))[0] || null;
    const cnt = new Map();
    matches.forEach((r) => new Set(r.ing.map(keyOf).filter((k) => !k.startsWith("blend:") && !STAPLES.has(k))).forEach((k) => cnt.set(k, (cnt.get(k) || 0) + 1)));
    const keys = Array.from(cnt.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24).map((e) => e[0]);
    return { matches: byFav, best, miss, keys, bestMissing: best ? missingOf(best, have) : [] };
  }

  // Picker chips with counts given the other selected groups. A chip with 0 hits
  // under the current selections is marked disabled (still listed so you can see why).
  function feelingChips(sel) {
    const food = sel.food || [], pro = sel.pro || [], flav = sel.flav || [];
    const cat = catalogOptions();
    const count = (s) => RECIPES.filter((r) => feelingMatch(r, s.food || [], s.pro || [], s.flav || [])).length;
    const mark = (list, group, selected) => list.map((o) => {
      const n = count({ food, pro, flav, [group]: [o.key] });
      const on = selected.includes(o.key);
      return { ...o, n, on, disabled: n === 0 && !on };
    });
    return {
      flav: mark(cat.flav, "flav", flav),
      pro: mark(cat.pro, "pro", pro),
      food: mark(cat.food, "food", food),
    };
  }

  // ---------- browse ----------
  function browse(f, have) {
    const ql = (f.q || "").trim();
    const miss = {};
    RECIPES.forEach((r) => { miss[r.id] = missingOf(r, have).length; });
    const list = RECIPES.filter((r) => {
      if (f.src && r.src !== f.src) return false;
      if (f.pro && !hasPro(r, f.pro)) return false;
      if (f.food && r.food !== f.food) return false;
      if (f.flav && !r.flav.includes(f.flav)) return false;
      if (!timeMatches(r, f.time)) return false;
      if (ql && !queryMatchesRecipe(r, ql)) return false;
      return true;
    }).sort((a, b) => (f.sort === "ready" ? miss[a.id] - miss[b.id] : f.sort === "time" ? (a.min == null ? 999 : a.min) - (b.min == null ? 999 : b.min) : f.sort === "az" ? 0 : b.n - a.n || (b.hof ? 1 : 0) - (a.hof ? 1 : 0)) || a.t.localeCompare(b.t));
    return { list, miss };
  }

  // ---------- shopping list for one or more recipes ----------
  function shopping(ids, have) {
    const recs = ids.map((id) => BY_ID[id]).filter(Boolean);
    const agg = new Map(); const onHand = new Set();
    recs.forEach((x) => needsOf(x, have).forEach((n) => {
      if (have(n.key)) { onHand.add(n.key); return; }
      const a = agg.get(n.key) || { key: n.key, parts: new Map(), raw: [], for: new Set(), blends: new Set() };
      a.for.add(x.t);
      if (n.blend) a.blends.add(n.blend);
      if (n.qty) {
        const p = parseQty(n.qty);
        if (p) a.parts.set(p.unit, (a.parts.get(p.unit) || 0) + p.n); else a.raw.push(n.qty);
      }
      agg.set(n.key, a);
    }));
    const items = Array.from(agg.values()).sort((a, b) => a.key.localeCompare(b.key)).map((a) => {
      const amt = [...Array.from(a.parts.entries()).map(([u, n]) => fmtQty(n, u)), ...a.raw].join(" + ");
      return { item: a.key.charAt(0).toUpperCase() + a.key.slice(1), amt: amt || "as needed", for: Array.from(a.for), blends: Array.from(a.blends) };
    });
    const text = items.map((s) => `- ${s.item}: ${s.amt}${s.blends.length ? ` (spice for ${s.blends.join(", ")})` : ""}`).join("\n");
    return { items, onHandCount: onHand.size, text, recipes: recs };
  }

  function ranked(have, limit, query) {
    const src = (query && String(query).trim()) ? RECIPES.filter((r) => queryMatchesRecipe(r, query)) : RECIPES;
    return src.map((x) => ({ x, miss: missingOf(x, have) }))
      .sort((a, b) => a.miss.length - b.miss.length || b.x.n - a.x.n || a.x.t.localeCompare(b.x.t)).slice(0, limit || 12);
  }

  function allIngredientKeys() {
    const ks = [];
    RECIPES.forEach((x) => x.ing.forEach((i) => { const k = keyOf(i); if (!k.startsWith("blend:") && !STAPLES.has(k)) ks.push(k); }));
    BLENDS.forEach((b) => { b.comps.forEach((c) => { const k = keyOf(c); if (!STAPLES.has(k)) ks.push(k); }); ks.push(b.name.toLowerCase()); });
    return Array.from(new Set(ks)).sort();
  }

  // ---------- spice pantry ----------
  const TIERS = ["Core: buy first", "Nice to have", "Rarely used"];
  function spicePantry() {
    const kit = RECIPES.filter((r) => r.src === "Blue Apron" || r.src === "HelloFresh");
    const use = new Map();
    kit.forEach((r) => {
      const keys = r.ing.map(keyOf);
      const bids = keys.filter((k) => k.startsWith("blend:")).map((k) => k.slice(6));
      const direct = new Set(keys);
      BLENDS.forEach((b) => b.comps.forEach((c) => {
        const k = keyOf(c);
        if (FRESH_IN_BLENDS.has(k)) return;
        if (!bids.includes(b.id) && !direct.has(k)) return;
        const u = use.get(k) || { label: c[1], recs: new Set(), favs: new Set(), blends: new Set() };
        u.recs.add(r.id);
        if (r.n >= 2) u.favs.add(`${r.t} (${r.n}×)`);
        if (bids.includes(b.id)) u.blends.add(b.name.replace("HelloFresh ", ""));
        use.set(k, u);
      }));
    });
    return Array.from(use.entries()).map(([key, u]) => {
      const n = u.recs.size; const fav = u.favs.size > 0;
      const tier = n >= 7 || (fav && n >= 4) ? TIERS[0] : n >= 3 || fav ? TIERS[1] : TIERS[2];
      return { key, label: u.label, n, favs: Array.from(u.favs), blends: Array.from(u.blends), tier };
    }).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }
  function spiceText(rows) {
    return TIERS.map((t) => `${t.toUpperCase()}\n` + rows.filter((s) => s.tier === t).map((s) => `- ${s.label} (${s.n} recipe${s.n === 1 ? "" : "s"}${s.favs.length ? ", ⭐ favorite" : ""})`).join("\n")).join("\n\n");
  }
  const blendUsedIn = (b) => RECIPES.filter((x) => x.ing.some((i) => keyOf(i) === "blend:" + b.id));

  // ---------- taste profile (weighted by times ordered) ----------
  function taste(view) {
    const mains = RECIPES.filter((x) => !NON_MAIN.has(x.food));
    const weigh = (f, xs) => {
      const m = new Map();
      xs.forEach((x) => f(x).forEach((k) => m.set(k, (m.get(k) || 0) + x.n)));
      return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
    };
    if (view === "flavor") return weigh((x) => x.flav, mains).map(([k, v]) => [k, v, FLAV_EMOJI[k] || ""]);
    if (view === "protein") return weigh((x) => DATA.proteins.map((p) => p[0]).filter((p) => hasPro(x, p)), mains).map(([k, v]) => [k, v, PRO_EMOJI[k] || ""]);
    return weigh((x) => [x.food], RECIPES).map(([k, v]) => [k, v, FOOD_EMOJI[k] || ""]);
  }

  return {
    DATA, RECIPES, BLENDS, BLEND_BY_ID, BY_ID, STAPLES, TIERS, FOOD_EMOJI, FLAV_EMOJI, PRO_EMOJI,
    norm, keyOf, isOptional, hasPro, parseQty, fmtNum, fmtQty, haveFn, needsOf, missingOf, layoutTree, classifyOp,
    catEmoji, proEmoji, recipeEmoji, blendIdsOf, feeling, browse, shopping, ranked, allIngredientKeys,
    spicePantry, spiceText, blendUsedIn, taste, catalogOptions, feelingChips, timeMatches, TIME_OPTS,
    words, stemWord, queryMatchesText, queryMatchesRecipe, queryMatchesKey, recipeSearchText,
    cleanNotes, combineNotes, addUserNote, removeUserNote,
  };
});
