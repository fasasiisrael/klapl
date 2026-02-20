# Klapl — Architecture

## Layer diagram

```
Agent Layer (Treasury, Trader, Allocator, Observer)
    → Policy Engine (validate tx: spend, programs, cooldown, budget)
        → Wallet Engine (derive, keystore, sign)
            → Solana RPC (Devnet)
```

Agents never touch private keys. They call the Wallet Engine API; the Policy Engine validates every transaction before the Wallet Engine signs and the client submits to RPC.

## Component responsibilities

- **Agent Layer**: Observe chain state, decide actions, build transactions, request execution via Execution Engine. No key access.
- **Policy Engine**: Hold policy (maxSpend, allowedInstructions, cooldown, dailyBudget); validate transactions; reject on violation.
- **Wallet Engine**: Deterministic derivation (HMAC), encrypted keystore (`.keystore/*.enc`), createAgentWallet, getPublicKey, signTransaction, getBalance. Keys only in memory during sign, then wiped.
- **Execution Engine**: Validate (policy) → sign (wallet) → send (RPC) → confirm; retries and execution log.
- **Scheduler / Runtime**: Register agents, start/stop loops, run multiple agents in parallel.

## Data flow

1. Agent observes (e.g. balances via Wallet Engine / RPC).
2. Agent decides and builds an unsigned `Transaction`.
3. Agent calls Execution Engine with agentId, policyId, tx.
4. Execution Engine: policy validate → wallet sign → RPC send → confirm; log result.
5. Observer agent only reads; no signing.

## File layout

- `src/agents/` — base, config, treasury, trader, allocator, observer
- `src/wallet/` — derivation, keystore, wallet-engine
- `src/policy/` — types, validator, registry
- `src/execution/` — execution-log, engine, scheduler, runtime
- `src/simulation/` — simulation entrypoint
- `src/utils/` — logger, rpc, crypto

Each layer is independently testable (unit tests for derivation and policy; concurrency test for execution; integration test on Devnet).
