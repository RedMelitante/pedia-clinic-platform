import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    rules: {
      // CLAUDE.md rule 5: no patient data in logs. All logging goes through
      // lib/log.ts, which only accepts IDs and machine codes.
      "no-console": "error",
      // CLAUDE.md rule 2: the service-role key is never read by app code.
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name=/SERVICE_ROLE/i]",
          message:
            "The Supabase service-role key must not be used in app code. It is allowed only in the background jobs under supabase/functions.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "supabase/functions/**",
    "lib/db/types.ts",
  ]),
]);

export default eslintConfig;
