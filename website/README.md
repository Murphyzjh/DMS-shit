# HUI SHI · front-end

The storefront is a single-page shell (`offline.html`) rendered by vanilla
JavaScript, served through `index.php` when PHP is available. The same files
open directly from disk (`file://`) as an offline demo with local demo data.

- Buyer marketplace: `index.php` (PHP) or `offline.html` (offline demo)
- Seller centre: `seller.php`
- Admin back office: `admin.php`
- Static admin preview: `admin-preview.html`

All images ship with the repository. Payments are simulated; no real money
moves.

## Pages and routes

| Page | Route / file |
| --- | --- |
| Marketplace, search and filters | `#browse` |
| Product detail | `#product-<id>` |
| Cart | `#cart` |
| Order confirmation | `#checkout` |
| Payment | `#pay` |
| Payment success | `#success` |
| My orders / handover checklist | `#orders` |
| My reports | `#reports` |
| Seller centre | `seller.php` (tabs: products / publish / orders / order detail) |
| Admin back office | `admin.php` |

`checkout`, `pay` and `success` are only reachable through the purchase flow.
The image zoom and the shopping bag are native `<dialog>` elements with focus
containment.

## Load order

Styles: `styles.css` → `experience.css` → `polish.css` → `brand-intro.css` →
`catalog.css` → `print.css` → `purchase.css` → `timing.css` → `inspect.css`
(+ `role-switch.css` and `auth.css` injected by `index.php`).

Scripts: `timing.js` → `app.js` → `shop-api.js` → `catalog.js` →
`experience.js` → `polish.js` → `brand-intro.js` → `detail.js` →
`purchase-db.js` → `scroll-effects.js`.

The order matters: later files override `render()` and `renderBrowse()`.

## File map

| File | Responsibility |
| --- | --- |
| `index.php` | PHP entry; injects the account menu and boot data, then prints `offline.html` |
| `offline.html` | SPA shell: header, announcement bar, `#app`, footer, script tags |
| `app.js` | Router, demo product list, cart / checkout / payment state (localStorage fallback) |
| `shop-api.js` | Read-only data adapter: `api/products.php`, `api/product.php`, demo fallback |
| `catalog.js` | Marketplace: keyword search, facets, sorting, pagination, Discover menu |
| `detail.js` | Product detail page, status, report entry, buy button |
| `experience.js` | Feature hero, page transitions, bag, receipt, shared-image transitions |
| `polish.js` | Rounded SVG icons, floating nav, button feedback |
| `brand-intro.js` | First-visit brand intro |
| `purchase-db.js` | Server-backed cart, checkout, payment, orders, handover checklist, reports |
| `scroll-effects.js` | Hero parallax via CSS variables |
| `account.php`, `auth.php`, `auth.css`, `login.php`, `register.php`, `logout.php` | Registration, login, session, account menu |
| `profile.php`, `profile.css` | Public profile, editable bio, seller listings |
| `seller.php`, `seller.css`, `seller-motion.css`, `seller-motion.js` | Seller centre |
| `admin.php`, `admin.css`, `admin.js` | Admin back office |
| `timing.php`, `timing.css`, `timing.js` | `microtime(true)` timing badges |
| `handover.php` | Four-digit handover code derived from the order number |
| `product-visibility.php` | Shared visibility rules (buyer / seller / cart) |
| `inspect.css` | Handover checklist dialog |
| `print.css` | Paper grain, oversized section numeral, perforation, sticky filters, scroll reveal |
| `role-switch.css` | Buyer / seller pill switch |
| `api/` | Read-only product APIs, purchase APIs, reports, admin API, image output |

## Data flow

- `index.php` injects `window.HUISHI_BOOT` with `api: true`, the CSRF token and
  the current cart. `purchase-db.js` only activates when that flag is present.
- Without PHP, `app.js` keeps the cart in `localStorage` per account and the
  purchase flow stays a local demo.
- Catalogue data comes from the read-only APIs; `shop-api.js` falls back to the
  built-in demo products when they fail.
- Every server-backed action displays its SQL time; insert-oriented actions use
  a 1 s budget, queries 2 s.

## Design system

- Primary colour `#EB5E0B`, ink `#191919`, page background `#F7F6F0`.
- Pill buttons, 12 px form corners, 16 px product images, 20 px feature panels.
- Motion: card hover, hero switch, shared-image page transitions, product flying
  into the bag, receipt unfold, seller page entrance. Everything respects
  `prefers-reduced-motion`; unsupported browsers fall back to plain switches.
- Typography is editorial: large headlines, small caps labels and generous
  whitespace.

## Seller centre

`seller.php` writes to `product`, `product_image` and `order`:

- publish / edit / remove listings, upload 1–4 images (max 4 MiB each, stored as
  MEDIUMBLOB);
- "my products" and seller orders, including confirming a handover with the
  buyer's four-digit handover code;
- editing or removing a listing that has an active order is rejected by the
  database triggers.

## Admin back office

`admin.php` reuses the shared base styles and logo. It lists users, products,
reports and orders, supports search and filters, and writes bans, removals and
report decisions through `api/admin.php`. SQL totals and per-statement timings
are shown in the corner.

## Notes

- The demo product photos are illustrative; they do not represent the exact
  items on sale.
- The brand assets live in `../design/brand`; the site uses
  `assets/huishi-logo.svg`.
- The API contract is documented in `api/README.md`; database setup is in the
  root README.
