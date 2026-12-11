# syntax=docker/dockerfile:1
# Standalone image for the Atomc Chickens website. Build context: web/
#   docker build -t atomcchickens-web ./web
#
# Serves the built React site with nginx.
# Where the browser finds the API is set at build time by VITE_API_URL in web/.env.production
# (or --build-arg VITE_API_URL=…, which wins). When it is empty, the site calls the API on its own
# domain and nginx forwards /api and /uploads to API_UPSTREAM.

# ── 1. Build the site ────────────────────────────────────────────────────────
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json \
     tailwind.config.ts postcss.config.js components.json ./
COPY public ./public
COPY src ./src
COPY .env.production ./
# Optional override of web/.env.production; an empty build arg leaves the file's value in place.
ARG VITE_API_URL
RUN if [ -n "$VITE_API_URL" ]; then export VITE_API_URL; else unset VITE_API_URL; fi && npm run build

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
