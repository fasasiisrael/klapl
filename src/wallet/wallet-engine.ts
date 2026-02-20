import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import { deriveKeypair } from "./derivation.js";
import {
  encryptAndStoreKeypair,
  hasStoredKey,
  loadAndDecryptKeypair,
} from "./keystore.js";
import { getConnection } from "../utils/rpc.js";
import { wipeBuffer } from "../utils/crypto.js";

export interface WalletEngineConfig {
  masterSeed: Buffer;
  encryptionKey: Buffer;
  connection?: Connection;
}

export class WalletEngine {
  private readonly masterSeed: Buffer;
  private readonly encryptionKey: Buffer;
  private readonly connection: Connection;

  constructor(config: WalletEngineConfig) {
    this.masterSeed = config.masterSeed;
    this.encryptionKey = config.encryptionKey;
    this.connection = config.connection ?? getConnection();
  }

  createAgentWallet(agentId: string): void {
    const keypair = deriveKeypair(this.masterSeed, agentId);
    encryptAndStoreKeypair(agentId, keypair, this.encryptionKey);
    const secret = keypair.secretKey;
    wipeBuffer(Buffer.from(secret));
  }

  getPublicKey(agentId: string): PublicKey {
    const keypair = deriveKeypair(this.masterSeed, agentId);
    return keypair.publicKey;
  }

  async signTransaction(agentId: string, tx: Transaction): Promise<Transaction> {
    const keypair = loadAndDecryptKeypair(agentId, this.encryptionKey);
    try {
      tx.sign(keypair);
      return tx;
    } finally {
      wipeBuffer(Buffer.from(keypair.secretKey));
    }
  }

  async getBalance(agentId: string): Promise<number> {
    const pubkey = this.getPublicKey(agentId);
    return this.connection.getBalance(pubkey);
  }

  hasWallet(agentId: string): boolean {
    return hasStoredKey(agentId);
  }
}
