# image2-web 生产镜像：单容器，Node 同时托管 dist 静态与 /v1、/api 后端
#
# 构建：docker build -t image2-web:v0.1.0 .
# 运行：docker run -p 8080:8080 -e FAPI_IMAGE_APIKEY=... -e PASSKEY=... image2-web:v0.1.0

# ── 前端构建 ────────────────────────────────────────────────────────────────
FROM node:24-alpine AS build
WORKDIR /app

# 依赖层单独缓存：只有 lockfile 变化才重装
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# --ignore-scripts：跳过 root 的 prepare(vp config)，它只为本机装 git hook，容器里不需要
RUN corepack enable && pnpm install --frozen-lockfile --ignore-scripts

COPY . .
RUN ./node_modules/.bin/vp build

# ── 运行时 ──────────────────────────────────────────────────────────────────
FROM node:24-alpine
WORKDIR /srv
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY server/index.mjs ./
# 后端按 index.mjs 所在目录找 dist（server/index.mjs 里 DIST_DIR）
COPY --from=build /app/dist ./dist

USER node
EXPOSE 8080
CMD ["node", "index.mjs"]
