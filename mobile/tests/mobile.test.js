const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const web = path.join(root, "www");
const appShell = [
  "index.html",
  "language.html",
  "home.html",
  "places.html",
  "place.html",
  "offline.html",
  "manifest.json",
  "sw.js",
  "assets/css/style.css",
  "assets/js/app.js",
  "assets/js/config.js",
  "assets/js/places.js",
  "assets/js/place.js",
  "assets/js/home.js",
  "data/places.json",
  "data/translations.json",
];

test("Capacitor web bundle contains the PWA app shell", () => {
  for (const file of appShell) {
    assert.ok(fs.existsSync(path.join(web, file)), `Missing mobile/www/${file}`);
  }
});

test("manifest and Capacitor config are valid JSON", () => {
  assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(web, "manifest.json"), "utf8")));
  assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(root, "capacitor.config.json"), "utf8")));
});
