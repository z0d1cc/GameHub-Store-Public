import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config.js";

export function pinMatches(candidate: string): boolean {
  const a = Buffer.from(candidate ?? "", "utf8");
  const b = Buffer.from(config.adminPin, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Simple in-memory brake for wrong PIN attempts. Needed when the site is
// exposed through a public tunnel, where anyone can try many PIN values.
const PIN_WINDOW_MS = 10 * 60 * 1000;
const PIN_MAX_FAILURES = 8;
const PIN_BLOCK_MS = 10 * 60 * 1000;

type PinAttempt = { failures: number; windowStart: number; blockedUntil: number };
const pinAttempts = new Map<string, PinAttempt>();

function clientKey(req: Request): string {
  // Cloudflare Tunnel sets CF-Connecting-IP to the real visitor address.
  return req.header("cf-connecting-ip") || req.ip || "unknown";
}

/** Seconds until this client may try the PIN again, or 0 when allowed. */
export function pinBlockedFor(req: Request): number {
  const key = clientKey(req);
  const entry = pinAttempts.get(key);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.blockedUntil > now) return Math.ceil((entry.blockedUntil - now) / 1000);
  if (now - entry.windowStart > PIN_WINDOW_MS) pinAttempts.delete(key);
  return 0;
}

export function recordPinFailure(req: Request): void {
  const key = clientKey(req);
  const now = Date.now();
  const entry = pinAttempts.get(key);
  if (!entry || now - entry.windowStart > PIN_WINDOW_MS) {
    pinAttempts.set(key, { failures: 1, windowStart: now, blockedUntil: 0 });
  } else {
    entry.failures += 1;
    if (entry.failures >= PIN_MAX_FAILURES) entry.blockedUntil = now + PIN_BLOCK_MS;
  }
  if (pinAttempts.size > 5000) {
    const oldest = pinAttempts.keys().next().value;
    if (oldest) pinAttempts.delete(oldest);
  }
}

export function clearPinFailures(req: Request): void {
  pinAttempts.delete(clientKey(req));
}

/** Protect management routes with the store PIN from server/.env. */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const wait = pinBlockedFor(req);
  if (wait > 0) {
    res.status(429).json({ detail: `Too many wrong PIN attempts. Try again in ${wait} seconds.` });
    return;
  }
  const pin = req.header("x-admin-pin") ?? "";
  if (!pin || !pinMatches(pin)) {
    recordPinFailure(req);
    res.status(401).json({ detail: "Admin PIN is missing or not correct." });
    return;
  }
  clearPinFailures(req);
  next();
}
