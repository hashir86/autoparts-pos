# AutoParts POS & Inventory Management System

A clean, beginner-friendly web-based Point of Sale (POS) and Inventory Management System built for an automotive spare parts company.

## Tech Stack & Architecture

- **Frontend:** Next.js 15 (App Router), React 19, Tailwind CSS v4, Lucide Icons
- **Integrated Backend:** Next.js Route Handlers (`src/app/api/**`) — chosen over a separate Express server so the entire project runs with a single codebase, shared TypeScript types, zero CORS setup, and one `npm run dev` command.
- **Database:** PostgreSQL (`provider = "postgresql"` in `prisma/schema.prisma`)
- **Local PostgreSQL Engine (No Docker / No Manual Install):** Prisma's built-in local PostgreSQL server (`prisma dev`, powered by `@prisma/dev` / PGlite over standard PostgreSQL TCP wire protocol). Data persists across restarts under the named instance `autoparts-pos`.
- **ORM & Migrations:** Prisma 6 (`prisma migrate dev` / `prisma migrate deploy`)
- **Authentication:** Email/password login with `bcryptjs` hashing and HTTP-only signed JWT session cookies (`jose`)

---

## Features Implemented

1. **Role-Based Authentication (`ADMIN` & `RECEPTIONIST`)**
   - Secure session cookies signed with `SESSION_SECRET` from `.env` (no hardcoded secrets or passwords).
   - **Admin:** Full access to products (including `costPrice`), POS checkout, manual stock adjustments/restocks, receipts, and dashboard.
   - **Receptionist:** Access to POS checkout, product search/view, editing non-cost product details, sales history, receipts, and dashboard. Cost prices are hidden from API responses and blocked with `403 Forbidden` on updates.
2. **Product Management (`/products`)**
   - Add, edit, and search automotive spare parts by name, SKU, barcode, manufacturer part number, brand, or category.
   - Tracks cost price, selling price, current stock, and minimum stock level.
3. **Point of Sale & USB Barcode Scanner (`/pos`)**
   - Dedicated keyboard/USB-scanner-compatible barcode input (press `F2` anytime to refocus).
   - Scanning a barcode (or typing a barcode/SKU + `Enter`) immediately adds the matching product to the cart.
   - Supports multi-item carts, quantity adjustments, item removal, discounts, payment methods (`CASH`, `CARD`, `TRANSFER`), and cash change calculation.
4. **Transactional Sales & Inventory Management (`/inventory`)**
   - Every checkout runs inside a **PostgreSQL Prisma `$transaction`**:
     - Recalculates prices, subtotals, discounts, and totals on the backend in integer cents.
     - Generates a unique sequential invoice number (`INV-YYYYMMDD-0001`).
     - Deducts stock atomically with an oversell guard (`stockQuantity >= requestedQty`) so concurrent cashiers can never oversell stock. If any item fails, the entire transaction rolls back and zero stock is deducted.
     - Records a `StockMovement` ledger entry for every sale, opening stock, restock, return, and adjustment.
5. **Thermal Receipt Printing (`/sales/[id]/receipt`)**
   - Dedicated 80mm thermal receipt layout with `@media print` CSS that hides navigation and prints only the receipt strip.
   - Accessible immediately after checkout or anytime from **Sales & Receipts** (`/sales`).
6. **Dashboard (`/dashboard`)**
   - Today's sales total & transaction count, total active products & shelf units, low-stock alerts watchlist, and recent transactions with one-click receipt printing.

---

## Quick Start (Local Development with Built-In PostgreSQL)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Generate a random `SESSION_SECRET` (at least 32 characters):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Edit `.env` and fill in:
- `SESSION_SECRET` (paste the generated value)
- `SEED_ADMIN_PASSWORD` and `SEED_RECEPTIONIST_PASSWORD` (choose your own local passwords)
- Keep the default local `DATABASE_URL`:
  ```env
  DATABASE_URL="postgres://postgres:postgres@localhost:51214/template1?sslmode=disable&pgbouncer=true&connection_limit=1"
  ```
  > **Note on `pgbouncer=true`:** Prisma's local `prisma dev` TCP proxy multiplexes connections over a single session; `pgbouncer=true` prevents prepared-statement name collisions during development. When deploying to a standard PostgreSQL server in production, you can omit `pgbouncer=true`.

### 3. Start the Local PostgreSQL Database
Open Terminal 1 and start the persistent local PostgreSQL engine:
```bash
npm run db:start
```
*(To check status in another terminal, run `npm run db:status`. To stop it cleanly, press `Ctrl+C` or run `npm run db:stop`.)*

### 4. Apply Prisma PostgreSQL Migrations & Seed Sample Auto Parts
Open Terminal 2 and run:
```bash
npm run db:migrate
npm run db:seed
```
This creates all PostgreSQL tables from `prisma/migrations/` and seeds:
- Your Admin and Receptionist users (from `.env`)
- **12 sample automotive spare parts** (Brembo brake pads, Bosch rotors & filters, Denso oil filters & coils, NGK spark plugs, Mobil 1 oil, Varta battery, Gates belt, KYB shocks, Osram LED bulbs), including 3 low-stock items for testing alerts.

### 5. Run the Application
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) and sign in with the Admin or Receptionist credentials you configured in `.env`.

---

## Testing USB Barcode Scanning

USB barcode scanners behave like keyboards: they type the barcode digits and press `Enter`.

To test without a physical scanner, go to **Point of Sale** (`/pos`), type any of these seeded barcodes into the dark **USB Barcode Scanner Input** box, and press `Enter`:

| Spare Part | SKU | Barcode | Price |
| --- | --- | --- | --- |
| Front Ceramic Brake Pads Set | `BRK-PAD-001` | `8901001000011` | $54.99 |
| Spin-On Engine Oil Filter | `FLT-OIL-003` | `8901001000035` | $11.50 |
| Iridium IX Spark Plug (Single) | `IGN-SPK-006` | `8901001000066` | $13.99 |
| Full Synthetic 5W-30 Motor Oil (4L) | `OIL-5W30-008` | `8901001000080` | $39.50 |
| Serpentine Drive Belt (Low Stock) | `ENG-BLT-010` | `8901001000103` | $28.00 |

---

## Thermal Receipt Printer Tips (80mm)

1. Complete a sale in `/pos` and click **Print Receipt** (or open any invoice from `/sales`).
2. In the browser print dialog:
   - Select your 80mm thermal printer.
   - Set **Margins** to `None`.
   - Uncheck **Headers and footers**.
3. The `@media print` rules in `src/app/globals.css` automatically hide the sidebar and buttons and format the receipt for `80mm` paper.

---

## Moving to a Production PostgreSQL Server

Because this project uses `provider = "postgresql"` and real Prisma migrations from day one, moving to a regular PostgreSQL server (self-hosted PostgreSQL, Neon, Supabase, AWS RDS, or Railway) requires **zero schema or code changes**:

1. Provision a PostgreSQL database and obtain its connection string:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public"
   ```
2. Set `DATABASE_URL` and a strong `SESSION_SECRET` in your production environment.
3. Apply migrations and build:
   ```bash
   npm run db:migrate:deploy
   npm run build
   npm run start
   ```

---

## Project Structure

```text
prisma/
  schema.prisma              # PostgreSQL models (User, Product, Sale, SaleItem, StockMovement)
  migrations/                # Versioned PostgreSQL SQL migrations
  seed.ts                    # Seeds Admin/Receptionist users + 12 sample auto parts
src/
  middleware.ts              # Redirects unauthenticated visitors to /login
  lib/
    prisma.ts                # Singleton PrismaClient
    auth.ts                  # Password hashing, JWT session cookies, RBAC guards
    pricing.ts               # Backend integer-cent sale total calculator
    invoice.ts               # Sequential invoice number generator (INV-YYYYMMDD-XXXX)
    product-serializer.ts    # Strips costPrice for Receptionist role
    validation.ts            # Zod input validation schemas
    format.ts                # Currency and date formatters
  components/
    AppShell.tsx             # Sidebar navigation & user role badge
    ProductsManager.tsx      # Product catalog search, add, and edit UI
    PosTerminal.tsx          # POS checkout & USB barcode scanner UI
    InventoryManager.tsx     # Low-stock alerts, adjustments, and movement ledger
    SalesHistory.tsx         # Searchable invoice history
    ThermalReceipt.tsx       # 80mm thermal receipt component
  app/
    login/page.tsx           # Login screen
    dashboard/page.tsx       # KPIs, recent sales, low-stock watchlist
    pos/page.tsx             # Point of Sale screen
    products/page.tsx        # Product management screen
    inventory/page.tsx       # Inventory & stock movement history
    sales/page.tsx           # Sales history screen
    sales/[id]/receipt/      # Printable thermal receipt view
    api/
      auth/{login,logout,me} # Session auth endpoints
      products/              # Product search, barcode lookup, CRUD
      sales/                 # Transactional checkout & invoice retrieval
      inventory/             # Low-stock, movement ledger, and admin adjustments
      dashboard/             # Dashboard summary metrics API
```
