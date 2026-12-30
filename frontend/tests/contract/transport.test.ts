import axios, { AxiosHeaders, type AxiosAdapter } from "axios";
import { afterEach, expect, it, vi } from "vitest";
import { getReadiness, getLiveness, getSystemStatus } from "@/api";
import { names } from "@/lib/snapshot";
import { GET } from "@/app/api/[[...path]]/route";
const adapter = axios.defaults.adapter;

it("allows local diagnostics without a session and rejects unknown paths", async () => {
  const request = vi.fn(async () => Response.json(report()));
  vi.stubGlobal("fetch", request);
  const response = await GET(
    new Request("http://localhost/api/v1/system/status"),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(report());
  expect((await GET(new Request("http://localhost/api/private"))).status).toBe(
    404,
  );
  expect(request).toHaveBeenCalledTimes(1);
});

function replay(status: number, data: unknown, mime = "application/json") {
  const responder: AxiosAdapter = async (config) => ({
    data,
    status,
    statusText: "",
    headers: new AxiosHeaders({ "content-type": mime }),
    config,
  });
  const run = vi.fn(responder);
  axios.defaults.adapter = run;
  return run;
}
const report = () => ({
  service: "api",
  code: "NOT_READY",
  checked_at: "2026-12-29T01:02:03Z",
  checks: names.map((name) => ({ name, state: "unconfigured" })),
});

afterEach(() => {
  axios.defaults.adapter = adapter;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("retains the declared 503, rejects unexpected status codes and never retries", async () => {
  const run = replay(503, report());
  expect(await getReadiness()).toEqual({ status: 503, data: report() });
  expect(run.mock.calls[0][0].url).toBe("/api/health/ready");
  await expect(getSystemStatus()).rejects.toMatchObject({
    status: 503,
    code: "NOT_READY",
  });
  expect(run).toHaveBeenCalledTimes(2);
});
it("rejects drift and strips upstream-only fields", async () => {
  replay(200, { service: "api", status: "up", unexpected: "private" });
  expect((await getLiveness()).data).toEqual({ service: "api", status: "up" });
  replay(200, { ...report(), checks: [report().checks[0]] });
  await expect(getSystemStatus()).rejects.toMatchObject({
    code: "INVALID_RESPONSE",
  });
  replay(200, report(), "text/html");
  await expect(getSystemStatus()).rejects.toMatchObject({
    code: "UNEXPECTED_RESPONSE",
  });
});
it("does not proxy arbitrary paths or disclose request credentials or raw upstream errors", async () => {
  const fetch = vi.fn(async () =>
    Response.json(
      { code: "private", details: "do not forward" },
      { status: 403 },
    ),
  );
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("RIPPLESIGHT_API_ORIGIN", "http://127.0.0.1:18667");
  expect((await GET(new Request("http://localhost/api/other"))).status).toBe(
    404,
  );
  expect(fetch).not.toHaveBeenCalled();
  const response = await GET(
    new Request("http://localhost/api/v1/system/status?extra=yes", {
      headers: { cookie: "private" },
    }),
  );
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ code: "ACCESS_DENIED" });
  expect(fetch).toHaveBeenCalledWith(
    new URL("http://127.0.0.1:18667/api/v1/system/status"),
    { cache: "no-store", redirect: "error", signal: expect.any(AbortSignal) },
  );
});
