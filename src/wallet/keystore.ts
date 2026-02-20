import { Keypair } from "@solana/web3.js";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { decrypt, encrypt, wipeBuffer } from "../utils/crypto.js";

const KEYSTORE_DIR = ".keystore";

function keystorePath(agentId: string): string {
  const safe = agentId.replace(/[/\\:]/g, "_");
  return join(KEYSTORE_DIR, `agent_${safe}.json.enc`);
}

function ensureKeystoreDir(): void {
  if (!existsSync(KEYSTORE_DIR)) {
    mkdirSync(KEYSTORE_DIR, { recursive: true, mode: 0o700 });
  }
}

export function encryptAndStoreKeypair(
  agentId: string,
  keypair: Keypair,
  encryptionKey: Buffer
): void {
  ensureKeystoreDir();
  const seed = Buffer.from(keypair.secretKey.subarray(0, 32));
  const ciphertext = encrypt(seed, encryptionKey);
  wipeBuffer(seed);
  writeFileSync(keystorePath(agentId), ciphertext, { mode: 0o600 });
}

export function loadAndDecryptKeypair(
  agentId: string,
  encryptionKey: Buffer
): Keypair {
  const path = keystorePath(agentId);
  if (!existsSync(path)) {
    throw new Error(`Keystore not found for agent: ${agentId}`);
  }
  const ciphertext = readFileSync(path);
  const seed = decrypt(ciphertext, encryptionKey);
  const keypair = Keypair.fromSeed(seed);
  wipeBuffer(seed);
  return keypair;
}

export function hasStoredKey(agentId: string): boolean {
  return existsSync(keystorePath(agentId));
}
