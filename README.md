# DMS-shit · 会拾校园二手平台

COMP3013 团队项目。当前提供校园集市、卖家中心和管理员后台，涵盖买家/卖家顶部身份切换、商品浏览、搜索筛选、购物车、模拟结算、卖家发布/订单，以及账号、商品、举报和订单管理。

## 打开项目

| 功能 | 入口 | 数据来源 |
| --- | --- | --- |
| 离线集市预览 | 双击根目录的 [打开网站.html](打开网站.html) | 浏览器演示数据 |
| 买家集市 | PHP 服务的 `/index.php` | MySQL |
| 卖家中心 | PHP 服务的 `/seller.php` | MySQL |
| 管理员后台 | 双击根目录的 [打开管理员后台.html](打开管理员后台.html)，或访问 PHP 服务的 `/admin.php` | MySQL |

### 在本机启动管理员后台

1. 启动 XAMPP 的 MySQL。首次使用时，新建 `huishi` 数据库，字符集设为 `utf8mb4`，将 [Project_database.sql](Project_database.sql) 导入该库。建表脚本只提供结构和触发器，初次进入后台时业务列表为空。已有校验通过的团队数据库可以直接复用。
2. 如还没有管理员账号，从仓库根目录运行以下命令。编号使用未占用的用户 ID，邮箱按实际需要填写，密码按终端提示输入。

   ```powershell
   & 'D:/xampp/php/php.exe' scripts/create-admin.php 1 admin@example.test 管理员
   ```

3. 从仓库根目录启动 PHP。以下命令适用于 XAMPP 安装在 `D:/xampp` 的电脑。服务运行期间保持 PowerShell 窗口开启。

   ```powershell
   & 'D:/xampp/php/php.exe' -S 127.0.0.1:8091 -t website
   ```

4. 双击 [打开管理员后台.html](打开管理员后台.html)，它会直接跳到 [本机管理员后台](http://127.0.0.1:8091/admin.php)。未登录时先进入登录页。若 PHP 使用其他端口，直接访问对应地址的 `/admin.php`。

数据库连接配置及其他安装步骤见[账号模块说明](docs/账号模块.md)。完整买卖家联调前，先核对实际数据库结构与 PHP 接口是否匹配，基线差异见[数据库模拟数据生成规则](docs/数据库模拟数据生成规则.md)。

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

- **用户管理**：查看每位用户被确认违规的商品数，可手动封禁和解封。
- **商品管理**：搜索和筛选商品，并执行下架。
- **举报处理**：支持待处理 `pending`、核实属实 `approved`、驳回 `rejected`。举报核实后下架关联商品，同一商品最多计一次。审核时按不同商品计数，达到 3 件或以上时自动封禁。
- **订单信息**：按已完成、未完成和已取消筛选，并查看订单详情。

后台列表、筛选、详情和管理操作通过 `website/api/admin.php` 访问 MySQL。右下角显示本次操作执行 SQL 的总耗时，列表下方的「SQL 执行明细」可查看每条语句的耗时。时间由 PHP 的 `microtime(true)` 计算。买家提交的举报通过 `website/api/report.php` 入库，管理员核实后由数据库触发器联动下架、统计和封禁。

## 购买 / 购物车 / 支付（2026-11-21）

- PHP 服务下购物车写入 `cart` / `in_cart`，下单写入 `order`，支付写入 `payment`；API 为 `api/cart.php`、`api/checkout.php`、`api/payment.php`、`api/orders.php`。
- 新增 `purchase-db.js`：登录用户在 PHP 下走服务端购物车；`file://` 或没有 PHP 时继续使用原来的 localStorage 演示购物车。
- 新增 `#orders`“我的订单”页：显示订单状态，可取消订单、确认收货、删除已结束的订单记录；取消后商品恢复在售，确认收货后商品置为已售，删除只做 `deleted_at` 软删除。
- 新增 `seller.php` 卖家中心：发布/编辑/下架商品、上传封面，发布后立即出现在买家集市；卖家订单可确认发货，买家确认收货后商品置为已售。
- 商品图片存 `product_image`（BLOB），通过 `api/image.php?id=` 输出；无图片时使用占位图。
- 每个操作显示 PHP `microtime(true)` 计算出的“查询耗时 xx ms”，阈值：下单 1s，购物车/支付/订单 2s；超过阈值标红。
- 购买接口依赖 `in_cart.added_at/price_at_add`、`order.message/paid_at/cancelled_at/deleted_at` 和 `payment.created_at/paid_at/transaction_no`。当前用于管理员验证的根目录建表脚本缺少这些列，整站联调须按上文核对版本。
- 详细接口与验收步骤见 [购买模块后端](docs/购买模块后端.md)。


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
| `website/api/image.php` | 输出 product_image 中的 BLOB 图片 |
| `Project_database.sql` | 管理员后台验证所用的建表脚本，包含约束和触发器 |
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
