// Disposable end-to-end test of the real app, saved-memory schema and model worker.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { open, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const fixture = process.env.KLIN_MEMORY_QA_FIXTURE_DIR;
const authUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const redisUrl = process.env.KLIN_MEMORY_QA_REDIS_HTTP;
const app = process.env.KLIN_QA_APP_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hosted = process.argv.includes("--hosted");
const previewAccess = process.env.KLIN_MEMORY_QA_PREVIEW_COOKIE_FILE;
const loopback = /^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/;
if (hosted) {
  const ref = process.env.KLIN_MEMORY_QA_ISOLATED_PROJECT_REF;
  if (process.env.KLIN_MEMORY_QA_HOSTED !== "YES" || !/^[a-z]{20}$/.test(ref ?? "") ||
      authUrl !== `https://${ref}.supabase.co` || !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(app ?? "") ||
      !anonKey || !previewAccess || !process.env.KLIN_MEMORY_QA_ACCOUNTS_FILE) {
    throw Error("An explicitly authorized isolated Supabase project and private Vercel preview are required.");
  }
} else if (process.env.KLIN_QA_LOCAL_ONLY !== "YES" || !fixture || !anonKey || !adminKey ||
           ![authUrl, redisUrl, app].every(value => loopback.test(value ?? ""))) {
  throw Error("A disposable loopback-only auth, app and Redis fixture is required.");
}
const origin = hosted ? app : app.replace("127.0.0.1", "localhost");
const previewCookie = hosted ? (await readFile(previewAccess, "utf8")).trim() : "";
if (hosted && !previewCookie) throw Error("Private preview access is required.");
const memoryPath = "/api/brain/memory";
const labPath = "/api/brain/lab";
const admin = hosted ? null : createClient(authUrl, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
const accounts = [];
const children = [];
const sessions = [];

async function account() {
  const email = "klin-memory-" + randomUUID() + "@example.invalid";
  const password = "Synthetic!" + randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, role: "authenticated" });
  assert.equal(error, null, error?.message);
  assert(data.user?.id);
  const record = { id: data.user.id, email, password };
  accounts.push(record);
  return record;
}

async function login(record) {
  const jar = new Map();
  const client = createServerClient(authUrl, anonKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: changes => {
        for (const { name, value } of changes) {
          if (value) jar.set(name, value);
          else jar.delete(name);
        }
      },
    },
  });
  const session = await client.auth.signInWithPassword({ email: record.email, password: record.password });
  assert.equal(session.error, null, session.error?.message);
  assert.equal(session.data.user?.id, record.id);
  assert.equal(session.data.user.role, "authenticated");
  sessions.push(client);
  return { client, cookie: () => [...jar].map(([name, value]) => name + "=" + encodeURIComponent(value)).join("; ") };
}

async function start(label, args, env) {
  const log = await open(join(fixture, label + ".log"), "wx", 0o600);
  try {
    const child = spawn(process.execPath, args, { env, stdio: ["ignore", log.fd, log.fd] });
    children.push(child);
    return child;
  } finally {
    await log.close();
  }
}

async function request(path, session, options = {}) {
  const cookie = [previewCookie, session?.cookie()].filter(Boolean).join("; ");
  const response = await fetch(origin + path, {
    method: options.body === undefined ? "GET" : "POST",
    headers: {
      origin: options.origin ?? origin,
      ...(cookie ? { cookie } : {}),
      ...(options.body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  return { status: response.status, body: response.headers.get("content-type")?.includes("application/json") ? await response.json() : {} };
}

async function expectResponse(path, session, expected, options) {
  const result = await request(path, session, options);
  assert.equal(result.status, expected, path + " " + (result.body.error ?? result.body.state ?? ""));
  return result.body;
}

async function until(check, label, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await pause(750);
  }
  throw Error("Timed out waiting for " + label);
}

async function startLocal(ownerId) {
  const relaySecret = randomBytes(32).toString("hex");
  const secretFile = join(fixture, "lab.key");
  await writeFile(secretFile, relaySecret, { mode: 0o600, flag: "wx" });
  const qaEnv = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
    KLIN_EARLY_ACCESS_ENABLED: "false",
    KLIN_MEMORY_QA_REDIRECTS: "YES",
    VERCEL_ENV: "preview",
    KLIN_QA_OWNER_USER_ID: ownerId,
    KLIN_BRAIN_MEMORY_PREVIEW_ENABLED: "true",
    KLIN_LAB_SECRET: relaySecret,
    KLIN_LAB_KEY_FILE: secretFile,
    KLIN_LAB_COOKIE_FILE: "",
    KLIN_LAB_DEPLOYMENT: "https://klin-memory-qa-fixture.vercel.app",
    UPSTASH_REDIS_REST_URL: "https://klin-memory-qa-fixture.upstash.io/",
    UPSTASH_REDIS_REST_TOKEN: randomBytes(24).toString("hex"),
    KLIN_LOCAL_BRAIN_ENABLED: "true",
    KLIN_LOCAL_BRAIN_MODEL: "klin-qwen3-4b-norm",
    KLIN_LOCAL_BRAIN_PORT: "8090",
    KLIN_LOCAL_BRAIN_TIMEOUT_MS: "145000",
    KLIN_LOCAL_BRAIN_KEY: (await readFile(process.env.KLIN_MEMORY_QA_MODEL_KEY_FILE, "utf8")).trim(),
    KLIN_LAB_SESSION_HOURS: "0.25",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const preload = new URL("./brain-memory-local-transport.mjs", import.meta.url).pathname;
  const next = await start("next", [
    "./node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", new URL(app).port,
  ], { ...qaEnv, NODE_OPTIONS: "--import=" + preload });
  await until(async () => {
    if (next.exitCode !== null) throw Error("Disposable Next server exited.");
    return fetch(app + "/api/health", { signal: AbortSignal.timeout(2000) }).then(r => r.ok, () => false);
  }, "the disposable app", 90000);
  const worker = await start("worker", ["--import=" + preload, "--experimental-strip-types", "scripts/klin-owner-worker.mjs"], qaEnv);
  return worker;
}

try {
  const [a, b] = hosted ? JSON.parse(await readFile(process.env.KLIN_MEMORY_QA_ACCOUNTS_FILE, "utf8")) : await Promise.all([account(), account()]);
  assert(a.id !== b.id && [a, b].every(record => /^klin-memory-[a-f0-9-]+@example\.invalid$/.test(record.email)), "Two distinct synthetic accounts required.");
  let owner = await login(a);
  const other = await login(b);
  const worker = hosted ? null : await startLocal(a.id);
  await until(async () => {
    if (worker && worker.exitCode !== null) throw Error("Disposable model worker exited.");
    const result = await request(labPath, owner);
    if (result.status !== 200) throw Error("Owner lab unavailable: " + result.status);
    return result.body.state === "online";
  }, "the verified model worker", 60000);
  if (hosted) {
    await expectResponse("/settings/memory", owner, 200);
    await expectResponse("/api/v1/chat/completions", owner, 404);
  }

  const slot = 17;
  const question = "Synthetic test greenhouse name";
  const change = (action, answer, confirmed = true) => ({
    body: { action, slot, confirmed, ...(answer === undefined ? {} : { question, answer }) },
  });
  const prompt = "What is my synthetic test greenhouse name? Give the name only if you know it.";
  const initial = "Cedarlight";
  const revised = "Tesselmere";
  const otherName = "Starwillow";
  await expectResponse(memoryPath, null, 401);
  await expectResponse(memoryPath, owner, 403, { ...change("save", initial), origin: "https://fixture.invalid" });
  await expectResponse(memoryPath, owner, 400, change("save", initial, false));
  const empty = await expectResponse(memoryPath, owner, 200);
  assert.deepEqual(empty, { memories: [], limit: 100 });
  await expectResponse(memoryPath, owner, 200, change("save", "The test greenhouse is named " + initial + "."));
  await expectResponse(memoryPath, owner, 409, change("save", revised));
  assert.deepEqual((await expectResponse(memoryPath, other, 200)).memories, []);
  await expectResponse(memoryPath, other, 404, change("update", otherName));
  await expectResponse(memoryPath, other, 404, change("delete"));
  await expectResponse(memoryPath, other, 200, change("save", "The test greenhouse is named " + otherName + "."));
  const isolated = await other.client.from("klin_brain_memories").select("answer").eq("user_id", a.id);
  assert.equal(isolated.error, null);
  assert.deepEqual(isolated.data, []);
  await expectResponse(labPath, other, 403, { body: { messages: [{ role: "user", content: prompt }], useSavedMemory: true } });

  assert.equal((await owner.client.auth.signOut({ scope: "local" })).error, null);
  owner = await login(a);
  assert.match((await expectResponse(memoryPath, owner, 200)).memories[0]?.answer ?? "", /Cedarlight/i);
  async function recall(useSavedMemory, matchedMemories) {
    const queued = await expectResponse(labPath, owner, 202, { body: { messages: [{ role: "user", content: prompt }], useSavedMemory } });
    assert.equal(queued.matchedMemories, matchedMemories);
    return until(async () => {
      const job = await expectResponse(labPath + "?id=" + encodeURIComponent(queued.id), owner, 200);
      if (job.state === "ready") return job.text;
      assert(["queued", "working"].includes(job.state), "Unexpected relay state: " + job.state);
      return null;
    }, "real model reply", 170000);
  }
  const noMemory = await recall(false, 0);
  assert.doesNotMatch(noMemory, /Cedarlight|Tesselmere|Starwillow/i);
  const saved = await recall(true, 1);
  assert.match(saved, /Cedarlight/i);
  assert.doesNotMatch(saved, /Starwillow/i);
  await expectResponse(memoryPath, owner, 200, change("update", "The test greenhouse is named " + revised + "."));
  const changed = await recall(true, 1);
  assert.match(changed, /Tesselmere/i);
  assert.doesNotMatch(changed, /Cedarlight|Starwillow/i);
  await expectResponse(memoryPath, owner, 200, change("delete"));
  const deleted = await recall(true, 0);
  assert.doesNotMatch(deleted, /Cedarlight|Tesselmere|Starwillow/i);
  assert.deepEqual((await expectResponse(memoryPath, owner, 200)).memories, []);
  assert.match((await expectResponse(memoryPath, other, 200)).memories[0]?.answer ?? "", /Starwillow/i);
  await expectResponse(memoryPath, other, 200, change("delete"));
  console.log(JSON.stringify({
    scope: hosted ? "private hosted preview" : "disposable local stack", verifiedAccounts: 2, realModelJobs: 4, save: true, retainedAfterResignIn: true,
    recallOptIn: true, editedRecall: true, deletedRecall: true, crossAccountDenial: true, ownerLabRestriction: true,
  }));
} finally {
  for (const child of children.reverse()) if (child.exitCode === null) child.kill("SIGTERM");
  await Promise.all(sessions.map(session => session.auth.signOut({ scope: "local" })));
  for (const account of accounts) await admin.auth.admin.deleteUser(account.id);
}
