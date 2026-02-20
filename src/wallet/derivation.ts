import { Keypair } from "@solana/web3.js";
import { hmacSha256 } from "../utils/crypto.js";

export function deriveKeypair(masterSeed: Buffer, agentId: string): Keypair {
  const seed = hmacSha256(masterSeed, Buffer.from(agentId, "utf8"));
  return Keypair.fromSeed(new Uint8Array(seed.subarray(0, 32)));
}
