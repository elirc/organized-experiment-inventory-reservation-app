import { resolve } from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
  },
  resolve: {
    alias: [
      { find: "@/app", replacement: resolve(__dirname, "app") },
      { find: "@", replacement: resolve(__dirname, "src") },
    ],
  },
});
