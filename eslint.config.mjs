import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"
import prettierConfig from "eslint-config-prettier"
import globals from "globals"

// The shared rule base (js, typescript-eslint, react-hooks with the compiler rules,
// Prettier last) is kept the same as in vasek-dashboard; Next adds its own rules here.
const eslintConfig = defineConfig([
  js.configs.recommended,
  ...nextVitals,
  ...nextTs,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { settings: { next: { rootDir: "apps/site" } } },
  prettierConfig,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    "**/.next/**",
    "**/.open-next/**",
    "**/.wrangler/**",
    "**/out/**",
    "**/build/**",
    "**/next-env.d.ts",
    "**/.snapshots/**"
  ])
])

export default eslintConfig
