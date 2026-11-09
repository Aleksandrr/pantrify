# syntax=docker/dockerfile:1

# Pantrify — build stage
# Base image pinned by digest (RULES.md 7.5): node:22-alpine (22.23.4 LTS,
# digest refreshed 2026-11-09 from the "22-alpine" tag manifest list)
FROM node:22-alpine@sha256:0e1754758c2df4cfa3e68d59e2e1b7374bb7fd9ea6328eaaacf15cc934af8202 AS builder

WORKDIR /app

# Install bun for lockfile-faithful dependency installation
RUN npm install -g bun@1.4.4

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# App version flows from the VERSION file (RULES.md 11.1, single source of
# truth): next.config.ts reads it during `bun run build` and inlines
# NEXT_PUBLIC_APP_VERSION into the bundle. No hardcoded ENV here.
COPY tsconfig.json next.config.ts postcss.config.mjs components.json eslint.config.mjs vitest.config.ts VERSION ./
COPY src ./src
COPY public ./public

ENV NEXT_TELEMETRY_DISABLED=1

RUN bun run build

# --- Runtime stage ---
FROM node:22-alpine@sha256:0e1754758c2df4cfa3e68d59e2e1b7374bb7fd9ea6328eaaacf15cc934af8202 AS runtime

# Run as an unprivileged user
RUN addgroup -S pantrify && adduser -S pantrify -G pantrify
WORKDIR /app

COPY --from=builder --chown=pantrify:pantrify /app/.next/standalone ./
COPY --from=builder --chown=pantrify:pantrify /app/.next/static ./.next/static
COPY --from=builder --chown=pantrify:pantrify /app/public ./public

USER pantrify

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

EXPOSE 3000

# HEALTHCHECK probes the app itself (iteration #53): with no Grocy
# connection configured the BFF proxy answers 503 by design (login screen
# state), while /api/connection stays 200 whenever the server is up.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/connection').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
