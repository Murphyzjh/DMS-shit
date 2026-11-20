# 数据接口预留

浏览、搜索和详情页通过 `shop-api.js` 读取只读接口；接口不可用时自动回退到 `shop-api.js` 内的演示数据（`file://` 直接打开时也走演示数据）。

## 接口

- `GET api/products.php`
  - 参数：`q`、`category`、`type`（physical/virtual）、`fulfill`（meetup/shipping/digital）、`condition`、`min`、`max`、`sort`（default/newest/price_asc/price_desc）、`page`、`pageSize`
  - 返回：`items`、`total`、`page`、`pageSize`、`totalPages`、`facets`
- `GET api/product.php?id=...`
  - 返回：`item`（含 `images` 数组，按 `is_cover`、`sort_order` 排序）

两个接口都只执行 SELECT，不写入数据库。

## 启用步骤

1. 按 `../docs/账号模块.md` 建库 `huishi` 并导入根目录 `Project_database.sql`。
2. `config.php` 默认连接 `127.0.0.1:3306/huishi`；如不同，修改 `name` / `host` / `port`。
3. 用 PHP 服务（XAMPP 或 `php -S`）打开 `website/index.php`，前端才走接口；直接双击 `index.html` 仍使用演示数据。

## 字段映射

浏览/搜索需要：`product`（title、price、description、status、deleted_at、category_id、user_id）、`product_image`（image_path、is_cover、sort_order）、`category`（name）、`user`（nickname）、`report`（status）。

- 成色：优先读 `product.condition`，不存在时读新版脚本的 `product.item_condition`。
- 可选列：`item_type`、`fulfillment`、`stock`、`meetup_area`、`created_at`。接口会检测；缺列时退化为“实物、面交/快递、无库存字段、无面交地点”，页面仍可运行。
- 账号登录/注册由 `auth.php` 负责，和这里的只读商品接口分开。
