import "../guard";
import { db } from "../../db";
import { env } from "../env";
import { randomToken, sha256 } from "../crypto";

/**
 * The two connected apps. Both run from this codebase against the same database; each can also be
 * deployed on its own URL (APP_HOME=delivery for Delivery AI). When the other app lives on a different
 * URL, switching carries the login across with a one-time, 60-second handoff token.
 */
export const APPS = {
  webscout: { name: "WebScout AI", home: "/dashboard", url: () => process.env.WEBSCOUT_APP_URL },
  delivery: { name: "Delivery AI", home: "/delivery", url: () => process.env.DELIVERY_APP_URL },
} as const;
export type AppKey = keyof typeof APPS;

const clean = (u?: string | null) => (u ? u.replace(/\/$/, "") : null);
const HANDOFF_SECONDS = 60;

/** Where "switch to <app>" should go: a local path, or another origin plus a handoff token. */
export async function switchTarget(to: AppKey, userId: string) {
  const app = APPS[to];
  const base = clean(app.url());
  if (!base || base === clean(env.appUrl())) return { local: true as const, path: app.home };
  const token = randomToken(32);
  await db.appHandoff.create({ data: { tokenHash: sha256(token), userId, path: app.home, expiresAt: new Date(Date.now() + HANDOFF_SECONDS * 1000) } });
  return { local: false as const, url: `${base}/api/apps/handoff?t=${encodeURIComponent(token)}` };
}

/** Redeems a handoff token once; returns the user and where to go, or null if invalid/expired/used. */
export async function redeemHandoff(token: string) {
  if (!token || token.length > 200) return null;
  const row = await db.appHandoff.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return null;
  const claimed = await db.appHandoff.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return null;
  const user = await db.user.findUnique({ where: { id: row.userId }, select: { id: true } });
  return user ? { userId: user.id, path: row.path.startsWith("/") ? row.path : "/" } : null;
}
