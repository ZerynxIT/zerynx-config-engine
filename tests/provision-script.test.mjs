import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("provisioner refuses to run without Cloudflare credentials", async () => {
  const source = await readFile(new URL("../scripts/provision-cloudflare.mjs", import.meta.url), "utf8");
  assert.match(source, /Missing CF_ACCOUNT_ID variable or CF_API_TOKEN secret/);
  assert.match(source, /ensureD1\("zerynx-config-engine"\)/);
  assert.match(source, /ensureKv\("zerynx-config-engine-rate-limit"\)/);
  assert.match(source, /ensureKv\("zerynx-config-engine-state"\)/);
});

test("generated Wrangler config must resolve every resource ID", async () => {
  const source = await readFile(new URL("../scripts/provision-cloudflare.mjs", import.meta.url), "utf8");
  assert.match(source, /__D1_DATABASE_ID__/);
  assert.match(source, /__RATE_LIMIT_KV_ID__/);
  assert.match(source, /__BOT_STATE_KV_ID__/);
  assert.match(source, /placeholders were not fully resolved/);
});

test("deploy workflow runs typecheck, migrations and deployment in order", async () => {
  const workflow = await readFile(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");
  const typecheck = workflow.indexOf("npm run typecheck");
  const provision = workflow.indexOf("node scripts/provision-cloudflare.mjs");
  const migrate = workflow.indexOf("wrangler d1 migrations apply DB --remote");
  const deploy = workflow.indexOf("wrangler deploy");
  assert.ok(typecheck >= 0 && provision > typecheck && migrate > provision && deploy > migrate);
});

test("usage delete trigger subtracts the deleted event's OLD byte counters", async () => {
  const migration = await readFile(new URL("../migrations/0002_usage_counter_triggers.sql", import.meta.url), "utf8");
  const deleteTrigger = migration.split("CREATE TRIGGER IF NOT EXISTS trg_usage_event_delete")[1] || "";
  assert.match(deleteTrigger, /used_bytes\s*=\s*MAX\(0,\s*used_bytes\s*-\s*OLD\.upload_bytes\s*-\s*OLD\.download_bytes\)/);
  assert.doesNotMatch(deleteTrigger, /NEW\.(upload_bytes|download_bytes)/);
});
