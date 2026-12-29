FROM node:24.18.0-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 CI=true
RUN npm install --global pnpm@12.3.4 --no-fund --no-audit
ENV CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=true
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS build
RUN --mount=type=cache,id=ripplesight-pnpm12,target=/pnpm/store pnpm install --prefer-offline --frozen-lockfile --store-dir /pnpm/store --config.fetch-retries=5 --config.fetch-retry-mintimeout=3000 --config.network-concurrency=6
# Prisma CLI probes the system library when generating the client on Debian slim.
# Keep the build dependency out of the runtime, which uses the pg adapter.
RUN --mount=type=cache,id=ripplesight-agent-apt,target=/var/lib/apt/lists,sharing=locked \
    apt-get -o Acquire::Retries=3 update && \
    apt-get -o Acquire::Retries=3 install -y --no-install-recommends libssl3
COPY nest-cli.json tsconfig*.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
RUN pnpm prisma:generate && pnpm build

FROM base AS production
RUN --mount=type=cache,id=ripplesight-pnpm12,target=/pnpm/store pnpm install --prefer-offline --prod --frozen-lockfile --store-dir /pnpm/store --config.fetch-retries=5 --config.fetch-retry-mintimeout=3000 --config.network-concurrency=6

FROM node:24.18.0-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=production /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
CMD ["node","dist/main.js"]
