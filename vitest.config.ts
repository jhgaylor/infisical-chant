import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "ops/**/*.test.ts", ".chant/**/*.test.ts"],
  },
});
