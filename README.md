# YelloBox

Three phone apps (Android and iOS) on one Supabase database.

| App | Who signs in | Folder |
| --- | --- | --- |
| YelloBox | Customers, and guests without an account | `apps/customer` |
| YelloBox Partner | Pickup and delivery partners | `apps/partner` |
| YelloBox Station | Station staff: owner, manager, counter | `apps/station` |

Shared code lives in `packages/ui` (colours, type, buttons, cards) and `packages/core`
(sign-in, prices, order stages, data). The database is in `supabase/`.

Everyone signs in with their mobile number and a 6-digit code. Each number has one role, and each
app turns away numbers that belong to another app, so nobody holds more than one kind of access.

## 1. Set up Supabase

1. Create a project at supabase.com (region: Mumbai).
2. Run the files in `supabase/migrations/` in name order, then `supabase/seed.sql`, in the SQL editor,
   or use the Supabase CLI: `supabase link` then `supabase db push`.
3. Authentication → Providers → Phone: switch on and connect an SMS provider (for example MSG91 or Twilio).
   For testing, add test numbers with fixed codes on the same page.
4. Authentication → Providers: switch on **Anonymous sign-ins** (used for guests).
5. Add the first owner. In `supabase/seed.sql`, uncomment the last insert, put in the owner's
   mobile number, and run it. When that number signs in to the Station app it becomes the owner.
   From then on the owner adds managers, counter staff and partners in the Station app under
   More → Staff or More → Partners.

## 2. Connect the apps

Copy `.env.example` to `.env` in each of `apps/customer`, `apps/partner` and `apps/station`, and fill
in the project URL and anon key from Supabase → Project Settings → API. Never commit `.env`.

## 3. Run

```sh
npm install
npm run customer   # or: npm run partner / npm run station
```

Background location needs a development build rather than Expo Go: `npx expo run:android` or
`npx expo run:ios` inside an app folder, or an EAS build.

Installable Android test apps: run the "Android test builds" workflow from the GitHub Actions tab. It
needs two repository variables (Settings → Secrets and variables → Actions → Variables):
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Each run leaves three APKs to download.

## How an order moves

| Step | Who | App | Check |
| --- | --- | --- | --- |
| Book | Customer | YelloBox | Day in the next two weeks, not a closure day |
| Assign pickup | Station | Station | Partner must be active at the station |
| Collect | Partner | Partner | At least one live photo, then a new seal is scanned and fixed |
| Receive | Station | Station | Scanned seal must match the pickup seal, otherwise the order is flagged |
| Wash | Station | Station | Washing, then clean, in that order |
| Pack and send | Station | Station | Delivery partner chosen, new seal scanned |
| Deliver | Partner | Partner | Live photo at the door, seal must match, otherwise flagged |

Each step is a database function in `supabase/migrations/20261128010000_order_flow.sql`, so the
rules hold whichever app or tool calls them. Evidence photos go to the private `evidence` bucket.

## Checks

```sh
npm run typecheck  # all apps and packages
npm run test:db    # applies the database script to an in-memory Postgres and tests who can see what
```
