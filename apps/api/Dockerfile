FROM node:20-alpine AS base

# Enable pnpm via corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ── Dependency layer (cached unless lockfile changes) ─────────────────────────

FROM base AS deps

# Copy workspace manifests only — this layer is invalidated only when
# package.json or pnpm-lock.yaml changes, not on source edits.
COPY pnpm-workspace.yaml ./
COPY package.json pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/
COPY packages/config/package.json ./packages/config/
COPY packages/tsconfig/package.json ./packages/tsconfig/

RUN pnpm install --frozen-lockfile --filter api...

# ── Build layer ───────────────────────────────────────────────────────────────

FROM deps AS builder

# Copy source for all packages the API depends on
COPY packages/ ./packages/
COPY apps/api/ ./apps/api/

# Build shared packages first, then the API
RUN pnpm --filter "@shorts-capture/shared" build && \
    pnpm --filter "@shorts-capture/config" build && \
    pnpm --filter api build

# ── Production image ──────────────────────────────────────────────────────────

FROM node:20-alpine AS runner

# Used by docker-compose healthcheck (Alpine minimal image has no wget by default)
RUN apk add --no-cache wget

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy workspace manifests for pruned install
COPY pnpm-workspace.yaml ./
COPY package.json pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/
COPY packages/config/package.json ./packages/config/
COPY packages/tsconfig/package.json ./packages/tsconfig/

# Install production dependencies only
RUN pnpm install --frozen-lockfile --prod --filter api...

# Copy build artifacts from builder
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/config/dist ./packages/config/dist

# Storage volume mount point
RUN mkdir -p /app/storage

EXPOSE 3001

CMD ["node", "apps/api/dist/server.js"]
