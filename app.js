/* Carlson Recipe Box — UI. Plain JS, hash routes: #/  #/browse  #/recipe/<id>  #/pantry  #/shopping  #/spices  #/taste  #/fix */
(function () {
  "use strict";
  const RB = window.RB, D = RB.DATA;
  const $app = document.getElementById("app");
  const STORE_KEY = "carlson-recipe-box-v1";

  // ---------- state (saved on this device) ----------
  const state = { pantry: ["mashed potatoes"], staples: true, plan: [], feel: { food: [], pro: [], flav: [] }, showAll: false,
    browse: { q: "", food: "", pro: "", flav: "", src: "", time: "any", sort: "fav" }, taste: "food", pFilter: "", blendSel: "southwest" };
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (v) {
      if (Array.isArray(v.pantry)) state.pantry = v.pantry.filter((x) => typeof x === "string");
      if (typeof v.staples === "boolean") state.staples = v.staples;
      if (Array.isArray(v.plan)) state.plan = v.plan.filter((x) => typeof x === "string" && RB.BY_ID[x]);
      if (v.feel && typeof v.feel === "object") ["food", "pro", "flav"].forEach((k) => { if (Array.isArray(v.feel[k])) state.feel[k] = v.feel[k].filter((x) => typeof x === "string"); });
    }
  } catch (e) { /* storage blocked */ }
  const NOTES_KEY = "carlson-recipe-box-notes-v1"; // { "<recipeId>": ["user note", ...] }, this device only
  let userNotes = {};
  try { const v = JSON.parse(localStorage.getItem(NOTES_KEY) || "{}"); if (v && typeof v === "object" && !Array.isArray(v)) userNotes = v; } catch (e) { /* storage blocked */ }
  const saveNotes = () => { try { localStorage.setItem(NOTES_KEY, JSON.stringify(userNotes)); } catch (e) { /* ignore */ } };

  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ pantry: state.pantry, staples: state.staples, plan: state.plan, feel: state.feel })); } catch (e) { /* ignore */ } };
  const have = () => RB.haveFn(state.pantry, state.staples);
  const pantrySet = () => new Set(state.pantry.map(RB.norm));

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const attr = esc;
  const rlink = (id) => `#/recipe/${encodeURIComponent(id)}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : /(s|sh|ch|x)$/.test(w) ? "es" : "s"}`;
  function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 1800); }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("📋 Copied!"); return; } catch (e) { /* fallback */ }
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("📋 Copied!"); } catch (e) { toast("Couldn't copy — select the text instead"); }
    ta.remove();
  }
  const COPY = {}; let copySeq = 0;
  const copyBtn = (text, label) => { const id = "c" + (++copySeq); COPY[id] = text; return `<button class="btn" data-copy="${id}">📋 ${esc(label || "Copy list")}</button>`; };

  function srcPill(src) {
    if (src === "Blue Apron") return `<span class="pill p-ba">💙 Blue Apron</span>`;
    if (src === "HelloFresh") return `<span class="pill p-hf">🌱 HelloFresh</span>`;
    if (src === "Web") return `<span class="pill p-web">🌐 Web</span>`;
    return `<span class="pill p-family">🏠 Family</span>`;
  }
  function timePill(r) {
    const m = r.min; const c = m == null ? "t-none" : m <= 30 ? "t-quick" : m <= 45 ? "t-mid" : m <= 60 ? "t-hour" : "t-long";
    return `<span class="pill ${c}">⏱️ ${esc(r.time || "time not listed")}</span>`;
  }
  const foodPill = (r) => (r.food === "Spice Mixes" ? `<span class="pill p-spice">🧂 Spice Mixes</span>` : "");
  const favPills = (r) => (r.n >= 2 ? `<span class="pill p-fav">⭐ Favorite · ordered ${r.n}×</span>` : "") + (r.hof ? `<span class="pill p-hof">🏆 Hall of Fame</span>` : "");
  const flavText = (r) => r.flav.map((f) => `${RB.FLAV_EMOJI[f] || ""} ${esc(f)}`).join(" · ");

  function card(r, miss, opts) {
    opts = opts || {};
    return `<a class="card${opts.best ? " best" : ""}" href="${rlink(r.id)}">
      <div class="title">${opts.best ? "🏅 " : ""}${RB.recipeEmoji(r)} ${esc(r.t)}</div>
      ${r.sub ? `<div class="sub">${esc(r.sub)}</div>` : ""}
      <div class="pills">${favPills(r)}${srcPill(r.src)}${foodPill(r)}${timePill(r)}</div>
      <div class="meta">${r.pro ? esc(r.pro) + " · " : ""}${esc(r.food)}${r.flav.length ? " · " + flavText(r) : ""}</div>
      <div class="meta ${miss === 0 ? "need0" : "needn"}">${miss === 0 ? "✅ Everything on hand" : `🛒 ${miss} to buy`}${r.fix && r.fix.length ? " · 🛠️ needs a fix" : ""}</div>
    </a>`;
  }
  const chip = (label, on, data, cls, extra) => {
    const off = extra && extra.disabled;
    const n = extra && extra.n != null ? ` <span class="n">(${extra.n})</span>` : "";
    return `<button type="button" class="chip ${cls || ""}${on ? " on" : ""}${off ? " off" : ""}" ${data} aria-pressed="${on}"${off ? " disabled" : ""}>${label}${n}</button>`;
  };

  // ---------- CFE table ----------
  function cfeTable(ing, tree, final, copycat) {
    const rows = RB.layoutTree(ing.length, tree);
    const body = rows.map((cells) => "<tr>" + cells.map((c) => {
      if (c.kind === "leaf") {
        const i = ing[c.idx]; const isBlend = RB.keyOf(i).startsWith("blend:");
        return `<td class="leaf${isBlend ? " blendrow" : ""}" colspan="${c.cs}">${i[0] ? `<span class="amt">${esc(i[0])}</span> ` : ""}${esc(i[1])}${isBlend ? `<span class="bl">◆ see dropdown above</span>` : ""}</td>`;
      }
      if (c.kind === "op") return `<td class="op k-${RB.classifyOp(c.text)}" rowspan="${c.rs}" colspan="${c.cs}">${esc(c.text)}</td>`;
      return `<td class="final k-rest" rowspan="${c.rs}">${esc(final)}</td>`;
    }).join("") + "</tr>").join("");
    return `<div class="cfe-wrap${copycat ? " copycat" : ""}"><table class="cfe"><tbody>${body}</tbody></table></div>`;
  }
  const LEGEND = `<div class="legend"><span class="pill k-prep">🔪 Prep / chop</span><span class="pill k-mix">🥣 Mix</span><span class="pill k-cook">🔥 Cook / heat</span><span class="pill k-bake">♨️ Bake / roast</span><span class="pill k-rest">🍽️ Rest / serve</span></div>`;
  const statusPill = (s) => `<span class="status ${s === "Printed on card" ? "s-printed" : s === "Published by HelloFresh" ? "s-published" : "s-estimated"}">${esc(s)}</span>`;
  function blendBody(b) {
    const tree = [b.op, ...b.comps.map((_c, i) => i)];
    return `<p class="small">${statusPill(b.status)} ${esc(b.note)}</p>${cfeTable(b.comps, tree, b.name, true)}`;
  }
  // Spices page: the selected blend stays expanded.
  function blendBox(b) {
    return `<div class="blendbox"><h3>◆ ${esc(b.name)} copycat <span class="muted small">makes ${esc(b.makes)}</span></h3>
      ${blendBody(b)}</div>`;
  }
  // Recipe page: optional dropdown, collapsed until tapped.
  function blendDropdown(b) {
    return `<details class="blendbox"><summary><span class="chev" aria-hidden="true"></span><span class="blendtitle">🧂 How to make: ${esc(b.name)} <span class="muted small">(makes ${esc(b.makes)})</span></span><span class="tapcue small">Tap for recipe</span></summary>
      ${blendBody(b)}</details>`;
  }
  function shopTable(items) {
    if (!items.length) return `<div class="callout good"><b>✅ Everything is on hand.</b></div>`;
    return `<div class="scroll"><table class="list"><thead><tr><th>Item</th><th>Amount</th><th>For</th></tr></thead><tbody>${items.map((s) =>
      `<tr><td>${esc(s.item)}${s.blends.length ? ` <span class="pill p-web">🧂 ${esc(s.blends.join(", "))}</span>` : ""}</td><td>${esc(s.amt)}</td><td class="muted small">${esc(s.for.join(", "))}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function notesSection(r) {
    const n = RB.combineNotes(r, userNotes);
    const has = n.count > 0;
    const items = [
      ...n.permanent.map((t) => `<li class="note perm"><span class="note-text">📌 ${esc(t)}</span></li>`),
      ...n.user.map((t, i) => `<li class="note mine"><span class="note-text">✏️ ${esc(t)}</span><button type="button" class="note-del noprint" data-note-del="${i}" data-id="${attr(r.id)}" aria-label="Delete this note" title="Delete this note">✕</button></li>`),
    ].join("");
    return `<section class="notes${has ? " has" : " empty"}" aria-label="Notes">
      <div class="notes-head">📝 Notes${has ? ` <span class="muted small">(${n.count})</span>` : ""}</div>
      ${has ? `<ul class="note-list">${items}</ul>` : ""}
      <div class="addrow noprint"><input type="text" id="noteInput" maxlength="300" placeholder="${has ? "Add another note…" : "Add a note for next time…"}" autocomplete="off" enterkeyhint="done" aria-label="New note"><button type="button" class="btn" data-act="add-note" data-id="${attr(r.id)}">➕ Add</button></div>
    </section>`;
  }

  // ---------- views ----------
  function viewFeeling() {
    const f = state.feel; const h = have(); const ps = pantrySet();
    const res = RB.feeling(f, h);
    const any = f.food.length + f.pro.length + f.flav.length;
    const label = [...f.flav, ...f.pro.map((p) => p.toLowerCase()), ...f.food].join(", ");
    const shown = state.showAll ? res.matches : res.matches.slice(0, 9);
    const best = res.best;
    const chips = RB.feelingChips(f);
    const feelChip = (c, group) => chip(`${c.emoji} ${esc(c.key)}`, c.on, `data-feel="${group}" data-v="${attr(c.key)}"`, "big", c);
    let out = `<section class="panel hero"><h1>😋 I'm feeling like eating…</h1>
      <div class="step"><span class="num">1</span> Tap anything that sounds good ${any ? `<button class="btn quiet small" data-act="feel-reset">↺ Reset</button>` : ""}</div><p class="small muted">Pick a few to widen the search. Grey chips with (0) wouldn't match anything with what you've already picked.</p>
      <div class="chiplabel">Flavor</div><div class="chips">${chips.flav.map((c) => feelChip(c, "flav")).join("")}</div>
      <div class="chiplabel">Protein</div><div class="chips">${chips.pro.map((c) => feelChip(c, "pro")).join("")}</div>
      <div class="chiplabel">Food type</div><div class="chips">${chips.food.map((c) => feelChip(c, "food")).join("")}</div>
    </section>`;
    if (!res.matches.length) return out + `<div class="callout info"><b>Nothing matches all of those yet.</b>Tap a chip again to remove it.</div>`;
    out += `<section class="panel"><div class="step"><span class="num">2</span> ${plural(res.matches.length, "dish")} ${label ? "match " + esc(label) : "to choose from"} — favorites first</div>
      <p class="small muted">Dinners show first. Sides, breakfast, desserts and spice mixes appear when you pick their food type, or a flavor they have — like sweet.</p>
      <div class="grid">${shown.map((r) => card(r, res.miss[r.id], { best: best && r.id === best.id })).join("")}</div>
      ${res.matches.length > 9 ? `<p><button class="btn" data-act="show-all">${state.showAll ? "Show fewer" : `Show all ${res.matches.length}`}</button></p>` : ""}
      <div class="step"><span class="num">3</span> Tap what you already have</div>
      <p class="small muted">The ingredients these dishes use most. Saved on this device. Manage the full list on <a href="#/pantry">🧺 On hand</a>.</p>
      <div class="chips">${res.keys.map((k) => chip(esc(k), false, `data-pantry="${attr(k)}"`, "small" + (ps.has(RB.norm(k)) ? " have" : ""))).join("")}</div>
      ${addRow()}`;
    if (best) {
      const why = best.n >= 2 ? `You've ordered it ${best.n}×. ` : best.hof ? "A HelloFresh Hall of Fame card. " : "";
      const shop = RB.shopping([best.id], h);
      out += `<div class="step"><span class="num">4</span> Best match</div>
        <div class="callout"><b>🏅 ${esc(best.t)}</b>${esc(why)}${res.bestMissing.length === 0 ? "Everything is on hand! 🎉" : `${plural(res.bestMissing.length, "thing")} to buy.`} <span class="small muted">Ranked by how often you've ordered it, flavor match, then the fewest items to buy.</span></div>
        <div class="row"><a class="btn primary" href="${rlink(best.id)}">📖 Open recipe</a><button class="btn" data-plan="${attr(best.id)}">${state.plan.includes(best.id) ? "✓ On shopping list" : "➕ Add to shopping list"}</button></div>
        ${shop.items.length ? `<div class="step"><span class="num">5</span> What to buy for ${esc(best.t)}</div>
        <p class="small muted">Spice packets are broken out into the jars that make the copycat; skip any you already have.</p>
        ${shopTable(shop.items)}<pre class="copy">${esc(shop.text)}</pre>${copyBtn(shop.text, "Copy what to buy")}` : ""}`;
    }
    return out + `</section>`;
  }

  function addRow() {
    return `<div class="addrow"><input type="text" id="addItem" list="allKeys" placeholder="Type an item you have, e.g. cheddar" autocomplete="off" enterkeyhint="done"><button class="btn" data-act="add-item">➕ Add</button></div>
      <datalist id="allKeys">${RB.allIngredientKeys().map((k) => `<option value="${attr(k)}">`).join("")}</datalist>`;
  }

  function viewBrowse() {
    const b = state.browse; const h = have();
    const { list, miss } = RB.browse(b, h);
    const opts = RB.catalogOptions();
    const sel = (key, label, choices) => `<label>${label}<select data-browse="${key}">${choices.map(([v, l]) => `<option value="${attr(v)}"${b[key] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
    return `<section class="panel"><h1>🔍 Browse recipes</h1>
      <div class="filters">
        <label class="wide">Search<input type="search" id="q" value="${attr(b.q)}" placeholder="Name or ingredient, e.g. ground beef" autocomplete="off"></label>
        ${sel("food", "Food type", [["", "All food types"], ...opts.food.map((o) => [o.key, `${o.emoji} ${o.key}`])])}
        ${sel("pro", "Protein", [["", "All proteins"], ...opts.pro.map((o) => [o.key, `${o.emoji} ${o.key}`])])}
        ${sel("flav", "Flavor", [["", "Any flavor"], ...opts.flav.map((o) => [o.key, `${o.emoji} ${o.key}`])])}
        ${sel("src", "Source", [["", "All sources"], ...opts.src.map((o) => [o.key, o.label])])}
        ${sel("time", "Time", opts.time.map((o) => [o.value, o.label]))}
        ${sel("sort", "Sort", [["fav", "⭐ Favorites first"], ["az", "A to Z"], ["ready", "🛒 Fewest to buy"], ["time", "⏱️ Quickest"]])}
      </div>
      <p class="small muted" id="count">${list.length} of ${RB.RECIPES.length} recipes</p>
      <div class="grid" id="results">${list.map((r) => card(r, miss[r.id])).join("")}</div></section>`;
  }

  function usedInPanel(r) {
    if (!r.makesBlend || !RB.BLEND_BY_ID[r.makesBlend]) return "";
    const used = RB.blendUsedIn(RB.BLEND_BY_ID[r.makesBlend]).filter((x) => x.id !== r.id)
      .sort((a, b) => (b.n >= 2) - (a.n >= 2) || a.t.localeCompare(b.t));
    return `<section class="usedin" aria-label="Used in recipes"><h2>🔗 Used in ${used.length} recipe${used.length === 1 ? "" : "s"}</h2>
      <ul class="usedin-list">${used.map((x) => `<li><a href="${rlink(x.id)}">${RB.recipeEmoji(x)} ${esc(x.t)}</a>${x.n >= 2 ? ` <span class="pill p-fav">⭐ Favorite · ordered ${x.n}×</span>` : ""}</li>`).join("")}</ul></section>`;
  }

  function viewRecipe(id) {
    const r = RB.BY_ID[id];
    if (!r) return `<section class="panel"><h1>🤔 Recipe not found</h1><p>That link doesn't match a recipe anymore. <a href="#/browse">Browse all recipes</a>.</p></section>`;
    const h = have(); const miss = RB.missingOf(r, h).length; const inPlan = state.plan.includes(r.id);
    const blends = RB.blendIdsOf(r).map((b) => RB.BLEND_BY_ID[b]);
    const shop = RB.shopping([r.id], h);
    const prop = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : "");
    return `<article class="panel"><div class="dhead"><h1>${RB.recipeEmoji(r)} ${esc(r.t)}</h1>
        <div class="row noprint"><button class="btn ${inPlan ? "quiet" : "primary"}" data-plan="${attr(r.id)}">${inPlan ? "✓ On shopping list" : "➕ Add to shopping list"}</button><button class="btn quiet" data-act="share" data-id="${attr(r.id)}">🔗 Copy link</button></div></div>
      ${r.sub ? `<p class="muted">${esc(r.sub)}</p>` : ""}
      <div class="pills">${favPills(r)}${srcPill(r.src)}${foodPill(r)}${timePill(r)}</div>
      ${notesSection(r)}
      <dl class="props">
        ${prop(r.makesBlend ? "Makes" : "Serves", esc(r.serv || ""))}
        ${prop("Food type", `${RB.catEmoji(r)} ${esc(r.food)}`)}
        ${prop("Protein", r.pro ? `${RB.proEmoji(r)} ${esc(r.pro)}` : "")}
        ${prop("Flavors", flavText(r))}
        ${prop("To buy", miss === 0 ? "✅ Nothing — everything is on hand" : `🛒 ${plural(miss, "item")} (list below)`)}
        ${prop("Open", r.links.length ? `<span class="links">${r.links.map((l) => `<a class="btn quiet small" href="${attr(l.href)}" target="_blank" rel="noopener">↗ ${esc(l.label)}</a>`).join("")}</span>` : "")}
      </dl>
      ${r.tip ? `<div class="callout"><b>💡 Tip</b>${esc(r.tip)}</div>` : ""}
      ${r.fix && r.fix.length ? `<div class="callout warn"><b>🛠️ Incomplete in the source</b>${esc(r.fix.join(" "))}${r.guess ? ` My guess, shown in the table: ${esc(r.guess.join(" "))}` : ""}</div>` : r.guess && r.guess.length ? `<div class="callout info"><b>✏️ Filled in</b>${esc(r.guess.join(" "))}</div>` : ""}
      ${blends.map(blendDropdown).join("")}
      <h2>📐 The recipe at a glance</h2>
      <p class="small muted">Read left to right: ingredients on the left, then each step joins the rows it spans, ending with the finished dish. On a phone, swipe the table sideways — the ingredient column stays put.</p>
      ${LEGEND}${cfeTable(r.ing, r.tree, r.t, false)}
      <h2>📝 ${r.src === "HelloFresh" && r.serv && String(r.serv).startsWith("2") ? "Steps from the card (lightly shortened, 2-serving amounts)" : "Original steps"}</h2>
      <ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      ${usedInPanel(r)}
      <h2>🛒 What to buy</h2>
      <p class="small muted">${shop.onHandCount} item${shop.onHandCount === 1 ? "" : "s"} already on hand are left off. Set what you have on <a href="#/pantry">🧺 On hand</a>.</p>
      ${shopTable(shop.items)}${shop.items.length ? copyBtn(shop.text) : ""}
    </article>`;
  }

  function viewPantry() {
    const h = have(); const ps = pantrySet();
    const pf = state.pFilter.trim().toLowerCase();
    const sugg = RB.allIngredientKeys().filter((k) => !ps.has(RB.norm(k)) && (!pf || RB.queryMatchesKey(k, pf))).slice(0, pf ? 60 : 30);
    const rk = RB.ranked(h, pf ? 40 : 12, pf || undefined);
    return `<section class="panel"><h1>🧺 What's on hand</h1>
      <p class="muted small">Tap a green item to remove it. Saved on this device only (each phone keeps its own list).</p>
      <div class="chips">${state.pantry.length ? state.pantry.map((k) => chip(`✓ ${esc(k)}`, false, `data-pantry="${attr(k)}"`, "have")).join("") : `<span class="muted">Nothing yet.</span>`}</div>
      ${state.pantry.length ? `<button class="btn quiet small" data-act="clear-pantry">🧹 Clear all</button>` : ""}
      <h3>Add items</h3>
      <label class="toggle"><input type="checkbox" id="staples" ${state.staples ? "checked" : ""}> Count salt, pepper, olive oil, water and cooking spray as on hand</label>
      <input type="search" id="pfilter" value="${attr(state.pFilter)}" placeholder="Type to find or add, e.g. cheddar" autocomplete="off" enterkeyhint="done">
      <div class="chips" id="sugg">${sugg.map((k) => chip(`+ ${esc(k)}`, false, `data-pantry="${attr(k)}"`, "small")).join("")}</div>
      ${pf && !ps.has(RB.norm(pf)) ? `<button class="btn" data-act="add-filter">➕ Add “${esc(pf)}”</button>` : ""}
    </section>
    <section class="panel"><h2>🍽️ ${pf ? `Recipes that use “${esc(pf)}”` : "What can I make now?"}</h2>
      <p class="small muted">${pf ? `Only recipes whose ingredients or title include “${esc(pf)}” as a whole word. ` : ""}Fewest items to buy first, then favorites.</p>
      ${rk.length ? `<div class="scroll"><table class="list"><thead><tr><th>Recipe</th><th class="num">To buy</th><th>Missing</th></tr></thead><tbody>
      ${rk.map((o) => `<tr><td><a href="${rlink(o.x.id)}">${RB.recipeEmoji(o.x)} ${esc(o.x.t)}</a>${o.x.n >= 2 ? " ⭐" : ""}</td><td class="num">${o.miss.length}</td><td class="small muted">${esc(o.miss.slice(0, 5).map((n) => n.key).join(", "))}${o.miss.length > 5 ? "…" : ""}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="callout info"><b>No recipes match “${esc(pf)}”.</b>Try another word, or clear the box to see what’s closest with what’s on hand.</div>`}</section>`;
  }

  function viewShopping() {
    const h = have();
    if (!state.plan.length) return `<section class="panel"><h1>🛒 Shopping list</h1><div class="callout info"><b>Your list is empty.</b>Open any recipe and tap “➕ Add to shopping list”. Add several to combine them into one list.</div><p><a class="btn primary" href="#/">😋 Find something to make</a></p></section>`;
    const s = RB.shopping(state.plan, h);
    return `<section class="panel"><h1>🛒 Shopping list</h1>
      <p class="muted">For: ${s.recipes.map((r) => `<a href="${rlink(r.id)}">${esc(r.t)}</a> <button class="chip small" data-plan="${attr(r.id)}" title="Remove">✕</button>`).join(" ")}</p>
      <p class="small muted">${s.onHandCount} item${s.onHandCount === 1 ? "" : "s"} already on hand are left off. Copycat blends are broken out into their spices.</p>
      ${shopTable(s.items)}
      ${s.items.length ? `<pre class="copy">${esc(s.text)}</pre><div class="row">${copyBtn(s.text)}<button class="btn quiet" data-act="clear-plan">🧹 Clear list</button></div>` : `<button class="btn quiet" data-act="clear-plan">🧹 Clear list</button>`}
    </section>`;
  }

  function viewSpices() {
    const rows = RB.spicePantry(); const text = RB.spiceText(rows);
    const tierIcon = { "Core: buy first": "🟢", "Nice to have": "🟡", "Rarely used": "⚪" };
    const used = (b) => RB.blendUsedIn(b);
    return `<section class="panel"><h1>🧂 Spice pantry</h1>
      <p class="muted">The ${rows.length} store-bought spices and jars that recreate every Blue Apron and HelloFresh packet in the box. <b>Recipes</b> = meal-kit recipes that use it, inside a packet or on its own. ⭐ = a recipe you've ordered more than once needs it.</p>
      ${RB.TIERS.map((t) => { const tr = rows.filter((s) => s.tier === t); return `<div class="tier">${tierIcon[t]} ${esc(t)} <span class="muted small">(${tr.length})</span></div>
        <div class="scroll"><table class="list"><thead><tr><th>Spice or jar</th><th class="num">Recipes</th><th>Favorite</th><th>Makes</th></tr></thead><tbody>
        ${tr.map((s) => `<tr><td>${esc(s.label)}</td><td class="num">${s.n}</td><td class="small">${s.favs.length ? "⭐ " + esc(s.favs.slice(0, 2).join(", ")) + (s.favs.length > 2 ? ` +${s.favs.length - 2}` : "") : ""}</td><td class="small muted">${esc(s.blends.slice(0, 3).join(", "))}${s.blends.length > 3 ? ` +${s.blends.length - 3}` : ""}</td></tr>`).join("")}
        </tbody></table></div>`; }).join("")}
      <h3>Copy the whole list</h3><pre class="copy">${esc(text)}</pre>${copyBtn(text, "Copy spice list")}
      <p class="small muted">Fresh items inside a few packets (sour cream, mayo, butter, Parmesan, tomato paste) are left off; they show up on each recipe's shopping list.</p>
    </section>
    <section class="panel" id="blends"><h2>🌶️ Spice packet copycats</h2>
      <p class="small muted">${statusPill("Printed on card")} the card lists the ingredients; amounts are my estimate. ${statusPill("Published by HelloFresh")} HelloFresh lists the ingredients. ${statusPill("Estimated")} I worked out both.</p>
      <div class="scroll"><table class="list"><thead><tr><th>Packet</th><th>Status</th><th>Used in</th></tr></thead><tbody>
      ${D.blends.map((b) => `<tr><td><a href="#/spices/${attr(b.id)}">${esc(b.name)}</a></td><td>${statusPill(b.status)}</td><td class="small">${used(b).map((x) => `<a href="${rlink(x.id)}">${esc(x.t)}</a>${x.n >= 2 ? " ⭐" : ""}`).join(", ")}</td></tr>`).join("")}
      </tbody></table></div>
      <label class="filters"><span>Show copycat</span><select id="blendSel">${D.blends.map((b) => `<option value="${attr(b.id)}"${state.blendSel === b.id ? " selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>
      <div id="blendOne">${blendBox(RB.BLEND_BY_ID[state.blendSel] || D.blends[0])}</div>
    </section>`;
  }

  function viewTaste() {
    const data = RB.taste(state.taste); const max = Math.max(1, ...data.map((d) => d[1]));
    const seg = [["food", "🍽️ Food type"], ["flavor", "😋 Flavor"], ["protein", "🍗 Protein"]];
    return `<section class="panel"><h1>📊 Our taste profile</h1>
      <div class="seg" role="tablist">${seg.map(([v, l]) => `<button class="${state.taste === v ? "on" : ""}" data-taste="${v}" role="tab" aria-selected="${state.taste === v}">${l}</button>`).join("")}</div>
      <div class="bars" role="img" aria-label="Taste profile bar chart">${data.map(([k, v, e]) => `<div class="bar"><span class="lab">${e} ${esc(k)}</span><span class="track"><span class="fill" style="width:${Math.max(6, (v / max) * 100).toFixed(1)}%">${v}</span></span></div>`).join("")}</div>
      <p class="small muted">Counts are weighted by how many times you ordered each recipe; flavor and protein count dinners only.</p>
      <h2>What we've noticed</h2><ul class="notes">${D.tasteNotes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
      <h2>🆕 Dishes to try next</h2><ul class="notes">${D.tryNext.map((n) => `<li>${esc(n.charAt(0).toUpperCase() + n.slice(1))}</li>`).join("")}</ul>
    </section>`;
  }

  function viewFix() {
    const list = RB.RECIPES.filter((x) => x.fix && x.fix.length);
    return `<section class="panel"><h1>🛠️ Recipes to fix</h1>
      <p class="muted">${plural(list.length, "recipe")} had missing amounts or steps in the source. I filled in the gaps and marked them on each recipe. Message Recipe Bot with corrections and the site gets updated.</p>
      <div class="scroll"><table class="list"><thead><tr><th>Recipe</th><th>What's missing</th></tr></thead><tbody>
      ${list.map((x) => `<tr><td><a href="${rlink(x.id)}">${RB.recipeEmoji(x)} ${esc(x.t)}</a></td><td class="small">${esc(x.fix.join(" "))}</td></tr>`).join("")}
      </tbody></table></div></section>`;
  }

  // ---------- router ----------
  function route() {
    const hash = location.hash.replace(/^#\/?/, "");
    const [name, arg] = hash.split("/").map((x) => decodeURIComponent(x || ""));
    return { name: name || "feeling", arg };
  }
  function render(keepScroll) {
    const r = route(); const y = window.scrollY;
    Object.keys(COPY).forEach((k) => delete COPY[k]);
    let html, tab = r.name;
    if (r.name === "recipe") { html = viewRecipe(r.arg); tab = ""; }
    else if (r.name === "browse") html = viewBrowse();
    else if (r.name === "pantry") html = viewPantry();
    else if (r.name === "shopping") html = viewShopping();
    else if (r.name === "spices") { if (r.arg && RB.BLEND_BY_ID[r.arg]) state.blendSel = r.arg; html = viewSpices(); }
    else if (r.name === "taste") html = viewTaste();
    else if (r.name === "fix") html = viewFix();
    else { html = viewFeeling(); tab = "feeling"; }
    $app.innerHTML = html;
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
    const pc = document.getElementById("planCount"); pc.hidden = !state.plan.length; pc.textContent = state.plan.length;
    const rec = r.name === "recipe" && RB.BY_ID[r.arg];
    document.title = rec ? `${rec.t} · Carlson Recipe Box` : "Carlson Recipe Box";
    if (keepScroll) window.scrollTo(0, y);
    else if (r.name === "spices" && r.arg) { const el = document.getElementById("blendOne"); if (el) el.scrollIntoView(); }
    else window.scrollTo(0, 0);
    const active = document.querySelector("#tabs a.on"); if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  const rerender = () => render(true);

  function togglePantry(k) {
    const n = RB.norm(k);
    state.pantry = state.pantry.some((x) => RB.norm(x) === n) ? state.pantry.filter((x) => RB.norm(x) !== n) : [...state.pantry, k.toLowerCase()];
    save();
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button, [data-copy]"); if (!t) return;
    const d = t.dataset;
    if (d.noteDel !== undefined) {
      const list = RB.cleanNotes(userNotes[d.id]);
      const what = list[+d.noteDel];
      if (what !== undefined && confirm(`Delete this note?\n\n“${what}”`)) { userNotes = RB.removeUserNote(userNotes, d.id, +d.noteDel); saveNotes(); rerender(); }
      return;
    }
    if (d.feel) { if (t.disabled) return; const arr = state.feel[d.feel]; const i = arr.indexOf(d.v); if (i >= 0) arr.splice(i, 1); else arr.push(d.v); state.showAll = false; save(); return rerender(); }
    if (d.pantry !== undefined) { togglePantry(d.pantry); return rerender(); }
    if (d.plan) { const i = state.plan.indexOf(d.plan); if (i >= 0) { state.plan.splice(i, 1); toast("Removed from shopping list"); } else { state.plan.push(d.plan); toast("🛒 Added to shopping list"); } save(); return rerender(); }
    if (d.copy) return copy(COPY[d.copy] || "");
    if (d.taste) { state.taste = d.taste; return rerender(); }
    switch (d.act) {
      case "add-note": {
        const inp = document.getElementById("noteInput"); const v = inp ? inp.value.trim() : "";
        if (!v) { if (inp) inp.focus(); return; }
        userNotes = RB.addUserNote(userNotes, d.id, v); saveNotes(); rerender();
        toast("📝 Note saved on this device");
        return;
      }
      case "feel-reset": state.feel = { food: [], pro: [], flav: [] }; save(); return rerender();
      case "show-all": state.showAll = !state.showAll; return rerender();
      case "add-item": { const inp = document.getElementById("addItem"); const v = inp && inp.value.trim(); if (v && !pantrySet().has(RB.norm(v))) togglePantry(v); return rerender(); }
      case "add-filter": { const v = state.pFilter.trim(); if (v) togglePantry(v); state.pFilter = ""; return rerender(); }
      case "clear-pantry": if (confirm("Clear everything from the on-hand list?")) { state.pantry = []; save(); rerender(); } return;
      case "clear-plan": state.plan = []; save(); return rerender();
      case "share": { const url = location.href.split("#")[0] + rlink(d.id); if (navigator.share) navigator.share({ title: RB.BY_ID[d.id].t, url }).catch(() => {}); else copy(url); return; }
    }
  });
  let qTimer;
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "q") { state.browse.q = t.value; clearTimeout(qTimer); qTimer = setTimeout(updateBrowseResults, 120); }
    if (t.id === "pfilter") { state.pFilter = t.value; clearTimeout(qTimer); qTimer = setTimeout(() => { const pos = t.selectionStart; rerender(); const n = document.getElementById("pfilter"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } }, 150); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.browse) { state.browse[t.dataset.browse] = t.value; updateBrowseResults(); }
    if (t.id === "staples") { state.staples = t.checked; save(); rerender(); }
    if (t.id === "blendSel") { state.blendSel = t.value; document.getElementById("blendOne").innerHTML = blendBox(RB.BLEND_BY_ID[t.value]); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    if (e.target.id === "noteInput") { e.preventDefault(); document.querySelector('[data-act="add-note"]').click(); return; }
    if (e.target.id === "addItem") { e.preventDefault(); document.querySelector('[data-act="add-item"]').click(); }
    if (e.target.id === "pfilter") { e.preventDefault(); const v = state.pFilter.trim(); if (v) { togglePantry(v); state.pFilter = ""; rerender(); document.getElementById("pfilter").focus(); } }
  });
  function updateBrowseResults() {
    const { list, miss } = RB.browse(state.browse, have());
    const res = document.getElementById("results"); if (!res) return;
    res.innerHTML = list.map((r) => card(r, miss[r.id])).join("") || `<div class="callout info"><b>No recipes match.</b>Try fewer filters.</div>`;
    document.getElementById("count").textContent = `${list.length} of ${RB.RECIPES.length} recipes`;
  }

  window.addEventListener("hashchange", () => render(false));
  window.addEventListener("storage", (e) => { if (e.key === STORE_KEY || e.key === NOTES_KEY) location.reload(); });
  render(false);
})();
