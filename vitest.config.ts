// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "worker",
    environment: 'node',
    include: ["test/*.{ts,js,mts,mjs,cjs}"],
    includeSource: ["src/**/*.ts"],
    exclude: ["src/**/*.browser.ts"],
    projects: [
      {
        extends: true,
        test: {
          name: 'browser-jsdom',
          environment: 'jsdom',
          includeSource: ['src/**/*.browser.ts'],
        },
      },
    ],
  },
});
