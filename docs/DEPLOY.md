# 部署指南

wuyaxv 支持以下 3 种部署方式。

| 平台 | 类型 | 免费额度 | 自定义域名 | CI/CD |
|---|---|---|---|---|---|
| [Vercel](#1-vercel) | 静态 + Serverless | 100GB 带宽/月 | ✅ | 自动（Git 集成） |
| [本地部署 (Mac/Linux)](#2-本地部署-maclinux) | SSR 自托管 | 自定 | ✅ | 手动 |
| [Docker](#3-docker) | 静态 / SSR 容器 | 自定 | ✅ | 手动 |

---

## 1. Vercel

Vercel 是当前默认部署平台，配置文件已开箱即用。

### 部署步骤

1. 在 [Vercel](https://vercel.com) 导入 GitHub 仓库
2. Vercel 自动识别 Astro 项目，无需手动配置
3. 配置环境变量（Settings → Environment Variables）
4. 绑定自定义域名（Settings → Domains）
5. 每次 push 到 `main` 自动部署

### 环境变量

| 变量 | 必需 | 说明 |
|---|---|---|
| `TURSO_DB_URL` | 条件 | Turso 数据库 URL |
| `TURSO_AUTH_TOKEN` | 条件 | Turso 认证 Token |
| `ADMIN_PASSWORD` | 否 | 管理后台密码 |
| `ENCRYPTION_KEY` | 条件 | IP 加密密钥（32 字节 hex） |

> 访问统计开关通过 `config.yaml` 中的 `tracking.enabled` 控制。

### 自定义分享域名（如 share.你的域名）

分享路径（`/share/<slug>`、`/<文章slug>/share/<文件>`）都是**相对路径**，天然支持多域名，无需修改代码。把 `share.你的域名` 作为第二个域名挂到同一项目即可：

**1. Vercel 添加域名**：项目 → **Settings → Domains → Add**，输入 `share.你的域名`。

**2. Cloudflare 添加 DNS 记录**（DNS → Records）：

| Type | Name | Target | Proxy |
|---|---|---|---|
| CNAME | `share` | `cname.vercel-dns.com` | 验证期间 DNS only（灰云） |

- 保持灰云直到 Vercel 验证通过并自动签发 HTTPS 证书，之后可按需开启 Proxied（橙云）
- 若开启 Cloudflare 代理，把 **SSL/TLS 模式设为 Full (Strict)**

**3. 验证**（替换为你自己的分享链接即可）：

```
https://share.你的域名/share/2026-04-13-math-description         ← share 文章
https://share.你的域名/share/2026-04-13-math-description?lang=zh  ← 指定语言
https://share.你的域名/<文章slug>/share/verify.py                ← 文章附件
https://share.你的域名/share/common-notes.txt                    ← 根目录附件
```

默认两个域名都能访问全站（`blog.你的域名/share/...` 与 `share.你的域名/...` 均有效）；share 文章本就不在列表/RSS/sitemap 中，通常这样就够了。

**可选：把主站分享链接 301 到 share 域名**（只换域名、不换路径），在 `vercel.json` 中加按 Host 匹配的 redirect：

```json
{
  "redirects": [
    {
      "source": "/share/:path*",
      "has": [{ "type": "header", "key": "host", "value": "blog.你的域名" }],
      "destination": "https://share.你的域名/share/:path*",
      "permanent": true
    },
    {
      "source": "/:post/share/:file",
      "has": [{ "type": "header", "key": "host", "value": "blog.你的域名" }],
      "destination": "https://share.你的域名/:post/share/:file",
      "permanent": true
    }
  ]
}
```

> 若需要更强隔离（share 域名只响应分享路径、主站对分享路径 404），需在 Vercel 边缘函数/middleware 中按 `Host` + 路径判断，一般没有必要。

### 限制 share 域名只响应分享路径

**推荐做法：在 `config.yaml` 中配置**，构建时会自动生成对应的 Vercel 规则（`scripts/gen-vercel-config.js`，已挂入 `npm run build`）：

```yaml
share:
  # 分享使用的公开域名。留空则不启用域名隔离（链接保持相对路径）。
  url: "https://share.你的域名"
  # 该域名允许访问的内容路径（其余一律 404）。
  paths:
    - /share/      # share 文章页 + 博客根目录附件
    - /*/share/    # 各文章资源目录下的附件
```

效果：

- `share.url` 非空时，生成器在 `vercel.json` 中写入一条 Host 条件 rewrite：该域名只放行 `paths` 列出的内容路径及渲染所需静态资源，其余请求（首页、`/posts/*`、`/about`、`/admin/*`、`/api/*` 等）一律 404
- 指向 share 文章/附件的链接自动使用该域名的**绝对 URL**；`share.url` 留空则退回相对链接且不生成限制规则
- 始终放行的资源（无需在 paths 中列出）：`/assets/`（图标、渲染器）、`/_astro/`（打包 CSS/JS 与优化图片）、`/_image`、`favicon.svg`、`opengraph.jpg`
- `?lang=zh|en` 查询参数在 rewrite 中保留
- 路径写法支持 `/前缀/` 与 `/*/前缀/`（单段通配）；修改配置后重新构建即可生效

生成的规则形如：

```json
{
  "source": "/((?!share/|[^/]+/share/|assets/|_astro/|_image|favicon\\.svg|opengraph\\.jpg).*)",
  "has": [{ "type": "header", "key": "host", "value": "share.你的域名" }],
  "destination": "/__share_not_found__"
}
```

> 生成器与放行/拦截决策均有单元测试（`scripts/gen-vercel-config.test.ts`、`src/lib/share-domain.test.ts`），修改后请跑 `npm test` 与 `npm run build`。`vercel.json` 的其余部分（buildCommand、headers 等）保持不变，仅 `rewrites` 由配置生成。

### 常见问题：`/assets/pseudo/pseudocode.min.js` 404

**原因**：伪代码渲染器 `pseudocode.min.js` 原本由 `scripts/cache-assets.js` 在构建时从 npm 包复制生成，且被 gitignore 排除——只要部署的构建没有执行该步骤（旧部署、安装/构建命令被覆盖、依赖未装齐），该文件就不存在，页面使用 ```` ```algorithm ```` 代码块时便会 404。

**修复**：该文件现已**直接纳入仓库**（`public/assets/pseudo/pseudocode.min.js`，约 25KB），任何包含此文件的部署都会正常提供，不再依赖构建期生成。`scripts/cache-assets.js` 保留为升级时的刷新机制（升级 `pseudocode` 包后运行一次即可）。

**若仍 404**：确认部署的是包含该文件的最新提交，并在 Vercel 重新部署后强制刷新浏览器（Cmd/Ctrl+Shift+R）再试。

---

## 2. 本地部署 (Mac/Linux)

在自有服务器、VPS 或本地机器上直接运行 Node.js，支持完整的访问统计和管理后台功能。

### 前置条件

| 依赖 | 最低版本 |
|---|---|
| Node.js | 22+ |
| npm | 10+ |

### 部署步骤

```bash
# 1. 克隆项目
git clone <repo-url> && cd site

# 2. 安装依赖
npm install

# 3. 配置环境变量
export TURSO_DB_URL=libsql://your-db.turso.io
export TURSO_AUTH_TOKEN=your-auth-token
export ADMIN_PASSWORD=your-strong-password
export ENCRYPTION_KEY=$(openssl rand -hex 32)

# 4. 在 config.yaml 中设置 tracking.enabled: true

# 5. 以 SSR 模式构建（启用 API 路由）
BUILD_MODE=ssr npm run build

# 5. 启动服务
HOST=0.0.0.0 PORT=4321 node dist/server/entry.mjs
```

访问 `http://localhost:4321` 即可看到站点。管理后台在 `/admin/login`。

### 使用 systemd 持久化运行

创建 `/etc/systemd/system/wuyaxv.service`：

```ini
[Unit]
Description=wuyaxv blog
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/wuyaxv-site
Environment=NODE_ENV=production
Environment=HOST=0.0.0.0
Environment=PORT=4321
Environment=TURSO_DB_URL=libsql://your-db.turso.io
Environment=TURSO_AUTH_TOKEN=your-auth-token
Environment=ADMIN_PASSWORD=your-strong-password
Environment=ENCRYPTION_KEY=your-64-char-hex-key
ExecStart=/usr/bin/node dist/server/entry.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now wuyaxv
sudo systemctl status wuyaxv
```

### 反向代理（Nginx）

```nginx
server {
    listen 80;
    server_name wuyaxv.dev;

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 地理定位说明

在 Mac/Linux 自托管环境中，`x-vercel-ip-country` 和 `x-vercel-ip-city` 头不可用。访客的地理位置信息将为空（`country=""`, `city=""`）。如需地理定位，有以下选择：

1. **使用 Cloudflare 代理**：通过 Cloudflare DNS 代理流量，Cloudflare 会自动添加 `CF-IPCountry` 头。修改 `src/lib/geoip.ts` 读取该头
2. **使用 GeoIP 数据库**：集成 `maxmind` 或 `geoip-lite` 库，通过 IP 本地查询
3. **接受无地理数据**：管理后台图表仍可正常展示 PV/UV/时间线/页面排行（地理位置图表为空）

---

## 3. Docker

适合自有服务器、VPS、NAS 等环境。支持两种模式：

| 模式 | 镜像大小 | API 路由 | 访问统计 | 管理后台 |
|---|---|---|---|---|
| 静态 (Caddy) | ~25MB | ❌ | ❌ | ❌ |
| SSR (Node.js) | ~90MB | ✅ | ✅ | ✅ |

### 静态模式（默认）

超轻量，仅含静态 HTML/CSS/JS，Caddy 提供 HTTP/2 + gzip。

```bash
git clone <repo-url> && cd site
docker compose up -d --build
# 访问 http://localhost:8080
```

### SSR 模式（支持访问统计）

启用完整 API 路由，支持访问统计追踪和管理后台。

```bash
git clone <repo-url> && cd site
cp .env.example .env
# 编辑 .env，填入真实的 Turso 凭证和管理密码
docker compose --profile ssr up -d --build
# 访问 http://localhost:4321
# 管理后台 http://localhost:4321/admin/login
```

`.env` 示例：
```env
TURSO_DB_URL=libsql://your-db.turso.io
TURSO_AUTH_TOKEN=eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9...
ADMIN_PASSWORD=your-strong-password-here
ENCRYPTION_KEY=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2
```

> 访问统计开关在 `config.yaml` 中设置 `tracking.enabled: true`

`docker-compose.yml` 中 SSR 容器暴露 4321 端口，环境变量在容器启动时注入。

详见 [Docker 部署指南](./DOCKER.md)。

---

## 4. CI / 测试

项目使用 Vitest 进行单元测试，GitHub Actions 自动运行。

### 工作流

文件：`.github/workflows/ci.yml`

触发条件：
- Push 到 `main`
- PR 到 `main`

步骤：
1. 安装依赖 (`npm ci`)
2. 类型检查 (`npx astro check`)
3. 构建 (`npm run build`)
4. 测试 (`npm test`)

### 本地运行测试

```bash
npm test
```

测试文件位于 `src/lib/citation.test.ts`，覆盖 BibTeX 解析和引用格式化。
