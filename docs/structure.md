# 项目结构

| 任务 | 入口 |
| --- | --- |
| 文章、作品、反馈、图片 | /admin |
| 个人资料、首页近况、联系方式 | src/data/site.tsx |
| 前台首页、博客、作品 | src/app/(site)/ |
| 前后台路由、菜单和工作室过渡 | [交互和验证](interface-motion.md) · src/components/layout/motion.tsx · src/components/layout/motion.css · scripts/check-motion.mjs |
| 湖畔首页音景、天气与钓鱼动画 | [设置与复测](lake-home.md) · src/components/lake/frame.tsx · src/components/lake/use-lake-audio.ts · src/components/lake/sound.ts · src/components/lake/world.js · scripts/check-lake-home.mjs |
| 读者邮箱登录注册与 QQ SMTP | [设置和验收](reader-login.md) · src/lib/reader-mail.ts · src/lib/readers.ts · src/app/api/reader/ · src/app/admin/settings/email/ |
| 星落湖旅人漂流瓶、回信、关键词机审与 MCP | [玩法、隐私与验证](lake-bottles.md) · src/lib/drift/ · src/app/world/bottle-post.tsx · src/app/admin/lake/bottles/ · scripts/bottle-tools.mjs |
| 星落湖内容成长、居民口信、工坊状态与发布预览 | [玩法与验收](lake-growth.md) · src/lib/world/impact.ts · src/lib/world/open/growth.ts · src/app/world/lake-life.ts |
| 星落湖 AI 故事工坊、生成队列与审核 | [配置、预算与验证](lake-ai.md) · src/lib/lake-ai/ · src/app/admin/lake/ · src/lib/world/open/legends.ts |
| 星落湖《最后一班夜邮》主线、分支和尾声 | [剧情、邮局和验证](last-night-post.md) · src/lib/world/open/ · src/app/world/ · scripts/check-world-night*.mjs · scripts/check-world-route.mjs |
| 星落湖自由探索、海图、居民、物品与存档 | [探索引擎与验收](lake-open-world.md) · [海图与岸边导航](lake-open-world.md#海图与岸边导航) · src/app/world/ · src/lib/world/open/ · src/app/api/world/ · src/app/api/reader/voyage/ |
| 星落湖故事绘本、公开内容映射与本机创作地图 | [使用与验证](world-lab.md) · src/app/world/ · src/lib/world/ · world-lab/ |
| 后台页面和交互 | src/app/admin/、src/components/admin/ |
| 字体、主题、样式 | src/app/layout.tsx、src/app/globals.css |
| 文章排版 | src/components/blog/markdown-body.tsx、src/mdx-components.tsx |
| 分享图 | src/lib/opengraph-image.tsx |
| 正式域名、canonical | src/data/site.tsx 的 DATA.url |
| 来源校验 | SITE_ORIGIN 环境变量 |

```text
public/                   静态资源和分享图字体
src/app/(site)/           湖畔首页、博客、专题、作品列表与详情
src/app/admin/            独立宽布局、受保护编辑页和预览
src/app/api/admin/        登录、会话、内容、素材、审核
src/app/api/feedback/     访客反馈提交
src/app/api/discover/     已发布文章和作品的搜索字段
src/components/lake/      场景绘制、音效、语言与导航、搜索、收藏、专题和前台样式
src/app/media/            公开上传图片
src/lib/cms-*.ts          PostgreSQL 连接池、自动建表、模型、版本检查
src/lib/admin-*.ts        密码、会话、来源和大小校验
src/lib/posts.ts          已发布文章、语言选择、Markdown 元数据
src/lib/projects.ts       已发布作品
src/lib/r2.ts             R2 S3 签名上传、读取和恢复保护
scripts/admin.mjs         pg_dump 备份与恢复
scripts/check-*.mjs       核心与生产 HTTP 检查
deploy/                  systemd / Caddy 配置
docs/                    使用及部署说明
```

内容流：后台编辑 → DATABASE_URL 指定的 PostgreSQL。后台在事务内锁定内容行并核对版本，保存 JSONB data，显式发布复制到 published；前台、RSS、sitemap、分享图实时读取。图片校验、重新编码后上传 R2 的 media/{uuid}.{ext}，PostgreSQL 记录公开域名链接；本地开发和旧素材保留 DATA_DIR/uploads 与 /media/ 路由。

前后台共用 MarkdownBody 和目录规则，不执行 JSX。mdx-components.tsx 保留名称，但仅做 Markdown 元素排版。根分享图是 src/app/opengraph-image.tsx；博客、文章用显式 opengraph-image/route.ts，避免分组改变公开地址。

运行检查见 [README](../README.md)，持久化和代理规则见 [部署说明](admin.md)。
