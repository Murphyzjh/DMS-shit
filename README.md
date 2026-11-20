# DMS-shit · 会拾校园二手平台

COMP3013 团队项目。当前提供校园集市和管理员后台，涵盖商品浏览、搜索筛选、购物车、模拟结算，以及账号、商品、举报和订单管理。

## 打开项目

| 页面 | 根目录入口 | 源页面 |
| --- | --- | --- |
| 校园集市（PHP + 账号） | [打开网站.html](打开网站.html) | [website/index.php](website/index.php) |
| 管理员后台（PHP + 管理员权限） | [打开管理员后台.html](打开管理员后台.html) | [website/admin.php](website/admin.php) |
| 离线集市预览（无账号） | [website/index.html](website/index.html) | [website/index.html](website/index.html) |

通过 PHP 服务访问可使用注册、登录、账号购物车和管理员权限；安装与验收步骤见 [账号模块说明](docs/账号模块.md)。没有 PHP 服务时，可直接打开 `website/index.html` 预览集市。

## 搜索与筛选（2026-11-20）

- 浏览页支持关键词（标题、描述、卖家、地点）、物品类型（实物/虚拟）、交付方式（面交/快递/线上）、分类、价格区间、成色筛选、排序和分页。
- 桌面搜索框在“我的购物车”右侧，窄屏移到集市标题下方。
- 详情页展示状态角标、库存、卖家、多图、交付区块和举报入口；`sold` / `removed` 隐藏，`pending` 举报加“被举报 · 待审核”角标。
- 详情页“立即购买”加入购物车并跳转 `#cart`，不直接生成订单。
- 集市优先通过 `website/shop-api.js` 读取只读接口 `api/products.php`、`api/product.php`；接口不可用或使用 `file://` 时回退演示数据。

## 管理员后台

- **用户管理**：查看每位用户被确认违规的商品数，可手动封禁和解封。
- **商品管理**：搜索和筛选商品，并执行下架。
- **举报处理**：支持待处理 `pending`、核实属实 `approved`、驳回 `rejected`。举报核实后下架关联商品，同一商品最多计一次。卖家首次累计 3 件违规商品时自动封禁。
- **订单信息**：按已完成、未完成和已取消筛选，并查看订单详情。

注册、登录和管理员访问权限使用数据库。后台的举报、商品、封禁按钮和订单列表仍使用独立的演示数据，变更保存在当前浏览器。支付仍为模拟。

## 文件结构

| 目录 | 内容 |
| --- | --- |
| `website/` | 当前可运行源码、图片和页面说明，日常开发入口 |
| `website/api/` | 只读商品接口与数据库配置（端口 3306） |
| `Project_database.sql` | 数据库建表脚本（含 `student_number`、`item_condition`、约束与触发器），不包含样例数据 |
| `migrations/` | 增量迁移脚本 |
| `scripts/` | 管理员账号创建脚本 |
| `huishi-seller.zip` | 卖家模块独立压缩包，尚未整合进集市入口 |
| `docs/账号模块.md` | PHP 账号模块安装、验收说明 |
| `design/brand/` | 会拾 Logo、品牌预览 |
| `design/previews/current/` | 归档时的当前页面预览 |
| `design/previews/earlier-designs/` | 历史设计，仅供参考 |
| `docs/requirements/` | 原始课程要求、展示指南、示例压缩包 |
| `docs/handoff/` | 完整聊天与接力说明，保留历史上下文 |
| `docs/migration-manifest.json` | 本次迁移的源路径、目标路径和文件校验值 |
| `archive/development/` | 历史制作、检查脚本和中间截图 |
| `archive/packages/` | 旧版打包文件，开发以 website 为准 |
| `archive/original/` | 原文件夹说明和旧清单 |

## 团队开发约定

按功能模块协作，每位成员负责自己的前后端。集市与管理员后台分别使用独立页面入口，新模块接入前对齐路由、用户身份、数据结构与共享样式。

集市样式加载顺序为 `styles.css`、`experience.css`、`polish.css`、`brand-intro.css`、`catalog.css`；脚本顺序为 `app.js`、`shop-api.js`、`catalog.js`、`experience.js`、`polish.js`、`brand-intro.js`、`detail.js`，存在依赖，不要随意调整。

主色保持 #EB5E0B，集市保留顶部橙底白字与圆润按钮。集市和后台共用 `website/assets/huishi-logo.svg`。最新入场为精简版，不要从历史截图恢复已删除的按钮。详细交互见 `website/README.md`。

修改集市后检查搜索与筛选、直接购买、购物车勾选购买、删除与撤销、支付失败重试和移动端显示。修改后台后检查举报审核、下架、封禁与解封，以及订单筛选。真实后端仍需实现服务端权限、价格与库存校验、订单事务及用户购物车隔离。

## 迁移说明

2026-11-15 从桌面“会拾校园二手平台”完整复制并重新分类，逐文件核对 SHA256。原文件夹保留为备份；此后请在本仓库 website 中继续开发。

交接文本及历史脚本内的桌面旧路径是历史记录；当前源码以本仓库 website 为准。archive 内部分脚本会改写页面或引用旧电脑绝对路径，不应直接批量运行。旧 manifest 只描述迁移前结构；新的迁移清单记录本次复制时的校验值，后续修改会改变这些值。
