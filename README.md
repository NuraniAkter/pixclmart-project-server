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

| App | URL |
| --- | --- |
| Client (Next.js) | https://pixclmart-client.vercel.app |
| Server API | https://pixclmart-server.vercel.app/api/v1 |
| API health check | https://pixclmart-server.vercel.app/api/v1/health |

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
    ├── api/index.ts             # Vercel serverless entry (connects MongoDB, runs Express app)
    ├── vercel.json              # Rewrites every route to the serverless function
    ├── storage/products/        # Private uploaded product files (local)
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

## Deploying to Vercel

The project is deployed as **two separate Vercel projects**, one per GitHub repository:

| Vercel project | GitHub repo | Framework preset | Root Directory |
| --- | --- | --- | --- |
| Client (Next.js) | `NuraniAkter/pixclmart-project-client` | Next.js | `./` |
| Server (Express API) | `NuraniAkter/pixclmart-project-server` | Other | `./` |

The server runs as a Vercel Serverless Function through `server/api/index.ts` (rewritten from every path by `server/vercel.json`), so the Express routes stay under `/api/v1/...`.

### Deployment order

1. Deploy the **server** project first and copy its URL (e.g. `https://pixclmart-server.vercel.app`).
2. Deploy the **client** project with `NEXT_PUBLIC_API_URL=https://pixclmart-server.vercel.app/api/v1`.
3. Update the server project's `BETTER_AUTH_URL` and `CLIENT_URL` to the client URL (e.g. `https://pixclmart-client.vercel.app`) and redeploy the server.

### Server project — Environment Variables

| Variable | Value |
| --- | --- |
| `MONGO_URI` | MongoDB Atlas URI including `/pixelmart` |
| `BETTER_AUTH_URL` | `https://<client-domain>` |
| `CLIENT_URL` | `https://<client-domain>` (comma-separated allow-list supported) |
| `STRIPE_SECRET_KEY` | `sk_test_...` or `sk_live_...` |
| `AI_API_KEY` | optional (empty = keyword fallback) |
| `AI_BASE_URL` | optional (default `https://api.openai.com/v1`) |
| `AI_MODEL` | optional (default `gpt-4o-mini`) |

Do **not** set `UPLOAD_DIR` on Vercel — the server automatically switches to `os.tmpdir()/pixelmart-uploads` because the deployment filesystem is read-only.

Do **not** set `NODE_ENV` in the Vercel project either — Vercel sets it to `production` automatically, and setting it manually can make `npm install` skip devDependencies.

The server is bundled by Vercel from `api/index.ts` through `@vercel/node` (`vercel.json` sets `"framework": null` and a `public/` folder exists so Vercel does not treat the repo as a static site). Keep `"types"` out of `server/tsconfig.json`: Vercel transpiles entry files with a temp tsconfig that extends it, and an explicit `"types": ["node"]` fails there with `TS2688`. Run `npm run type-check` / `npm run build` locally or in CI instead.

Client functions are pinned to Node.js 24.x via `"engines": { "node": "24.x" }` in `client/package.json` — Node 26.x on Vercel failed to reach MongoDB Atlas (`MongoServerSelectionError` / `ReplicaSetNoPrimary`) from Better Auth routes.

### Client project — Environment Variables

| Variable | Value |
| --- | --- |
| `MONGO_URI` | MongoDB Atlas URI including `/pixelmart` (same as server) |
| `BETTER_AUTH_SECRET` | long random secret |
| `BETTER_AUTH_URL` | `https://<client-domain>` |
| `NEXT_PUBLIC_APP_URL` | `https://<client-domain>` |
| `NEXT_PUBLIC_API_URL` | `https://<server-domain>/api/v1` |
| `GOOGLE_CLIENT_ID` | Google OAuth client id |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |

`NEXT_PUBLIC_*` values are embedded at build time — set them before the first deploy; changing them later requires a redeploy.

### External setup checklist

- **MongoDB Atlas → Network Access:** allow `0.0.0.0/0` (Vercel functions have no fixed IP).
- **Google Cloud Console → OAuth redirect URI:** add `https://pixclmart-client.vercel.app/api/auth/callback/google` (and `http://localhost:3000/api/auth/callback/google` for local dev).
- **Stripe:** the checkout success/cancel URLs come from `CLIENT_URL` on the server, so the server must know the final client URL.
- **Serverless limits:** Vercel Functions accept request bodies up to **4.5 MB** and only `/tmp` is writable (ephemeral). Product uploads larger than 4.5 MB will fail and uploaded files do not persist across cold starts. For persistent large file storage, connect external storage (Vercel Blob / S3 / GridFS) or host the server on a platform with a persistent disk.

## Notes

- Server enforces every role/ownership rule; no client-supplied `role` or `userId` is trusted.
- Product moderation: seller-created or seller-edited products always reset to `Pending` until an admin approves them.
- Reviews: only verified purchasers who are `Buyer` can review a product (one review per product).
- Public product APIs never expose `fileKey` or non-approved products.
- CORS on the server is restricted to the `CLIENT_URL` allow-list (comma-separated origins supported) plus localhost for development.
