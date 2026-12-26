import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Generated files
    ".next/**",
    "out/**",
    "build/**",
    "dist/**",
    "next-env.d.ts",

    // Backup files
    "**/*.backup*",
    "**/*.phase2-backup",
    "**/*.responsive-backup",
    "**/*.theme-backup",
    "**/*.auth-backup",

    // Temporary editor files
    "**/*tempCodeRunnerFile*",
    "eslint.config.mjs.audit-backup",
  ]),
]);

export default eslintConfig;
