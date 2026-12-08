# HUI SHI Campus Marketplace

HUI SHI is a PHP and MySQL marketplace for second-hand goods on campus. Students can list items, buy from other students and arrange a handover. Administrators review reports and manage listings.

## Open the app

| Task | Local entry |
| --- | --- |
| Browse or search listings | [Marketplace](http://127.0.0.1:8092/) |
| Test a student account | [Register](http://127.0.0.1:8092/register.php) · [Log in](http://127.0.0.1:8092/login.php) · [My profile](http://127.0.0.1:8092/profile.php) |
| Publish a listing or manage seller orders | [Seller centre](http://127.0.0.1:8092/seller.php) |
| Review reports and manage accounts | [Admin console](http://127.0.0.1:8092/admin.php) (administrator sign-in required) |

For an offline walkthrough, open [the project launcher](open-site.html) and choose **Offline UI Demo**, or open [the admin preview](open-admin-preview.html). Both previews use local demo data.

## Run locally

On a configured machine, start MySQL in XAMPP, then run this command from the project root and leave the terminal open:

```powershell
& 'C:\xampp\php\php.exe' -c 'C:\xampp\php\php.ini' -S 127.0.0.1:8092 -t website
```

For a fresh installation:

1. Follow the [database setup](database/README.md) to create an empty database, import the snapshot with product covers and apply the trigger patches.
2. Create the application account using the [SQL template](database/create-app-user.sql). Copy `website/api/config.example.php` to `website/api/config.local.php` and enter the matching connection settings.
3. Run `C:\xampp\php\php.exe -c C:\xampp\php\php.ini scripts/seed-demo-catalogue.php` to create demo listings and accounts, then start the server.

4. For a **local grading installation**, create the reviewer once after importing the database:

```powershell
'HuishiReview26!' | & 'C:\xampp\php\php.exe' -c 'C:\xampp\php\php.ini' scripts/create-admin.php 30001 reviewer@huishi.example 'Course Reviewer'
```

To check the live admin console, open **Log in**, sign in as the reviewer below, and select **Reports**, **Users**, **Products** or **Orders**.

| Demo role | Email | Password |
| --- | --- | --- |
| Seller | `s279100@mail.bnbu.edu.cn` | `huishi2026` |
| Buyer | `s279001@mail.bnbu.edu.cn` | `huishi2026` |
| Administrator (local demo) | `reviewer@huishi.example` | `HuishiReview26!` |

## Where to make changes

```mermaid
flowchart LR
    B[Browser] --> P[website/ pages and API entry points]
    B --> U[website/ui/ scripts and styles]
    P --> M[modules/ PHP implementations]
    M --> D[(MySQL)]
```

| Feature | PHP | Scripts and styles |
| --- | --- | --- |
| Registration, login, logout and profiles | [Account](modules/account/) | [Account UI](website/ui/account/) |
| Catalogue, search and product details | [Shop](modules/shop/) | [Shop UI](website/ui/shop/) |
| Publishing and seller orders | [Seller](modules/seller/) | [Seller UI](website/ui/seller/) |
| Cart, checkout, payments and buyer orders | [Purchase](modules/purchase/) | [Purchase UI](website/ui/purchase/) |
| Reporting and moderation | [Reports](modules/moderation/) · [Admin](modules/admin/) | [Admin UI](website/ui/admin/) |
| Authentication, visibility and query timing | [Core](modules/core/) | [Shared UI](website/ui/core/) |

For example, login requests go to `/login.php`. Edit [the account handler](modules/account/account.php) to change login validation.

[Download the project report (Word)](docs/DBMS%20report%20-%20revised%20ER.docx).
