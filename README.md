# SmartBazar Full Marketplace

This is a full-stack starter project in one repository: storefront, customer authentication, seller product publishing, cart, COD checkout, order history, and an admin overview endpoint.

## 1. Supabase setup
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. In Project Settings > API, copy the Project URL, anon/public key, and service_role key.
4. Copy `.env.example` to `.env` and fill in the values. Never commit `.env` or expose the service-role key in browser code.
5. In Authentication settings, configure your site's allowed redirect URLs and email confirmation preferences.

## 2. Run locally
```bash
npm install
cp .env.example .env
# edit .env
npm run dev
```
Open http://localhost:8787

## 3. Deploy to Render
Create a **Web Service** connected to this GitHub repository (not a Static Site).
- Build command: `npm install`
- Start command: `npm start`
- Add environment variables from `.env` in Render.
- Render supplies PORT automatically.

The previous Render service was a Static Site. This full-stack version needs a Render Web Service because it includes an Express API.

## 4. Make your account an admin
1. Register your account on the website.
2. In Supabase > Authentication > Users, copy your user's UUID.
3. Run the final SQL statement in `supabase/schema.sql`, replacing `YOUR_USER_UUID`.
4. Sign out and sign in again, then open Admin Overview.

## Included
- Customer sign up/login with Supabase Auth
- Public product catalogue, search and category filter
- Seller product publishing and own listings
- Browser cart
- Cash-on-delivery order creation and order history
- Admin-only overview API
- Responsive storefront with supplied SmartBazar logo

## Not yet enabled
- Online payments (requires merchant account and verified server-side gateway integration)
- Delivery/courier API, refunds, seller payouts, chat, reviews, image storage, advanced admin order controls
- Production-grade inventory reservation and payment reconciliation

Do not accept real online payments until a supported gateway is integrated and tested. Do not share your Supabase service-role key.
