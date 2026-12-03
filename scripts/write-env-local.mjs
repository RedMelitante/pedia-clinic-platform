// Writes .env.local from the running local Supabase stack (`pnpm db:start`).
// Local development and CI only; the values are the public local defaults.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const output = execFileSync("pnpm", ["-s", "supabase", "status", "-o", "env"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
});

const values = Object.fromEntries(
  output
    .split("\n")
    .map((line) => /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line.trim()))
    .filter(Boolean)
    .map((match) => [match[1], match[2]]),
);

const url = values.API_URL;
const key = values.PUBLISHABLE_KEY ?? values.ANON_KEY;
if (!url || !key) {
  process.stderr.write("Local Supabase is not running. Start it with `pnpm db:start`.\n");
  process.exit(1);
}

writeFileSync(
  ".env.local",
  `NEXT_PUBLIC_SUPABASE_URL=${url}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}\n`,
);
process.stdout.write("Wrote .env.local for local Supabase.\n");
