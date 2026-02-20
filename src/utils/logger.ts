const PREFIX = "[Klapl]";

export const logger = {
  info(msg: string, ...args: unknown[]): void {
    console.log(`${PREFIX} ${msg}`, ...args);
  },
  run(agent: string, msg: string, ...args: unknown[]): void {
    console.log(`[Run] ${agent} ${msg}`, ...args);
  },
  confirmed(sig: string): void {
    console.log(`[Confirmed] tx=${sig.slice(0, 4)}...${sig.slice(-3)}`);
  },
  funded(agent: string, amount: string): void {
    console.log(`[Funded] ${agent} received ${amount}`);
  },
  init(msg: string, ...args: unknown[]): void {
    console.log(`[Init] ${msg}`, ...args);
  },
  policy(msg: string, ...args: unknown[]): void {
    console.log(`[Policy] ${msg}`, ...args);
  },
  error(msg: string, ...args: unknown[]): void {
    console.error(`${PREFIX} [Error] ${msg}`, ...args);
  },
  debug(msg: string, ...args: unknown[]): void {
    if (process.env.DEBUG) console.log(`${PREFIX} [Debug] ${msg}`, ...args);
  },
};
