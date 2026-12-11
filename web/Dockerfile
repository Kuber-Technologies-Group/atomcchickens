# syntax=docker/dockerfile:1
# Standalone image for the Atomc Chickens website. Build context: web/
#   docker build -t atomcchickens-web ./web
#
# Serves the built React site with nginx and forwards /api and /uploads to the API
# (API_UPSTREAM). The browser sees one origin, which the API's cookies and CSRF check expect.

# ── 1. Build the site ────────────────────────────────────────────────────────
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json \
     tailwind.config.ts postcss.config.js components.json ./
COPY public ./public
COPY src ./src
RUN npm run build

# ── 2. Runtime ───────────────────────────────────────────────────────────────
FROM nginx:1-alpine
# Substituted into docker/default.conf.template when the container starts.
ENV API_UPSTREAM=http://api:3000 \
    MAX_UPLOAD_MB=16
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/10-resolver.sh /docker-entrypoint.d/10-resolver.sh
RUN chmod +x /docker-entrypoint.d/10-resolver.sh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
