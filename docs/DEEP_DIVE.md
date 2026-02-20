# Klapl — Deep Dive

## 1. Why agent wallets must be deterministic

Deterministic derivation (`agent_wallet = HMAC(master_seed, agent_id)`) gives:

- **Recoverability**: Recreate the same wallet from the same master seed and agent id.
- **Auditability**: A single master seed maps to a known set of agent keys.
- **Revocability**: Rotate or destroy the master seed to invalidate all agent wallets.
- **Reproducibility**: Same config yields same keys in any environment.

Non-deterministic (random) wallets would require storing each key and make recovery and audit much harder.

## 2. Threat model for autonomous actors

- **Key exposure**: Keys are encrypted at rest (AES-256) and only decrypted in memory for signing, then wiped. No plaintext on disk or in env.
- **Unbounded spending**: Policies enforce max spend per tx, cooldowns, and optional daily budgets. Violations reject the transaction.
- **Malicious programs**: Only program IDs listed in `allowedInstructions` are permitted; others are rejected.
- **Replay**: Transactions use the network’s recent blockhash; no separate nonce is required for this prototype.

Agents are assumed to be non-adversarial; policy and wallet layers enforce bounds.

## 3. How policies constrain behavior

Every transaction passes the Policy Engine before signing:

- **maxSpend**: Sum of SOL transfers in the tx must not exceed this (lamports).
- **allowedInstructions**: Every instruction’s program ID must be in this list.
- **cooldownSeconds**: Minimum time between transactions for that agent.
- **dailyBudget**: Optional cap on total spend per 24h.

If any check fails, the transaction is rejected and not signed. This implements bounded autonomy.

## 4. How the system scales to thousands of agents

- Wallet derivation is stateless and fast (<50ms per key); no central key store for derivation.
- Keystore files are per-agent (`.keystore/agent_<id>.json.enc`); no single bottleneck.
- Policy and execution engines are stateless per request; they can sit behind a pool of workers.
- The scheduler runs agents in parallel (e.g. 10+ concurrent loops); design supports many more with a task queue and horizontal scaling.

## 5. Production evolution path

- **Master seed**: Move from file/env to HSM or vault; never load into app memory long-term.
- **Policy**: Add zk-policy validation, on-chain agent identity registry, or DAO-controlled budgets (mentioned as future extensions, not built here).
- **Signing**: Consider hardware enclave signing for high-value agents.
- **Observability**: Add structured logs, metrics, and alerting around policy rejections and execution failures.

Future extensions (not implemented): zk-policy validation, on-chain agent identity registry, DAO-controlled agent budgets, hardware enclave signing.
