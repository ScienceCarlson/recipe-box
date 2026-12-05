# 🍳 Carlson Recipe Box

The Carlson family's recipes as a small static website: family recipe docs, Blue Apron and HelloFresh favorites, copycat spice blends, a "what can I make with what's on hand" helper and a shopping list.

- **Live site:** https://sciencecarlson.github.io/recipe-box/
- Plain HTML/CSS/JS, no build step. Hosted on GitHub Pages from `main` (root).
- All recipe content lives in **`data.js`**; edit that file and push to update the site.
- On-hand items and the shopping list are saved in each browser's localStorage (per device).

Files: `index.html`, `styles.css`, `logic.js` (pure logic, testable with node), `app.js` (UI + hash routes), `data.js` (recipes, blends, taste notes), `manifest.webmanifest` + `icons/` (Add to Home Screen).

Test: `node tests/logic.test.js`
