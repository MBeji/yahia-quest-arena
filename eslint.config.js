import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import local from "./scripts/lint/eslint-rules/index.mjs";

export default tseslint.config(
  {
    ignores: [
      "dist",
      ".output",
      ".vinxi",
      "src/routeTree.gen.ts",
      "src/shared/integrations/supabase/types.ts",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      // eslint-plugin-react-hooks v7's `recommended` now bundles the React Compiler
      // rules (react-hooks/immutability, purity, set-state-in-effect, …). Those assume
      // you've adopted the React Compiler and flag valid, intentional patterns in this
      // codebase (R3F `useFrame` per-frame mutation, SSR-hydration `setState` in effect,
      // one-time `Math.random` particle init). Adopting them is a separate, deliberate
      // migration — not a side effect of a version bump — so we keep exactly the classic
      // hooks coverage we had on v5 (rules-of-hooks + exhaustive-deps).
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
        },
      ],
      "react-refresh/only-export-components": ["error", { allowConstantExport: true }],
      // Re-enabled (audit quick win): tools dead-code detection. Underscore-prefixed
      // names are intentionally-unused escape hatches (args, destructured props, catch vars).
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "max-lines": ["error", { max: 750, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    // The i18n dictionaries are flat, logic-free contract files (one key per line,
    // three locales). They grow with the product surface, not with complexity, so
    // the max-lines complexity guard doesn't apply — splitting them would only
    // scatter the translation contract. (étude 14 lot 3: +7 route-error keys.)
    files: ["src/lib/i18n/*.ts"],
    rules: {
      "max-lines": "off",
    },
  },
  {
    // TanStack Start route files must `export const Route = createFileRoute(...)`.
    // Newer eslint-plugin-react-refresh no longer treats that PascalCase const as a
    // component, so only-export-components flags the route's local component(s).
    // Route HMR is handled by the router, not Fast Refresh, so the rule is noise here.
    files: ["src/routes/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    // Deterministic security invariant (étude "IA → déterministe", lot L1b): a
    // server fn must never be exposed without a server-side auth gate. This used
    // to be an agent check on the staged diff (tokens + up to 180 s per commit);
    // as an AST rule it runs for free in lint → pre-push → CI. See the rule's
    // header for why it enforces the auth middleware but not `.validator`.
    files: ["**/*.{ts,tsx}"],
    plugins: { local },
    rules: {
      "local/require-server-fn-auth": "error",
      // Cliquet sur le client Supabase de navigateur : une seconde instance
      // GoTrue rafraîchit de son côté, et la rotation du refresh token
      // invalide celui de l'autre. C'est la première hypothèse du bug
      // « Invalid token » en fin d'exercice — infirmée par le code, et cette
      // règle est ce qui garantit qu'elle le reste.
      "local/single-browser-supabase-client": "error",
      // « Une feature n'importe jamais une autre » (AGENTS.md) — née verte le
      // 2026-10-27, une fois la porte IA passée dans `src/shared/` : voir l'en-tête.
      "local/no-cross-feature-import": "error",
      // Le client Supabase ne se caste plus vers une « vue d'ombre » — née verte
      // le 2026-11-12 avec une liste d'attente de neuf fichiers, vidée le
      // 2026-11-13 : la règle juge désormais tout le code possédé, sans exemption.
      "local/no-supabase-shadow-view": "error",
    },
  },
  {
    // Un texte lu par l'élève vient d'un catalogue, pour exister en FR, EN et AR — née
    // verte le 2026-12-11 (stabilisation S5e, `langue-interface.md` §6.4 point 8). Les
    // exemptions ne doivent que décroître : pages légales (arbitrage n° 2 du propriétaire
    // sur leur traduction), écrans d'administration (français assumé), bloc de retour.
    files: ["src/**/*.tsx"],
    ignores: [
      "src/**/__tests__/**",
      "src/routes/_public/confidentialite.tsx",
      "src/routes/_public/conditions.tsx",
      "src/routes/_authenticated/admin.*.tsx",
      "src/**/*-admin.tsx",
      "src/features/dashboard/components/return-block.tsx",
    ],
    plugins: { local },
    rules: { "local/no-hardcoded-jsx-text": "error" },
  },
  eslintPluginPrettier,
);
