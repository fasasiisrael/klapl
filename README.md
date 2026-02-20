# Klapl — Agentic Wallet Framework

A secure execution substrate for autonomous on-chain agents on Solana Devnet. Agents programmatically control wallets, sign and submit transactions under policy constraints, and run without manual approval.

## Setup (5 steps)

1. Clone the repo and install dependencies: `npm install`
2. Set RPC (optional): copy `.env.example` to `.env` and set `RPC_URL`
   - **Devnet uses test SOL (not real coins)** - completely free to use
   - Default: `https://api.devnet.solana.com` (public, rate-limited)
   - For better rate limits, use a provider RPC:
     - Helius: `https://devnet.helius-rpc.com/?api-key=YOUR_KEY`
     - Alchemy: `https://solana-devnet.g.alchemy.com/v2/YOUR_KEY`
     - QuickNode: `https://YOUR_SUBDOMAIN.quicknode.com`
3. Optionally set `MASTER_SEED_PATH` to a file containing a 32-byte hex seed; otherwise a dev default is used
4. Build: `npm run build`
5. Run the simulation: `npm run simulate`

**Note**: Devnet faucet has a **daily limit of 1 SOL per project** (regardless of RPC provider). If you encounter rate limit errors:
- **Important**: Helius/Alchemy RPC helps with RPC rate limits, but **does NOT bypass the faucet's 1 SOL/day limit**
- The code now requests 1 SOL (the daily limit) instead of 5 SOL
- If you hit the daily limit: wait 24 hours, manually fund the wallet, or set `SKIP_AIRDROP=true`
- For RPC rate limits (429 errors): provider endpoints help, but faucet daily limits still apply

## How autonomy works

Agents never see private keys. They request actions through the Wallet Engine API. Every transaction is validated by the Policy Engine (spend limits, allowed programs, cooldown, daily budget) before signing and submission. The flow is: Observe State → Decide Action → Validate Policy → Execute Transaction. No human approval is required during execution.

## Example execution output

```
[Init] Derived 4 agent wallets
[Funded] TreasuryAgent received 5.00 SOL
[Run] TreasuryAgent executing transfer...
[Confirmed] tx=5F8...9K2
[Run] TraderAgent executing transfer...
[Confirmed] tx=3aB...1cD
[Policy] AllocatorAgent within spend limits
[Klapl] Simulation complete.
```

## Design philosophy

This is not a wallet demo. It is a reference architecture for autonomous economic agents: deterministic wallets, encryption at rest, policy-bounded autonomy, and clear separation between agent logic, policy, and wallet layers.

## Scripts

- `npm run build` — compile TypeScript to `dist/`
- `npm run simulate` — build and run the multi-agent simulation on Devnet
- `npm test` — unit tests
- `npm run test:integration` — Devnet integration tests (requires network)

## Repository layout

- `src/agents/` — Treasury, Trader, Allocator, Observer agents
- `src/wallet/` — deterministic derivation, keystore, Wallet Engine API
- `src/policy/` — policy model and transaction validation
- `src/execution/` — execution engine, scheduler, execution log
- `src/simulation/` — simulation entrypoint
- `docs/` — DEEP_DIVE.md, ARCHITECTURE.md

See [SKILLS.md](SKILLS.md) for machine-readable agent capabilities.

## Performance and delivery

- **Concurrency**: Scheduler supports 10+ agents in parallel without collision.
- **Wallet derivation**: Unit test asserts 100 derivations in under 50ms total (target <50ms per key).
- **Transaction pipeline**: Validate → sign → send → confirm targets <2s under normal Devnet conditions (network-dependent).

**Delivery checklist**: Agents run without manual input; transactions are visible on Devnet explorer; keys are never exposed (encrypted at rest, wiped after sign); system is reproducible from a fresh clone (install, build, simulate); documentation describes infrastructure and architecture; layers are extensible via clear interfaces.
