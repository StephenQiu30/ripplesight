import { identity } from "@/lib/access";
import { NextResponse } from "next/server";
import { decodeDiagnostic, diagnosticPath } from "@/lib/snapshot";

// Only known diagnostic paths. No browser cookies, headers or arbitrary targets cross this boundary.
export async function GET(req: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!(await identity()))
    return NextResponse.json(
      { code: "SESSION_REQUIRED" },
      { status: 401, headers },
    );
  const pathname = new URL(req.url).pathname;
  let path: string;
  try {
    path = diagnosticPath(
      pathname.startsWith("/api/health/") ? pathname.slice(4) : pathname,
    );
  } catch {
    return NextResponse.json({ code: "NOT_FOUND" }, { status: 404, headers });
  }
  try {
    const base = new URL(
      process.env.RIPPLESIGHT_API_ORIGIN ?? "http://127.0.0.1:8667",
    );
    if (
      !["http:", "https:"].includes(base.protocol) ||
      base.username ||
      base.password
    )
      throw new Error("BAD_ORIGIN");
    const res = await fetch(new URL(path, base), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(4500)]),
    });
    if (res.status === 401 || res.status === 403)
      return NextResponse.json(
        { code: "ACCESS_DENIED" },
        { headers, status: res.status },
      );
    if (
      res.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
    )
      throw new Error("BAD_CONTENT");
    return NextResponse.json(
      decodeDiagnostic(path, res.status, await res.json()),
      { headers, status: res.status },
    );
  } catch {
    return NextResponse.json(
      { code: "API_UNAVAILABLE" },
      { status: 502, headers },
    );
  }
}
