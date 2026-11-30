# Build context is the repository root:
#   docker build -f apps/telemetry/Dockerfile .
FROM node:22-alpine AS deps
WORKDIR /repo
# Every workspace manifest is needed for npm to trust the lockfile.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/telemetry/package.json apps/telemetry/
COPY apps/device-simulator/package.json apps/device-simulator/
COPY apps/web/package.json apps/web/

FROM deps AS build
RUN npm ci --workspace apps/telemetry
COPY tsconfig.base.json ./
COPY apps/telemetry apps/telemetry
RUN npm run build --workspace apps/telemetry

FROM deps AS runtime
ENV NODE_ENV=production
RUN npm ci --workspace apps/telemetry --omit=dev && npm cache clean --force
COPY proto proto
COPY --from=build /repo/apps/telemetry/dist apps/telemetry/dist
WORKDIR /repo/apps/telemetry
USER node
CMD ["node", "dist/main.js"]
