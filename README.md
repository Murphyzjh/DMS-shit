# DMS-shit · 会拾校园二手平台

COMP3013 团队项目。当前提供校园集市、卖家中心和管理员后台，涵盖买家/卖家顶部身份切换、商品浏览、搜索筛选、购物车、模拟结算、卖家发布/订单，以及账号、商品、举报和订单管理。

## 打开项目

| 页面 | 双击 HTML 离线预览 | PHP 服务地址路径 |
| --- | --- | --- |
| 买家集市 | [打开网站.html](打开网站.html) | `/index.php` |
| 卖家中心 | 通过 PHP 服务访问 | `/seller.php` |
| 管理员后台 | 从 [本机入口](打开管理员后台.html) 打开 PHP 服务 | `/admin.php` |

双击根目录的 `打开网站.html` 可看离线集市预览，使用演示数据。管理员后台需要 PHP 和 MySQL。根目录管理员入口链接到本机 `127.0.0.1:8091/admin.php`。

使用注册、登录、账号购物车、卖家发布和管理员权限时，按[账号模块说明](docs/账号模块.md)启动 MySQL 和 PHP，以 `website` 为 PHP 服务根目录，再在浏览器访问上表中的路径。

## 买卖家切换与卖家中心（2026-11-21）

- 买家集市和卖家中心的右上角都有胶囊式“买家 / 卖家”切换控件：买家页显示买家选中，卖家页显示卖家选中；游客点卖家会先登录，登录后自动回到卖家中心。
- 新增 `website/seller.php`：发布/编辑/下架商品、上传 1–4 张图片、我的商品、卖家订单与确认发货；数据写 `product` / `product_image` / `order`，不再是 localStorage。
- 卖家发布后立即出现在买家集市；图片通过 `api/image.php?id=` 输出，支持 BLOB 和相对路径两种存储。
- 卖家页增加入场、卡片错峰、悬停抬升、图片缩放、按钮回弹、表单聚焦和提示条动效；`prefers-reduced-motion` 下自动关闭。
- 原 `huishi-seller.zip` 已删除；卖家模块由 `seller.php` 接替，历史内容不再保留。

## 搜索与筛选（2026-11-20）

- 浏览页支持关键词（标题、描述、卖家、地点）、物品类型（实物/虚拟）、交付方式（面交/快递/线上）、分类、价格区间、成色筛选、排序和分页。
- 桌面搜索框在“我的购物车”右侧，窄屏移到集市标题下方。
- 详情页展示状态角标、库存、卖家、多图、交付区块和举报入口；`sold` / `removed` 隐藏，`pending` 举报加“被举报 · 待审核”角标。
- 详情页“立即购买”加入购物车并跳转 `#cart`，不直接生成订单。
- 集市优先通过 `website/shop-api.js` 读取只读接口 `api/products.php`、`api/product.php`；接口不可用或使用 `file://` 时回退演示数据。

## 管理员后台

Windows 双击项目根目录的 `会拾管理员.exe` 可打开桌面窗口。工具用 WebView2 显示页面，按请求执行已有 XAMPP 的 PHP CGI，无需为网页另开监听端口。MySQL 需可连接。首次遇到缺失的本机 `huishi` 库时，工具会在你确认并填写管理员账号后导入建表脚本。已有数据库直接使用，无需重新导入。

源码与构建脚本在 `tools/desktop/`，可在 PowerShell 7 中运行 `./tools/desktop/build.ps1` 重新生成可执行文件。

- **用户管理**：查看每位用户被确认违规的商品数，可手动封禁和解封。
- **商品管理**：搜索和筛选商品，并执行下架。
- **举报处理**：支持待处理 `pending`、核实属实 `approved`、驳回 `rejected`。举报核实后下架关联商品，同一商品最多计一次。卖家首次累计 3 件违规商品时自动封禁。
- **订单信息**：按已完成、未完成和已取消筛选，并查看订单详情。

后台列表、筛选、详情和管理操作使用 MySQL。右下角显示各次操作的 SQL 总耗时，列表下方的「SQL 执行明细」列出各条语句的耗时。计时由 PHP 的 `microtime(true)` 计算。举报核实使用数据库触发器完成下架和封禁联动。支付仍为模拟。

使用根目录管理员入口时，以端口 8091 启动 PHP 服务，例如 XAMPP 安装在 D 盘时，在仓库根目录运行：

```powershell
& D:/xampp/php/php.exe -S 127.0.0.1:8091 -t website
```

启动前按[账号模块说明](docs/账号模块.md)配置 MySQL 和管理员账号。使用其他端口时，直接在相应的服务地址打开 `/admin.php`。

## 购买 / 购物车 / 支付（2026-11-21）

- PHP 服务下购物车写入 `cart` / `in_cart`，下单写入 `order`，支付写入 `payment`；API 为 `api/cart.php`、`api/checkout.php`、`api/payment.php`、`api/orders.php`。
- 新增 `purchase-db.js`：登录用户在 PHP 下走服务端购物车；`file://` 或没有 PHP 时继续使用原来的 localStorage 演示购物车。
- 新增 `#orders`“我的订单”页：显示订单状态，可取消订单、确认收货、删除已结束的订单记录；取消后商品恢复在售，确认收货后商品置为已售，删除只做 `deleted_at` 软删除。
- 新增 `seller.php` 卖家中心：发布/编辑/下架商品、上传封面，发布后立即出现在买家集市；卖家订单可确认发货，买家确认收货后商品置为已售。
- 商品图片存 `product_image`（BLOB），通过 `api/image.php?id=` 输出；无图片时使用占位图。
- 每个操作显示 PHP `microtime(true)` 计算出的“查询耗时 xx ms”，阈值：下单 1s，购物车/支付/订单 2s；超过阈值标红。
- 数据库脚本已修复 `cart` 语法、`user_id` 自增、`normal_user.student_number`、trigger 分隔符，并补充 `in_cart.added_at/price_at_add`、`order.message/paid_at/cancelled_at/deleted_at`、`payment.created_at/paid_at/transaction_no`。旧库请重建后重新导入。
- 详细接口与验收步骤见 [购买模块后端](docs/购买模块后端.md)。


## 文件结构

| 目录 | 内容 |
| --- | --- |
| `website/` | 当前可运行源码、图片和页面说明，日常开发入口 |
| `website/api/` | 商品只读接口、购物车/下单/支付/订单接口与数据库配置（端口 3306） |
| `website/timing.php` | PHP 计时 helper，供页面和 API 统一显示执行时间 |
| `website/purchase-db.js` | 服务端购物车/下单/支付/我的订单的前端适配层，无 PHP 时自动回退演示 |
| `website/purchase.css` | 计时徽标、订单列表和失效购物车条目的样式 |
| `website/seller.php` | 卖家中心：发布/编辑/下架商品、上传图片、卖家订单与确认发货 |
| `website/seller.css` | 卖家中心样式，来自卖家模块并接入主站 |
| `website/seller-motion.css` / `seller-motion.js` | 卖家中心动效层，支持减少动态效果设置 |
| `website/role-switch.css` | 买家/卖家顶部身份切换控件样式 |
| `website/api/image.php` | 输出 product_image 中的 BLOB 图片 |
| `Project_database.sql` | 数据库建表脚本（含 `student_number`、`item_condition`、约束与触发器），不包含样例数据 |
| `migrations/` | 增量迁移脚本 |
| `scripts/` | 管理员账号创建，以及购买/卖家流程的回归检查脚本 |
| `docs/账号模块.md` | PHP 账号模块安装、验收说明 |
| `docs/购买模块后端.md` | 购买 API、触发器与验收步骤 |
| `docs/提交说明.md` | 本次整合的 Summary、Description、验证与提交信息 |
| `design/brand/` | 会拾 Logo 源文件与品牌预览 |
| `docs/requirements/` | 原始课程要求、展示指南、示例压缩包 |
| `docs/handoff/` | 完整聊天与接力说明，保留历史上下文 |

## 团队开发约定

按功能模块协作，每位成员负责自己的前后端。集市与管理员后台分别使用独立页面入口，新模块接入前对齐路由、用户身份、数据结构与共享样式。

集市样式加载顺序为 `styles.css`、`experience.css`、`polish.css`、`brand-intro.css`、`catalog.css`、`purchase.css`；脚本顺序为 `app.js`、`shop-api.js`、`catalog.js`、`experience.js`、`polish.js`、`brand-intro.js`、`detail.js`、`purchase-db.js`，存在依赖，不要随意调整。

主色保持 #EB5E0B，集市保留顶部橙底白字与圆润按钮。集市和后台共用 `website/assets/huishi-logo.svg`。最新入场为精简版，不要从历史截图恢复已删除的按钮。详细交互见 `website/README.md`。

修改集市后检查搜索与筛选、直接购买、购物车勾选购买、删除与撤销、支付失败重试和移动端显示。修改后台后检查举报审核、下架、封禁与解封，以及订单筛选。真实后端仍需实现服务端权限、价格与库存校验、订单事务及用户购物车隔离。

## 迁移说明

2026-11-15 从桌面“会拾校园二手平台”完整复制并重新分类，逐文件核对 SHA256。原文件夹保留为备份；此后请在本仓库 website 中继续开发。

交接文本及历史脚本内的桌面旧路径是历史记录；当前源码以本仓库 website 为准。历史 archive 与旧迁移清单已在整理中删除，不再作为开发依据。
