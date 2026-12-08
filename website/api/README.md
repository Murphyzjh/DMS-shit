# Data APIs

The browse, search and detail pages read the read-only APIs through
`shop-api.js`. When an API is unavailable (or the storefront is opened through
`file://`), the adapter falls back to the demo data embedded in `shop-api.js`.

## Read-only

- `GET api/products.php`
  - params: `q`, `category`, `type` (`physical`/`virtual`), `fulfill`
    (`meetup`/`shipping`/`digital`), `condition`, `min`, `max`,
    `sort` (`default`/`newest`/`price_asc`/`price_desc`), `page`, `pageSize`
  - returns: `items`, `total`, `page`, `pageSize`, `totalPages`, `facets`
- `GET api/product.php?id=...`
  - returns: `item`, including an `images` array ordered by `is_cover` then
    `sort_order`

Both product endpoints only run SELECT statements.

## Purchase APIs (write to the database)

| method | path | notes |
| --- | --- | --- |
| GET | `cart.php` | current cart, joined with product / category / cover image |
| POST | `cart.php` | `{action:"add"\|"remove"\|"clear_invalid", product_id}` |
| POST | `checkout.php` | `{ids, contact_name, contact_phone, meetup_place}`; one order per product |
| POST | `payment.php` | `{order_id, method:"wallet"\|"qr", outcome:"success"\|"failed"}` |
| GET | `orders.php` | orders of the current account |
| POST | `orders.php` | `{action:"cancel"\|"complete"\|"delete", order_id}` |
| GET | `reports.php` | reports filed by the current account, with the admin outcome |

- Every write endpoint requires a login session and the `X-CSRF` header;
  `index.php` injects the token into `window.HUISHI_BOOT.csrf`.
- Every response carries `ms` (measured with PHP `microtime(true)`), which the
  UI shows as "query time xx ms".
- Shared helpers live in `_purchase.php`; timing lives in `../timing.php`.

## Enabling the APIs

1. Import `database/huishi_v4.sql` into the `huishi_v4` database and run the trigger
   patches listed in the root README (migrations 005 / 006 and
   `database/fix-sold-product-report-trigger.sql`).
2. Copy `config.example.php` to `config.local.php` and fill in the restricted
   application account. `HUISHI_DB_DSN`, `HUISHI_DB_USER` and
   `HUISHI_DB_PASSWORD` override the file.
3. Run the site through PHP (XAMPP or `php -S 127.0.0.1:8092 -t website`).
   Opening `offline.html` directly keeps using the demo data.
4. For the demo catalogue run `php scripts/seed-demo-catalogue.php`.

## Column mapping

The catalogue needs `product` (`title`, `price`, `description`, `status`,
`deleted_at`, `category_id`, `user_id`), `product_image` (`image_data` or
`image_path`, `is_cover`, `sort_order`), `category` (`name`), `user`
(`nickname`) and `report` (`status`).

- Condition: reads `product.condition` when present, otherwise
  `product.item_condition`.
- Optional columns: `item_type`, `fulfillment`, `stock`, `meetup_area`,
  `created_at`. The API checks for them and degrades gracefully when missing.
- Login and registration are handled by `auth.php`, separately from these
  read-only product endpoints.
