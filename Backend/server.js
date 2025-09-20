import express from "express";
import { randomBytes } from "crypto";
import { store } from "./store.js";
import { Log } from "../../logging-middleware/index.js";

const app = express();
app.use(express.json());

const now = () => Date.now();
const isValidURL = (u) => { try { new URL(u); return true; } catch { return false; } };
const genCode = (n = 6) =>
    (randomBytes(8).toString("hex") + Math.random().toString(36).slice(2))
        .toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, n);


app.post("/shorturls", async (req, res) => {
    const { url, validity, shortcode } = req.body || {};

    if (!url || typeof url !== "string" || !isValidURL(url)) {
        await Log("error", "handler", "Invalid or missing 'url'");
        return res.status(400).json({ error: "Invalid 'url' format" });
    }

    let minutes = 30;
    if (validity !== undefined) {
        const v = Number(validity);
        if (!Number.isFinite(v) || v <= 0) {
            await Log("warn", "handler", "Invalid 'validity' value");
            return res.status(400).json({ error: "validity must be a positive number (minutes)" });
        }
        minutes = Math.floor(v);
    }

    let code;
    if (shortcode !== undefined) {
        if (typeof shortcode !== "string") {
            await Log("error", "handler", "shortcode not a string");
            return res.status(400).json({ error: "shortcode must be a string" });
        }
        const c = shortcode.toLowerCase();
        if (!/^[a-z0-9]{4,30}$/.test(c)) {
            await Log("warn", "handler", "shortcode validation failed");
            return res.status(400).json({ error: "shortcode must be alphanumeric, 4-30 chars" });
        }
        if (store.has(c)) {
            await Log("info", "repository", "shortcode collision");
            return res.status(409).json({ error: "shortcode already in use" });
        }
        code = c;
    } else {
        let candidate = genCode(6);
        let tries = 0;
        while (store.has(candidate) && tries < 100) {
            candidate = genCode(6 + Math.min(tries, 4));
            tries++;
        }
        if (store.has(candidate)) {
            await Log("fatal", "service", "Failed to generate unique shortcode");
            return res.status(500).json({ error: "could not generate unique shortcode" });
        }
        code = candidate;
    }

    const createdAt = now();
    const expiresAt = createdAt + minutes * 60 * 1000;

    store.save({ code, url, createdAt, expiresAt, clicks: [] });

    await Log("info", "controller", `Created short URL code=${code}`);

    const base = process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
    return res.status(201).json({
        shortLink: `${base}/${code}`,
        expiry: new Date(expiresAt).toISOString()
    });
});


app.get("/:code", async (req, res) => {
    const code = String(req.params.code || "").toLowerCase();
    const rec = store.get(code);

    if (!rec) {
        await Log("warn", "route", `shortcode not found: ${code}`);
        return res.status(404).json({ error: "shortcode not found" });
    }
    if (now() >= rec.expiresAt) {
        await Log("info", "route", `shortcode expired: ${code}`);
        return res.status(410).json({ error: "shortcode expired" });
    }

    rec.clicks.push({
        ts: now(),
        referrer: req.get("referer") || null,
        source: req.ip || null,
        ua: req.get("user-agent") || null
    });

    await Log("debug", "route", `redirect ${code} -> ${rec.url}`);
    return res.redirect(302, rec.url);
});

app.get("/shorturls/:code", async (req, res) => {
    const code = String(req.params.code || "").toLowerCase();
    const rec = store.get(code);

    if (!rec) {
        await Log("warn", "controller", `stats requested for missing code=${code}`);
        return res.status(404).json({ error: "shortcode not found" });
    }

    await Log("info", "controller", `stats served for code=${code}`);

    return res.json({
        code: rec.code,
        url: rec.url,
        createdAt: new Date(rec.createdAt).toISOString(),
        expiry: new Date(rec.expiresAt).toISOString(),
        totalClicks: rec.clicks.length,
        clicks: rec.clicks.map(c => ({
            timestamp: new Date(c.ts).toISOString(),
            referrer: c.referrer || undefined,
            source: c.source || undefined,
            userAgent: c.ua || undefined
        }))
    });
});


app.use(async (err, _req, res, _next) => {
    await Log("error", "handler", `Unhandled error: ${err?.message || "unknown"}`);
    return res.status(500).json({ error: "internal server error" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
    await Log("info", "service", `URL Shortener started on port ${PORT}`);
    console.log(`URL Shortener listening on ${PORT}`);
});
