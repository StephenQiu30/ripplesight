import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Repository guidance is maintained in workspace/AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  output: "standalone",
  poweredByHeader: false,
  devIndicators: false,
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
