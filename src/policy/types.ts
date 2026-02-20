export interface Policy {
  maxSpend: number;
  allowedInstructions: string[];
  cooldownSeconds: number;
  dailyBudget?: number;
}

export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
