/**
 * Delivery lead qualification score (0–100). Claude proposes points per factor with a reason; the server
 * clamps them and applies evidence rules, so a score can't be inflated by unsupported claims.
 */
export const FACTORS = [
  { key: "shipments", label: "Evidence of regular shipments", max: 20 },
  { key: "geography", label: "Geographic suitability", max: 15 },
  { key: "recurring", label: "Recurring delivery potential", max: 15 },
  { key: "b2b", label: "Business-to-business delivery needs", max: 10 },
  { key: "b2c", label: "Business-to-customer delivery needs", max: 5 },
  { key: "cargo", label: "Suitable cargo", max: 10 },
  { key: "density", label: "Potential route density", max: 10 },
  { key: "external", label: "Evidence of external delivery arrangements", max: 5 },
  { key: "decisionMaker", label: "Identifiable decision-maker", max: 5 },
  { key: "commercial", label: "Commercial suitability", max: 5 },
] as const;
export type FactorKey = (typeof FACTORS)[number]["key"];
export const FACTOR_KEYS = FACTORS.map((f) => f.key) as [FactorKey, ...FactorKey[]];

export type FactorInput = { factor: FactorKey; points: number; reason: string };
export type ScoreLine = { key: FactorKey; label: string; max: number; points: number; reason: string; note?: string };
export type Evidence = {
  shipsProducts: "YES" | "NO" | "UNKNOWN";
  /** a sourced fact or source URL backs "ships products" */
  shipsSourced: boolean;
  customerType: "B2B" | "B2C" | "BOTH" | "UNKNOWN";
  thirdPartyCouriers: "YES" | "NO" | "UNKNOWN";
  /** a named contact in a decision-making role with a source */
  namedDecisionMaker: boolean;
  suitability: "SUITABLE" | "CHECK" | "UNSUITABLE";
  verifiedFacts: number;
  sourceCount: number;
};

export function scoreLead(inputs: FactorInput[], ev: Evidence) {
  const byKey = new Map(inputs.map((i) => [i.factor, i]));
  const lines: ScoreLine[] = FACTORS.map((f) => {
    const i = byKey.get(f.key);
    let points = Math.max(0, Math.min(f.max, Math.round(Number(i?.points) || 0)));
    const reason = (i?.reason ?? "").trim().slice(0, 400);
    let note: string | undefined;
    const cap = (n: number, why: string) => {
      if (points > n) {
        points = n;
        note = why;
      }
    };
    if (!reason) cap(0, "No reason given");
    if (f.key === "shipments") {
      if (ev.shipsProducts === "NO") cap(0, "Research says it doesn't ship products");
      else if (ev.shipsProducts !== "YES" || !ev.shipsSourced) cap(Math.floor(f.max * 0.4), "Shipping not confirmed by a source");
    }
    if (f.key === "b2b" && ev.customerType === "B2C") cap(0, "Sells to consumers only");
    if (f.key === "b2c" && ev.customerType === "B2B") cap(0, "Sells to businesses only");
    if (f.key === "external" && ev.thirdPartyCouriers !== "YES") cap(1, "No public evidence of outside couriers");
    if (f.key === "decisionMaker" && !ev.namedDecisionMaker) cap(0, "No sourced decision-maker contact");
    if (f.key === "cargo" && ev.suitability === "UNSUITABLE") cap(0, "Cargo unsuitable");
    if (f.key === "cargo" && ev.suitability === "CHECK") cap(Math.floor(f.max / 2), "Cargo needs checks");
    return { key: f.key, label: f.label, max: f.max, points, reason, ...(note ? { note } : {}) };
  });
  const score = lines.reduce((s, l) => s + l.points, 0);
  const confidence: "HIGH" | "MEDIUM" | "LOW" = ev.verifiedFacts >= 6 && ev.sourceCount >= 3 ? "HIGH" : ev.verifiedFacts >= 3 && ev.sourceCount >= 2 ? "MEDIUM" : "LOW";
  return { score, lines, confidence };
}

/** Normalised "name|city" key used to detect the same company twice. */
export function leadKey(name: string, city?: string | null) {
  const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/\b(inc|ltd|limited|corp|corporation|co|company|llc|ltee)\b\.?/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  return `${norm(name)}|${norm(city ?? "")}`;
}

export function domainOf(url?: string | null) {
  if (!url) return null;
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}
