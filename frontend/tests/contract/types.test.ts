import { expectTypeOf, it } from "vitest";
import type { getReadiness, getSystemStatus } from "@/api";
it("retains exact required properties, states and HTTP status codes", () => {
  expectTypeOf<
    Awaited<ReturnType<typeof getReadiness>>["status"]
  >().toEqualTypeOf<200 | 503>();
  expectTypeOf<Awaited<ReturnType<typeof getSystemStatus>>>().toEqualTypeOf<{
    status: 200;
    data: API.Report;
  }>();
  expectTypeOf<API.Report["checks"]>().toEqualTypeOf<API.Check[]>();
  expectTypeOf<API.Check["state"]>().toEqualTypeOf<
    "online" | "offline" | "unconfigured" | "unknown"
  >();
  expectTypeOf<API.Report["code"]>().toEqualTypeOf<"READY" | "NOT_READY">();
});
