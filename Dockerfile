FROM node:22-slim AS base
RUN npm install -g pnpm

WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --prod

# Build
FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Production image
FROM node:22-slim AS runner
RUN npm install -g pnpm yarn tsx

WORKDIR /app

ENV NODE_ENV=production
ENV DATABASE_URL=file:/data/graveyard.db
ENV DATABASE_DIR=/data
# Docker sets HOSTNAME to the container ID; Next standalone would bind only
# that address, so keep it on all interfaces for the port mapping and healthcheck.
ENV HOSTNAME=0.0.0.0

RUN mkdir -p /data /app/work

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/src/lib/db/migrations ./src/lib/db/migrations
COPY --from=builder /app/src ./src
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/corpus ./corpus

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "-c", "tsx src/worker.ts & node server.js"]
