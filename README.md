# Product Management Dashboard

A React inventory dashboard backed by a Laravel 12 JSON API. The Laravel activity includes Eloquent relationships, factories, seed data, JSON API product resources, pagination, and examples of filtering and aggregation.

## Requirements

- PHP 8.2+
- Composer
- Node.js 20.19+ or 22.12+

## Run locally

From the project root, install the React dependencies and start Vite:

```powershell
npm install
npm run dev
```

In a second terminal:

```powershell
cd backend
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

`.env` is not committed, so `copy .env.example .env` is required on a fresh clone (use `cp` on macOS/Linux). When `migrate` asks to create the SQLite database, answer **yes**.

Open the Vite URL (`http://localhost:3000`). Vite proxies `/api` requests to `http://127.0.0.1:8001` (`SERVER_PORT=8001` in `backend/.env`; port 8000 is often taken by Windows/IIS).

The default Laravel database is SQLite. The seeder creates five product categories, 2,000 products, users, addresses, orders, order items, and reviews. It uses a fixed random seed, so every clone gets the same data and the same charts. To reset to that data, run `php artisan migrate:fresh --seed`.

## API endpoints

- `GET /api/v1` — API status
- `GET /api/v1/dashboard` — inventory totals, categories, and recently added products
- `GET /api/v1/categories` — categories and product counts/value
- `GET /api/v1/products` — paginated products (`page`, `per_page`, `search`, `category_id`, `sort`, `direction`)
- `GET /api/v1/products/{id}` — product detail, including description
- `GET /api/v1/products/queries` — Eloquent relationship, filtering, sorting, and aggregate examples

Run API feature tests from `backend` with `php artisan test`.
