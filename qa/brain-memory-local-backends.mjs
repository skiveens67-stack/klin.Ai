// Expose native local GoTrue, PostgREST and Redis to the disposable QA app.
import { createServer, request } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

if (process.env.KLIN_QA_LOCAL_ONLY !== "YES") throw Error("Disposable local stack only.");
const run = promisify(execFile);
const redisCli = process.env.KLIN_MEMORY_QA_REDIS_CLI;
const ports = Object.fromEntries(
  ["GOTRUE", "POSTGREST", "GATEWAY", "REDIS", "REDIS_HTTP"].map(service => {
    const port = Number(process.env["KLIN_MEMORY_QA_" + service + "_PORT"]);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error("Invalid local " + service + " port.");
    return [service, port];
  }),
);
if (!redisCli?.startsWith("/")) throw Error("Supply an absolute local redis-cli path.");

createServer((incoming, response) => {
  const services = [
    { prefix: "/auth/v1", port: ports.GOTRUE },
    { prefix: "/rest/v1", port: ports.POSTGREST },
  ];
  const service = services.find(({ prefix }) => incoming.url?.startsWith(prefix + "/"));
  if (!service) {
    response.writeHead(404).end();
    return;
  }
  const upstream = request({
    hostname: "127.0.0.1",
    port: service.port,
    path: incoming.url.slice(service.prefix.length),
    method: incoming.method,
    headers: incoming.headers,
  }, result => {
    response.writeHead(result.statusCode, result.headers);
    result.pipe(response);
  });
  upstream.on("error", () => response.writeHead(502).end());
  incoming.pipe(upstream);
}).listen(ports.GATEWAY, "127.0.0.1");

createServer(async (incoming, response) => {
  response.setHeader("content-type", "application/json");
  try {
    if (incoming.method !== "POST" || incoming.url !== "/") {
      response.writeHead(404).end();
      return;
    }
    let bytes = 0;
    const chunks = [];
    for await (const chunk of incoming) {
      bytes += chunk.length;
      if (bytes > 65536) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const command = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!Array.isArray(command) || !["GET", "EXISTS", "EVAL"].includes(command[0]) ||
        !command.every(value => typeof value === "string" || Number.isSafeInteger(value))) {
      response.writeHead(400).end();
      return;
    }
    const { stdout } = await run(redisCli, ["--json", "-h", "127.0.0.1", "-p", String(ports.REDIS), ...command.map(String)],
      { timeout: 2500, maxBuffer: 65536 });
    response.end(JSON.stringify({ result: JSON.parse(stdout) }));
  } catch {
    response.writeHead(502).end(JSON.stringify({ error: "Disposable Redis command failed." }));
  }
}).listen(ports.REDIS_HTTP, "127.0.0.1");
