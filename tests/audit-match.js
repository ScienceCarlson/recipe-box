// Audit common single-word searches. Run: node tests/audit-match.js
global.window = global; global.self = global;
require("../data.js");
const RB = require("../logic.js")(global.RECIPE_DATA);
const have = RB.haveFn([], true);
const words = ["ham", "egg", "rice", "corn", "oil", "pea", "bean", "cheese", "chicken", "beef", "pork", "butter", "lime", "salt"];

function hits(q) {
  return RB.browse({ q, sort: "az" }, have).list.map((r) => {
    const ing = r.ing.map((i) => `${i[0] || ""} ${i[1]}`.trim());
    const why = ing.filter((t) => RB.queryMatchesText(q, t));
    const inTitle = RB.queryMatchesText(q, `${r.t} ${r.sub || ""}`);
    return { t: r.t, why: why.length ? why : (inTitle ? ["(title/subtitle)"] : ["(? elsewhere)"]), n: r.id };
  });
}

const flagged = [];
for (const q of words) {
  const list = hits(q);
  console.log("\n=== " + q + " (" + list.length + " recipes) ===");
  list.forEach((h) => console.log("  -", h.t, "←", h.why.join("; ")));
}

// Built-in implausible checks we treat as failures if they appear
const bad = [
  ["ham", /pistachio|beer bread/i],
  ["pea", /peach|peanut|pear /i],
  ["corn", /cornstarch/i],
  ["rice", /rice vinegar/i],
];
let failed = 0;
for (const [q, re] of bad) {
  const list = hits(q);
  const wrong = list.filter((h) => re.test(h.t) && !h.why.some((w) => RB.queryMatchesText(q, w) && !re.test(w)));
  // flag if recipe title matches the implausible pattern and the only reasons are not a real token of q...
  const sus = list.filter((h) => re.test(h.t + " " + h.why.join(" ")));
  // tighter: flag recipes whose title or reasons match the implausible item
  const hit = list.filter((h) => re.test(h.t) || h.why.some((w) => re.test(w) && !new RegExp("\\b" + q + "s?\\b", "i").test(w.replace(/cornstarch/i, "X"))));
  if (q === "ham") {
    const badHits = list.filter((h) => /pistachio|beer bread/i.test(h.t));
    if (badHits.length) { console.log("FLAG ham:", badHits.map(h=>h.t)); failed++; }
  }
  if (q === "pea") {
    const badHits = list.filter((h) => h.why.some((w) => /\bpeach|\bpeanut|\bpear\b/i.test(w)) || /peach|peanut/i.test(h.t) && !h.why.some(w => /\bpeas?\b/i.test(w)));
    if (badHits.length) { console.log("FLAG pea:", badHits.map(h=>h.t+" "+h.why)); failed++; }
  }
  if (q === "corn") {
    const onlyStarch = list.filter((h) => h.why.every((w) => /cornstarch/i.test(w)) && !h.why.some((w) => /creamed corn|\bcorn\b/i.test(w)));
    if (onlyStarch.length) { console.log("FLAG corn/starch:", onlyStarch.map(h=>h.t)); failed++; }
  }
  if (q === "rice") {
    const onlyVin = list.filter((h) => h.why.every((w) => /rice vinegar/i.test(w)) && !listReasonHasRice(h));
    if (onlyVin.length) { console.log("FLAG rice vinegar:", onlyVin.map(h=>h.t)); failed++; }
  }
}
function listReasonHasRice(h) {
  return h.why.some((w) => /\brice\b/i.test(w) && !/vinegar/i.test(w));
}
console.log(failed ? "\n" + failed + " flag group(s)" : "\nNo implausible flags in the built-in checks.");
process.exit(failed ? 1 : 0);
