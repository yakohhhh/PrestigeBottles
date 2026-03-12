import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Compiled backend output (generated files, not source)
    "backend/dist/**",
    // Test/utility scripts using CommonJS
    "backend/test-ocr.js",
    "backend/test-ocr2.js",
    // Expo shim (CommonJS tool)
    "tools/**",
  ]),
]);

export default eslintConfig;
