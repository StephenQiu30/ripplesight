FROM node:24.18.0-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 CI=true
RUN npm install --global pnpm@12.3.4 --no-fund --no-audit
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=ripplesight-pnpm12,target=/pnpm/store pnpm install --prefer-offline --frozen-lockfile --store-dir /pnpm/store --config.fetch-retries=5 --config.fetch-retry-mintimeout=3000 --config.network-concurrency=6
COPY next.config.ts tsconfig.json ./
COPY src ./src
RUN pnpm build

FROM node:24.18.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=8666
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
RUN mkdir -p /app/.local && chown node:node /app/.local
USER node
CMD ["node","server.js"]
