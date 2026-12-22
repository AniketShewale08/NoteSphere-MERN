import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STARTUP_TIMEOUT_MS = 30_000;

const getFreePort = async () => {
  const probe = net.createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  await once(probe, "close");
  return port;
};

// Resolves once the server is both listening and connected to MongoDB; rejects with the
// server's own output if it exits or stalls first.
const waitUntilReady = (child) =>
  new Promise((resolve, reject) => {
    let output = "";
    const fail = (reason) => {
      clearTimeout(timer);
      reject(new Error(`Backend ${reason}. Output:\n${output}`));
    };
    const timer = setTimeout(() => fail("did not start in time"), STARTUP_TIMEOUT_MS);
    const onData = (chunk) => {
      output += chunk;
      if (output.includes("listening on port") && output.includes("Connected to mongoDB")) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("error", (error) => fail(`could not be started (${error.message})`));
    child.once("exit", (code) => fail(`exited with code ${code}`));
  });

// Runs the real backend (index.js) against a throwaway in-memory MongoDB.
export const startTestServer = async () => {
  const mongo = await MongoMemoryServer.create();
  let child;

  const stop = async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, "exit");
    }
    await mongo.stop();
  };

  try {
    const port = await getFreePort();
    child = spawn(process.execPath, ["index.js"], {
      cwd: backendDir,
      // These win over a developer's own .env, so tests can never touch a real database
      // or send real email: nothing listens on port 1, so every send fails immediately.
      env: {
        ...process.env,
        NODE_ENV: "test",
        PORT: String(port),
        MONGODB_URL: mongo.getUri("notesphere-test"),
        JWT_SECRET: "test-only-secret-that-is-longer-than-32-characters",
        CLIENT_URL: "http://localhost:3000",
        EMAIL_HOST: "127.0.0.1",
        EMAIL_PORT: "1",
        EMAIL_SECURE: "false",
        EMAIL_USER: "test",
        EMAIL_PASS: "test",
      },
    });
    await waitUntilReady(child);

    let requestCount = 0;

    // The auth routes allow 10 requests per IP per 15 minutes. The server trusts one proxy
    // hop, so a new X-Forwarded-For per request keeps the limiter out of unrelated tests;
    // pass `ip` to pin the address and exercise the limiter itself.
    const request = async (method, url, { body, token, ip } = {}) => {
      requestCount += 1;
      const headers = {
        "X-Forwarded-For": ip ?? `10.0.${requestCount >> 8}.${requestCount & 255}`,
      };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (token !== undefined) headers["auth-token"] = token;

      const response = await fetch(`http://127.0.0.1:${port}${url}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    };

    return { request, stop };
  } catch (error) {
    await stop();
    throw error;
  }
};
