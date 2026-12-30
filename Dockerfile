ARG NODE_IMAGE=node:24-slim@sha256:dc26ae92c9fb15cf6b1d63e20f0944b2efe0f115b20e00be48fb23fceb061c54
ARG CADDY_IMAGE=caddy:2@sha256:0c994536bddb66445885237f1a5dcc1916bccea922661c76b4e9fc24061f9b52
FROM ${NODE_IMAGE} AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json ./apps/server/
COPY apps/client/package.json ./apps/client/
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/sim/package.json ./packages/sim/
COPY packages/content/package.json ./packages/content/
COPY packages/db/package.json ./packages/db/
COPY packages/progression/package.json ./packages/progression/
COPY scripts/quality/package.json ./scripts/quality/

FROM manifests AS builder
RUN npm ci --include=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY tsconfig*.json ./
COPY apps ./apps
COPY patch-notes ./patch-notes
COPY packages ./packages
COPY scripts ./scripts
COPY tests ./tests
COPY infra/manifest.ts ./infra/
ARG RELIC_BUILD
ARG RELIC_VERSION
ARG RELIC_PATCH
ARG RELIC_NOTES
RUN npm run build

FROM manifests AS production-deps
RUN npm ci --workspace @relic/server --omit=dev --ignore-scripts --no-audit --no-fund

FROM ${CADDY_IMAGE} AS web
# The static server listens on 8080. Remove the low-port file capability so
# the unprivileged process can run with all container capabilities dropped.
RUN setcap -r /usr/bin/caddy
COPY infra/Webfile /etc/caddy/Caddyfile
COPY --from=builder /app/apps/client/dist /srv
USER 10001:10001
CMD ["caddy","run","--config","/etc/caddy/Caddyfile","--adapter","caddyfile"]

FROM ${NODE_IMAGE} AS game
WORKDIR /app
ARG RELIC_BUILD
ARG RELIC_VERSION
ARG RELIC_PATCH
ENV NODE_ENV=production RELIC_BUILD=${RELIC_BUILD} RELIC_VERSION=${RELIC_VERSION} RELIC_PATCH=${RELIC_PATCH}
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=builder /app/package.json /app/tsconfig.json ./
COPY --from=builder /app/apps/server ./apps/server
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/scripts/revision.ts ./scripts/
COPY --from=builder /app/apps/client/dist ./apps/client/dist
USER node
CMD ["node","--import","tsx","apps/server/index.ts"]
