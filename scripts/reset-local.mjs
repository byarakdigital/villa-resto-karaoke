import { rmSync } from "node:fs";
import { execSync } from "node:child_process";

const statePath = ".wrangler/state";
rmSync(statePath, { recursive: true, force: true });
console.log("Local D1 state dihapus.");

execSync("npx wrangler d1 migrations apply villa-db --local", {
  stdio: "inherit",
});
execSync("npx wrangler d1 execute villa-db --local --file=./migrations/0002_seed.sql", {
  stdio: "inherit",
});
console.log("Database lokal siap dengan seed data.");
