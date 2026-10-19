import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const eslintConfig = [...nextCoreWebVitals, ...nextTypescript, {
  languageOptions: {
    parserOptions: {
      tsconfigRootDir: __dirname,
      projectService: {
        allowDefaultProject: ["*.mjs", "*.js"],
      },
    },
  },
  rules: {
    // TypeScript: strict profile per RULES.md Appendix A
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-unsafe-assignment": "error",
    "@typescript-eslint/no-unsafe-call": "error",
    "@typescript-eslint/no-unsafe-member-access": "error",
    "@typescript-eslint/no-unsafe-return": "error",
    "@typescript-eslint/no-unsafe-argument": "error",
    "@typescript-eslint/ban-ts-comment": "error",
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    "@typescript-eslint/no-non-null-assertion": "error",

    // React / hooks
    "react-hooks/exhaustive-deps": "error",
    "react-hooks/purity": "error",
    "react/no-unescaped-entities": "error",

    // General
    "prefer-const": "error",
    "no-debugger": "error",
    "no-console": ["warn", { allow: ["warn", "error", "info"] }],
  },
}, {
  ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts", "examples/**", "skills/**", "mini-services/**", "docs/**", "download/**", "upload/**", "scripts/**", "public/**", "tests/**", ".grocy-src/**"]
}];

export default eslintConfig;
