// Redirect two fixture-only origins. The app still uses real Redis and the
// unmodified owner worker still verifies the actual loopback checkpoint.
if (process.env.KLIN_QA_LOCAL_ONLY !== "YES" || process.env.KLIN_MEMORY_QA_REDIRECTS !== "YES") {
  throw Error("This preload is only for disposable memory acceptance tests.");
}
const fetchOriginal = globalThis.fetch;
const app = process.env.KLIN_QA_APP_URL;
const redis = process.env.KLIN_MEMORY_QA_REDIS_HTTP;
const loopback = /^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/;
if (![app, redis].every(value => loopback.test(value ?? ""))) throw Error("Fixture services must be on loopback.");
globalThis.fetch = (input, init) => {
  if (typeof input === "string" || input instanceof URL) {
    const href = String(input);
    if (href === "https://klin-memory-qa-fixture.upstash.io/") return fetchOriginal(redis + "/", init);
    if (href === "https://klin-memory-qa-fixture.vercel.app/api/brain/lab/worker") {
      return fetchOriginal(app + "/api/brain/lab/worker", init);
    }
  }
  return fetchOriginal(input, init);
};
