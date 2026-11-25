# 数据接口预留

浏览、搜索和详情页通过 `shop-api.js` 读取只读接口；接口不可用时自动回退到 `shop-api.js` 内的演示数据（`file://` 直接打开时也走演示数据）。

## 接口

- `GET api/products.php`
  - 参数：`q`、`category`、`type`（physical/virtual）、`fulfill`（meetup/shipping/digital）、`condition`、`min`、`max`、`sort`（default/newest/price_asc/price_desc）、`page`、`pageSize`
  - 返回：`items`、`total`、`page`、`pageSize`、`totalPages`、`facets`
- `GET api/product.php?id=...`
  - 返回：`item`（含 `images` 数组，按 `is_cover`、`sort_order` 排序）

两个商品接口都只执行 SELECT，不写入数据库。

## 购买模块接口（会写库）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `cart.php` | 当前账号购物车，联表 product / category / 封面 |
| POST | `cart.php` | `{action:"add"|"remove"|"clear_invalid", product_id}` |
| POST | `checkout.php` | `{ids, contact_name, contact_phone, meetup_place, message}`，一件商品一笔订单 |
| POST | `payment.php` | `{order_id, method:"wallet"|"qr", outcome:"success"|"failed"}` |
| GET | `orders.php` | 当前账号订单列表 |
| POST | `orders.php` | `{action:"cancel"|"delete", order_id}` |

- 所有写接口要求登录会话和 `X-CSRF` 头；index.php 会把 token 注入 `window.HUISHI_BOOT.csrf`。
- 每个响应带 `ms`（PHP `microtime(true)`），前端显示为“查询耗时 xx ms”。
- 共用逻辑在 `_purchase.php`；计时在 `../timing.php`。
- 验收步骤见 `../../docs/购买模块后端.md`。

## 启用步骤

1. 按 [项目启动指南](../../README.md#导入数据库并启动后端) 建库 `huishi_en_normalized`，导入编号 SQL 并执行网页兼容迁移。
2. 目录、账号和购买接口共用数据库配置。默认连接 `127.0.0.1:3306/huishi_en_normalized`，也可使用 `HUISHI_DB_DSN`、`HUISHI_DB_USER`、`HUISHI_DB_PASSWORD` 覆盖。
3. 如需在本地测试库恢复五件原有演示商品，先设置 `HUISHI_DB_DSN` 指向测试库，再从项目根目录执行 `php scripts/seed-demo-products.php`。重复执行会跳过已导入的商品。
3. 用 PHP 服务（XAMPP 或 `php -S`）打开 `website/index.php`，前端才走接口；直接双击 `offline.html` 仍使用演示数据。

## 字段映射

浏览/搜索需要：`product`（title、price、description、status、deleted_at、category_id、user_id）、`product_image`（image_path、is_cover、sort_order）、`category`（name）、`user`（nickname）、`report`（status）。

- 成色：优先读 `product.condition`，不存在时读新版脚本的 `product.item_condition`。
- 可选列：`item_type`、`fulfillment`、`stock`、`meetup_area`、`created_at`。接口会检测；缺列时退化为“实物、面交/快递、无库存字段、无面交地点”，页面仍可运行。
- 账号登录/注册由 `auth.php` 负责，和这里的只读商品接口分开。
