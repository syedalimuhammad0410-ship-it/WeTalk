import type { ContractStatus } from "./contracts";

export const CONTRACT_TONE: Record<ContractStatus, "slate" | "amber" | "emerald" | "sky" | "red"> = { DRAFT: "amber", UPCOMING: "sky", ACTIVE: "emerald", EXPIRED: "slate", CANCELLED: "red" };
