import axios from "axios";
import { decodeDiagnostic, diagnosticPath } from "@/lib/snapshot";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly requestId?: string,
  ) {
    super(code);
  }
}

// The approved contract currently contains only read-only JSON. No interceptors retry requests.
export default async function request<
  T extends { status: number; data: unknown },
>({
  path,
  signal,
  statuses,
}: {
  path: string;
  signal?: AbortSignal;
  statuses: T["status"][];
}): Promise<T> {
  try {
    const url = diagnosticPath(path).startsWith("/health/")
      ? "/api" + path
      : path;
    const response = await axios.get<unknown>(url, {
      signal,
      timeout: 6000,
      validateStatus: () => true,
    });
    const json =
      String(response.headers["content-type"])
        .split(";", 1)[0]
        .trim()
        .toLowerCase() === "application/json";
    if (!json)
      throw new ApiRequestError(response.status, "UNEXPECTED_RESPONSE");
    if (statuses.includes(response.status)) {
      try {
        const data = decodeDiagnostic(path, response.status, response.data);
        return { status: response.status, data } as T;
      } catch {
        throw new ApiRequestError(response.status, "INVALID_RESPONSE");
      }
    }
    const body = response.data;
    const code =
      body &&
      typeof body === "object" &&
      "code" in body &&
      typeof body.code === "string"
        ? body.code
        : "UNEXPECTED_RESPONSE";
    throw new ApiRequestError(
      response.status,
      code,
      response.headers["x-request-id"],
    );
  } catch (error) {
    if (error instanceof ApiRequestError) throw error;
    if (axios.isCancel(error)) throw new ApiRequestError(0, "CANCELLED");
    throw new ApiRequestError(
      0,
      axios.isAxiosError(error) && error.code === "ECONNABORTED"
        ? "TIMEOUT"
        : "UNREACHABLE",
    );
  }
}
