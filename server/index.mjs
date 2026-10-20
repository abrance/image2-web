// 图像代理微后端
//
// 职责：接受前端的图片 URL 转发请求，把响应流式返回给前端，
// 同时附上 Access-Control-Allow-Origin 头，绕过浏览器 CORS 限制。
//
// 用法：GET /api/proxy-image?url=<encoded_image_url>

import Fastify from "fastify";

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || "127.0.0.1";
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN || "*";
const MAX_BYTES = Number(process.env.MAX_BYTES || 50 * 1024 * 1024); // 50 MB
const FETCH_TIMEOUT_MS = Number(process.env.FETCH_TIMEOUT_MS || 30_000);

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL || "info" },
  bodyLimit: 1024 * 1024,
});

app.addHook("onSend", async (_req, reply) => {
  reply.header("Access-Control-Allow-Origin", ALLOW_ORIGIN);
  reply.header("Access-Control-Allow-Methods", "GET, OPTIONS");
  reply.header("Vary", "Origin");
});

app.options("/api/proxy-image", async (_req, reply) => {
  reply.code(204).send();
});

app.get("/api/health", async () => ({ ok: true, ts: Date.now() }));

app.get("/api/proxy-image", async (req, reply) => {
  const raw = (req.query?.url ?? "").toString().trim();
  if (!raw) {
    return reply.code(400).send({ error: "缺少 url 参数" });
  }

  let target;
  try {
    target = new URL(raw);
  } catch {
    return reply.code(400).send({ error: "url 参数不合法" });
  }
  if (!ALLOWED_PROTOCOLS.has(target.protocol)) {
    return reply.code(400).send({ error: "仅支持 http/https 协议" });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const upstream = await fetch(target.href, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "test-vp-proxy/0.1" },
    });

    if (!upstream.ok) {
      return reply
        .code(upstream.status)
        .send({ error: `上游响应错误: HTTP ${upstream.status}` });
    }

    const lenHeader = upstream.headers.get("content-length");
    if (lenHeader && Number(lenHeader) > MAX_BYTES) {
      return reply.code(413).send({ error: "图片体积超出上限" });
    }

    const ct = upstream.headers.get("content-type") || "application/octet-stream";
    if (!ct.startsWith("image/")) {
      return reply.code(415).send({ error: `非图片类型: ${ct}` });
    }

    reply.header("Content-Type", ct);
    reply.header("Cache-Control", "public, max-age=86400, immutable");
    if (lenHeader) reply.header("Content-Length", lenHeader);

    return reply.send(upstream.body);
  } catch (err) {
    const aborted = err?.name === "AbortError";
    req.log.error({ err, url: target.href }, "代理请求失败");
    return reply
      .code(aborted ? 504 : 502)
      .send({ error: aborted ? "请求上游超时" : "代理请求失败" });
  } finally {
    clearTimeout(timer);
  }
});

app.listen({ port: PORT, host: HOST }).then(() => {
  app.log.info(`图像代理服务已启动 http://${HOST}:${PORT}`);
}).catch((err) => {
  app.log.error(err, "启动失败");
  process.exit(1);
});
