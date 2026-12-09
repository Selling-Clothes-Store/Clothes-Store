# Fashion Store Management System

A clothing-shop management application built with a plain HTML, CSS, and JavaScript frontend and a Node.js, Express, and MongoDB backend.

## Requirements

- Node.js 20 or newer
- A MongoDB Atlas cluster (recommended) or a local MongoDB replica set

## Phase 1: Configure and run the backend

1. In MongoDB Atlas, create a database user and allow your computer's IP address in Network Access.
2. Copy the cluster connection string from **Connect → Drivers**.
3. From the project root, copy the example environment file:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

4. Open `backend\.env`. Replace the MongoDB URI with your own connection string and set the admin name, email, and a password of at least 8 characters.
5. Generate a strong JWT key in PowerShell:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Copy the output into `JWT_SECRET` in `backend\.env`. Keep this file private; it is ignored by Git and must not be shared or committed.

6. Install dependencies and create the initial admin plus sample shop records:

   ```powershell
   Set-Location backend
   npm install
   npm run seed
   ```

   The seed script creates an admin account, six categories, ten products, five customers, and two sample sales. It does not overwrite existing records. Sample sales are created only when the database has no sales.

7. Start the API:

   ```powershell
   npm run dev
   ```

The server waits for a successful database connection before listening on port `5000`. MongoDB transactions require Atlas or a local replica set; a standalone MongoDB server cannot process sales or the sample-sale seed.

## Phase 2: Backend API

All endpoints return JSON. Store-management endpoints require an admin/staff JWT in the `Authorization: Bearer <token>` header. Customer storefront endpoints require a customer JWT. Customer sign-up and login are public; creating admin/staff accounts requires an existing admin.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check API and database connection |
| POST | `/api/auth/login` | Sign in and receive a JWT |
| GET | `/api/auth/me` | Get the signed-in user |
| POST | `/api/auth/register` | Admin creates an admin or staff account |
| GET, POST | `/api/products` | List/search/filter or create products |
| GET, PUT, DELETE | `/api/products/:id` | Read, edit, or delete a product |
| GET, POST | `/api/categories` | List or create categories |
| PUT, DELETE | `/api/categories/:id` | Edit or delete a category |
| GET, POST | `/api/customers` | List/search or create customers |
| GET, PUT, DELETE | `/api/customers/:id` | Read purchase history, edit, or delete |
| GET, POST | `/api/sales` | List or create sales |
| GET | `/api/sales/:id` | Read a sale |
| GET, PUT | `/api/inventory`, `/api/inventory/:id` | View stock or set a product's stock |
| GET | `/api/dashboard/stats` | Summary cards and seven-day sales overview |
| GET | `/api/dashboard/recent-sales` | Latest ten sales |
| GET | `/api/dashboard/top-products` | Best-selling products |
| GET | `/api/reports/daily`, `/weekly`, `/monthly` | Sales summaries by period |
| GET | `/api/reports/inventory` | Stock and low-stock report |
| POST | `/api/auth/customer/register` | Create a customer login and profile |
| GET | `/api/storefront/products` | Browse products as a customer |
| GET, PUT | `/api/storefront/wishlist` | Read or update the signed-in customer's wishlist |
| GET, PUT | `/api/storefront/profile` | Read or update the signed-in customer's profile |
| GET | `/api/storefront/orders` | View paid order history |
| POST | `/api/storefront/payments` | Create an order-specific Bakong KHQR and reserve the stock |
| GET | `/api/storefront/payments/:id` | Check payment; a verified payment becomes a sale |
| GET | `/api/storefront/orders/:id` | Read one of the signed-in customer's orders |

Product stock is tracked as a total quantity per product; each sale still records the selected size. Creating a sale checks the product sizes, calculates totals and discount, and deducts stock atomically. If any item is unavailable, the transaction is rolled back and no sale is saved.

### Bakong KHQR checkout

To enable customer QR checkout, add the merchant's Bakong account ID and API token to `backend\.env` as `BAKONG_ACCOUNT_ID` and `BAKONG_API_TOKEN`. Set `BAKONG_MERCHANT_NAME` and `BAKONG_MERCHANT_CITY` to the registered merchant details. Obtain the API token through the National Bank of Cambodia's Bakong Open API onboarding process; do not put it in frontend code or commit it. The example uses USD and a five-minute dynamic QR (`BAKONG_QR_EXPIRES_MINUTES` can be 1–10).

Checkout reserves stock while the dynamic QR is active and briefly afterward while the backend checks for a payment made near expiry. Unpaid reservations are then released. An order appears in sales and customer order history only after the backend verifies the Bakong transaction's receiver, amount, and currency. This requires MongoDB transactions (Atlas or a local replica set).

## Test Phase 1 and Phase 2

With the backend running, use another PowerShell window:

```powershell
Invoke-RestMethod http://localhost:5000/api/health
```

Sign in using the admin values from `backend\.env`, then use the returned token to access protected endpoints:

```powershell
$login = Invoke-RestMethod -Method Post `
  -Uri http://localhost:5000/api/auth/login `
  -ContentType 'application/json' `
  -Body '{"email":"admin@example.com","password":"your-admin-password"}'

$headers = @{ Authorization = "Bearer $($login.data.token)" }
Invoke-RestMethod -Uri http://localhost:5000/api/dashboard/stats -Headers $headers
Invoke-RestMethod -Uri http://localhost:5000/api/products -Headers $headers
```

Replace the example login details with the values you configured. If no MongoDB URI or JWT secret is set, the API deliberately exits with a configuration error rather than starting in a disconnected state.

## Phase 3: Frontend

The admin and seller interface uses plain HTML, CSS, and JavaScript with Bootstrap 5, Font Awesome, and Chart.js from CDNs. Express serves the frontend and API from the same server. After configuring MongoDB and starting the backend, open **http://localhost:5000** and sign in using an admin or staff account.

Customers can open **http://localhost:5000/customer.html** to sign up or sign in. The customer portal supports product browsing, a database-backed wishlist, placing orders, order history, and profile edits. Seller accounts use the `staff` role, see a seller-focused dashboard, and use the store-management tools.

Admins can create seller accounts from **Settings → Create seller login**. Customer sign-up creates a new customer profile; existing customer contact records are not automatically linked to login accounts.

All dashboards and business records load from the API. Only the login token is kept in the current browser tab session; customer profiles, wishlist items, products, sales, and inventory stay in MongoDB.

### Test the frontend

1. Start the backend with `npm run dev` from the `backend` folder.
2. Visit **http://localhost:5000**, sign in, and confirm the dashboard and seeded records load.
3. Add a product or customer, then refresh to confirm it remains in the database.
4. Create a test sale with an in-stock product. Confirm it appears in Sales and the available stock decreases in Inventory.
5. Try a sale quantity greater than the available stock; the API should reject it and leave inventory unchanged.

## Project folders

- `frontend/` — responsive admin, seller, and customer interfaces, styles, scripts, and images.
- `backend/config/` — MongoDB connection setup.
- `backend/models/` — Mongoose models and database validation.
- `backend/controllers/` and `backend/routes/` — API logic and routes.
- `backend/middleware/` — JWT authentication and JSON error handling.
- `backend/utils/` — shared API helpers.

## Development phases

1. Project and backend setup.
2. Database models, API endpoints, validation, and authentication.
3. Admin, seller, and customer interfaces based on the provided dashboard reference.
4. Frontend/API integration.
5. End-to-end testing of CRUD, sales, customer accounts, and inventory behavior.
6. Final documentation.
