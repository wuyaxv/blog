# Docker 构建与部署指南

本指南介绍如何使用 Docker 构建和部署 wuyaxv 个人博客。Docker 部署适合自有服务器、VPS、NAS 等非 Vercel 环境。其他部署方式请参考 [部署指南](./DEPLOY.md)。

---

## 目录

1. [概览](#1-概览)
2. [前置条件](#2-前置条件)
3. [快速部署](#3-快速部署)
4. [环境变量](#4-环境变量)
5. [构建与运行](#5-构建与运行)
   - [5.1 使用 Docker Compose（推荐）](#51-使用-docker-compose推荐)
   - [5.2 使用 Docker 命令](#52-使用-docker-命令)
6. [运行管理](#6-运行管理)
7. [升级与更新](#7-升级与更新)
8. [静态模式 vs SSR 模式](#8-静态模式-vs-ssr-模式)
9. [常见问题](#9-常见问题)

---

## 1. 概览

### 双模式架构

项目支持两种 Docker 部署模式：

| 特性 | 静态模式 | SSR 模式 |
|---|---|---|
| Dockerfile | `Dockerfile` | `Dockerfile.ssr` |
| Runtime | Caddy 2 Alpine | Node.js 22 Alpine |
| 镜像大小 | ~25MB | ~90MB |
| 构建命令 | `docker compose up -d` | `docker compose --profile ssr up -d` |
| 端口 | 8080 | 4321 |
| API 路由 | ❌ | ✅ |
| 访问统计 | ❌ | ✅ |
| 管理后台 | ❌ | ✅ |

### 静态模式镜像架构

```
┌─────────────────────────────────┐
│ Stage 1: Builder (node:22-alpine)│
│  npm ci → npm run build         │
│  输出: dist/client/              │
└──────────────┬──────────────────┘
               │ COPY dist/client/
               ▼
┌─────────────────────────────────┐
│ Stage 2: Runtime (caddy:2-alpine)│
│  静态文件服务 (HTTP/2 + gzip)     │
│  镜像大小: ~25MB                 │
└─────────────────────────────────┘
```

### SSR 模式镜像架构（支持访问统计）

```
┌─────────────────────────────────┐
│ Stage 1: Builder (node:22-alpine)│
│  BUILD_MODE=ssr npm run build   │
│  输出: dist/server/ + dist/client│
└──────────────┬──────────────────┘
               │ COPY dist/ + node_modules/
               ▼
┌─────────────────────────────────┐
│ Stage 2: Runtime (node:22-alpine)│
│  node dist/server/entry.mjs     │
│  SSR + API 路由全功能            │
│  镜像大小: ~90MB                 │
└─────────────────────────────────┘
```

---

## 2. 前置条件

| 依赖 | 最低版本 | 说明 |
|---|---|---|
| Docker | 24.0+ | 构建和运行容器 |
| Docker Compose | v2.20+ | 推荐，简化多容器编排 |
| 端口 8080 | 可用 | 默认对外端口，可在 `docker-compose.yml` 中修改 |

---

## 3. 快速部署

```bash
# 1. 克隆项目
git clone <your-repo-url> wuyaxv-site
cd wuyaxv-site

# 2.（可选）配置环境变量
cp .env.example .env
# 编辑 .env 文件，按需设置

# 3. 构建并启动
docker compose up -d --build

# 4. 验证
curl http://localhost:8080
```

浏览器访问 `http://localhost:8080` 即可看到站点。

---

## 4. 环境变量

环境变量在**构建阶段**注入（Astro 的 `import.meta.env.*` 在构建时内联到静态文件中），通过 Docker build args 传递。

| 变量 | 必需 | 默认值 | 说明 |
|---|---|---|---|
| `TURSO_DB_URL` | 条件必需 | — | Turso 数据库连接 URL（开启统计时必填） |
| `TURSO_AUTH_TOKEN` | 条件必需 | — | Turso 认证 Token |
| `ADMIN_PASSWORD` | 否 | — | 管理后台登录密码 |
| `ENCRYPTION_KEY` | 条件必需 | — | IP 加密密钥（开启统计时必填，32 字节 hex） |

> **注意**: 访问统计开关通过 `config.yaml` 中的 `tracking.enabled` 控制，不使用环境变量。

### 传递方式

**方式一：`.env` 文件（推荐）**

```bash
cp .env.example .env
# 编辑 .env，docker compose 自动读取
```

**方式二：Docker build args**

```bash
docker compose build \
  --build-arg TURSO_DB_URL=libsql://your-db.turso.io \
  --build-arg TURSO_AUTH_TOKEN=your-token
```

> 注意：访问统计开关在 `config.yaml` 中设置 `tracking.enabled: true`

**方式三：Shell 环境变量**

```bash
export TURSO_DB_URL=libsql://your-db.turso.io
docker compose up -d --build
```

> **注意**: 由于环境变量在构建时内联，修改 `.env` 后需重新构建：`docker compose up -d --build`

---

## 5. 构建与运行

### 5.1 使用 Docker Compose（推荐）

`docker-compose.yml` 核心配置：

```yaml
services:
  site:
    build:
      context: .
      args:
        - TURSO_DB_URL=${TURSO_DB_URL:-}
        - TURSO_AUTH_TOKEN=${TURSO_AUTH_TOKEN:-}
        - ADMIN_PASSWORD=${ADMIN_PASSWORD:-}
        - ENCRYPTION_KEY=${ENCRYPTION_KEY:-}
    container_name: wuyaxv-site
    ports:
      - "8080:80"
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:80/"]
      interval: 30s
      timeout: 5s
      retries: 3
```

**常用命令**：

```bash
# 构建并后台启动
docker compose up -d --build

# 仅构建（不启动）
docker compose build

# 查看状态
docker compose ps

# 查看日志
docker compose logs -f

# 重启
docker compose restart

# 停止并清理
docker compose down
```

**修改端口**: 编辑 `ports` 字段，例如改为 `"3000:80"` 则访问 `http://localhost:3000`。

### 5.2 使用 Docker 命令

```bash
# 构建镜像
docker build -t wuyaxv-site .

# 运行容器
docker run -d \
  --name wuyaxv-site \
  -p 8080:80 \
  --restart unless-stopped \
  wuyaxv-site

# 查看日志
docker logs -f wuyaxv-site

# 停止
docker stop wuyaxv-site
docker rm wuyaxv-site
```

**传递环境变量**：

```bash
docker build \
  --build-arg TURSO_DB_URL=libsql://your-db.turso.io \
  -t wuyaxv-site .
```

---

## 6. 运行管理

### 健康检查

Docker Compose 配置了自动健康检查，每 30 秒检测一次 Caddy 是否正常响应：

```bash
# 查看健康状态
docker inspect wuyaxv-site --format='{{json .State.Health}}' | python3 -m json.tool
```

### 日志管理

```bash
# 实时日志
docker logs -f wuyaxv-site

# 最近 100 行
docker logs --tail 100 wuyaxv-site

# 限制日志大小（在 docker-compose.yml 中添加）
services:
  site:
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

### 资源限制

```yaml
services:
  site:
    # ... 其余配置
    deploy:
      resources:
        limits:
          memory: 128M
          cpus: "0.5"
```

静态博客资源占用极低，128MB 内存绰绰有余。

---

## 7. 升级与更新

```bash
# 拉取最新代码
git pull

# 重新构建并替换容器
docker compose up -d --build --force-recreate

# 清理旧镜像（可选）
docker image prune -f
```

---

## 8. 静态模式 vs SSR 模式

### 切换方式

项目已内置双模式支持，通过 `BUILD_MODE` 环境变量和 Docker Compose profile 切换。

**静态模式**（默认）：
```bash
docker compose up -d --build
```

**SSR 模式**（支持访问统计 + 管理后台）：
```bash
docker compose --profile ssr up -d --build
```

### 技术原理

`astro.config.ts` 通过 `process.env.BUILD_MODE` 自动切换：

| BUILD_MODE | output | adapter | 构建产物 |
|---|---|---|---|
| `static`（默认） | `"static"` | `@astrojs/vercel` | `dist/client/`（纯静态文件） |
| `ssr` | `"server"` | `@astrojs/node` | `dist/server/` + `dist/client/`（SSR） |

`Dockerfile` 构建静态模式（Caddy 运行时），`Dockerfile.ssr` 构建 SSR 模式（Node.js 运行时）。`docker-compose.yml` 通过 profiles 区分两者。

### 环境变量要求

SSR 模式需要以下环境变量（静态模式不需要）：

| 变量 | 用途 |
|---|---|
| `TURSO_DB_URL` | Turso 数据库连接 URL |
| `TURSO_AUTH_TOKEN` | Turso 认证 Token |
| `ADMIN_PASSWORD` | 管理后台登录密码 |
| `ENCRYPTION_KEY` | IP 哈希加密密钥（32 字节 hex） |

> 访问统计开关通过 `config.yaml` 中的 `tracking.enabled` 控制。

### 对比

| 维度 | 静态模式 | SSR 模式 |
|---|---|---|
| Dockerfile | `Dockerfile` | `Dockerfile.ssr` |
| 镜像大小 | ~25MB | ~90MB |
| 运行时 | Caddy（无 Node.js） | Node.js 22 |
| 端口 | 8080→80 | 4321→4321 |
| API 路由 | ❌ | ✅ |
| 访问统计 | ❌ | ✅ |
| 管理后台 | ❌ | ✅ |
| 冷启动 | 极快 | 快 |
| 管理后台 | 仅静态页面 | 实时数据 |
| 适用环境 | CDN / 对象存储 / 轻量 VPS | 有持久化需求的服务器 |

---

## 9. 常见问题

### Q: 修改配置后需要重新构建吗？

**`config.yaml` 修改**: 是。YAML 配置在构建时由 `node:fs` 读取，需重新构建。

**环境变量修改**: 是。`import.meta.env.*` 在构建时内联，需重新构建。

**`astro.config.ts` 修改**: 是。属于构建配置。

### Q: 如何配置 HTTPS？

Caddy 默认自动管理 HTTPS 证书，但在 Docker 中需要额外配置：

```dockerfile
# 在 Dockerfile 中添加自定义 Caddyfile
COPY Caddyfile /etc/caddy/Caddyfile
```

```caddy
# Caddyfile
your-domain.com {
    root * /usr/share/caddy
    file_server
}
```

然后挂载端口 80 和 443：

```yaml
ports:
  - "80:80"
  - "443:443"
volumes:
  - caddy_data:/data
  - caddy_config:/config
```

> 注意：Let's Encrypt 需要公网可访问的域名。

### Q: 如何集成 Nginx 反向代理？

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Q: Docker 构建失败 "npm ci" 报错？

检查 `package-lock.json` 是否与 `package.json` 同步：

```bash
rm -rf node_modules package-lock.json
npm install
```

### Q: 容器启动后页面 404？

确认构建产物路径正确。检查 `dist/client/` 是否存在：

```bash
docker run --rm wuyaxv-site ls /usr/share/caddy/index.html
```

如果不存在，说明 `dist/client/` 路径可能因 Astro 版本或适配器变更而不同。可进入 builder 阶段调试：

```bash
docker build --target builder -t wuyaxv-site:debug .
docker run --rm wuyaxv-site:debug ls /app/dist/
```
