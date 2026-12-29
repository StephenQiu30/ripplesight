// Generated from Go by @umijs/openapi. Do not edit.
import request from "../request";

export function getSystemStatus(signal?: AbortSignal) {
  return request<{ status: 200; data: API.Report }>({
    path: "/api/v1/system/status",
    signal,
    statuses: [200],
  });
}

export function getLiveness(signal?: AbortSignal) {
  return request<{ status: 200; data: API.Heartbeat }>({
    path: "/health/live",
    signal,
    statuses: [200],
  });
}

export function getReadiness(signal?: AbortSignal) {
  return request<
    { status: 200; data: API.Report } | { status: 503; data: API.Report }
  >({
    path: "/health/ready",
    signal,
    statuses: [200, 503],
  });
}
