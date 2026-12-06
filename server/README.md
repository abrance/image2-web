# 图像代理微后端

为前端提供同源图片转发，规避浏览器 CORS 限制。

## 为什么需要它

OpenAI 图像接口在某些供应商实现下，会返回腾讯云 COS / AWS S3 等对象存储的临时签名 URL（例如 `*.cos.ap-singapore.tencentcos.cn`）。这些对象存储默认**不返回 `Access-Control-Allow-Origin` 响应头**，导致前端 `fetch()` 该 URL 时被浏览器以 CORS 策略拦截，无法读取 Blob 进行入库与导出。

仅靠前端无法解决：

- `<img>` 加载本身不受 CORS 限制，**但要把像素读出 Blob 必须通过 `fetch` 或 canvas 提取**，后者一旦图源缺失 ACAO 头就会污染 canvas，仍然读不出来。
- 浏览器安全策略不会因前端加任何属性而放行。

因此引入一个超薄后端，作为同源中转：前端 → 本地 `/api/proxy-image?url=...` → 后端拉图 → 流式回写。前端拿到的就是同源响应，可直接 `.blob()`。

## 接口

### `GET /api/proxy-image?url=<encoded_url>`

转发指定 URL 的图片。

- **参数**：`url`（必填，URL 编码后的目标图片地址）
- **限制**：仅 `http(s)` 协议；上游必须返回 `image/*` Content-Type；默认体积上限 50 MB；超时 30 s
- **响应**：透传上游 `Content-Type`，附 `Access-Control-Allow-Origin`，缓存 24 h

### `GET /api/health`

健康检查，返回 `{ ok: true, ts }`。

## 启动

```bash
cd server
npm install
npm start              # 监听 127.0.0.1:3001
npm run dev            # 开发模式，文件变更自动重启
```

## 环境变量

| 变量               | 默认        | 说明                 |
| ------------------ | ----------- | -------------------- |
| `PORT`             | `3001`      | 监听端口             |
| `HOST`             | `127.0.0.1` | 监听地址             |
| `ALLOW_ORIGIN`     | `*`         | CORS 允许的来源      |
| `MAX_BYTES`        | `52428800`  | 单次代理最大字节数   |
| `FETCH_TIMEOUT_MS` | `30000`     | 上游请求超时（毫秒） |
| `LOG_LEVEL`        | `info`      | 日志级别             |

## 部署

### 开发期

前端 Vite 通过 `vite.config.ts` 的 `server.proxy` 把 `/api` 转发到本服务，前端代码使用相对路径即可。

### 生产期

后端跑在 `127.0.0.1:3001`（或自定义端口），由前端所在的 Nginx 反向代理：

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_buffering off;            # 流式转发图片
    proxy_read_timeout 60s;
}
```

推荐用 `pm2` 或 `systemd` 守护进程：

```bash
pm2 start server/index.mjs --name test-vp-proxy
pm2 save
```

## 安全说明

- 默认仅监听 `127.0.0.1`，不直接对外暴露，由前缀 nginx 兜底
- 仅放行 `http(s)`，规避 SSRF 到 `file://`、`gopher://` 等协议
- Content-Type 校验拒绝非图片响应
- 体积与超时双重限制，防止上游异常耗尽带宽与连接
