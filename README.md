# DMS-shit · HUI SHI campus second-hand marketplace

COMP3013 team project. The platform provides a campus marketplace, a seller
centre and an admin back office: buyer/seller switching, browsing, search and
filters, cart, simulated checkout, seller publishing and orders, plus account,
product, report and order management.

## Open the project

| What | Entry | Data source |
| --- | --- | --- |
| Entry page | Double-click `open-site.html` in the repository root | Offline demo / PHP marketplace / seller centre; when opened from disk the links point to `http://127.0.0.1:8091` and a hint asks you to start the server |
| Buyer marketplace | `/index.php` on the PHP server | MySQL |
| Seller centre | `/seller.php` on the PHP server | MySQL |
| Admin back office | Double-click `open-admin.html`, or open `/admin.php` on the PHP server | MySQL |
| Static admin preview | Double-click `open-admin-preview.html` | Browser demo data, no PHP or MySQL |

The PHP server root points at `index.php`. The offline demo is
`website/offline.html`; `website/index.html` is no longer used.

### Import the database and start the backend

1. Start MySQL (XAMPP), create an empty database `huishi_v4` with charset
   `utf8mb4`, then import `database/huishi_v4.sql` (the team dump). The schema is owned by
   the database lead: 14 tables, 32 triggers, 12,000 products, 11,000 orders and
   12,000 reports. The web layer only reads and writes these tables.

   ```powershell
   $xamppDir = (Read-Host 'XAMPP install directory').Trim().Trim('"')
   $mysql = Join-Path $xamppDir 'mysql/bin/mysql.exe'
   $dump = (Read-Host 'Full path to database\huishi_v4.sql').Trim().Trim('"')
   if (!(Test-Path -LiteralPath $dump -PathType Leaf)) { throw "SQL file not found: $dump" }
   & $mysql -u root -p -e 'CREATE DATABASE huishi_v4 CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci'
   if ($LASTEXITCODE) { throw 'Could not create the database.' }
   cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < `"$dump`""
   if ($LASTEXITCODE) { throw 'Import failed, check the MySQL output.' }
   cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < database\migrations\005-fix-completed-order-trigger.sql"
   if ($LASTEXITCODE) { throw 'Order trigger patch failed.' }
   & $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e 'SOURCE database/fix-sold-product-report-trigger.sql'
   if ($LASTEXITCODE) { throw 'Report trigger patch failed.' }
   & $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e 'SOURCE database/migrations/006-fix-approved-product-cancellation.sql'
   if ($LASTEXITCODE) { throw 'Cancellation trigger patch failed.' }
   ```

   Run this from the repository root; `root` uses the local MySQL admin
   password. The dump in this repository already includes the three trigger
   patches, so importing it into an empty database is enough; the patch
   commands above are also useful to upgrade older exports.

   > `trg_order_guard_status` in the dump has a defect: once an order reaches
   > `completed`, **every UPDATE is rejected** (including writing `deleted_at`
   > for a soft delete). `database/migrations/005-fix-completed-order-trigger.sql` limits
   > the "only from paid / awaiting_meetup" rule to real transitions and keeps
   > every other rule unchanged. Run it after every import.

2. Before a demo, add the listings with real photographs. Generated catalogue
   rows only carry a 95-byte placeholder; the script below adds 24 listings
   whose pictures match their titles and creates four demo accounts. The
   catalogue sorts real photos first, so these appear at the top.

   ```powershell
   & $php scripts/seed-demo-catalogue.php
   ```

   - Sellers: `s279001@mail.bnbu.edu.cn`, `s279002@mail.bnbu.edu.cn`,
     `s279003@mail.bnbu.edu.cn`
   - Buyer: `s279100@mail.bnbu.edu.cn`
   - Password for all demo accounts: `huishi2026`

3. Create the restricted application account and grant it access to
   `huishi_v4`. Copy `website/api/config.example.php` to
   `website/api/config.local.php` and fill in the account. `config.local.php`
   is ignored by Git.

4. From the repository root, resolve the local PHP executable. If `php.exe` is
   on `PATH` it is used automatically, otherwise provide the XAMPP directory.

   ```powershell
   $phpCommand = Get-Command php.exe -CommandType Application -ErrorAction SilentlyContinue
   if ($phpCommand) {
       $php = $phpCommand.Source
   } else {
       if (!$xamppDir) { $xamppDir = (Read-Host 'XAMPP install directory').Trim().Trim('"') }
       $php = Join-Path $xamppDir 'php/php.exe'
   }
   if (!(Test-Path -LiteralPath $php -PathType Leaf)) { throw "PHP not found: $php" }
   ```

5. If there is no usable administrator yet, create one through the same
   PowerShell window. Replace `30000` with a free user id and choose your own
   email and password. Batch accounts in the local dump use individual random
   passwords and need a PHP build with Argon2id support; use your own test
   accounts instead.

   ```powershell
   & $php scripts/create-admin.php 30000 admin@example.test Administrator
   ```

6. Start PHP in the same window and keep it open while testing.

   ```powershell
   & $php -S 127.0.0.1:8091 -t website
   ```

7. Open the buyer marketplace, seller centre or admin back office in a browser:
   `/index.php`, `/seller.php`, `/admin.php`. All three share one PHP server;
   use the matching URL if you switch ports.

   Uploads allow up to four images, 4 MiB each. In XAMPP set
   `max_allowed_packet=16M` under `[mysqld]` in `my.ini`, and keep PHP's
   `upload_max_filesize` at 4M or more and `post_max_size` at 20M or more.
   Restart the services after changing the configuration.

   The course expects the final deployment on XAMPP/Apache: point the Apache
   document root at `website/` (or copy it into `htdocs`) and browse through
   `http://localhost/...`. The `php -S` command above is only a local preview.

### Updating the report trigger on an existing database

A full import already runs `database/fix-sold-product-report-trigger.sql`. If an
existing database only needs that patch, import the script into the database.
It replaces `trg_report_approved` only and keeps the data and accounts. Existing
databases should also run the cancellation patch
(`database/migrations/006-fix-approved-product-cancellation.sql`) so a listing removed
for an approved report is taken down when its last unpaid order is cancelled.

```powershell
& $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e 'SOURCE database/fix-sold-product-report-trigger.sql'
```

### How to verify the backend

| Test | What to do and expect |
| --- | --- |
| Marketplace, registration, login | Browse imported products through `index.php`. Register a buyer and a seller with different student emails. A normal user opening `admin.php` gets 403. |
| Publish and purchase | A seller publishes an item; the buyer searches, adds it to the cart and checks out. The product becomes reserved and the order waits for payment. Meetup items require a place. |
| Simulated payment and handover | Try a failed payment: the order stays unpaid. Retry successfully: the order becomes paid and the buyer's cart row is removed. For meetup items the seller confirms the handover with the buyer's code, then the buyer confirms receipt; items without handover can be confirmed directly. The product ends up sold. |
| Cancel and soft delete | Create an unpaid order for another item and cancel it: the reservation is released. Cancel is only available for unpaid orders. Deleting a terminal order only hides it from the buyer's list; the transaction stays in the database. |
| Admin and SQL timings | As an administrator, search and filter users, products, reports and orders. Check the SQL total in the corner and expand "SQL details". Use your own test listing for approval, removal, ban and unban. |

In a freshly imported test database you can search `10740` under reports and
approve the pending report of that sold listing: the report becomes `approved`,
the review record is kept, the listing stays `sold` and the related order keeps
its state.

### Business rules of the schema

- `requires_shipping = 1` means the item is handed over in person; `0` means no
  handover. The `Digital Materials` category is delivered online.
- Payment amounts are read from `order_amount`; cart availability is read from
  `product_status`. Both tables are maintained by database triggers.
- A report review first stores the review row, then updates the report. After
  approval the trigger removes the listing only when it has no active order and
  is available or reserved. Active transactions keep their state and the listing
  is hidden from the public catalogue. Pending reports on sold items can also be
  approved: the item stays sold and the original order is preserved. Approved
  reports count once per distinct listing towards the seller's violations, and
  three such listings ban the seller.
- Terminal orders only allow updates that keep their state; soft deletes use
  `deleted_at`. Payment is simulated, but orders, payment attempts and product
  states are written to the database.

## huishi_v4 adaptation

- The connection points at `huishi_v4`. `user.user_id` is not auto-increment,
  so registration allocates `MAX(user_id)+1` inside a transaction and writes an
  empty `profile_pic` blob; `normal_user` only stores `user_id` and
  `created_at`.
- Images are stored in `product_image.image_data` (MEDIUMBLOB) and served
  through `api/image.php?id=`. The 95-byte placeholders from the bulk data still
  fall back to the category artwork in `assets/`.
- `in_cart` only has `(cart_id, product_id)`; the cart API no longer reads
  `price_at_add` or `added_at`.
- `order` has no `message` column, so checkout no longer stores a note;
  `payment` has no `amount`, amounts come from `order_amount`.
- Removing a listing (seller "delete" or admin "remove") writes
  `status='removed'` and `deleted_at`. It then disappears for both sides:
  catalogue, detail, cart and the seller's own list no longer return it.
  Existing orders (including active ones) stay visible and keep moving; the
  triggers also reject removing a listing that has an active order.
- The catalogue sorts by cover size so listings with real photographs come
  first; `scripts/seed-demo-catalogue.php` adds 24 such listings and four demo
  accounts.

## Features

### Handover checklist

Every order in "My orders" has a checklist button that builds an inspection list
for the product category (books, electronics, dorm, sports, clothing, digital
goods, plus three universal checks). The list can be copied or printed / saved
as PDF. Tick state stays in the browser and is never written to the database.

### Handover code and report progress

- **Handover code**: after payment, an in-person order shows a four-digit code.
  The seller has to type it into "verify and confirm handover"; a wrong code
  cannot advance the order. The code is derived from `order_no` in
  `website/handover.php` (crc32 modulo), so it needs no column and no storage;
  the buyer receives it from `api/orders.php` as `meetup_code`, and the seller
  side validates it in `seller.php` (five wrong attempts lock the form).
- **My reports**: `#reports` lists the reports a buyer filed and their outcome
  (pending, approved, rejected), based on `report` and `reviewed_by`. The entry
  sits next to the "My orders" title. After an administrator approves a report,
  the reporter immediately sees that the listing was removed.

### Buyer / seller switch and the seller centre

- Both the marketplace and the seller centre have a pill-shaped buyer/seller
  switch in the header. Guests are asked to log in and return to the seller
  centre automatically.
- `website/seller.php` publishes, edits and removes listings, uploads 1–4
  images, lists the seller's products and orders, and confirms handovers.
- Published listings appear in the marketplace immediately; images are written
  as MEDIUMBLOB and served through `api/image.php?id=`.
- Seller pages have entrance, staggered cards, hover lift, image zoom, button
  bounce and focus feedback; all disabled under `prefers-reduced-motion`.

### Search and filters

- Keyword search (title, description, seller, place), item type, fulfilment,
  category, price range, condition, sorting and pagination.
- The search field sits on the first header row, next to the logo; it expands on
  focus and collapses on blur, and the other navigation items wrap on narrow
  screens.
- The detail page shows status, seller, gallery, delivery block and the report
  entry. Sold and removed listings are hidden; listings under review are hidden
  from the marketplace, public profiles and cart, and cannot be ordered. Sellers
  still see them in their own profile and seller centre, and administrators can
  keep reviewing them.
- "Buy now" on the detail page adds the item to the cart and jumps to `#cart`;
  it does not create an order directly.

### Admin back office

- **Users**: confirmed violation count per user, manual ban and unban.
- **Products**: search, filter and remove listings.
- **Reports**: pending, approved and rejected; three distinct approved listings
  ban the seller automatically.
- **Orders**: filter by completed, unfinished and cancelled, with details.

Lists, filters and actions go through `website/api/admin.php`. The page shows
the total SQL time for each action and a per-statement breakdown. Reports filed
by buyers enter through `website/api/report.php`; approved reports are handled
by database triggers.

### Purchase, cart and payment

- Under PHP the cart writes to `cart` / `in_cart`, checkout to `order` and
  payment to `payment`, through `api/cart.php`, `api/checkout.php`,
  `api/payment.php` and `api/orders.php`.
- Logged-in users get the server-backed cart; without PHP the original
  localStorage demo cart keeps working.
- "My orders" shows status, allows cancelling unpaid orders, confirming receipt
  and soft-deleting terminal records: cancelling returns the listing to
  available, confirming receipt marks it sold, deleting only sets `deleted_at`.
- Every action displays the SQL time measured with `microtime(true)`; checkout
  uses a 1 s budget, cart / payment / orders 2 s, and exceeding it turns the
  badge red.

### Visual layer

- `website/print.css`: paper grain (SVG noise + multiply), oversized section
  numeral, perforation, sticky filter rail, scroll-revealed product cards.
- `website/scroll-effects.js`: hero parallax via CSS variables only, zeroed
  under `prefers-reduced-motion`.
- Product cards use CSS `animation-timeline: view()` where supported and fall
  back to the original entrance animation elsewhere.
- Route changes use View Transitions for a soft fade; the product image keeps a
  shared-element transition (orders and reports load asynchronously and skip the
  transition to avoid flashes).

## File structure

| Path | Contents |
| --- | --- |
| `website/` | Runnable source, styles, scripts and images |
| `website/api/` | Product queries, cart and orders, reports, admin API, database config |
| `website/timing.php` | Timing helper shared by pages and APIs |
| `website/purchase-db.js` | Server-backed cart / checkout / payment / orders adapter |
| `website/handover.php` | Four-digit handover code |
| `website/print.css` | Print texture and scroll choreography |
| `website/inspect.css` | Handover checklist dialog |
| `database/huishi_v4.sql` | Team database dump: schema, triggers, demo data |
| `database/migrations/` | Incremental schema and trigger patches |
| `database/*.sql` | One-off patches: restricted app account, report trigger |
| `scripts/` | Admin account, demo catalogue, regression checks |
| `design/brand/` | Logo sources and brand preview |
| `docs/` | Internal notes: requirements audit, report, demo script, security, handoff |

## Team conventions

- Each member owns one module end to end. Align routes, identities, data shapes
  and shared styles before merging a new module.
- Style order: `styles.css`, `experience.css`, `polish.css`,
  `brand-intro.css`, `catalog.css`, `print.css`, `purchase.css`.
  Script order: `app.js`, `shop-api.js`, `catalog.js`, `experience.js`,
  `polish.js`, `brand-intro.js`, `detail.js`, `purchase-db.js`,
  `scroll-effects.js`. The order matters.
- Keep the primary colour `#EB5E0B`, the orange announcement bar and the pill
  buttons. The marketplace and the back office share
  `website/assets/huishi-logo.svg`.
- After changing the marketplace, re-check search and filters, direct purchase,
  cart checkout, removal and undo, payment failure and retry, and the mobile
  layout. After changing the back office, re-check report review, removal, ban
  and unban, and order filters. Confirm the results in the database.
