import { Connection, ConnectionConfig } from "@solana/web3.js";

const DEFAULT_RPC = "https://api.devnet.solana.com";

let connection: Connection | null = null;

export function getRpcUrl(): string {
  return process.env.RPC_URL ?? DEFAULT_RPC;
}

export function getConnection(config?: ConnectionConfig): Connection {
  if (!connection) {
    connection = new Connection(getRpcUrl(), {
      commitment: "confirmed",
      ...config,
    });
  }
  return connection;
}

export function resetConnection(): void {
  connection = null;
}
