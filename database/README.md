# Database setup

Use `huishi_v4_with_covers_20261203-183040.sql` to build a fresh database with the product cover images. Run the following commands from the repository root. The database name must be unused.

```powershell
$mysql = 'C:\xampp\mysql\bin\mysql.exe'
& $mysql -u root -p -e 'CREATE DATABASE huishi_v4 CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci'
if ($LASTEXITCODE) { throw 'Choose an empty database before importing.' }
foreach ($file in @(
    'database/huishi_v4_with_covers_20261203-183040.sql',
    'database/migrations/005-fix-completed-order-trigger.sql',
    'database/fix-sold-product-report-trigger.sql',
    'database/migrations/006-fix-approved-product-cancellation.sql'
)) {
    & $mysql -u root -p --default-character-set=utf8mb4 huishi_v4 -e "SOURCE $file"
    if ($LASTEXITCODE) { throw "Import failed at $file" }
}
```

The trigger patches cover completed-order deletion, approved reports and cancellation. Earlier numbered migrations are available for older installations.

Next, set up the restricted application account with [the SQL template](create-app-user.sql) and follow the [project startup guide](../README.md#run-locally) to configure PHP and seed the demo catalogue.
