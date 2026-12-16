# Actify-Blog

Actify 的个人网站、技术博客与中文内容后台。Next.js / React / Tailwind CSS，单实例 Node.js 24 + PostgreSQL，图片上传至 Cloudflare R2，网站部署于自己的服务器，通过 Cloudflare 代理访问。

## 开始使用

使用 Node.js 24、pnpm 10.33.3 和 PostgreSQL（已在 PostgreSQL 18 验证），先创建数据库 `actify_blog`：

配置好 `DATABASE_URL` 后，开发和生产服务在启动时自动创建缺失的表与索引，保留已有数据，无需手动运行迁移文件。数据库账号需有建表权限。初始管理员使用 `ADMIN_USERNAME`、`ADMIN_PASSWORD`。可在[用户管理](docs/studio-owner.md)把唯一管理员绑定到已注册的邮箱，绑定后旧密码和旧后台会话失效。临时任务可在[MCP 连接](docs/studio.md#后台-mcp)单独授权、选择期限和撤销。

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
# 编辑 .env.local，填写数据库连接、后台账号和密码；已有配置不要覆盖。
pnpm dev
```

Windows PowerShell 首次配置使用 `Copy-Item .env.example .env.local`。打开 `http://localhost:3000/admin`，首次使用环境变量中的账号和密码登录。内容保存在 `DATABASE_URL` 指定的 PostgreSQL 数据库，本地图片默认在被 Git 忽略的 `.data/uploads/`。数据库密码与后台登录密码分别设置。

文章和作品只保存在数据库，通过后台创建和编辑。新数据库初始没有内容；迁移到其他服务器时使用数据库备份恢复，Git 只同步代码。

## 内容管理

工作台有「写文章」「写短记」「添加作品」三个入口。改已有内容，直接从侧栏进入同名列表。见[短记发布与修改](docs/studio.md#发短记)。

| 入口 | 用途 |
| --- | --- |
| `/admin/categories` | 两级文章分类、双语名称与简介、图标、排序、显示状态和文章数 |
| `/admin/posts` | 写文章、筛选、管理草稿、回收和恢复 |
| `/admin/notes` | 写短记、按标题或正文搜索、编辑和管理发布状态 |
| [文章编辑页](docs/studio.md#写文章) | CodeMirror 6、Markdown 分栏预览、查找替换，停止输入 2 秒后自动保存，Ctrl / Cmd + S 手动保存 |
| `/admin/projects` | 中英文简介、封面、视频地址、技术标签、链接、排序与首页精选 |
| `/admin/feedback` | 审核文章、短记和作品评论，以站长身份回复，查看举报和湖畔信箱 |
| `/admin/media` | 选择、拖放或粘贴图片；复制链接；编辑页选封面或插入正文 |

保存草稿不改变线上版本，手动发布或预约到期后对读者生效，无需重新构建。中英文分别发布，共用 slug，中文链接使用 `/zh/blog/{slug}`；缺少译文时回退到另一语言。地址首次发布后锁定。回收站恢复后需再次发布。

保存失败和登录过期时保留输入，支持重新登录后重试；遇到多标签页修改会拒绝覆盖，需要复制文字后重新载入。页面离开前提示未保存修改，当前标签页也会暂存输入，但浏览器暂存不能替代备份。

Markdown 支持目录、GFM 表格、任务列表、代码高亮和代码标题、图片；不会执行 JSX、JavaScript 或原始 HTML。完整文章预览只允许管理员访问。

[阅读与评论](docs/reading.md)介绍文章、短记、作品和后台完整预览的共用版式、评论审核、旧数据兼容及本地浏览器测试。阅读和评论无需配置外部服务。

## Actify Studio

[湖畔工作室](docs/studio.md#湖畔工作室) 支持主题切换、快捷命令、创作日历、卡片视图、素材文件夹和站内阅读趋势。登录后打开 `/admin/home` 进入[首页可视化编辑](docs/studio.md#可视化编辑)。原 `/admin/settings` 保留表单模式。

[素材库](docs/studio.md#清理未引用的图片) 可筛选未引用图片。管理员确认删除后，服务端复查引用，删除对应的 R2 对象或本地原图，再移除素材记录。

从 `/admin` 开始写作、管理双语发布与排期。`/admin/settings` 配置网站，`/admin/transfer` 导入导出，`/admin/insights` 查看[站内数据分析](docs/insights.md)。搜索表现与 SEO 实验统一在 SEO-Worker 处理。读者入口为 `/reader`。参阅 [Studio 使用、可选接入与本地验收](docs/studio.md)。

本地 Agent 通过 [后台 MCP](docs/studio.md#后台-mcp) 连接管理 API。正式站与本机预览使用独立工具，编辑器不需要配置 AI 模型。

## 湖畔小屋

[首页各区域编辑入口与近况卡片配置](docs/studio.md#首页内容怎么改)。前台默认英文，顶部「中文」和「EN」切换语言。个人介绍、首页近况和联系方式在网站设置维护，首页定制支持分栏排序、导航、双语文案、图像、留言板和页脚。默认值见 `src/data/site.tsx` 与 `src/lib/home-options.ts`。后台继续使用独立宽布局。

- 默认点击小屋进入博客，电脑进入作品，邮箱跳到首页反馈区，渔夫触发钓鱼彩蛋。自定义首页背景图会暂停钓鱼，清空图片可恢复互动湖景。首页缺少文章时默认展示已有近况。发布后优先显示置顶文章，其余按时间补足配置数量（默认三篇），文章未设封面时显示像素插图。作品详情使用 `/projects/{slug}`。
- 首页采用 1200px 双栏，800px 及以下切换为单栏。桌面联系卡在侧栏，窄屏按后台「首页定制 → 模块与排序」顺序排列。联系开关同时控制名片社交链接。场景暂停和系统减少动画选项对页脚萤火虫和寄信动画生效。湖畔留言板沿用原匿名反馈接口和审核队列。
- 小屋统计按当前语言（含回退）的可见文章去重，字数按汉字和其余单词估算，无文章时可显示近况数。作品计入所有已发布作品。重启天数默认从北京时间 2026-12-14 首天起算。最近动态按发布日期展示，未发表时取站主近况。热门标签默认按文章数量取前 8 个，支持别名，点击通过 `?tag=` 筛选，筛选页不参与索引。
- 短记可从工作台直接创建，默认不进文章列表。旧稿的分类或单个标签填「短记」「随笔」「Note」「Notes」或「Moments」会收录到 `/notes`。SEO 文章直接选择「出海 SEO」分类。中英文译文分别选择分类并发布。分类页和全部文章共用同一归档，旧 `/lab` 永久跳转到 `/blog/category/seo`。详见 [文章分类](docs/studio.md#文章分类)。短记为空时展示现有近况。
- 顶部「登录 / 注册」、探索菜单和评论区都能[用邮箱验证码登录](docs/reader-login.md)。首次验证自动注册。登录后可在「我的账号」查看书架、进入星落湖、修改订阅偏好或退出。访客收藏留在当前浏览器，账号收藏跨设备同步。撤回的文章不再显示。
- Ctrl / Cmd + K 搜索已发表文章的标题、摘要、分类和标签，以及作品名称、简介和技术栈。支持已发布正文片段检索，草稿不进入搜索。
- 右上角扬声器开启湖浪、风和雨声。「湖畔场景」可调音量、开关湖畔旋律、暂停动画、切换浅色阅读。时间和季节可以跟随设备，天气手动选择。刷新默认静音，不请求定位。点击码头左侧水面试试涟漪，点渔夫看鱼跃和小猫。详见[首页声音、动画与验收](docs/lake-home.md)。

## 部署与数据

生产环境设置 `DATABASE_URL`、公开来源 `SITE_ORIGIN` 和 R2 配置，通过 HTTPS 登录。素材使用 R2 的 S3 API 上传，读者直接通过图片公开域名加载，无需配置本地图片目录；本地开发可用 `MEDIA_STORAGE=local`，图片默认保存在 `.data/uploads/`。配置见 [部署说明](docs/admin.md)。代码升级需要构建，内容发布直接更新 PostgreSQL。

- [后台、美国服务器部署、Cloudflare 缓存、备份恢复](docs/admin.md)
- [异地加密备份、素材增量存储、离线密钥和新服务器恢复](docs/disaster-recovery.md)
- [反馈审核](docs/feedback.md)
- [源码结构](docs/structure.md)
- [SEO 与域名验收](docs/seo-launch.md)
- [全站交互性能审计、生产构建基准和复测方法](docs/performance-2026-12-14.md)
- [移动端交互、长文滚动与页面切换复测](docs/mobile-performance-2026-12-16.md)
- [工作台、内容列表、素材与卡片动效复测](docs/studio-performance-2026-12-16.md)

## 检查

```sh
pnpm lint
pnpm typecheck
pnpm test:cms
pnpm test:r2
pnpm build
pnpm test:admin
```

完成构建后，`pnpm test:editor` 使用 playwright-core 启动本机 Edge，检查桌面及手机宽度的写作、格式与模板、图片粘贴、双语草稿和发布。可通过 `EDITOR_BROWSER=chrome` 切换本机浏览器。测试在随机回环端口及独立临时数据库中运行，图片仅保存到临时目录。

测试使用真实 PostgreSQL，通过 `TEST_DATABASE_URL`（未设置时使用 `DATABASE_URL`）的账号创建随机临时库并在结束后清理，需要 CREATEDB 权限，不操作原库内容。备份检查需要 `pg_dump` / `pg_restore` 在 PATH 中，或设置 `PG_BIN_DIR`。覆盖启动自动建表、并发保存与限流、草稿隔离、中英文发布、鉴权、图片解码、反馈审核、生产 HTTP 输出、重启与备份恢复。`test:r2` 仅模拟 S3 传输，不会使用真实 R2 密钥或存储桶；`test:admin` 自动启动和关闭临时生产服务，需要先构建。

站点检查：使用与生产服务相同的 `DATABASE_URL`，执行 `node scripts/check-site.mjs http://localhost:3000`，验证 SEO、SSR、语言、RSS、站点地图、分享图和 404。不会修改内容；连接时会初始化缺少的 CMS 表。

## 声明

- 基于 [Magic UI Portfolio](https://github.com/dillionverma/portfolio) 二次开发，感谢原作者 Dillion Verma。
- 保留原项目 MIT 许可证及版权声明，详见 [LICENSE](LICENSE)。
