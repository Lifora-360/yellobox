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
2. Run `supabase/migrations/20261128000000_init.sql`, then `supabase/seed.sql`, in the SQL editor,
   or use the Supabase CLI: `supabase link` then `supabase db push`.
3. Authentication → Providers → Phone: switch on and connect an SMS provider (for example MSG91 or Twilio).
   For testing, add test numbers with fixed codes on the same page.
4. Authentication → Providers: switch on **Anonymous sign-ins** (used for guests).
5. Add the first owner. In `supabase/seed.sql`, uncomment the last insert, put in the owner's
   mobile number, and run it. When that number signs in to the Station app it becomes the owner.
   From then on the owner adds managers, counter staff and partners from the app.

## 2. Connect the apps

Copy `.env.example` to `.env` in each of `apps/customer`, `apps/partner` and `apps/station`, and fill
in the project URL and anon key from Supabase → Project Settings → API. Never commit `.env`.

## 3. Run

```sh
npm install
npm run customer   # or: npm run partner / npm run station
```

The camera (seal scanning and evidence photos) and background location need a development build
rather than Expo Go: `npx expo run:android` or `npx expo run:ios` inside an app folder, or an EAS build.

## Checks

```sh
npm run typecheck  # all apps and packages
npm run test:db    # applies the database script to an in-memory Postgres and tests who can see what
```
