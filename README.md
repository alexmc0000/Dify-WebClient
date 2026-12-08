# 文档脱敏工作流 · 自定义前端

基于 [weimoyo/Dify-WebClient](https://github.com/weimoyo/Dify-WebClient)（上游 `langgenius/webapp-conversation`）二次开发，专门对接 Dify 的 `tuomin_agent` 脱敏工作流。

- 首页 `/` 自动跳转到脱敏工作台 `/tuomin`
- 原聊天界面保留在 `/chat`
- Dify API 调用全部走 Next.js 服务端路由，App Key 不进入浏览器 bundle

---

## 一、Fork 客户端代码并修改

1. 打开 <https://github.com/weimoyo/Dify-WebClient>，点右上角 **Fork** 到自己账号。
2. 把本目录代码推送到你的 Fork：

```bash
git remote set-url origin https://github.com/<你的用户名>/Dify-WebClient.git
git add .
git commit -m "feat: custom frontend for tuomin workflow"
git push
```

> 本工作区已经完成修改：新增 `/tuomin` 页面、文件上传/工作流调用的服务端代理、环境变量示例和部署说明。

### 工作流对接契约

前端按下面字段调用 Dify，需与 `tuomin_agent` 工作流保持一致：

| 方向 | 字段 | 说明 |
|---|---|---|
| 输入 | `file` | 通过 `/files/upload` 上传后的 `upload_file_id`，以 `local_file` 方式传入 |
| 输入 | `keep` | 保留词，逗号/分号/换行分隔，可不填 |
| 输入 | `add` | 补充脱敏词，可不填 |
| 输出 | `result` | 脱敏后全文 |
| 输出 | `table` | Markdown 对照表 |
| 输出 | `total` / `masked` / `kept` | 命中数 / 实际脱敏数 / 保留词数 |

如果你的工作流输出字段名不同，改 `app/api/tuomin/run/route.ts` 里的 `inputs` 映射，或改 `app/tuomin/page.tsx` 里的 `Outputs` 类型与展示字段。

---

## 二、部署到 Vercel

1. 打开 <https://vercel.com/new>，选择 **Import Git Repository**，选中你刚 Fork 的仓库。
2. Framework 选 **Next.js**，Build Command 用默认 `npm run build` 即可。
3. 在 **Environment Variables** 中添加下面三项（见第三步）。
4. 点 **Deploy**。

也可以在本地用 CLI 部署：

```bash
npm install
npx vercel
```

---

## 三、配置环境变量

在 Vercel 项目 `Settings → Environment Variables` 添加：

| 变量名 | 值 |
|---|---|
| `NEXT_PUBLIC_APP_ID` | `6ce9af4c-e011-4f0e-82de-5c8c128e715d` |
| `NEXT_PUBLIC_APP_KEY` | `<Web API Key From Dify>`（换成真实 Key） |
| `NEXT_PUBLIC_API_URL` | `http://10.37.26.37/v1` |

另建议增加一项**服务端专用**变量（可选但推荐）：

| 变量名 | 值 |
|---|---|
| `DIFY_API_KEY` | 与上面相同的真实 Key；服务端优先使用它，优先级高于 `NEXT_PUBLIC_APP_KEY` |

配好后需要 **Redeploy** 才生效。

### 两个必须注意的问题

1. **Vercel 访问不了 `10.37.26.37` 这个内网地址。**  
   Vercel Serverless 函数运行在公网，RFC1918 内网地址不可达。部署前必须把 `NEXT_PUBLIC_API_URL` 改成：
   - Dify 服务的公网 HTTPS 域名（推荐），或
   - 反向代理 / Cloudflare Tunnel / frp / ngrok 等隧道地址，或
   - 如果只给公司局域网用，就别部署到 Vercel，改为本地部署本前端（见下）。  
   页面顶部会自动检测内网地址并给出红色提示。

2. **Vercel Hobby 的函数超时限制**（默认 10s）可能不够跑完文档提取 + LLM。  
   工作流较慢时建议升级到 Pro 并把 `app/api/tuomin/run/route.ts` 的 `maxDuration` 设为 60；代码里已经写了 60。

---

## 本地运行

```bash
cp .env.example .env.local
# 编辑 .env.local，填入真实 Key；内网环境可直接用 http://10.37.26.37/v1
npm install
npm run dev
```

打开 <http://localhost:3000>，会自动跳转到 `/tuomin`。

> Windows 本地构建若遇到 `.next\trace` 的 `EPERM`，先执行 `mkdir -p .next && touch .next/trace`（Git Bash）再 `npm run build`；这是本机文件锁问题，Vercel 不受影响。

---

## 目录说明

| 路径 | 作用 |
|---|---|
| `app/tuomin/page.tsx` | 脱敏工作台页面（上传/粘贴、保留词、补充词、结果展示） |
| `app/api/tuomin/upload/route.ts` | 代理 Dify `/files/upload` |
| `app/api/tuomin/run/route.ts` | 代理 Dify `/workflows/run` |
| `app/api/tuomin/status/route.ts` | 返回配置状态与内网地址警告，不暴露 Key |
| `config/server.ts` | 服务端读取环境变量、判断是否为内网地址 |
| `config/index.ts` | 应用标题、语言等前端配置 |
| `app/chat/page.tsx` | 保留的原始聊天界面 |

---

## 安全说明

- 原版模板把 `NEXT_PUBLIC_APP_KEY` 直接 import 进客户端组件，会打进浏览器 bundle。本版本已改为只在服务端 API Route 中读取。
- 即便如此，按教程要求仍保留 `NEXT_PUBLIC_APP_KEY` 变量；生产环境建议改用 `DIFY_API_KEY`，并给 Dify 应用单独建一个只用于前端的 Key。
- 上传的文件会经过你的 Dify 服务，请确认 Dify 所在网络与合规要求。

MIT License · 基于上游项目修改。
