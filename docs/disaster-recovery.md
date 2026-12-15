# Actify Blog 异地备份与灾难恢复

2026-12-15 在 actify.cc 正式环境启用。最近核验以 [SEO 工作区状态](../../../SEO-STATUS.md) 和 Cloudflare 实时列表为准。执行前遵守工作区 AGENTS.md。此文档不授予发布、改线上配置、改锁、删除或恢复正式数据的权限。

**已启用素材增量备份**。恢复仍然只选一天。`daily/` 保存完整数据库和索引，`media/` 保存按内容去重的加密素材包。两者缺一不可。原来的整包继续兼容。用户保管的恢复密钥沿用。

## 如果原服务器已经失守

1. 从可信电脑登录 Cloudflare，用下面的 `Status` 查 R2，按事件时间线选择**入侵发生之前**的 UTC 日期。不要默认取最新文件。先保留选定密文和 SHA-256。隔离旧机后按本次授权撤销上传签名、旧素材密钥和其他已泄露凭据，不要从旧机复制系统盘、容器、登录态或启动脚本。
2. 先保住 Windows 凭据及离线密钥。只在可信、隔离的恢复环境解密。不要将私钥发给服务器、Worker、聊天或工单。仅有 R2 账号或上传密钥无法解密。
3. 对照独立记录核对日期、SHA-256、代码提交、数据量，检查要还原的 SQL 和内容。在隔离环境先演练，再恢复到新机的空库和新建的素材桶。原生产数据库始终不作恢复目标。切换域名和发布需要新的明确授权。

### 在现有 Windows 电脑上

PowerShell 7 从 `C:\code\SEO` 运行，下例日期是已验收的首份备份。`Status`、`Download`、`Drill` 使用本机官方 cf 登录，先校验账户与域名。它们不依赖原服务器。`CheckKey` 和 `ExportKey` 不访问网络。

```powershell
. .\SEO.ps1
$vault = '.\Websites\Actify-Blog\deploy\vault\Vault.ps1'
& $vault -Action Status
& $vault -Action CheckKey
& $vault -Action Download -Day 2026-12-15
& $vault -Action Drill -Day 2026-12-15
```

- `Status` 检查最新日期、公开访问、两组锁定与到期策略、素材包数量、总密文字节和当天已用名额。超过 30 小时无新副本会报错，主档超过 24 MiB、当天用到 6 个素材包或总数达到 950 会发出警告。按需执行，未配置外部通知。读取失败先排查 cf 登录和网络。
- `Download` 将主档和摘要保存在受限的 `C:\code\SEO\.local\actify-vault`，从本机密钥解开索引后取齐所选日期需要的 `media/YYYY-MM-DD/0.age` 等素材包。已下载且哈希正确的素材包直接复用。首次下载的主档还应与可信的历史摘要核对。若只用控制台取得主档，还需按下方离线流程准备被引用的包。`Drill` 会在新建的回环 PostgreSQL 17 实例中以非超级用户还原，按表对比行数，核验素材哈希和索引，再停机清理。不启动博客，不连接预览库，不向素材桶写入。工具在 [deploy/vault](../deploy/vault/)。
- `Drill` 面向可信历史快照的日常演练。疑似入侵期间的文件应放到一次性断网虚拟机中检查，不在常用电脑直接运行其中的代码或 SQL。[PostgreSQL 的 pg_restore 安全说明](https://www.postgresql.org/docs/current/app-pgrestore.html)提醒恢复时可能执行源库内嵌的代码。内容校验与加密不能证明源主机在备份时未被篡改。
- 本地依赖为 Node 24、博客的 pg、Python 3.11+、`.local/node_modules/@napi-rs/keyring`、`.local/actify-vault/windows/age` 的 age 1.4.0、`.local/actify-preview` 下的 PostgreSQL 17 工具。仅复用可执行文件。没有将线上数据接到本机预览服务。只在受信任的开发环境运行有权读取本机凭据的脚本。

### 单独保管恢复私钥

私钥在当前 Windows 用户的凭据管理器，服务 `Actify-Blog Vault`，条目 `actify-vault-cc-v1`。`recipient.txt` 只是公钥。需要额外保存一份用独立口令加密的私钥到离线介质。把下方 E 盘换成自己保管的移动盘，**在交互式终端亲自输入非空长口令**。不要把口令放进命令行、Git、聊天、对象存储或同一个盘。输出文件必须不存在。

```powershell
. .\SEO.ps1
& .\Websites\Actify-Blog\deploy\vault\Vault.ps1 -Action ExportKey -OutputFile 'E:\actify-recovery-key.age'
```

在可信断网电脑上用下节的 `verify.py --identity` 命令验证口令和备份确实配对。本机受限目录 `.local/actify-vault/rescue` 已保留不含私钥的离线工具包，内含 age 安装包、首份密文、校验清单、`verify.py`、本手册和历史摘要。Windows 凭据和全部离线密钥都丢失会导致旧副本无法恢复。上传签名密钥不能替代恢复密钥。轮换解密公钥时应保留所有仍有有效副本的旧私钥。

### 不依赖原机的新服务器恢复

1. 干净电脑首选 `Download`。如果 Windows 电脑不可用，用 Cloudflare 控制台或已认证的官方 cf 下载 `actify-vault-cc/daily/YYYY-MM-DD.age`，在本地保留 `YYYY-MM-DD.age` 文件名。Linux 可用 `cf r2 objects get daily/YYYY-MM-DD.age --bucket-name actify-vault-cc` 将二进制标准输出重定向到新文件。不要通过文本编辑器转存。用下面的 `--list` 在离线电脑查看所需素材包的对象键、长度和 SHA-256，旧快照或没有素材时返回空数组。只把所需对象列表交给可信的联网电脑取回，保留每个 `media/YYYY-MM-DD/N.age` 相对于主档的路径。**只需要所选主档和它列出的包，不需要服务器上的 catalog.json，也不需要更早的每日主档。**
2. 在断网隔离环境中，以受限账号使用 [age](https://github.com/FiloSottile/age/releases/tag/v1.4.0) 1.4.0 或兼容其密钥格式的版本及可信的 `verify.py`。以下示例从空的受限临时目录开始，使用只读移动盘上的加密私钥。保持磁盘加密，结束后销毁临时环境。

```bash
set -euo pipefail
umask 077
sha256sum 2026-12-15.age
python3 /trusted/verify.py --identity /media/offline/actify-recovery-key.age --daily 2026-12-15.age --list
# 收齐列表中的素材包后，按相对路径放在当前目录的 media 下。使用同一密钥完成离线解包。
python3 /trusted/verify.py --identity /media/offline/actify-recovery-key.age --daily 2026-12-15.age ./verified
pg_restore --list ./verified/actify.dump > ./toc.txt
pg_restore --no-owner --no-acl --file=./inspect.sql ./verified/actify.dump
```

   `verify.py` 仅写入新目录，拒绝链接、重复路径、过期或越界的引用与校验失败的文件。一个包可能同时包含后来删除的素材，恢复时只写入所选日期仍登记的图片。在文件全部验证成功后才输出原生 `manifest.json`。验证失败的临时目录不可导入。`inspect.sql`、`recovery.json`、`actify.dump` 和图片都属于敏感数据，禁止输出到日志。只将核验后的必要文件通过受控通道送往干净的新环境。

3. 对照可信 Git 远端和已知部署记录选择代码版本。`recovery.json` 的 `commit` 对应备份时的运行镜像。`release.tar.gz` 是该提交的 Git 归档，含程序、公开图片、依赖锁文件与部署定义，不含依赖包、编译产物、Git 历史、DNS 或平台状态。Git 不可用时先离线检查归档路径和内容。用可信代码与依赖构建，不自动执行归档。若历史源不可信，从独立的良好提交重新构建。
4. 准备 PostgreSQL 17 空数据库和全新的低权限应用账号，配置与源版本匹配的 Node 24、pnpm、`pg_restore`。在空白工作目录使用可信源码安装锁定依赖。**不要先启动 Next.js**，启动会建表。确认源码目录下不存在旧的 `.env`、`.env.local`。审核期间关闭自动任务、AI 出网、读者发信、预约发布及任何生产连接。
5. 新建独立的私有素材桶和仅限该桶的凭据，恢复期间不把桶绑定到生产域名。按 [后台手册](admin.md) 在受限的环境文件中设置新 `DATABASE_URL`、空 `DATA_DIR`、`R2_ENDPOINT`、`R2_BUCKET`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`MEDIA_STORAGE=r2` 和原有 `R2_PUBLIC_URL=https://img.actify.cc`。这个 URL 用于校验保存的引用。程序实际按新桶的 S3 端点写文件，不向图片域名发起 PUT。确认目标确实是新库和新桶，且测试环境没有生产访问权限。
6. 审核通过后从可信仓库根目录运行以下命令。内置恢复检查 v2 清单，先恢复媒体，再单事务还原空库。若素材同名且内容不同会中止。失败后检查新桶里已复制的对象，禁止覆盖已有数据。需要只演练数据库时可使用下面第二条命令，两个流程只选一个，每次均要求全新空库。

```bash
# 完整恢复
node --env-file=/secure/new-blog.env scripts/admin.mjs restore /secure/verified

# 或在一次性的断网数据库中演练。由 pg_service.conf 和受限的 .pgpass 指向新库。
pg_restore --dbname='service=actify_isolated' --no-owner --no-acl --single-transaction --exit-on-error /secure/verified/actify.dump
```

7. 对比 `recovery.json.counts` 的每一张表，核对媒体索引、字节及公开 URL。登录会话、验证码、读者临时密钥和限流记录应为空。`recovery.json.config` 仅保留站点地址、素材公开地址、必要的模型与邮件加密主密钥及部分非敏感设置。根据事件范围在隔离环境中恢复解密能力，**重新签发并轮换**后台密码、模型 API Key、SMTP 授权码、R2 访问密钥、数据库口令、Agent 凭据及上传签名。涉及旧密文时先用旧主密钥解密后在新主密钥下重新保存，或废弃旧密文重新配置，不得直接更换主密钥后假定密文仍可用。核验读者数据、内容和定时作业，检查文章中外链和脚本注入，确认可信后才开放访问。
8. 在新机验证文章、作品、首页、素材、后台、数据库、版本和 HTTPS，获明确授权后再切换服务及图片域名。保留现有 `actify.cc/blog` 和 `img.actify.cc` 地址。备份任务必须在新机重新安装并使用新签名密钥，更换接收端验证公钥，恢复后另做一次独立校验。接收端按 UTC 日防覆盖，切换当天可能已有快照。

## 线上运行与排障

- 旧 `actify-blog-backup.timer` 保留，北京时间 04:20 在 OVH 本机做数据库备份。新增独立 `actify-vault.timer` 每天 09:15 北京时间首次运行，失败在 10:15、11:15、15:15、20:15 和次日 02:15 重试。systemd 按 UTC 日 01、02、03、07、12、18 点的 15 分调度。当天成功后后续检查跳过，断线重试复用原密文。正常每日一份，故障或入侵后可能有缺口。
- `/usr/local/lib/actify-vault` 中的 `backup.py`、`incremental.py` 与 `snapshot.cjs` 配套使用。`/etc/actify-vault/upload.pem` 是上传签名私钥，`recipient.txt` 是加密公钥，`endpoint` 是接收端地址。`/var/lib/actify-vault/latest.json` 只保存最后成功回执。`catalog.json` 是 0600 的本机上传缓存，含文件标识、ETag、摘要和回执。不要公开它。临时包只在加密后落盘，网络中断重用同一密文。不得在服务器存放恢复私钥或备份桶凭据。
- 程序只读取 `seo-actify-blog-web-1`、`postgres` 的 `actify_blog` 库、素材桶 `blog` 的 CMS 登记图片和运行镜像提交。通过数据库共享快照取得数据、媒体和逐表计数。复制期间与素材删除共用 advisory lock。此版本预期所有登记素材使用 R2。未登记对象、外部图片、浏览器本地进度、临时草稿、尚未发布到生产的本机源码均不在范围内。保留云同步到库的读者数据。站点新增项目、改容器名、域名、数据库、素材后端、密钥类型或升级 PostgreSQL 时应同步检查脚本并演练。
- Worker 仅接受带时间戳、长度、SHA-256 和 ECDSA P-256 签名的 HTTPS PUT。`/v1` 继续接收每日主档，`/v2/media/0` 至 `/v2/media/7` 按服务端 UTC 日期确定不可覆盖的槽位，签名绑定槽位。`/v2/confirm` 只确认已知密文的摘要和长度，不能列举、读取内容或删除对象。R2 Standard 整桶锁 35 天，`daily/` 满 90 天按生命周期清理。`media/` 另有 65 天锁和 120 天生命周期。均在到期后异步处理。管理员可以改策略，保持 Cloudflare 管理权限独立于 OVH。主机失守后未来的备份可能被中止或污染，应尽快另存可信的历史版本。参考 [R2 桶锁](https://developers.cloudflare.com/r2/buckets/bucket-locks/) 和 [对象生命周期](https://developers.cloudflare.com/r2/buckets/object-lifecycles/)。
- 每日主档包含完整数据库快照、源码、必要配置、素材清单和内容摘要。新格式 `recovery.json.version=2` 的 `packs.json` 把每个 SHA-256 映射到受保护的素材包，原生 `manifest.json.version=2` 格式保持不变。旧 `recovery.json.version=1` 整包仍支持。素材按 R2 分页清单、ETag 和大小判断是否需要重读，读取时使用 If-Match 防止内容漂移。相同字节按 SHA-256 去重。仅在新增、变化、续存、缓存丢失或更换收件公钥时上传所需的包。恢复前逐个检查包和文件哈希。
- 素材包在第 24 天开始利用剩余配额续存，最多复用 28 个 UTC 日。按最不利的跨日时间差 29 天计算，引用时仍有超过 36 天保护和 91 天存续期。每份主档完成前都会核对全部依赖的回执。前一天快照被清理不影响后面的恢复点。恢复电脑丢失密钥仍无法恢复，轮换时请保留旧密钥。
- 每天最多 8 个素材包，每包约 22 MiB 原始素材（含打包开销，最多 512 个内容），外加 1 份独立的数据库与源码主档。各自密文上限 32 MiB。批量大图、续存及加密开销都会影响当天实际容量。超过当天额度时，已确认素材包会保留，下一 UTC 日继续，凑齐前不生成残缺恢复点。持续超过吞吐量时应重新规划配额。CMS 单张图片仍限制为 10 MiB。主档过大仍会失败。
- 存储粗估按 `(120 × 8 + 90) × 32 MiB` 约 35.23 GB 的理论满额，按 36 GB 月和 0.0185 美元/GB 月估算约 0.67 美元/月，另计请求及清理延迟。正常用量目标仍为新增每月 1 美元内。共享免费额度、请求取整、异常流量和定价调整不能由脚本硬封顶。参考 [R2 计价](https://developers.cloudflare.com/r2/pricing/) 和 [Workers 计价](https://developers.cloudflare.com/workers/platform/pricing/)。

```powershell
. .\SEO.ps1
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes OVH 'sudo -n systemctl show actify-vault.timer -p ActiveState -p NextElapseUSecRealtime -p UnitFileState'
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes OVH 'sudo -n systemctl show actify-vault.service -p Result -p ExecMainStatus'
```

若失败，仅检查 `Actify backup failed` 阶段摘要。`preflight` 指向应用配置或容器变化，`release` 指向缺失提交，`snapshot` 或 `pg_dump` 检查数据库容器版本和快照，`media` 检查素材的缺失与权限，`size-limit` 表示容量超限，`receipt-403` 检查时钟与上传签名，`receipt-409` 先核对当天已有快照，切勿删除重试。不要打印容器环境变量、原始响应或业务内容。若怀疑服务器被入侵，以独立 Cloudflare 列表、可信历史校验及隔离还原为准。

## 复建工具与测试

2026-12-15 22:19 北京时间，Worker 新版本 `a933512e-e10b-472a-b8e5-9e5cd29f6601` 已获 100% 流量。OVH 已更新上传器，定时器仍启用。旧脚本保存在 OVH 受限目录 `/usr/local/lib/actify-vault/pre-incremental`。回退上传器不可降低保留策略或恢复工具版本。旧接收端无法处理新素材包。

同日原有 R2 日档的回执与哈希保持不变。新版本额外采集了一份 1,199,603 字节的本机加密副本，位于 `.local/actify-vault/incremental-20261215`，未覆盖当天云端文件。两个格式分别用独立 PostgreSQL 17 恢复，20 张表行数均匹配。正式媒体索引为空。独立测试中 48 MiB 随机数据首次产生 3 个加密包，第二天不再传媒体，增加 1 MiB 后只再传 1,430,930 字节。删除上传缓存后还原 49 MiB，比对全部通过。使用 workerd 和模拟 R2 验证上传、确认、重复及冲突保护。重传同一包时接收端会完整读流、比对 SHA-256 后再返回原回执，避免客户端早断开。workerd 复测三轮共 15 次重复 PUT，回执一致。17 个自动化测试覆盖整包兼容、损坏与缺包拦截、配额续传、去重、删除、同大小变更、密钥轮换、141 日滚动引用等。正式素材非空时的首次跨日增量还需观察。

若日志出现 `DailyLimit`，当日 8 个槽位不足，下一 UTC 日沿用已完成的包。若 `receipt-409` 出现在 `/v2/confirm` 阶段，先核实依赖和策略，不能把缺包当作成功。更换上传主机前保存最新可信恢复点，确保时钟同步。新主机可用空缓存重新采集素材，重新采集会占用配额。签名私钥在被入侵时必须更换。

部署文件在 [deploy/vault](../deploy/vault/)，与博客镜像解耦。签名脚本在可信新主机上运行生成 `/etc/actify-vault/upload.pem`，仅导出公钥。接收端在干净独立目录使用 `receiver.mjs`、`cloudflare.config.ts.in` 和 `vite.config.mjs`，分别填入上传验签公钥和接收端名称，配置文件保存为 `cloudflare.config.ts`。首次部署实测工具为 cf 1.1.0、@cloudflare/vite-plugin 2.0.3、Vite 8.4.4。本机工作副本在 `.local/actify-vault/worker`。按 Cloudflare 操作规范核对绑定，执行 `cf deploy --dry-run`，获得当次授权后方可发布。不要把本机凭据管理器内容复制到构建目录。

服务端依赖 Python 3.11+、boto3、requests、cryptography、Docker、Git、systemd、age，以及可使用 pg 的博客容器与同主版本 PostgreSQL 客户端。部署前核对目标配置、脚本摘要、单位文件和运行版本，配置目录 0700，上传签名与配置文件 0600。保持现有锁和生命周期。首次部署和更换主机均需分别核对 R2 回读、解密、源代码版本和空库演练结果。

```powershell
. .\SEO.ps1
$src = '.\Websites\Actify-Blog\deploy\vault'
node --test "$src\receiver.test.mjs" "$src\media.test.mjs"
$env:PATH="$PWD\.local\actify-vault\windows\age;$env:PATH"
$env:NODE_PATH="$PWD\.local\actify-vault\worker\node_modules"
node --test "$src\worker-local.test.cjs"
& .\.local\actify-vault\checks\Scripts\python.exe -B -m unittest discover -s $src -p "test_*.py" -v
```

2026-12-15 实测首份 `daily/2026-12-15.age` 长度 1,199,444 字节，SHA-256 为 `4ad663b71d8c3afc759b41054af91b04539e7b666bedd8ff8bab1532fd916a41`。密文从 R2 取回后与独立保存的上传回执一致。三次从空集群还原（含收紧本机访问权限后的复测），20 张表的行数及媒体索引一致。源码归档的 290 个文件逐一匹配 `02f6ea4c6ef4d6b8456557267b7869ce50211bcb`。首份快照有 0 条媒体记录，使用合成图片和模拟 R2 验证图片恢复及同名保护。没有切换正式业务，也没有演练外部 DNS、真实发信或 AI 服务。
