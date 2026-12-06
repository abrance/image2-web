import { defineConfig } from "vite-plus";
import react from "@vitejs/plugin-react";

// dev 与生产同构：/v1 与 /api 都交给本地后端（server/index.mjs），
// 由它做口令登录、注入真 key 与图片中转。这里不再自己注 key。
export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 11030,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: false,
      },
      "/v1": {
        target: "http://127.0.0.1:3001",
        changeOrigin: false,
        // 生图单张 70~250s，别让 dev server 先超时
        timeout: 600_000,
        proxyTimeout: 600_000,
      },
      // 登录页与登出走同一个后端，否则 dev 下 /login 会落到 vite 的 404
      "/login": { target: "http://127.0.0.1:3001", changeOrigin: false },
      "/logout": { target: "http://127.0.0.1:3001", changeOrigin: false },
    },
  },
  staged: {
    "*": "vp check --fix",
  },
  fmt: {},
  lint: { options: { typeAware: true, typeCheck: true } },
});
