const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SEED_DB_DIR = path.join(__dirname, "db");
const DB_DIR = process.env.VERCEL ? path.join("/tmp", "explore-south-db") : SEED_DB_DIR;
const USERS_DB = path.join(DB_DIR, "users.json");
const REVIEWS_DB = path.join(DB_DIR, "reviews.json");

if (process.env.VERCEL) {
  fs.mkdirSync(DB_DIR, { recursive: true });
  for (const fileName of ["users.json", "reviews.json"]) {
    const runtimeFile = path.join(DB_DIR, fileName);
    if (!fs.existsSync(runtimeFile)) {
      fs.copyFileSync(path.join(SEED_DB_DIR, fileName), runtimeFile);
    }
  }
}

let serverConfig = {};
try {
  serverConfig = require("./config.json");
} catch (e) {}

const WEATHER_API_KEY = process.env.WEATHER_API_KEY || serverConfig.weatherApiKey || "";
const PORT = process.env.PORT || 3000;

function readJson(file, def) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return def;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

let users = readJson(USERS_DB, []);
let reviews = readJson(REVIEWS_DB, {});

function save() {
  writeJson(USERS_DB, users);
  writeJson(REVIEWS_DB, reviews);
}

const newToken = () => crypto.randomBytes(24).toString("hex");

function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name, guest: !!u.guest, createdAt: u.createdAt };
}

function findUserByToken(token) {
  if (!token) return null;
  const u = users.find((x) => x.tokens && x.tokens.includes(token));
  return u || null;
}

function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  req.user = findUserByToken(token);
  next();
}

const app = express();
app.use(express.json());
app.use(auth);

app.use((req, res, next) => {
  const p = req.path;
  if (
    p.startsWith("/server/") ||
    p.startsWith("/node_modules/") ||
    p === "/package.json" ||
    p === "/package-lock.json" ||
    p === "/e2e.html"
  ) {
    return res.status(403).send("Forbidden");
  }
  next();
});

app.post("/api/auth/email", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email || !email.includes("@") || email.length > 120) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  let user = users.find((u) => u.email === email);
  if (!user) {
    user = {
      id: crypto.randomUUID(),
      email,
      name: email.split("@")[0],
      guest: false,
      createdAt: new Date().toISOString(),
      tokens: [],
    };
    users.push(user);
  }
  const token = newToken();
  user.tokens = user.tokens || [];
  user.tokens.push(token);
  save();
  res.json({ token, user: publicUser(user) });
});

app.post("/api/auth/guest", (req, res) => {
  const name = String(req.body.name || "Guest").trim().slice(0, 60);
  const user = {
    id: crypto.randomUUID(),
    email: "",
    name: name || "Guest",
    guest: true,
    createdAt: new Date().toISOString(),
    tokens: [],
  };
  const token = newToken();
  user.tokens.push(token);
  users.push(user);
  save();
  res.json({ token, user: publicUser(user) });
});

app.get("/api/auth/me", (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Not signed in" });
  res.json({ user: publicUser(req.user) });
});

app.post("/api/auth/logout", (req, res) => {
  if (req.user && req.user.tokens) {
    const h = req.headers.authorization || "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : null;
    req.user.tokens = req.user.tokens.filter((t) => t !== token);
    save();
  }
  res.json({ ok: true });
});

app.get("/api/places/:id/reviews", (req, res) => {
  const id = String(req.params.id || "").replace(/[^a-z0-9-]/gi, "");
  res.json({ reviews: reviews[id] || [] });
});

app.post("/api/places/:id/reviews", (req, res) => {
  const id = String(req.params.id || "").replace(/[^a-z0-9-]/gi, "");
  const name = String(req.body.name || (req.user && req.user.name) || "Guest").trim().slice(0, 60);
  const rating = Math.round(Number(req.body.rating));
  const text = String(req.body.text || "").trim().slice(0, 1000);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "Rating must be between 1 and 5" });
  }
  if (!text) {
    return res.status(400).json({ error: "Review text is required" });
  }
  const review = {
    id: crypto.randomUUID(),
    name,
    rating,
    text,
    date: new Date().toISOString().slice(0, 10),
    _user: true,
  };
  reviews[id] = reviews[id] || [];
  reviews[id].unshift(review);
  save();
  res.status(201).json({ review });
});

app.get("/api/weather", async (req, res) => {
  if (!WEATHER_API_KEY) {
    return res.status(501).json({ error: "Weather API key not configured on the server" });
  }
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: "lat and lng are required" });
  }
  try {
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${encodeURIComponent(WEATHER_API_KEY)}&q=${lat},${lng}&days=1&aqi=no&alerts=no`;
    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: "Weather upstream error" });
    const d = await r.json();
    const day = d.forecast && d.forecast.forecastday[0] && d.forecast.forecastday[0].day;
    if (!day) return res.status(502).json({ error: "Unexpected weather payload" });
    res.json({
      high: Math.round(day.maxtemp_c),
      low: Math.round(day.mintemp_c),
      condition: day.condition.text,
      rainChance: day.daily_chance_of_rain,
      wind: Math.round(day.maxwind_kph),
      live: true,
    });
  } catch (e) {
    res.status(502).json({ error: "Weather fetch failed" });
  }
});

app.use(express.static(ROOT));
app.get("/", (req, res) => res.sendFile(path.join(ROOT, "index.html")));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Explore South server running at http://localhost:${PORT}`);
    console.log(`Serving static app from: ${ROOT}`);
    console.log(WEATHER_API_KEY ? "Weather proxy: configured" : "Weather proxy: NOT configured (set WEATHER_API_KEY)");
  });
}

module.exports = app;
