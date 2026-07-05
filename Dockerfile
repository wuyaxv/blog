# =============================================================================
# wuyaxv.dev — Dockerfile (static mode)
#
# 超轻量静态站点部署。如需访问统计 + 管理后台，请使用 Dockerfile.ssr：
#   docker compose --profile ssr up -d --build
# =============================================================================

# ── Stage 1: Build ──────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Build-time arguments (用于 Astro 构建时的 import.meta.env.*)
ARG TURSO_DB_URL
ARG TURSO_AUTH_TOKEN
ARG ADMIN_PASSWORD
ARG ENCRYPTION_KEY

ENV TURSO_DB_URL=${TURSO_DB_URL} \
    TURSO_AUTH_TOKEN=${TURSO_AUTH_TOKEN} \
    ADMIN_PASSWORD=${ADMIN_PASSWORD} \
    ENCRYPTION_KEY=${ENCRYPTION_KEY}

# 安装依赖（npm ci 比 npm install 更快、更可复现）
COPY package*.json ./
RUN npm ci

# 复制源码并构建
COPY . .
RUN npm run build

# ── Stage 2: Production (Caddy) ─────────────────────────────────────────────
FROM caddy:2-alpine

# 复制构建产物到 Caddy 默认站点目录
# @astrojs/vercel 适配器将静态文件输出到 dist/client/ 下
COPY --from=builder /app/dist/client /usr/share/caddy

EXPOSE 80
