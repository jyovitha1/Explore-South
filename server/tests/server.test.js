const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const PORT = 32123;
const BASE = `http://127.0.0.1:${PORT}`;
let server;

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(BASE + "/");
      if (r.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Server did not start");
}

before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: __dirname + "/..",
    env: { ...process.env, PORT: String(PORT), WEATHER_API_KEY: "" },
    stdio: "ignore",
  });
  await waitForServer();
});

after(() => {
  if (server) server.kill();
  const usersFile = path.join(__dirname, "..", "db", "users.json");
  const reviewsFile = path.join(__dirname, "..", "db", "reviews.json");
  let users = JSON.parse(fs.readFileSync(usersFile, "utf8"));
  users = users.filter((user) => user.name !== "Test Guest");
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
  let reviews = JSON.parse(fs.readFileSync(reviewsFile, "utf8"));
  if (reviews.coorg) {
    reviews.coorg = reviews.coorg.filter((review) => review.text !== "Automated test review");
    if (reviews.coorg.length === 0) delete reviews.coorg;
  }
  fs.writeFileSync(reviewsFile, JSON.stringify(reviews, null, 2));
});

test("serves the PWA app shell", async () => {
  for (const path of ["/", "/manifest.json", "/sw.js", "/home.html"]) {
    const r = await fetch(BASE + path);
    assert.equal(r.status, 200, path);
  }
});

test("guest login and authenticated review flow", async () => {
  const login = await fetch(BASE + "/api/auth/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Test Guest" }),
  });
  assert.equal(login.status, 200);
  const auth = await login.json();
  assert.ok(auth.token);

  const review = await fetch(BASE + "/api/places/coorg/reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
    body: JSON.stringify({ rating: 5, text: "Automated test review" }),
  });
  assert.equal(review.status, 201);
  const saved = await review.json();
  assert.equal(saved.review.rating, 5);
});

test("weather fallback is explicit when key is absent", async () => {
  const r = await fetch(BASE + "/api/weather?lat=12.34&lng=76.56");
  assert.equal(r.status, 501);
});
