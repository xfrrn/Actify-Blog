# 首页与工作室的切换

## 体验顺序

- 首页打开「探索」，试试 Ctrl / Cmd + K、Esc、场景设置和深浅阅读。打开湖浪声再切换中英文，首页继续播放。点击「关于我」或信箱可在首页平滑定位。通过导航进入文章列表再后退，可回到原来的锚点。
- 在工作台打开快捷命令，切换日间主题，到文章页切换卡片与列表。打开一篇文章后切换写作、分栏、预览、文章设置和专注模式。专注模式可按 Esc 退出。
- 在首页定制里点选栏目、切换手机与平板预览、放大预览，再从页内按钮切换表单模式。原有保存和离开确认流程保留。

## 实现位置和边界

| 场景 | 实现 |
| --- | --- |
| 前后台路由 | `src/components/layout/motion.tsx` 提供 `NavSignal` 和 `useRouteMotion`。Next.js 报告导航等待状态，路由提交后正文淡入 205 毫秒，选中标记滑行 245 毫秒。首次渲染跳过，不拦截路由、不定时延迟请求。正文容器只改变透明度，避免固定阅读进度条错位 |
| 首页 | `src/components/lake/frame.tsx` 和 `src/components/layout/language-provider.tsx` 处理同页锚点、菜单、刷新译文和音频连续性。只在首页原位刷新语言，保留博客的语言路径规则。离开锚点所在页前先结束剩余滚动，后退位置交由浏览器与路由管理 |
| 开关弹窗 | `src/components/layout/motion.css` 为原生 dialog 和遮罩添加渐入和离场。打开约 205 毫秒，关闭约 140 毫秒。浏览器立即解除模态并恢复焦点。`afterDialogClose` 在退出完成后清理内容，检查是否已重开，覆盖场景、搜索、快捷命令、世界影响预览和素材选择等入口。图片被选中后直接交给编辑器 |
| 主题与布局 | `swapLayout` 只在明确的本地状态切换中调用浏览器 View Transitions。主题约 255 毫秒，普通布局约 225 毫秒。编辑器侧栏、稿件预览和首页设备预览按区域移动。快速操作可打断上一段过渡，输入、上传、保存和网络等待不放进快照回调 |
| 文章与作品列表 | `swapLibrary` 使用局部 Web Animations，在前九张封面中对两种布局下均可见的封面做 225 毫秒的位置和尺寸过渡。区域淡入 180 毫秒。详见[工作室复测](studio-performance-2026-12-16.md) |
| 内容更新 | `usePaneMotion` 用于内容列表、反馈、漂流瓶、素材和首页表单。改变视图时复用编辑器和预览框。定制面板仅移动栏目里的字段，保留绝对定位工具栏的参照位置 |

在 `src/app/layout.tsx` 引入样式，规则限定于前台和工作室。系统开启减少动态效果时不执行本次新增的过渡。首页手动暂停也会跳过新增的首页动效。浏览器缺少 View Transitions 时直接更新状态，可用的 CSS 过渡继续生效。游戏的镜头和湖景天气动画另见[世界手册](lake-open-world.md)及[湖畔首页](lake-home.md)。

## 本机验收

2026-12-15，北京时间。使用隔离 PostgreSQL、虚构内容、Next.js 生产构建与 Edge。对比 3244 和 3246 两个本机构建，记录目标元素的 CSS 过渡、Web Animations 和浏览器视图过渡事件。16 个观察点包括搜索和场景设置开关、前台主题及路由、快捷命令开关、后台主题及路由、列表转卡片、进入编辑器、分栏、设置侧栏、定制栏目和设备预览。原版仅场景设置打开时检测到面板入场，新版 16 处均观察到对应过渡。此计数不包含原有按钮变色，也不代表实际帧率。定制栏目切换时一度出现约 60 像素的位移，修正后 1440 × 928 视口的工具栏顶部在切换前和过渡中均为 95.8 像素。

- 构建、TypeScript、相关 ESLint、Git 空白检查通过。隔离构建目录存在其他锁文件，Next.js 给出工作区根目录推断警告。
- `scripts/check-motion.mjs` 验证切换语言前后画布实例与音频开关、搜索快速重开后的输入焦点、同页定位、返回和滚动中途换页、双端导航、主题、快捷命令、连续切换列表、编辑器实例、栏目位置和预览尺寸。另以 390 像素宽度模拟减少动态效果以及浏览器无 View Transitions 的情形。
- `test:lake-home`、`test:editor`、`test:lake-impact-ui` 和 `test:world` 通过。覆盖湖景声音与暂停、桌面与手机宽度写作、查找替换与撤销、粘贴图片、自动保存、模拟发布、未保存的世界影响预览及 45 项世界逻辑。
- 回归全程使用本机样本，未访问正式 CMS，未发送真实邮件或调用云端模型。尚未使用真实手机、Safari 和 Firefox 复测。约 33 秒的无声演示由两段实际浏览器操作组成，分界处为切镜，工作区保存在 `设计预览/Actify-前后台过渡-20261215/actify-motion.mp4`。录制后补了中断锚点滚动的处理并另行测试。

## 复测

在 SEO 根目录初始化 PowerShell，进入博客目录，确认使用隔离本机 PostgreSQL、安装好的 Edge 及当前生产构建。`test:motion` 复用 `check-lake-impact-ui.mjs` 的临时数据库、回环服务和随机测试身份。测试结束时清理样本。本机预览已运行的情况下，`test:lake-home` 还可单独运行。

```powershell
. .\SEO.ps1
Set-Location -LiteralPath .\Websites\Actify-Blog
$env:WORLD_TEST_BUILD = 'C:\code\SEO\.local\actify-preview\motion-1215-v1'
node ..\..\.local\actify-preview\run.cjs scripts/check-lake-impact-ui.mjs --motion
$env:LAKE_PREVIEW = 'http://127.0.0.1:3246'
Invoke-SeoPnpm test:lake-home
```

上面的构建目录只对应当前快照。本机启动方式见 SEO 工作区的操作手册，更新源码后重新构建再验收。
