# 后台与单机部署

## SEO-Developer 容器部署

容器部署与下方 systemd 方案二选一。项目根目录运行 `bash deploy/deploy.sh`，Compose 文件为 `deploy/compose.yaml`，HTTP 服务为 `web`，端口变量为 `APP_PORT`。使用外部 PostgreSQL 服务及独立数据库，健康检查路径为 `/sitemap.xml`，它会读取已发布文章。首次启动使用空库时只有站点基础页面。导入旧内容前，先备份现库，在独立库验证恢复和素材引用。

平台注入数据库连接、网络和端口。管理员、站点来源和 R2 参数通过受限运行配置传递，构建时不需要生产凭据。仅在代理确实重写 X-Real-IP 后启用 TRUST_PROXY。应用端口仅绑定回环，由平台 Caddy 提供 HTTPS。构建产物用 Git 提交标记，部署后核对运行镜像的 org.opencontainers.image.revision、容器健康和公网访问。只有更新应用代码才需要重新构建。

## 编辑与发布

像素工作台与前台按独立主题显示。首页可视化编辑入口 `/admin/home` 需管理员登录，保留 `/admin/settings`。编辑中的预览在浏览器内生成，不生成公开预览链接。素材分组复用 media.name 显示名称，不修改 filename、存储对象或 URL。具体操作见 [Studio 手册](studio.md#可视化编辑)。

分类在 [文章分类](studio.md#文章分类) 管理。配置保存在 `site_config.settings.categories`，沿用站点设置的版本冲突保护。可选的 `parent` 保存一级分类的 slug。旧记录默认为一级，接口拒绝缺失上级、自引用、循环和第三层。分类总数仍最多 60，中英文名称和标识需全局唯一。旧配置读取时提供六项初始分类。新选择存为译文的 `category` 字段（@ 加标识）。导入旧内容时保留原分类文本，发布快照不会被批量改写。备份和恢复时请同时保留站点设置与文章。

「首页定制」可以开关星落湖故事入口。「文章分类」展开后可指定该分类映射的岛屿。子分类默认沿用上级的岛屿映射，也可单独指定。用 `pnpm test:categories` 在独立回环测试库和本地生产构建中验证。读者从 `/world` 或 `/zh/world` 出发，旅途记录提供已解锁内容的原文链接。系统只从已公开的文章、短记与作品生成事件，隐藏分类及勾选 `hideFromBlog` 的译文会被排除。首次启动时 PostgreSQL 创建 `lake_berths` 为现有内容分配地址，并创建 `reader_saves` 保存读者主动上传的云存档。两张表均需备份。访客进度和湖畔护照保存在浏览器内。详见[《最后一班夜邮》](last-night-post.md)和[存档与内容映射](lake-open-world.md)。

登录 `/admin` 后进入工作台，点击文章进入列表。网站配置、编辑器、排期、MCP 与可选集成见 [Studio 手册](studio.md)。正文采用 CodeMirror 6，默认单栏写作，桌面可切换为分栏，手机通过「写作 / 预览」切换。详见[写文章](studio.md#写文章)。文章设置包含地址、分类、标签、日期、作者和封面。中英文分别编辑和发布，英文不会自动翻译。

停止输入 2 秒后自动保存，或点「保存草稿」/ Ctrl / Cmd + S。「完整预览」先保存，再打开受登录保护的新标签页。发布前核对语言、地址和必填项；发布后新请求直接使用已发布版本。已打开的前台页面需要刷新。

每条内容有 JSONB `data`（草稿）、`published`（线上快照）和递增 `version`。保存、发布在同一个 PostgreSQL 事务内锁定内容行并核对版本，409 冲突不覆盖新内容。每次发布只替换所选语言。撤回后其他已发布译文仍可访问；全部撤回后详情与分享图返回 404，列表、RSS、站点地图移除该地址。回收站撤下所有译文；恢复只回到草稿。首次发布后地址锁定，文章可恢复到单语检查点，自动保存不会逐次创建历史版本，未提供永久删除。

作品草稿与线上版本同样分开；修改首页精选、排序、简介后需发布。素材上传生成公开链接。接收实际解码、重新编码的 JPEG / PNG / WebP / GIF，最多 10MB、2500 万输入像素、动画最多 100 帧。保留已有外部图片、视频地址，不提供视频上传。清理未引用图片见 [素材库操作说明](studio.md#清理未引用的图片)。

## 数据与命令

`DATABASE_URL` 指定 PostgreSQL 数据库，保存内容、反馈、会话和限流记录。`pnpm dev` / `pnpm start` / systemd 启动时自动创建缺少的 CMS 表和索引，完成后才处理应用请求；不需要手动执行 SQL 或迁移文件。已有表和数据保留，多个进程同时启动时通过事务锁串行建表；建表失败会阻止启动并报告错误。数据库本身与账号需预先准备，应用账号需要建表权限。CLI 首次连接也复用同一逻辑。应用使用连接池，不在客户端暴露连接地址。

```dotenv
DATABASE_URL=postgresql://actify:替换为实际密码@127.0.0.1:5432/actify_blog
```

密码中的 `@`、`:`、`/`、`#` 等字符需做 URL 编码。开发凭据只放被 Git 忽略的 `.env.local`。服务器只在本机开放 PostgreSQL，应用通过 `127.0.0.1:5432` 连接；远程数据库使用带证书校验的 TLS 连接。

图片全部使用 R2 时无需配置本地目录。本地开发图片与旧素材默认保存在 `.data/uploads/`；只有需要保留本地图片时，才额外设置 `DATA_DIR` 指向持久化目录，例如 `/var/lib/actify`。数据库文件由 PostgreSQL 管理，不放进应用目录。CLI 读取 `.env.local` / `.env`，进程环境变量优先。

浏览器通过 `POST /api/admin/media` 提交单个 `multipart/form-data` 文件字段 `file`。整份请求在解析之前限制为 10 MiB 加 16 KiB 表单开销，文件本身仍限制为 10 MiB。旧编辑页和 MCP 仍可发送原始图片及 `X-Filename`。两种传输共用同源校验、管理权限、限流、图片解码重编码和存储逻辑。图片上传错误不会暂停草稿自动保存。用 `pnpm test:editor` 和 `pnpm test:admin` 回归浏览器与接口。

线上新图片存储在 R2，PostgreSQL 保留文件名、尺寸、类型、存储位置和永久公开 URL。素材库、封面和正文直接使用这个 URL。旧本地记录继续从 `/media/` 读取，切换存储不会自动清理原图。

```sh
pnpm data:backup /private/backups/actify-2026-09-21
```

管理员绑定、交接、用户停用、Agent 密钥和恢复注意事项见[唯一管理员和用户管理](studio-owner.md)。下列密码规则仅用于尚未绑定读者的初始账号。绑定后需要管理员邮箱验证码，预置了独立密码的管理员还需先验证该密码。

初始账号和密码直接配置在本地 `.env.local`（也支持 `.env`）或服务器 `/etc/actify.env`：

```dotenv
ADMIN_USERNAME=admin
ADMIN_PASSWORD=
```

填入 12–256 个字符的独立强密码，不要留空；账号最长 128 个字符，区分大小写。未配置或密码长度不合要求时拒绝登录，不使用默认密码。修改账号或密码后重启服务，旧会话失效。凭据仅从服务端环境变量读取，使用 scrypt 和恒定时间比较校验；会话只存令牌哈希和凭据指纹。会话有效期 7 天，生产 Cookie 为 HttpOnly / Secure / SameSite=Strict。

初始密码登录每 IP 最多 10 次 / 10 分钟、全站最多 100 次 / 10 分钟；后台写入最多 120 次 / 分钟，图片上传最多 20 次 / 分钟。错误格式的登录请求也计数，账号和密码错误使用相同提示。限流计数保存在 PostgreSQL，重启不清零，超限返回 429 和 Retry-After。退出登录不受写入限流影响。写入接口同时校验来源和请求大小。

## 本地 Agent 访问

仅由本机运行 [后台 MCP](studio.md#后台-mcp)，使用 HTTPS 后台认证、同源检查、写入限流与版本校验。服务器无需安装 MCP 或配置模型密钥。后台写作助手及其模型接口已移除。管理员账号不要写进 MCP 客户端配置、Git 或运行日志。

## 素材删除

- 仅在独立的 `/admin/media` 页面提供单张永久删除。接口 `DELETE /api/admin/media/{id}` 校验同源请求、管理员会话和写入限流。服务端根据数据库记录确定存储位置，只接受应用生成的图片文件名，禁止客户端指定对象键。R2 公开地址必须匹配当前配置，使用原存储桶的 DeleteObject 权限。
- 列表、未引用筛选和删除以文件名匹配已保存的文章、作品（含回收站与发布快照）、网站配置、历史版本、预约及实验记录。纯文本中出现同名文件也会受到保护。站外引用和未保存的内容无法检测。保存与删除通过素材行锁协调，引用冲突返回 409，素材不存在返回 404。应用的完整备份从获取快照前到原图复制结束会阻止后台删除。
- R2 使用签名 DELETE，本地素材只移除上传目录对应的原图。原图删除成功后才删除数据库记录。存储拒绝操作时保留记录。网络中断或数据库提交失败时两边状态可能短暂不一致，先核对再重试同一素材。删除不会清除旧备份和 [R2 自定义域名缓存](https://developers.cloudflare.com/r2/reference/consistency/)。单独的数据库备份无法还原原图。

## Cloudflare R2 素材

正文粘贴、素材库和还原工具共用 `writeR2Image`。发送签名 PUT 时显式带上最终图片字节数 `Content-Length`，避免 Next.js 重建请求时将图片转成未知长度的流。此值取自编码后的文件，不沿用浏览器表单长度。[R2 错误说明](https://developers.cloudflare.com/r2/api/error-codes/)列出缺少长度时的 411。后台会将存储上传失败转为 502。只看到 502 时应核对上传计数、素材记录和对象目录，不能仅凭状态码断定是哪一种上游错误。

在 R2 选择现有存储桶 `blog`，创建仅授权该桶的 **Object Read & Write** S3 凭据。后台用 Access Key ID / Secret Access Key，通过 S3 API 上传、备份和删除，不使用 Cloudflare 全局 API Key。Endpoint 从存储桶设置复制，去掉末尾 `/blog`，保留 `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`，签名 region 为 `auto`（桶的位置显示 APAC 也使用 auto）。[R2 S3 API](https://developers.cloudflare.com/r2/api/s3/api/)。

此桶已绑定公开图片域名 `img.actify.cc`，截图显示域名活动且访问已启用。生产使用这个 Custom Domain，可使用 Cloudflare 缓存；无需启用公共开发 URL `r2.dev`。[公开存储桶说明](https://developers.cloudflare.com/r2/buckets/public-buckets/)。不要把备份、数据库或私密文件放进这个公开素材桶。

在服务器 `/etc/actify.env` 设置以下变量，本地需要测试真实上传时也可写入被 Git 忽略的 `.env.local`：

```dotenv
MEDIA_STORAGE=r2
R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
R2_BUCKET=blog
R2_ACCESS_KEY_ID=服务端凭据
R2_SECRET_ACCESS_KEY=服务端凭据
R2_PUBLIC_URL=https://img.actify.cc
```

`R2_PUBLIC_URL` 是公开 HTTPS 域名的根地址，不是 S3 Endpoint，不包含桶名、路径或签名参数。对象统一写入 `media/{随机UUID}.{扩展名}`。密钥不要放在 `NEXT_PUBLIC_` 变量、聊天、截图或 Git 中。

图片先上传到同源后台，鉴权并实际解码、重新编码后再发到 R2；不向浏览器发写入凭据，也无需给桶开放浏览器 PUT CORS。上传失败不会在素材列表留下成功记录。R2 对象设置正确的 Content-Type 和一年 immutable 缓存头，文件名不复用；上线后不要设置会删除 `media/` 对象的过期生命周期规则。

生产默认使用 R2，缺少配置会明确提示，不静默写到本地。开发未配置 R2 时默认本地，也可显式 `MEDIA_STORAGE=local`。切换上传位置不改变旧素材的存储记录。第一版不扫描或自动导入桶内原有文件；已有公开 URL 仍可填写为封面或正文图片。

本地 `.env.local` 已按提供的桶设置填写 Endpoint、桶名和公开域名；补齐两项访问密钥后重启服务，在素材库上传一张测试图，确认返回 `img.actify.cc` 链接，在未登录窗口也能打开，再测试插入正文和设为封面。密钥尚未填写，本地模拟检查不代表已经连通真实 R2。部署时将这些 R2 变量一并写入服务器 `/etc/actify.env`。

## 美国服务器（Ubuntu / Debian + Caddy）

请求路径：浏览器 → Cloudflare → Caddy HTTPS → 127.0.0.1:3000 → Next.js → PostgreSQL；图片通过 `img.actify.cc` 直接访问 R2。沿用已有 Caddy，应用用 systemd 管理。

### 1. 安装运行环境

使用受支持的 Ubuntu / Debian。以下命令用于尚未安装 Node.js / PostgreSQL 的服务器；已有环境先检查版本，不重复创建数据库或替换其他应用的运行环境。项目使用 Node.js 24、pnpm 10.33.3，PostgreSQL 已在 18 验证，Caddy 配置要求 2.8 或更高。

```sh
sudo apt update
sudo apt install -y ca-certificates curl git postgresql-common

# NodeSource 的 Node.js 24 软件源，安装到系统路径。
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/actify-node-setup.sh
sudo bash /tmp/actify-node-setup.sh
sudo apt install -y nodejs
sudo npm install -g pnpm@10.33.3

# PostgreSQL 官方软件源；脚本会确认当前发行版。
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh
sudo apt update
sudo apt install -y postgresql-18 postgresql-client-18
sudo systemctl enable --now postgresql

node --version
pnpm --version
psql --version
caddy version
```

安装来源：[NodeSource](https://github.com/nodesource/distributions)、[PostgreSQL Ubuntu](https://www.postgresql.org/download/linux/ubuntu/) / [Debian](https://www.postgresql.org/download/linux/debian/)。`pg_dump` / `pg_restore` 使用与数据库匹配的主版本，放入 PATH。若系统安装了多个版本，可在 `/etc/actify.env` 加 `PG_BIN_DIR=/usr/lib/postgresql/18/bin`。systemd 使用 `/usr/bin/node`，路径不同则按 `command -v node` 的结果调整 ExecStart，并确保 actify 用户可执行。

### 2. 放入代码、创建数据库

先把准备上线的版本（包括 `deploy/Caddyfile`）推送到仓库，或上传到服务器。依赖和构建在 Linux 上生成，不复制 Windows 的 `node_modules` / `.next` / 开发环境文件。以下为首次部署，已有目录或数据库请沿用。

```sh
sudo useradd --system --create-home --shell /bin/bash actify
sudo install -d -o actify -g actify -m 700 /var/backups/actify
sudo install -d -o actify -g actify /opt/actify
sudo -u actify git clone https://github.com/xfrrn/Actify-Blog.git /opt/actify
# 仅在新服务器上创建应用账号与数据库，已有数据库不用重复创建：
sudo -u postgres createuser --pwprompt actify
sudo -u postgres createdb --owner=actify actify_blog
```

数据库只监听本机；服务器防火墙和云安全组保留现有 SSH 管理入口，网站开放 80/443，3000 和 5432 不对公网开放。

### 3. 配置生产环境

用 `sudoedit /etc/actify.env` 写入以下配置，填入数据库连接、后台账号密码与前面说明的 R2 S3 凭据：

```dotenv
DATABASE_URL=postgresql://actify:替换为实际密码@127.0.0.1:5432/actify_blog
ADMIN_USERNAME=admin
ADMIN_PASSWORD=
SITE_ORIGIN=https://actify.cc
TRUST_PROXY=1
MEDIA_STORAGE=r2
R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
R2_BUCKET=blog
R2_ACCESS_KEY_ID=替换为实际访问密钥
R2_SECRET_ACCESS_KEY=替换为实际秘密密钥
R2_PUBLIC_URL=https://img.actify.cc
GOOGLE_SITE_VERIFICATION=
```

填写 `ADMIN_PASSWORD` 后再启动。数据库密码中的特殊字符需要 URL 编码；`SITE_ORIGIN` 必须与后台访问地址完全相同，不加末尾 `/`。代码里的正式域名也在 `src/data/site.tsx`，换域名时一并修改。然后限制环境文件权限：

```sh
sudo chown root:actify /etc/actify.env
sudo chmod 640 /etc/actify.env
```

### 4. 初始化并启动应用

缺失的表由服务启动时自动创建，后台使用环境变量中的账号和密码登录。新数据库没有文章和作品，启动后在后台添加。

```sh
cd /opt/actify
sudo -u actify pnpm install --frozen-lockfile
```

如果要保留已有内容，先在原环境运行 `pnpm data:backup <新目录>`，将完整备份私下传到服务器，按后文恢复到空数据库和空的本地恢复目录，再执行下面的构建与启动。Git 只同步代码，不包含数据库内容；全新站点可直接执行：

```sh
sudo -u actify node --env-file=/etc/actify.env node_modules/next/dist/bin/next build
sudo cp deploy/actify.service /etc/systemd/system/actify.service
sudo systemctl daemon-reload
sudo systemctl enable --now actify
curl -I http://127.0.0.1:3000/blog
```

[systemd 单元](../deploy/actify.service)读取 `/etc/actify.env`，并在本机 PostgreSQL 服务之后启动。

### 5. 合并 Caddy 配置

把 [Caddyfile](../deploy/Caddyfile) 的内容合并进 `/etc/caddy/Caddyfile`，保留已有站点和证书策略。全局 `{ ... }` 块最多一个且必须位于文件开头：已有全局块时，把示例的 `servers` 设置合进去；已有 `servers` / `trusted_proxies` 时核对并合并，避免重复或扩大信任范围。`actify.cc` 也只保留一个站点块。

`TRUST_PROXY=1` 依赖 `header_up X-Real-IP {client_ip}`：覆盖请求自带的 X-Real-IP；仅当连接来自可信 Cloudflare 网段时，才读取 CF-Connecting-IP。其他连接使用实际来源 IP。不要直接转发任意请求的 CF-Connecting-IP，也不要把 Node 端口开放到公网。应用负责登录每 IP 10 次 / 10 分钟、反馈 3 次 / 分钟的限流，无需额外 Caddy 插件。

示例已包含核对日期的官方 IPv4 / IPv6 网段。上线时及范围变化后，对照 [IPv4](https://www.cloudflare.com/ips-v4) / [IPv6](https://www.cloudflare.com/ips-v6) 更新 `trusted_proxies static`。参考 [Caddy 可信代理](https://caddyserver.com/docs/caddyfile/options#trusted-proxies) 与 [请求头覆盖](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#headers)。

```sh
sudo cp -p /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-actify
sudoedit /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
# 只在校验通过后执行：
sudo systemctl reload caddy
```

### 6. HTTPS、Cloudflare 与切换

已有 `actify.cc` 有效证书时沿用。如果这是新域名、Caddy 还没有证书，可以在切换时先将 `actify.cc` 的 A 记录指向服务器并暂时关闭代理（灰云），确认 80/443 可达，让 Caddy 自动签发证书；不要留下指向旧服务器的 AAAA 记录。`curl -I https://actify.cc/blog` 正常后再开启橙云。后续保持 HTTP ACME 验证路径可达，不让旧 Worker、重定向或 WAF 挑战拦截证书续期。参考 [Caddy 自动 HTTPS](https://caddyserver.com/docs/automatic-https)。

若要一直保留橙云，可为 Caddy 配置 Cloudflare Origin CA 证书（显式 `tls <证书路径> <私钥路径>`，需 caddy 用户可读），或沿用已有 DNS 验证方案；Origin CA 证书供 Cloudflare 回源使用，浏览器不能直接信任它。参考 [Origin CA](https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/)。

Cloudflare SSL/TLS 选 **Full (strict)**，要求源站证书未过期且匹配域名。[官方说明](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/)。若域名仍绑定旧 Worker，解绑其 Custom Domain / Route 后将 DNS 指向新服务器。域名归一化和 Search Console 见 [SEO 文档](seo-launch.md)。

按下一节配置缓存后，访问 `https://actify.cc/admin`，验证登录、草稿发布、图片上传和中英文页面，并运行：

```sh
cd /opt/actify
sudo -u actify node --env-file=/etc/actify.env scripts/check-site.mjs http://127.0.0.1:3000
sudo journalctl -u actify -n 100 --no-pager
sudo journalctl -u caddy -n 100 --no-pager
```

## Plausible 访问统计

前台布局 `src/app/(site)/layout.tsx` 使用 Next.js 的 `Script` 加载自托管 Plausible CE 官方脚本，无需额外 npm 包或浏览器 API Key。在实际生产环境文件中同时配置：

```dotenv
PLAUSIBLE_DOMAIN=actify.cc
PLAUSIBLE_ORIGIN=https://stats.actify.cc
```

`PLAUSIBLE_ORIGIN` 是统计平台根地址，不带脚本路径；域名必须与 Plausible 中登记的网站一致。两项都留空时不启用，只有一项填写时明确报配置错误。配置在服务器渲染时读取，修改后重启 Node 服务；首次安装或代码升级仍须构建。

脚本在页面交互初始化后加载，自动采集首次访问和 Next.js 前台路由切换；使用官方 `script.exclusions.js` 排除 `/admin` 及全部子路径，后台和草稿预览也不挂载脚本。`pnpm dev` 不加载统计；生产脚本本身忽略 localhost、自动化浏览器及主动设置忽略标记的访客。默认接入页面浏览和参与度，不自动定义反馈提交、外链点击等自定义事件或目标。

在 `https://stats.actify.cc/actify.cc` 查看报表；数据由独立 Plausible 服务持久化，这里不调用 Stats API，也不需要把管理员密码或 API Key 放进网站。采集从接入后的真实访问开始，过去未采集的数据不会补回。`pnpm test:admin` 覆盖配置启用 / 关闭、后台和私有预览排除；浏览器验收另核对实际事件请求与前台跳转。

2026-10-04 当前生产应用位于新主机 `/srv/apps/Actify-Blog`，使用 `.env`、`actify-blog.service` 和 Node.js 24；本文 `/opt/actify`、`/etc/actify.env` 与 `actify.service` 是首次部署示例，已有服务沿用实际路径。

## Cloudflare 缓存

动态输出均读已发布数据并带 no-store / private。以下两条 Cache Rules **仅匹配主站 `actify.cc`**，不要让主站绕过规则同时匹配图片子域名。移除旧的 Cache Everything、强制 Edge TTL 或 APO 全页缓存：

| 匹配 | 行为 |
| --- | --- |
| 路径以 /_next/static/ 或 /media/ 开头 | Eligible for cache，尊重源站 Cache-Control |
| 不属于以上两个路径的所有请求 | Bypass cache |

后台、接口、预览、HTML、RSS、sitemap 和动态分享图明确回源。带哈希的 JS / CSS / 字体与随机文件名上传图片长期缓存。旧 public 图片第一版也绕过，避免同名替换后看到旧图。[Cache Rules 设置](https://developers.cloudflare.com/cache/how-to/cache-rules/settings/)。

R2 图片域名单独匹配 `http.host eq "img.actify.cc"`，允许缓存并尊重对象 Cache-Control。这些图片由 Cloudflare / R2 直接响应，不经美国服务器；`/media/` 保留给本地旧图片和兼容跳转。

切换后清一次旧缓存，检查中文 / 英文页面、后台和 API 没有 CF-Cache-Status: HIT，公开上传图片重复请求可以出现 HIT。语言由 Cookie 决定，不能缓存 HTML。发布无需清缓存或构建；外部社交平台自己的分享图缓存不受此服务控制。

## 备份与恢复

正式环境保留每天北京时间 04:20 的机内数据库备份，并于 09:15 单独执行异地备份。每天生成数据库与索引主档，素材按内容去重后增量上传。恢复工具会取齐指定日期引用的加密包。OVH 只签名上传，备份桶的管理与解密能力留在服务器外。遇到服务器故障或入侵，请先看[异地备份与灾难恢复](disaster-recovery.md)。下方为应用自带的手动导出与恢复命令。

备份通过原生 `pg_dump` 导出 `actify.dump`，在同一个 PostgreSQL 快照下读取素材清单，包含全部引用图片和 SHA-256 清单；不备份登录会话和限流记录。R2 图片通过带签名的 S3 GET 下载进入备份，旧本地图片直接复制；任何下载失败都不会写出成功清单。可在线执行，R2 文件需保持不删除、不覆盖。备份输出必须为 DATA_DIR 外一个不存在的新目录，父目录先创建。[pg_dump 说明](https://www.postgresql.org/docs/current/app-pgdump.html)。

```sh
cd /opt/actify
sudo -u actify /usr/bin/node --env-file=/etc/actify.env scripts/admin.mjs backup /var/backups/actify/manual-2026-09-21
```

定期把完整目录复制到服务器外的私有存储。备份含未公开内容和搜索词，从旧版本升级的数据库备份还可能包含历史密码哈希，不提供公开下载。仓库 public 文件随代码部署；已有外部媒体仍依赖原图片服务，不包含在本地上传备份中。

恢复先验证全部哈希和图片引用，通过 `pg_restore --single-transaction` 写入空 PostgreSQL 数据库，并清空会话。只恢复自己创建或信任的备份。R2 素材恢复到原桶和原公开域名：缺失对象会重新上传；已有对象逐字节一致时复用，不一致则报错，绝不覆盖。需要原桶的读写凭据；环境变量中的后台账号密码、数据库连接密码和 R2 密钥不包含在备份中。保持原图片域名有效，正文里的公开 URL 才继续可用。

恢复需要**无应用表的空数据库**和**不存在或空的本地恢复目录**（默认 `.data`，可用 `DATA_DIR` 修改），保留原数据库。示例使用独立目录：

```sh
sudo systemctl stop actify
cd /opt/actify
sudo -u postgres createdb --owner=actify actify_blog_restored
sudo install -o root -g actify -m 640 /etc/actify.env /etc/actify-restore.env
# 编辑 /etc/actify-restore.env：DATABASE_URL 的库名改为 actify_blog_restored，
# DATA_DIR 改为 /var/backups/actify/restored-data。
sudo -u actify /usr/bin/node --env-file=/etc/actify-restore.env scripts/admin.mjs restore /var/backups/actify/manual-2026-09-21
# 验证完成后，在 /etc/actify.env 应用同样的 DATABASE_URL 与 DATA_DIR。
sudo systemctl start actify
```

该示例将恢复库和恢复目录作为新的持久化存储；后续备份另选 DATA_DIR 之外的新目录。保留旧库，核对文章、译文、作品、反馈、图片，重启后再检查。失败可停服务切回旧 DATABASE_URL / DATA_DIR。文件移动失败时暂存图片仍保留，不自动删除；修正目录问题后核对再启动。

代码升级：先备份，停止服务，更新代码和依赖并构建，启动服务。保留 PostgreSQL 数据库、R2 图片及已有的本地图片目录，不从仓库覆盖后台内容。日志：`journalctl -u actify -n 100`。

## 验收

```sh
pnpm lint
pnpm typecheck
pnpm test:cms
pnpm test:r2
pnpm build
pnpm test:admin
```

测试连接取 `TEST_DATABASE_URL`，未设置时取 `DATABASE_URL`。测试账号需有 CREATEDB 权限：每次创建随机 `actify_test_*` 库，结束只清理本次创建的库，不操作原博客库。生产账号不必有此权限，另行配置测试账号即可。

核心测试验证真实并发保存、限流、pg_dump 备份和 pg_restore 恢复，并拒绝损坏备份。R2 测试使用假凭据和模拟传输，核对 S3 签名、上传和删除失败、引用保护、并发写入及删除、混合备份与不覆盖恢复。HTTP 测试从空数据库启动，验证自动建表、权限、来源、动态发布、译文、RSS / sitemap / 分享图、作品、媒体、审核，重启后检查缺失表补齐、内容与图片保留。

完整站点检查使用与运行服务相同的 DATABASE_URL，不修改内容；连接时会初始化缺少的 CMS 表：

```sh
node --env-file=/etc/actify.env scripts/check-site.mjs http://127.0.0.1:3000
```

参考 [Next.js 自托管](https://nextjs.org/docs/app/guides/self-hosting)。目标 Linux 服务、证书、真实 Cloudflare 规则需在服务器验收，本地检查不代表已远程部署。
