# 部署到 cloud3（k3s，GitOps 走 cops）

生产形态：**单容器 Node**。同一个进程做三件事——发 `dist` 静态、把 `/v1/*` 反代到 f-api
并注入真 key、把 `/api/*` 里的图片中转跑起来。准入是 admin 用户登录（`/login` → JWT cookie）。

```
浏览器 → Traefik(imagekit.xiaoyxq.top, ACME) → Service image2-web:8080 → Node
                                                                    ├─ 静态 dist
                                                                    ├─ /v1/* → api.f-api.site（注真 key）
                                                                    └─ /api/proxy-image → 对象存储
```

服务端零状态：生成记录在浏览器 IndexedDB，没有 PVC、没有数据库。

## 一、镜像

本仓库已带 `.github/workflows/docker-publish.yml`，打 tag 即构建：

```bash
git tag v0.1.0
git push origin v0.1.0          # → ghcr.io/abrance/image2-web:v0.1.0 + :latest
```

构建完成后到 GitHub → Packages 把该包设为 **public**（abrance 组织下新建的包默认 private；
private 的话 cloud3 拉不动，Pod 会 ImagePullBackOff）。

## 二、cops 单元（本目录 `cops/apps/image2-web/`）

把三个文件复制到 cops 仓库同名目录：

```
cops/apps/image2-web/app.conf
cops/apps/image2-web/.env
cops/apps/image2-web/k8s.yaml
```

然后在 cops 仓库做两处改动（这两处不在本仓库，必须手动加）：

1. **GitHub Secrets**（Settings → Secrets → Actions）

   | 名称                | 值                                                      |
   | ------------------- | ------------------------------------------------------- |
   | `FAPI_IMAGE_APIKEY` | f-api 的真 key（`~/.llm.env` 里的 `FAPI_IMAGE_APIKEY`） |
   | `IMAGE2WEB_PASSKEY` | admin 登录密码，生成：`openssl rand -hex 16`            |

2. **`.github/workflows/deploy.yml`** 的「下发运行期密钥」步骤 `env:` 段追加两行
   （键名必须等于 `app.conf` 里 `SECRET_ENV` 的名字）：

   ```yaml
   FAPI_IMAGE_APIKEY: ${{ secrets.FAPI_IMAGE_APIKEY }}
   PASSKEY: ${{ secrets.IMAGE2WEB_PASSKEY }}
   ```

CI 会把它们写到 cloud3 的 `/opt/cops/secrets/image2-web.env`（600），
`deploy-k8s.sh` 再生成 Secret `image2-web-secrets` 注入容器。
改 key 只需改 GitHub Secret 后重跑部署：Secret checksum 变了会自动滚动 Pod。

## 三、DNS（先做，顺序错了会撞 Let's Encrypt 限流）

```
imagekit.xiaoyxq.top   A   186.244.201.55
```

先确认 `dig +short imagekit.xiaoyxq.top` 有值，再合 PR 部署。
反过来的话 ACME 的 HTTP-01 挑战会 404，同域名每小时 5 次失败就锁一小时。

## 四、验收

```bash
# 静态与证书
curl -sI https://imagekit.xiaoyxq.top/ | head -1                      # 200
# 未登录必须被拦
curl -s -o /dev/null -w '%{http_code}\n' https://imagekit.xiaoyxq.top/v1/models   # 401
# 登录后能拿到模型列表
curl -s -c /tmp/c.txt -o /dev/null -X POST -d 'username=admin&password=<密码>' https://imagekit.xiaoyxq.top/login
curl -s -b /tmp/c.txt https://imagekit.xiaoyxq.top/v1/models          # 两个 flare 模型
# 探活端点免登录
curl -s https://imagekit.xiaoyxq.top/api/health                       # {"ok":true,...}
```

浏览器侧：打开站点 → 输口令 → 生成面板模型默认 `gpt-image-2.6-flare`，下拉可切 2.5。

## 五、排障

| 现象                       | 原因                                                          |
| -------------------------- | ------------------------------------------------------------- |
| `ImagePullBackOff`         | GHCR 包还是 private，或 `.env` 里的 tag 没构建成功            |
| 证书签发失败 / 80 端口 404 | 只写了一条 IngressRoute（必须拆 web 与 websecure 两条）       |
| 生成请求 504               | `UPSTREAM_TIMEOUT_MS` 或 Traefik 侧超时；生图单张 70~250s     |
| `/v1/*` 全 401             | 没带 cookie；cookie 只对本站同源有效，别用 curl 直连 f-api 测 |
| 部署报缺少变量             | `REQUIRED_ENV` 里的两个变量没在 GitHub Secrets 建好           |

## 六、本地开发与生产的一致性

`make dev-start` 起的就是同一个 `server/index.mjs`（vite 把 `/v1`、`/api`、`/login`
反向代理到 3001），所以登录、注入 key、超时行为在本地就能验，不用等上线。

本地后端需要两个环境变量，`make dev-start` 会自动从 `~/.llm.env` 读：

- `FAPI_IMAGE_APIKEY`（真 key）
- `PASSKEY`（不设时 dev 用 `dev-passkey`；生产未设则拒绝启动）
