import type { Policy } from "./types.js";

const registry = new Map<string, Policy>();

export function registerPolicy(policyId: string, policy: Policy): void {
  registry.set(policyId, policy);
}

export function getPolicy(policyId: string): Policy | undefined {
  return registry.get(policyId);
}

export { validateTransaction, recordTransactionTime, recordDailySpend, resetPolicyStateForTests } from "./validator.js";
export type { ValidationResult } from "./validator.js";
export type { Policy } from "./types.js";
export { SYSTEM_PROGRAM, TOKEN_PROGRAM } from "./types.js";
