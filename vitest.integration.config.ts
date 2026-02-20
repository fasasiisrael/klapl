import { defineConfig } from "vitest/config";
import tsconfig from "./tsconfig.json" with { type: "json" };

export default defineConfig({
  test: {
    include: ["src/**/*.integration.test.ts", "tests/**/*.ts"],
    exclude: ["**/node_modules/**", "dist/**"],
    environment: "node",
    testTimeout: 120_000,
  },
  esbuild: {
    target: (tsconfig.compilerOptions as { target?: string }).target ?? "ES2022",
  },
});
