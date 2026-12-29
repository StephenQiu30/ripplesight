// Generated from Go by @umijs/openapi. Do not edit.
declare namespace API {
  export type Check = {
    name:
      | "postgresql"
      | "redis"
      | "kafka"
      | "minio"
      | "worker"
      | "scheduler"
      | "agent"
      | "pi"
      | "agent_database"
      | "model";

    state: "online" | "offline" | "unconfigured" | "unknown";
  };

  export type Heartbeat = {
    service: "api" | "worker" | "scheduler";

    status: "up";
  };

  export type Report = {
    service: "api" | "worker" | "scheduler";

    checked_at: string;

    code: "READY" | "NOT_READY";

    checks: {
      name:
        | "postgresql"
        | "redis"
        | "kafka"
        | "minio"
        | "worker"
        | "scheduler"
        | "agent"
        | "pi"
        | "agent_database"
        | "model";
      state: "online" | "offline" | "unconfigured" | "unknown";
    }[];
  };
}
