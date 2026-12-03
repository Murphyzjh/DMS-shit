# Database

Everything needed to build the team database lives here.

## Files

| File | Purpose |
| --- | --- |
| `huishi_v4.sql` | Full dump: 14 tables, 32 triggers, 12,000 products, 11,000 orders, 12,000 reports. Import into an empty `huishi_v4`. |
| `huishi_v4_20261202-200045.sql` | Full SQL dump exported on 2026-12-02. Import standalone into an empty `huishi_v4`. |
| `huishi_v4_with_covers_20261203-183040.sql` | Latest full SQL dump with product covers, exported on 2026-12-03. Import standalone into an empty `huishi_v4`. |
| `huishi_v4_demo_20261130-002803.zip` | Zipped snapshot of the `huishi_v4` demo database exported on 2026-11-30. It contains the same full schema/data as a single SQL dump and is kept as an archive-friendly copy. |
| `migrations/001`–`007` | Numbered schema and trigger patches. Run `005` and `006` after every import; `007` only upgrades old demo listings. |
| `fix-sold-product-report-trigger.sql` | Standalone patch for the report-review trigger (`trg_report_approved`). |
| `create-app-user.sql` | Template for the restricted application account used by `website/api/config.local.php`. |

## Import order

```powershell
$mysql = 'C:\xampp\mysql\bin\mysql.exe'
& $mysql -u root -p -e 'CREATE DATABASE huishi_v4 CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci'
cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < database\huishi_v4.sql"
cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < database\migrations\005-fix-completed-order-trigger.sql"
& $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e 'SOURCE database/fix-sold-product-report-trigger.sql'
& $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e 'SOURCE database/migrations/006-fix-approved-product-cancellation.sql'
```

Then seed the demo catalogue and accounts:

```powershell
& $php scripts/seed-demo-catalogue.php
```

## Latest full dump (2026-12-03, with covers)

`huishi_v4_with_covers_20261203-183040.sql` is the newest standalone dump, including product cover images, and can replace the `huishi_v4.sql` import step:

```powershell
cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < database\huishi_v4_with_covers_20261203-183040.sql"
```

## Demo snapshot archive

The zip file contains:

```text
huishi_v4_demo_20261130-002803.sql
```

It can be used as an alternative to the canonical `huishi_v4.sql`:

```powershell
Expand-Archive database\huishi_v4_demo_20261130-002803.zip -DestinationPath database\demo-snapshot
cmd /c "`"$mysql`" -u root -p --default-character-set=utf8mb4 huishi_v4 < database\demo-snapshot\huishi_v4_demo_20261130-002803.sql"
```

The extracted SQL file is intentionally ignored by Git; only the compressed archive is committed.

## Rules

- The schema is owned by the database lead. The web layer only reads and writes the existing tables and triggers.
- Re-running the import recreates the database, so apply `005` / `006` again afterwards.
- `migrations/007-english-demo-products.sql` is only for databases that still carry the old Chinese demo listings; a fresh import plus seed already produces English data.
