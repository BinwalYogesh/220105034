import { Log } from "logging-middleware";
import fetch from "node-fetch";

const LOG_ENDPOINT = "http://20.244.56.144/evaluation-service/logs";


const LEVELS = new Set(["debug", "info", "warn", "error", "fatal"]);
const BACKEND_PKGS = new Set([
    "cache", "controller", "cron_job", "db", "domain", "handler", "repository", "route", "service"
]);

export async function Log(level, pkg, message) {
    const stack = "backend";
    const l = String(level || "").toLowerCase();
    const p = String(pkg || "").toLowerCase();

    if (!LEVELS.has(l)) throw new Error("invalid level");
    if (!BACKEND_PKGS.has(p)) throw new Error("invalid backend package");

    try {
        await fetch(LOG_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stack, level: l, package: p, message })
        });
    } catch {

    }
}
