# PixelMart — Digital Product Marketplace

## Project Name

**PixelMart** (repo: `pixclmart-project-client`)

## Purpose

PixelMart is a full-stack digital product marketplace where creators (sellers) can list and sell downloadable digital assets — website templates, UI kits, source code, graphics & illustrations, e-books, presentation templates, icons & fonts, 3D assets, audio & music, and marketing tools.

Buyers can browse, search, purchase (via Stripe Checkout), download, wishlist, and review products. Sellers manage their own storefront, products, sales, and earnings. Admins moderate products, seller applications, users, orders, payments, and reviews.

The project is split into two independent apps in one workspace:

- **`client/`** — Next.js 16 frontend (App Router, React 19, Tailwind CSS v4, Better Auth, MongoDB)
- **`server/`** — Express 5 + TypeScript REST API (`/api/v1`), MongoDB, Stripe, private file storage

## Live URL

> 🚧 **Not deployed yet** — deployment is pending. The link will be added here once the app is live.

For local development:

| App | URL |
| --- | --- |
| Client (Next.js) | http://localhost:3000 |
| Server API | http://localhost:5000/api/v1 |

## Demo Accounts (`npm run seed`)

Password for every demo account: `Password123`

| Role | Email |
| --- | --- |
| Admin | `admin@pixelmart.dev` |
| Seller | `aria@pixelmart.dev`, `marcus@pixelmart.dev`, `lena@pixelmart.dev` |
| Buyer | `buyer@pixelmart.dev`, `priya@pixelmart.dev`, `daniel@pixelmart.dev`, `sofia@pixelmart.dev`, `ethan@pixelmart.dev`, `mia@pixelmart.dev`, `noah@pixelmart.dev` |

## Key Features

### Public site
- Home page, explore products with category/search/filter/sort, product details with image gallery and reviews
- Seller public profiles, become-seller page, about, contact, privacy, terms
- Shopping cart (localStorage) and Stripe-powered checkout
- Payment success / failed / cancelled pages
- Shared profile page (auth-guarded)
- Dark / light theme toggle (`next-themes`) and responsive pixel-inspired UI
- **AI product recommendations** — natural-language search (`POST /api/v1/ai/recommend`) using an OpenAI-compatible provider when `AI_API_KEY` is set, with a weighted keyword-relevance fallback (`data.source`: `"ai"` or `"fallback"`)

### Authentication & roles
- Email/password + Google OAuth via **Better Auth** with MongoDB adapter
- JWT verification on the API (JWKS / `node:crypto` with session-cookie fallback)
- Three roles — `Admin`, `Seller`, `Buyer` — default `Buyer`; role/status can never be set from the client
- Blocked users are rejected with `403` on every request (role/status re-checked from MongoDB on each request)
- Server-side role and ownership enforcement for every resource (`verifyToken`, `verifyAdmin`, `verifySeller`, `verifyBuyer`)

### Buyer dashboard
- Overview with stats and charts (aggregation pipelines)
- Purchases with secure file downloads (paid-order check + download count tracking)
- Reviews (create/edit/delete, verified purchasers only)
- Wishlist (stored on `user.wishlist`)
- Profile management

### Seller dashboard
- Overview with sales/earnings charts
- Add product form: name, category, file type, short/full description, tags, thumbnail & preview image URLs (with URL auto-extraction and live image-load validation), pricing (regular/discount, 90% seller net), digital product file upload (max 100 MB, extension allow-list)
- My products: status tabs (Pending / Approved / Rejected / Archived), rejection reason, edit, delete; edits reset status to `Pending` for re-approval
- Sales, earnings, reviews, and profile pages
- Seller application flow: Buyer applies once → `Pending` → Admin approves (auto-promotes to `Seller`) or rejects with a required note

### Admin dashboard
- Overview with platform-wide analytics
- Users management (role / status control)
- Seller applications review (approve / reject with reason)
- Products moderation (approve / reject with reason / archive / delete)
- Orders, payments, and review moderation (delete requires a moderation reason)

### Payments & files
- Stripe Checkout session creation (`POST /api/v1/payment/checkout`, `verifyBuyer`)
- Server-side payment verification (`POST /api/v1/payment/verify`) — idempotent paid status, `payments` record, `totalSales` increment
- Platform commission 10% (seller net 90%); no admin endpoint can manually mark an order paid
- Private product files in `server/storage/products/`; downloads only through `GET /api/v1/orders/download/:productId` after a paid order check
- Public product endpoints only expose `Approved` products and never expose `fileKey`

## Tech Stack

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, shadcn (`base-nova` style) + `@base-ui/react`
- **Backend:** Express 5, TypeScript (CommonJS), MongoDB, Better Auth JWT verification (`jose`), Stripe, Multer
- **Database:** MongoDB Atlas (database name: `pixelmart`)
- **Auth:** Better Auth (email/password + Google OAuth + JWT/JWKS)
- **Payments:** Stripe Checkout (test mode)

## npm Packages Used

### `client/` — dependencies

| Package | Used for |
| --- | --- |
| `next` | Next.js App Router framework (SSR, routing, Turbopack) |
| `react`, `react-dom` | UI library |
| `better-auth`, `@better-auth/mongo-adapter` | Authentication (email/password, Google OAuth, JWT, sessions) |
| `mongodb` | MongoDB driver (Better Auth adapter + shared DB access) |
| `stripe`, `@stripe/stripe-js` | Stripe client/publishable integration for checkout |
| `@base-ui/react` | Headless UI primitives behind shadcn components |
| `shadcn` | shadcn CLI/config (`components.json`, `base-nova` style) |
| `class-variance-authority`, `cn` | Conditional class names / component variants |
| `tailwindcss`, `@tailwindcss/postcss`, `tw-animate-css` | Styling (Tailwind v4) and animations |
| `lucide-react` | Icons |
| `recharts` | Dashboard charts and analytics visualizations |
| `framer-motion` | UI animations and transitions |
| `next-themes` | Dark/light/system theme switching |
| `sonner` | Toast notifications |

### `client/` — devDependencies

| Package | Used for |
| --- | --- |
| `typescript`, `@types/node`, `@types/react`, `@types/react-dom` | TypeScript and type definitions |
| `eslint`, `eslint-config-next` | Linting |
| `prettier`, `prettier-plugin-tailwindcss` | Code formatting and Tailwind class sorting |

### `server/` — dependencies

| Package | Used for |
| --- | --- |
| `express` | REST API server and routing |
| `mongodb` | MongoDB driver (collections, aggregation pipelines) |
| `jose` | JWT verification against Better Auth JWKS (EdDSA/ES*/RS*/PS*) |
| `stripe` | Stripe Checkout session creation and payment verification |
| `multer` | Multipart file uploads for product deliverables |
| `cors` | Cross-origin requests from the client |
| `dotenv` | Loading environment variables from `.env` |

### `server/` — devDependencies

| Package | Used for |
| --- | --- |
| `typescript`, `@types/node` | TypeScript compilation and Node types |
| `tsx` | Running TypeScript directly in development |
| `nodemon` | Auto-restarting the dev server on file changes |
| `@types/express`, `@types/cors`, `@types/multer` | Type definitions for Express, CORS, and Multer |

> Note: AI recommendations call an OpenAI-compatible API over native `fetch` — no extra SDK package is required. The seed script (`client/scripts/seed.mjs`) uses `mongodb` and `better-auth/crypto`.

## Project Structure

```
.
├── client/                      # Next.js 16 frontend (own git repo)
│   ├── app/
│   │   ├── (public)/            # Home, explore, product details, seller profile,
│   │   │                        # become-seller, about, contact, legal, login, register,
│   │   │                        # cart, checkout, payment result pages, profile
│   │   ├── dashboard/
│   │   │   ├── buyer/           # Overview, purchases, reviews, wishlist, profile
│   │   │   ├── seller/          # Overview, add product, my products, sales, earnings, reviews, profile
│   │   │   └── admin/           # Overview, users, seller applications, products, orders, payments, reviews
│   │   ├── api/auth/[...all]/   # Better Auth route handler
│   │   └── lib/                 # auth.ts, auth-client.ts
│   ├── components/              # UI, providers, dashboard shell, forms, charts, AI recommender
│   ├── lib/                     # API client (JWT fetch), types, utils
│   ├── scripts/seed.mjs         # Demo data seeder
│   └── public/
└── server/                      # Express 5 + TypeScript API
    ├── src/
    │   ├── app.ts               # CORS + JSON + route mounting under /api/v1
    │   ├── server.ts            # Entry point
    │   ├── config/              # db.ts, env.ts
    │   ├── middlewares/         # auth.ts (verifyToken/verifyAdmin/verifySeller/verifyBuyer), error handlers
    │   ├── modules/             # Feature modules (routes + controllers):
    │   │                        # auth, users, products, orders, payments, reviews,
    │   │                        # seller-applications, uploads, dashboard, ai
    │   ├── constants/           # categories
    │   └── routes/index.ts      # Route registry
    ├── storage/products/        # Private uploaded product files
    └── .env.example
```

## MongoDB Collections

`user`, `products`, `orders`, `reviews`, `payments`, `sellerApplications` + Better Auth collections (`session`, `account`, `jwks`, …) — all inside the **`pixelmart`** database.

## Getting Started (Local)

### 1. Prerequisites
- Node.js 20+
- MongoDB Atlas connection string
- Stripe test keys
- (Optional) Google OAuth credentials, OpenAI-compatible AI key

### 3. Install dependencies

```bash
cd client && npm install
cd ../server && npm install
```

### 4. Seed demo data

```bash
cd client
npm run seed
```

This resets and recreates demo users, products, orders, payments, reviews, and seller applications, and writes placeholder deliverable files to `server/storage/products/`.

### 5. Run the apps

```bash
# Terminal 1 — API
cd server
npm run dev        # http://localhost:5000

# Terminal 2 — Frontend
cd client
npm run dev        # http://localhost:3000
```

## Available Scripts

### `client/`
- `npm run dev` — start Next.js dev server (port 3000)
- `npm run build` / `npm run start` — production build and start
- `npm run seed` — seed MongoDB demo data
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm run format` — Prettier format

### `server/`
- `npm run dev` — nodemon + tsx on `src/server.ts` (port 5000)
- `npm run build` — compile TypeScript to `dist/`
- `npm start` — run compiled `dist/server.js`
- `npm run type-check` — TypeScript check

## Notes

- Server enforces every role/ownership rule; no client-supplied `role` or `userId` is trusted.
- Product moderation: seller-created or seller-edited products always reset to `Pending` until an admin approves them.
- Reviews: only verified purchasers who are `Buyer` can review a product (one review per product).
- Public product APIs never expose `fileKey` or non-approved products.
- Before production deployment, tighten CORS in `server/src/app.ts` to the `allowedOrigins` allow-list and set `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, `BETTER_AUTH_URL`, and `CLIENT_URL` to the deployed URLs.
