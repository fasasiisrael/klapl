# Klapl — Agent skills (machine-readable)

## TreasuryAgent

- Can fund other agents (SOL transfers).
- Can evaluate own balance and recipient balances.
- Cannot exceed policy spend limits or daily budget.
- Bounded by maxSpend and cooldown per policy.

## TraderAgent

- Can construct transfer transactions (SOL).
- Can evaluate balance thresholds.
- Cannot exceed policy spend limits.
- Bounded by allowedInstructions and cooldown.

## AllocatorAgent

- Can rebalance funds (transfer SOL between agents).
- Can observe own balance.
- Cannot exceed policy spend limits.
- Bounded by policy; within spend limits when compliant.

## ObserverAgent

- Can read chain state (balances, accounts).
- Cannot sign transactions.
- Read-only; no wallet engine signing.
