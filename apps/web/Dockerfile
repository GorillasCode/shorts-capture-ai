FROM node:20-alpine AS base

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ── Dependency layer ──────────────────────────────────────────────────────────

FROM base AS deps

COPY pnpm-workspace.yaml ./
COPY package.json pnpm-lock.yaml ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
COPY packages/tsconfig/package.json ./packages/tsconfig/

RUN pnpm install --frozen-lockfile --filter web...

# ── Build layer ───────────────────────────────────────────────────────────────

FROM deps AS builder

# VITE_API_BASE_URL is inlined into the JS bundle at build time by Vite.
# It must be a build ARG, not a runtime environment variable.
# Override at build time: docker build --build-arg VITE_API_BASE_URL=https://api.example.com
ARG VITE_API_BASE_URL=http://localhost:3001
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

COPY packages/ ./packages/
COPY apps/web/ ./apps/web/

# Build shared package first, then the web app
RUN pnpm --filter "@shorts-capture/shared" build && \
    pnpm --filter web build

# ── Production image (static files served by nginx) ──────────────────────────

FROM nginx:alpine AS runner

# Copy Vite build output to nginx public dir
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

# SPA routing: all paths fall back to index.html
RUN printf 'server {\n\
  listen 5173;\n\
  root /usr/share/nginx/html;\n\
  index index.html;\n\
  location / {\n\
    try_files $uri $uri/ /index.html;\n\
  }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 5173

CMD ["nginx", "-g", "daemon off;"]
