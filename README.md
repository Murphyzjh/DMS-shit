# DMS-shit · 会拾校园二手平台

COMP3013 团队项目。当前提供校园集市、卖家中心和管理员后台，涵盖买家/卖家顶部身份切换、商品浏览、搜索筛选、购物车、模拟结算、卖家发布/订单，以及账号、商品、举报和订单管理。

## 打开项目

| 功能 | 入口 | 数据来源 |
| --- | --- | --- |
| 入口页 | 双击根目录的 [打开网站.html](打开网站.html) | 三个入口任选其一：离线演示 / PHP 集市 / 卖家中心；双击打开时自动指向 `http://127.0.0.1:8091`，并提示先启动服务 |
| 买家集市 | PHP 服务的 `/index.php` | MySQL |
| 卖家中心 | PHP 服务的 `/seller.php` | MySQL |
| 管理员后台 | 双击根目录的 [打开管理员后台.html](打开管理员后台.html)，或访问 PHP 服务的 `/admin.php` | MySQL |
| 管理员后台静态预览 | 双击根目录的 [打开管理员后台_静态预览.html](打开管理员后台_静态预览.html) | 浏览器演示数据，无需 PHP 或 MySQL |

PHP 服务的根路径（`/`）现在指向 `index.php`；离线演示文件是 `website/offline.html`，不再使用 `website/index.html`。如果浏览器仍显示右上角“林”，说明打开的是旧的静态页缓存，请强制刷新或直接访问 `/index.php`。

### 导入数据库并启动后端

1. 启动 XAMPP 的 MySQL，创建空库 `huishi_v4`，字符集选 `utf8mb4`，然后导入团队分发的单文件数据包 `huishi_v4.sql`。数据库结构由负责数据库的同学维护，包含 14 张表、32 个触发器、12,000 件商品、11,000 笔订单和 12,000 条举报，页面只读写这些表，不要改动表结构。

   ```powershell
   $xamppDir = (Read-Host '请输入本机 XAMPP 安装目录').Trim().Trim('"')
   $mysql = Join-Path $xamppDir 'mysql/bin/mysql.exe'
   $dump = (Read-Host '请输入 huishi_v4.sql 的完整路径').Trim().Trim('"')
   if (!(Test-Path -LiteralPath $dump -PathType Leaf)) { throw "找不到 SQL 文件 $dump" }
   & $mysql -u root -p -e 'CREATE DATABASE huishi_v4 CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci'
   if ($LASTEXITCODE) { throw '建库失败，请确认数据库名未被占用。' }
   cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < `"$dump`""
   if ($LASTEXITCODE) { throw '导入失败，请查看 MySQL 输出。' }
   cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < migrations\005-fix-completed-order-trigger.sql"
   if ($LASTEXITCODE) { throw '订单触发器补丁执行失败。' }
   & $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e 'SOURCE scripts/fix-sold-product-report-trigger.sql'
   if ($LASTEXITCODE) { throw '举报触发器补丁执行失败。' }
   & $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e 'SOURCE migrations/006-fix-approved-product-cancellation.sql'
   if ($LASTEXITCODE) { throw '取消订单触发器补丁执行失败。' }
   ```

   从仓库根目录用 PowerShell 执行，`root` 密码使用本机的 MySQL 管理密码。仓库中的 huishi_v4.sql 是已合入三个触发器补丁的完整验收数据包，可直接导入空库。下列补丁命令也可用于同步旧导出。

   > 数据包里的 `trg_order_guard_status` 有一个缺陷：订单进入 `completed` 之后，**任何 UPDATE 都会被拒绝**（包括写 `deleted_at` 软删除已完成订单）。[migrations/005-fix-completed-order-trigger.sql](migrations/005-fix-completed-order-trigger.sql) 把「只有 paid / awaiting_meetup 才能完成」这条判断限制为真正的状态流转，其余规则不变；导入后必须执行。重新导入数据包后也要再执行一次。

2. 演示前建议补一批带真实照片的商品：生成数据里的商品封面都是 95 字节的占位图，运行下面的脚本会新增 24 件图片与标题匹配的商品，并创建 4 个演示账号。集市按封面图大小排序，这些商品会自动排在最前面。

   ```powershell
   & $php scripts/seed-demo-catalogue.php
   ```

   - 卖家：`s279001@mail.bnbu.edu.cn`、`s279002@mail.bnbu.edu.cn`、`s279003@mail.bnbu.edu.cn`
   - 买家：`s279100@mail.bnbu.edu.cn`
   - 密码统一为 `huishi2026`

3. 按[数据库安全连接说明](docs/安全连接.md)创建受限应用账号，将权限授予 `huishi_v4`。复制 `website/api/config.example.php` 为 `website/api/config.local.php`，填入应用账号密码。`config.local.php` 已被 `.gitignore` 忽略。

4. 在仓库根目录打开 PowerShell，设置当前电脑的 PHP 路径。如果 `php.exe` 已加入 PATH，会自动使用它。否则按提示输入本机的 XAMPP 安装目录。

   ```powershell
   $phpCommand = Get-Command php.exe -CommandType Application -ErrorAction SilentlyContinue
   if ($phpCommand) {
       $php = $phpCommand.Source
   } else {
       if (!$xamppDir) { $xamppDir = (Read-Host '请输入本机 XAMPP 安装目录').Trim().Trim('"') }
       $php = Join-Path $xamppDir 'php/php.exe'
   }
   if (!(Test-Path -LiteralPath $php -PathType Leaf)) { throw "找不到 PHP：$php" }
   ```

5. 如果数据库还没有可用的管理员账号，通过同一个 PowerShell 窗口运行下列命令。把 `30000` 换成未占用的用户 ID，邮箱和密码自行设置。当前本地导出中的批量账号各使用独立随机密码，登录所用 PHP 需支持 Argon2id。联调可使用本地发放的账号，或自行创建账号。已有可登录的测试管理员时可跳过这一步。

   ```powershell
   & $php scripts/create-admin.php 30000 admin@example.test 管理员
   ```

6. 在同一个 PowerShell 窗口启动 PHP。运行期间保持窗口开启。

   ```powershell
   & $php -S 127.0.0.1:8091 -t website
   ```

7. 浏览器打开 [买家集市](http://127.0.0.1:8091/index.php)、[卖家中心](http://127.0.0.1:8091/seller.php) 或 [管理员后台](http://127.0.0.1:8091/admin.php)。[打开管理员后台.html](打开管理员后台.html) 也会跳到真实后台。买家在注册登录后可下单，卖家中心需要登录，管理员后台需要管理员权限。三个页面共用一个 PHP 服务。若使用其他端口，直接访问对应服务地址。

   带图发布支持每张最大 4 MiB、最多 4 张。XAMPP 的 MySQL 可在 `my.ini` 的 `[mysqld]` 中设置 `max_allowed_packet=16M`，PHP 的 `upload_max_filesize` 至少为 4M、`post_max_size` 至少为 20M。修改配置后重启对应服务。

   课程要求最终部署在 XAMPP/Apache：把 `website/` 作为 Apache 站点目录，或放到 `htdocs` 下，通过 `http://localhost/...` 访问；上面的 `php -S` 只用于本地预览。Apache 的目录、PHP 模块和 `mod_rewrite` 不依赖额外配置。

### 已有数据库如何更新举报审核触发器

上述完整导入步骤已经运行 [举报审核触发器更新](scripts/fix-sold-product-report-trigger.sql)。若已有库只需补这一项，选中该库后导入更新脚本即可。使用自定义库名时替换下面的库名。脚本仅替换 `trg_report_approved`，保留现有数据和账号。既有数据库同时执行 [取消订单触发器补丁](migrations/006-fix-approved-product-cancellation.sql)，使已核实违规的商品在最后一笔待付款订单取消时下架。

```powershell
& $mysql -u root -p --default-character-set=utf8mb4 huishi_en_normalized -e 'SOURCE scripts/fix-sold-product-report-trigger.sql'
```

### 怎么验证后端

| 测试 | 操作和预期 |
| --- | --- |
| 集市、注册、登录 | 通过 `index.php` 查看导入商品。用不同的测试学号和对应学校邮箱注册买家与卖家。普通用户访问 `admin.php` 应返回 403。 |
| 发布与购买 | 卖家发布一件新商品，买家在集市搜索、加购并下单。商品进入已预订，订单进入待付款。面交商品需要填写地点。 |
| 模拟支付与交付 | 先模拟支付失败，订单应保持待付款。重试成功后订单进入已付款，当前买家的对应购物车条目移除。面交商品由卖家确认发货，再由买家确认收货；无需面交的商品可直接确认收货。完成后商品变为已售出。 |
| 取消与软删除 | 用另一件商品创建待付款单，然后取消。预订释放后商品回到在售。已付款、尚未进入面交或完成流程的订单也可按界面操作取消。删除终态订单只影响买家列表，历史交易仍在库中。 |
| 管理与 SQL 耗时 | 使用管理员账号检查用户、商品、举报和订单的搜索、筛选与详情。操作后查看右下角 SQL 总耗时，展开列表下的「SQL 执行明细」。用自己发布的测试商品演示审核、手动下架、封禁和解封。 |

在刚导入的测试库中，还可以在「举报处理」搜索 `10740`，核实这条已售商品的待处理举报。预期举报变为 `approved` 并保留审核记录，商品仍为 `sold`，关联订单状态保持原样。

联调时可用[购买模块接口说明](docs/购买模块后端.md)核对请求路径。双击静态预览入口只适合检查界面。

## 适配 huishi_v4 数据库（2026-11-26）

- 连接配置改为 `huishi_v4`。`user.user_id` 不是自增列，注册时在事务内取 `MAX(user_id)+1` 并以空 BLOB 写入 `profile_pic`；`normal_user` 只写 `user_id` / `created_at`。
- 图片统一存 `product_image.image_data`（MEDIUMBLOB），全部经 `api/image.php?id=` 输出。批量数据的 95 字节占位图仍按分类回退到 `assets/` 里的演示素材。
- `in_cart` 只有 `(cart_id, product_id)`，购物车接口不再读写 `price_at_add` / `added_at`。
- `order` 没有 `message` 列，下单接口不再写留言；`payment` 没有 `amount`，金额统一从 `order_amount` 读取。
- 商品删除（卖家“删除”或管理员“下架”）会写 `status='removed'` 和 `deleted_at`，之后对买卖双方都不可见：集市、详情、购物车、卖家“我的商品”都不再返回它；已产生的订单（含进行中订单）仍可查看和推进，数据库触发器也会阻止删除有进行中订单的商品。
- 集市按封面图大小排序，带真实照片的商品排在最前；`scripts/seed-demo-catalogue.php` 会补齐 24 件图片与标题匹配的演示商品和 4 个演示账号。

### 新版 SQL 的业务约定

- `requires_shipping = 1` 表示需要面交，`0` 表示无需面交。当前商品表中的 `Digital Materials` 分类用于线上交付。
- 支付金额从 `order_amount` 读取，购物车从 `product_status` 读取商品状态。两个表由数据库触发器维护。
- 审核事务先保存审核记录，再更新举报状态。举报核实后，触发器只下架没有进行中订单且状态为在售或预订的商品。进行中的交易保留原状态，商品从公开集市隐藏。商品成交后的待处理举报也可以核实，商品保留已售状态，原订单保留。所有核实属实的举报按不同商品计入卖家违规次数，累计 3 件时封禁卖家。
- 订单终态只允许保留原状态的更新，软删除用 `deleted_at`。支付是模拟流程，订单、支付尝试和商品状态实际写入数据库。

## 面交验货卡（2026-11-26）

`我的订单` 每张订单新增「验货卡」按钮：按商品分类生成检查清单（书籍 / 数码 / 宿舍 / 运动 / 服饰 / 虚拟资料各一套，另有 3 条通用核对），支持「复制清单」和「打印 / 存 PDF」。勾选状态只存在本地，不写入数据库；分类名由 `api/orders.php` 一并返回。

改动文件：`website/purchase-db.js`（弹窗、清单、复制与打印）、`website/inspect.css`、`website/api/orders.php`。
## 面交码与举报进度（2026-11-26）

三个零字段的小功能，都围绕「面交」和「信任」：

- **面交码**：买家付款后，面交订单的页面会显示一个 4 位码；卖家点「核对并确认交付」时必须输入这个码，输错不能推进订单。码由 `order_no` 推导（`website/handover.php`，`crc32` 取模），不占字段、不落库；买家在 `api/orders.php` 的 `meetup_code` 里拿到，卖家侧在 `seller.php` 的 ship 分支校验，连续输错 5 次会临时锁住。
- **我的举报**：`#reports` 列出自己提交过的举报与处理结果（待处理 / 已核实 / 已驳回），数据来自 `report` + `reviewed_by`，入口在「我的订单」标题旁。管理员核实后，买家能立刻看到「举报属实，商品已下架」。

截图：[订单页的面交码](docs/screenshots/handover-code.png) · [面交验货卡](docs/screenshots/inspect-card.png) · [我的举报](docs/screenshots/my-reports.png) · [卖家核对面交码](docs/screenshots/seller-handover-form.png)

## 买卖家切换与卖家中心（2026-11-21）

- 买家集市和卖家中心的右上角都有胶囊式“买家 / 卖家”切换控件：买家页显示买家选中，卖家页显示卖家选中；游客点卖家会先登录，登录后自动回到卖家中心。
- 新增 `website/seller.php`：发布/编辑/下架商品、上传 1–4 张图片、我的商品、卖家订单与确认发货；数据写 `product` / `product_image` / `order`，不再是 localStorage。
- 卖家发布后立即出现在买家集市；图片以 MEDIUMBLOB 写入 `product_image.image_data`，统一通过 `api/image.php?id=` 输出。
- 卖家页增加入场、卡片错峰、悬停抬升、图片缩放、按钮回弹、表单聚焦和提示条动效；`prefers-reduced-motion` 下自动关闭。
- 原 `huishi-seller.zip` 已删除；卖家模块由 `seller.php` 接替，历史内容不再保留。

## 搜索与筛选（2026-11-20）

- 浏览页支持关键词（标题、描述、卖家、地点）、物品类型（实物/虚拟）、交付方式（面交/快递/线上）、分类、价格区间、成色筛选、排序和分页。
- 在线集市的搜索框位于页眉第一行，与「会拾」标志同行。聚焦时按可用宽度展开，失焦时收起；窄屏下其他导航按钮自动换行。
- 详情页展示状态角标、库存、卖家、多图、交付区块和举报入口；`sold` / `removed` 隐藏；待审核商品从集市、公开主页和购物车隐藏，暂停新下单。卖家在自己的主页和卖家中心仍可查看，管理员可继续审核。无其他待审核或已核实举报的在售商品在驳回后恢复展示。
- 详情页“立即购买”加入购物车并跳转 `#cart`，不直接生成订单。
- 集市优先通过 `website/shop-api.js` 读取只读接口 `api/products.php`、`api/product.php`；接口不可用或使用 `file://` 时回退演示数据。

## 管理员后台

- **用户管理**：查看每位用户被确认违规的商品数，可手动封禁和解封。
- **商品管理**：搜索和筛选商品，并执行下架。
- **举报处理**：支持待处理 `pending`、核实属实 `approved`、驳回 `rejected`。审核按不同商品累计违规次数，达到 3 件或以上时自动封禁。商品下架规则见上文。
- **订单信息**：按已完成、未完成和已取消筛选，并查看订单详情。

后台列表、筛选、详情和管理操作通过 `website/api/admin.php` 访问 MySQL。右下角显示本次操作执行 SQL 的总耗时，列表下方的「SQL 执行明细」可查看每条语句的耗时。时间由 PHP 的 `microtime(true)` 计算。买家提交的举报通过 `website/api/report.php` 入库，管理员核实后由数据库触发器处理关联商品与账号。

## 购买 / 购物车 / 支付（2026-11-21）

- PHP 服务下购物车写入 `cart` / `in_cart`，下单写入 `order`，支付写入 `payment`；API 为 `api/cart.php`、`api/checkout.php`、`api/payment.php`、`api/orders.php`。
- 新增 `purchase-db.js`：登录用户在 PHP 下走服务端购物车；`file://` 或没有 PHP 时继续使用原来的 localStorage 演示购物车。
- 新增 `#orders`“我的订单”页：显示订单状态，可取消订单、确认收货、删除已结束的订单记录；取消后商品恢复在售，确认收货后商品置为已售，删除只做 `deleted_at` 软删除。
- 新增 `seller.php` 卖家中心：发布/编辑/下架商品、上传封面，发布后立即出现在买家集市；卖家订单可确认发货，买家确认收货后商品置为已售。
- 商品图片存 `product_image`（BLOB），通过 `api/image.php?id=` 输出；无图片时使用占位图。
- 每个操作显示 PHP `microtime(true)` 计算出的“查询耗时 xx ms”，阈值：下单 1s，购物车/支付/订单 2s；超过阈值标红。
- 新版 SQL 包含购买接口需要的购物车、订单与支付字段。已用导入新版 SQL 的独立数据库验证面交下单、无需面交下单、失败重试、取消及订单软删除。
- 详细接口与验收步骤见 [购买模块后端](docs/购买模块后端.md)。


## 视觉层：印刷质感与滚动编排（2026-11-26）

- `website/print.css`：全站纸张颗粒（SVG 噪点 + `multiply`）、会拾跑马灯、商品图半调网点、超大章节编号、撕纸分隔；桌面端筛选栏吸顶。
- `website/scroll-effects.js`：只写 CSS 变量，首屏抠图与文案按不同速度视差；`prefers-reduced-motion` 下归零。
- 商品卡用 CSS `animation-timeline: view()` 随滚动入场，Chrome/Edge 生效，其他浏览器自动回退到原有入场动画。
- 路由切换统一走 View Transitions 淡入淡出；商品图仍保留共享元素过渡（订单/举报页是异步加载，跳过转场避免闪白）。
- 降级：`prefers-reduced-motion: reduce` 时跑马灯、卡片入场、视差全部关闭。

## 文件结构

| 目录 | 内容 |
| --- | --- |
| `website/` | 当前可运行源码、图片和页面说明，日常开发入口 |
| `website/api/` | 商品查询、购物车与订单、举报提交、管理员业务接口及数据库配置 |
| `website/timing.php` | PHP 计时 helper，供页面和 API 统一显示执行时间 |
| `website/purchase-db.js` | 服务端购物车/下单/支付/我的订单的前端适配层，无 PHP 时自动回退演示 |
| `website/purchase.css` | 计时徽标、订单列表和失效购物车条目的样式 |
| `website/seller.php` | 卖家中心：发布/编辑/下架商品、上传图片、卖家订单与确认发货 |
| `website/seller.css` | 卖家中心样式，来自卖家模块并接入主站 |
| `website/seller-motion.css` / `seller-motion.js` | 卖家中心动效层，支持减少动态效果设置 |
| `website/role-switch.css` | 买家/卖家顶部身份切换控件样式 |
| `website/api/image.php` | 输出 product_image 中的 BLOB 图片；批量占位图按分类回退演示素材 |
| `website/api/config.example.php` | 受限应用账号配置模板；复制为 `config.local.php` 使用 |
| `huishi_v4.sql` | 团队分发的数据库单文件（建表、触发器、演示数据），不放进仓库 |
| `migrations/` | 增量迁移脚本 |
| `scripts/` | 管理员账号、受限数据库账号、演示商品与回归检查脚本；`seed-demo-catalogue.php` 补真实图片的演示商品 |
| `docs/账号模块.md` | PHP 账号模块安装、验收说明 |
| `docs/购买模块后端.md` | 购买 API、触发器与验收步骤 |
| `docs/项目报告.md` | 项目目的、ER、关系模式、FD、3NF/BCNF、贡献声明 |
| `docs/ER图.png` / `ER图.html` | 12 实体、15 关系的 ER 图与可编辑源文件 |
| `docs/贡献声明.md` | 各成员模块与贡献比例填写模板 |
| `docs/演示脚本.md` | 10 分钟演示流程、账号、时间分配和故障兜底 |
| `docs/安全连接.md` | 受限 MySQL 应用账号与配置说明 |
| `docs/提交说明.md` | 本次整合的 Summary、Description、验证与提交信息 |
| `design/brand/` | 会拾 Logo 源文件与品牌预览 |
| `docs/requirements/` | 原始课程要求、展示指南、示例压缩包 |
| `docs/handoff/` | 完整聊天与接力说明，保留历史上下文 |

## 团队开发约定

按功能模块协作，每位成员负责自己的前后端。集市与管理员后台分别使用独立页面入口，新模块接入前对齐路由、用户身份、数据结构与共享样式。

集市样式加载顺序为 `styles.css`、`experience.css`、`polish.css`、`brand-intro.css`、`catalog.css`、`purchase.css`；脚本顺序为 `app.js`、`shop-api.js`、`catalog.js`、`experience.js`、`polish.js`、`brand-intro.js`、`detail.js`、`purchase-db.js`，存在依赖，不要随意调整。

主色保持 #EB5E0B，集市保留顶部橙底白字与圆润按钮。集市和后台共用 `website/assets/huishi-logo.svg`。最新入场为精简版，不要从历史截图恢复已删除的按钮。详细交互见 `website/README.md`。

修改集市后检查搜索与筛选、直接购买、购物车勾选购买、删除与撤销、支付失败重试和移动端显示。修改后台后检查举报审核、下架、封禁与解封，以及订单筛选。验收时应确认结果已写入数据库，并在数据库中核对订单、商品及支付记录的相互状态。

## 迁移说明

2026-11-15 从桌面“会拾校园二手平台”完整复制并重新分类，逐文件核对 SHA256。原文件夹保留为备份；此后请在本仓库 website 中继续开发。

交接文本及历史脚本内的桌面旧路径是历史记录；当前源码以本仓库 website 为准。历史 archive 与旧迁移清单已在整理中删除，不再作为开发依据。



