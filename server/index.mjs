// image2-web 后端
//
// 三个职责：
//   1. admin 用户登录（/login → JWT cookie），保护 /v1 与 /api/*
//   2. /v1/* 反向代理到 f-api，把用户端无意义的 Authorization 换成服务端真 key
//   3. /api/proxy-image 把跨域图片 URL 转成同源响应（COS/S3 不返回 ACAO 头）
// 另外直接托管 dist 静态产物（含 SPA 回落），目录不存在时跳过（本地 dev 用 vite）。
//
// 环境变量：
//   FAPI_IMAGE_APIKEY   必填，上游真 key（只在服务端）
//   PASSKEY             生产必填，admin 用户的默认登录密码；JWT 的 HS256 密钥也由它派生
//   FAPI_BASEURL        上游地址，默认 https://api.f-api.site
//   PORT / HOST         默认 3001 / 127.0.0.1
//   SESSION_DAYS        cookie 有效期，默认 7
//   UPSTREAM_TIMEOUT_MS /v1 代理超时，默认 600s（生图单张 70~250s）
//   ALLOW_ORIGIN        /api 的 CORS 来源，默认 *

import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { createHmac, timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || "127.0.0.1";
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN || "*";
const MAX_BYTES = Number(process.env.MAX_BYTES || 50 * 1024 * 1024); // 50 MB
const FETCH_TIMEOUT_MS = Number(process.env.FETCH_TIMEOUT_MS || 30_000);
const UPSTREAM_TIMEOUT_MS = Number(process.env.UPSTREAM_TIMEOUT_MS || 600_000);
const SESSION_DAYS = Number(process.env.SESSION_DAYS || 7);
const IS_PROD = process.env.NODE_ENV === "production";

const FAPI_IMAGE_APIKEY = (process.env.FAPI_IMAGE_APIKEY || "").trim();
const PASSKEY = (process.env.PASSKEY || (IS_PROD ? "" : "dev-passkey")).trim();
// 允许写成 https://api.f-api.site 或 https://api.f-api.site/v1，统一去掉末尾的 /v1 与斜杠
const FAPI_BASE = (process.env.FAPI_BASEURL || "https://api.f-api.site")
  .replace(/\/+$/, "")
  .replace(/\/v1$/, "");

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const COOKIE_NAME = "i2w_session";
const DIST_DIR = join(dirname(fileURLToPath(import.meta.url)), "dist");

// 缺凭证就起不来：绝不上线一个没有真 key、或没有口令的空壳服务
if (!FAPI_IMAGE_APIKEY) {
  console.error("缺少 FAPI_IMAGE_APIKEY，拒绝启动");
  process.exit(1);
}
if (IS_PROD && !process.env.PASSKEY) {
  console.error("缺少 PASSKEY，拒绝启动");
  process.exit(1);
}

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL || "info" },
  bodyLimit: 64 * 1024 * 1024,
});

/** 定长比较，避免按字节早退泄露口令前缀 */
function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

// 标准 HS256 JWT：header.payload.signature，exp 过期后失效。
// 不引第三方库——只用 node:crypto，签名/校验各几行。
function signJwt(payload) {
  const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const data = `${enc({ alg: "HS256", typ: "JWT" })}.${enc(payload)}`;
  const sig = createHmac("sha256", PASSKEY).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifyJwt(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts;
  const expected = createHmac("sha256", PASSKEY).update(`${head}.${body}`).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof payload?.exp !== "number" || payload.exp * 1000 < Date.now()) return null;
  return payload;
}

function readCookie(header, name) {
  if (!header) return "";
  for (const part of String(header).split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return "";
}

function hasValidSession(req) {
  return verifyJwt(readCookie(req.headers.cookie, COOKIE_NAME)) !== null;
}

function setSessionCookie(req, reply) {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + SESSION_DAYS * 24 * 3600;
  const token = signJwt({ sub: "admin", iat: now, exp });
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol)
    .split(",")[0]
    .trim();
  const secure = proto === "https" ? "; Secure" : "";
  reply.header(
    "Set-Cookie",
    `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${
      SESSION_DAYS * 24 * 3600
    }${secure}`,
  );
}

function loginPage(error) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>登录 · GPT-Image</title>
<style>
  :root{color-scheme:light dark}
  body{margin:0;min-height:100vh;display:grid;place-items:center;
       font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;background:#111318;color:#e6e8ee}
  form{width:min(92vw,320px);display:flex;flex-direction:column;gap:12px;
       padding:28px;border:1px solid #2a2f3a;border-radius:14px;background:#171a21}
  h1{margin:0 0 4px;font-size:17px;font-weight:600}
  input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:9px;
        border:1px solid #303543;background:#0e1015;color:inherit;font-size:15px}
  button{padding:10px 12px;border:0;border-radius:9px;background:#4a7dff;color:#fff;
         font-size:15px;font-weight:600;cursor:pointer}
  .err{margin:0;color:#ff8080;font-size:13px}
  .hint{margin:0;color:#7d8595;font-size:12px}
</style></head><body>
<form method="post" action="/login">
  <h1>GPT-Image 生图工具</h1>
  ${error ? `<p class="err">用户名或密码不正确</p>` : `<p class="hint">使用管理员账号登录</p>`}
  <input type="text" name="username" placeholder="用户名" value="admin" autocomplete="username" required>
  <input type="password" name="password" placeholder="密码" autocomplete="current-password" autofocus required>
  <button type="submit">登录</button>
</form></body></html>`;
}

// 登录表单要按 urlencoded 解析；其余内容类型一律不解析，
// 由 /v1 代理把原始流（含 multipart 参考图）直接转给上游。
app.addContentTypeParser(
  "application/x-www-form-urlencoded",
  { parseAs: "string" },
  (_req, body, done) => done(null, body),
);
// application/json 必须显式接管：fastify 自带的 JSON 解析器会把流读完，
// 代理再拿到的就是空 body（实测表现为上游回 "Request body is empty"）。
app.addContentTypeParser("application/json", (_req, _payload, done) => done(null));
app.addContentTypeParser("*", (_req, _payload, done) => done(null));

app.get("/login", async (req, reply) => {
  if (hasValidSession(req)) return reply.redirect("/", 302);
  reply.type("text/html; charset=utf-8");
  return loginPage(false);
});

app.post("/login", async (req, reply) => {
  const body = new URLSearchParams(typeof req.body === "string" ? req.body : "");
  const username = (body.get("username") || "").trim();
  const password = body.get("password") || "";
  // 单管理员账号：用户名固定 admin，密码即 PASSKEY
  if (username !== "admin" || !safeEqual(password, PASSKEY)) {
    reply.code(401).type("text/html; charset=utf-8");
    return loginPage(true);
  }
  setSessionCookie(req, reply);
  return reply.redirect("/", 302);
});

app.get("/logout", async (_req, reply) => {
  reply.header("Set-Cookie", `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return reply.redirect("/login", 302);
});

// 准入：/v1 与 /api/* 需要登录；/api/health 给探活留口子；静态产物公开
app.addHook("preHandler", async (req, reply) => {
  const url = (req.raw.url || "").split("?")[0];
  const protectedPath = url.startsWith("/v1") || (url.startsWith("/api") && url !== "/api/health");
  if (!protectedPath) return;
  if (hasValidSession(req)) return;
  return reply.code(401).send({ error: { message: "未登录，请访问 /login" } });
});

app.addHook("onSend", async (_req, reply) => {
  reply.header("Access-Control-Allow-Origin", ALLOW_ORIGIN);
  reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  reply.header("Vary", "Origin");
});

app.options("/api/proxy-image", async (_req, reply) => reply.code(204).send());

app.get("/api/health", async () => ({ ok: true, ts: Date.now(), upstream: FAPI_BASE }));

app.get("/api/proxy-image", async (req, reply) => {
  const raw = (req.query?.url ?? "").toString().trim();
  if (!raw) return reply.code(400).send({ error: "缺少 url 参数" });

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
      headers: { "User-Agent": "image2-web-proxy/1.0" },
    });
    if (!upstream.ok) {
      return reply.code(upstream.status).send({ error: `上游响应错误: HTTP ${upstream.status}` });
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
    const aborted = err?.name === "AbortError" || err?.name === "TimeoutError";
    req.log.error({ err, url: target.href }, "代理请求失败");
    return reply
      .code(aborted ? 504 : 502)
      .send({ error: aborted ? "请求上游超时" : "代理请求失败" });
  } finally {
    clearTimeout(timer);
  }
});

// /v1/* → 上游，Authorization 换成服务端真 key。
// 请求体用原始流直通（参考图 multipart 不落内存也不截断），响应整体缓冲后回写：
// 上游返回 base64 JSON（~2.6MB），缓冲比流式转发的出错面小得多。
app.route({
  method: ["GET", "POST", "OPTIONS"],
  url: "/v1/*",
  handler: async (req, reply) => {
    const targetUrl = FAPI_BASE + (req.raw.url || "/v1/models");
    const headers = { authorization: `Bearer ${FAPI_IMAGE_APIKEY}` };
    const ct = req.headers["content-type"];
    if (ct) headers["content-type"] = ct;
    const accept = req.headers.accept;
    if (accept) headers.accept = accept;

    const init = {
      method: req.method,
      headers,
      redirect: "follow",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    };
    if (req.method !== "GET" && req.method !== "HEAD") {
      // 必须转成 web ReadableStream：直接把 IncomingMessage 交给 fetch 会报
      // "Response body object should not be disturbed or locked"
      init.body = Readable.toWeb(req.raw);
      init.duplex = "half";
    }

    try {
      const upstream = await fetch(targetUrl, init);
      const text = await upstream.text();
      reply
        .code(upstream.status)
        .header("Content-Type", upstream.headers.get("content-type") || "application/json");
      return reply.send(text);
    } catch (err) {
      const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
      req.log.error({ err, url: targetUrl }, "上游请求失败");
      return reply
        .code(timedOut ? 504 : 502)
        .send({ error: { message: timedOut ? "上游超时" : `上游请求失败: ${err.message}` } });
    }
  },
});

// 生产：直接托管 dist（存在才注册，本地 dev 由 vite 提供）
if (existsSync(DIST_DIR)) {
  app.register(fastifyStatic, { root: DIST_DIR, wildcard: false });
}

app.setNotFoundHandler(async (req, reply) => {
  const url = (req.raw.url || "").split("?")[0];
  if (url.startsWith("/api") || url.startsWith("/v1")) {
    return reply.code(404).send({ error: { message: "not found" } });
  }
  // SPA 回落：/generate、/gallery 这类前端路由刷新时也要能打开
  if (existsSync(join(DIST_DIR, "index.html"))) {
    return reply.sendFile("index.html");
  }
  return reply.code(404).send({ error: { message: "not found" } });
});

app
  .listen({ port: PORT, host: HOST })
  .then(() => {
    app.log.info(`image2-web 后端已启动 http://${HOST}:${PORT}（上游 ${FAPI_BASE}）`);
  })
  .catch((err) => {
    app.log.error(err, "启动失败");
    process.exit(1);
  });
