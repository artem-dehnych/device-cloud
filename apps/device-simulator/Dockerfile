# Build context is the repository root:
#   docker build -f apps/device-simulator/Dockerfile .
FROM node:22-alpine AS deps
WORKDIR /repo
# Every workspace manifest is needed for npm to trust the lockfile.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/telemetry/package.json apps/telemetry/
COPY apps/device-simulator/package.json apps/device-simulator/
COPY apps/web/package.json apps/web/

FROM deps AS build
RUN npm ci --workspace apps/device-simulator
COPY tsconfig.base.json ./
COPY apps/device-simulator apps/device-simulator
RUN npm run build --workspace apps/device-simulator

FROM deps AS runtime
ENV NODE_ENV=production
RUN npm ci --workspace apps/device-simulator --omit=dev && npm cache clean --force
COPY --from=build /repo/apps/device-simulator/dist apps/device-simulator/dist
WORKDIR /repo/apps/device-simulator
USER node
CMD ["node", "dist/main.js"]
