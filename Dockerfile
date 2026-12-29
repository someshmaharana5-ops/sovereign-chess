# Production Dockerfile for SOVEREIGN — 3D Competitive Chess
# Includes Node.js 22 (built-in node:sqlite) and Stockfish 16 UCI engine.

FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm install --no-audit --no-fund

COPY shared/ ./shared/
COPY server/ ./server/
COPY client/ ./client/
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app

# Install Stockfish chess engine for server-side analysis, sacrifice detection & AI opponents
RUN apt-get update && apt-get install -y --no-install-recommends stockfish \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=4000
ENV STOCKFISH_PATH=/usr/games/stockfish

COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm install --omit=dev --no-audit --no-fund

COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist
COPY --from=builder /app/server/src/db/schema.sql ./server/src/db/schema.sql

RUN mkdir -p /app/server/dist/server/data

EXPOSE 4000
CMD ["npm", "start"]
