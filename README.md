# YelloBox

Three phone apps (Android and iOS) on one Supabase database.

| App | Who signs in | Folder |
| --- | --- | --- |
| YelloBox | Customers, and guests without an account | `apps/customer` |
| YelloBox Partner | Pickup and delivery partners | `apps/partner` |
| YelloBox Station | Station staff: owner, admin (manager), station master (counter) | `apps/station` |

Shared code lives in `packages/ui` (colours, type, drawings, buttons, rows) and `packages/core`
(sign-in, prices, order stages, data). The database is in `supabase/`.

Everyone signs in with their mobile number and a 6-digit code. Each number has one role, and each
app turns away numbers that belong to another app, so nobody holds more than one kind of access.

## The look

A yellow crate, stainless steel and banyan green. All of it lives in `packages/ui`:

- `theme.ts` has the colours for light and dark mode, spacing, corners and text sizes. Yellow is for the
  one main action on a screen.
- The font is Anek Latin (open licence, in `assets/fonts`). Each weight is its own file, so use the
  `Text` variants and never add `fontWeight`.
- `art.tsx` draws the logo, the vessels and the `Crate`, which holds the most important thing on a page.
- `components.tsx` and `controls.tsx` have the page frame, buttons, fields, rows and pickers.

- **Glass menu**: `GlassTabs` floats over each tab's page and blurs it (`expo-blur`). Phones older than Android 12
  get a nearly solid menu, because blur is slow there. `Screen` leaves room for it by itself.
- **Loading**: `<Loading />` where content will appear, and `busy="Saving the photo"` on `Screen` while something is
  being sent. Both show the crate loader, so don't add spinners to pages.
- **Scenes** (`scenes.tsx`): scooter, wash, calendar, map and door, for cards and empty pages.

## 1. Set up Supabase

1. Create a project at supabase.com (region: Mumbai).
2. Run the files in `supabase/migrations/` in name order, then `supabase/seed.sql`, in the SQL editor,
   or use the Supabase CLI: `supabase link` then `supabase db push`.
3. Authentication → Providers → Phone: switch on and connect an SMS provider (for example MSG91 or Twilio).
   For testing, add test numbers with fixed codes on the same page.
4. Authentication → Providers: switch on **Anonymous sign-ins** (used for guests).
5. Add the first owner. In `supabase/seed.sql`, uncomment the last insert, put in the owner's
   mobile number, and run it. When that number signs in to the Station app it becomes the owner.
   From then on the owner adds people in the Station app under More → Partners, More → Station masters
   or More → Owners and admins. (In the database the admin level is `manager` and the station master
   level is `counter`.)

## 2. Connect the apps

The apps point at the YelloBox Supabase project by default (`packages/core/src/supabase.ts`). To use
another project, copy `.env.example` to `.env` in each app folder and fill in its URL and publishable
key. Never commit `.env`.

## 3. Run

```sh
npm install
npm run customer   # or: npm run partner / npm run station
```

Background location needs a development build rather than Expo Go: `npx expo run:android` or
`npx expo run:ios` inside an app folder, or an EAS build.

Installable Android test apps: the "Android test builds" workflow runs on every push to main (or run
it by hand from the GitHub Actions tab). Each run leaves three APKs to download.

## How an order moves

| Step | Who | App | Check |
| --- | --- | --- | --- |
| Book | Customer | YelloBox | Day in the next two weeks, not a closure day |
| Assign pickup | Station | Station | Partner must be active at the station |
| Collect | Partner | Partner | At least one live photo and the weight, then a new seal is scanned and fixed |
| Receive | Station | Station | Scanned seal must match the pickup seal, otherwise the order is flagged. The station can weigh again |
| Wash | Station | Station | Washing, then clean, in that order |
| Pack and send | Station | Station | Delivery partner chosen, new seal scanned |
| Deliver | Partner | Partner | Live photo at the door, seal must match, otherwise flagged |

Each step is a database function in `supabase/migrations/20261128010000_order_flow.sql`, so the
rules hold whichever app or tool calls them. Evidence photos go to the private `evidence` bucket.

## Bills

The database makes the bill when the crate is weighed (`make_bill` in
`supabase/migrations/20261224000000_bills_alerts_weight.sql`). It uses the same rules as `priceOrder` in
`packages/core/src/domain.ts`, which shows the estimate while booking: change both together. A bill follows
the weight until it is paid, then it never changes. Station staff record cash, UPI and card payments on the
order; More → Unpaid bills lists what is still owed.

Online payment is off until Razorpay is ready. To switch it on:

1. Deploy `plan-checkout` and `razorpay-webhook` (the webhook without JWT checks), and set the secrets
   `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`.
2. In Razorpay, add a webhook for `payment_link.paid` that points at `razorpay-webhook`.
3. Run `update station_settings set online_payments = true;` in the SQL editor.

## Phone alerts

Every row added to `notifications` also goes to that person's phones, through `send-push` and Firebase
Cloud Messaging on Android and Apple's own service on iPhone. Without the steps below the apps work as usual, with alerts off.

1. Create a Firebase project and add three Android apps: `app.yellobox.customer`, `app.yellobox.partner`
   and `app.yellobox.station`. Download `google-services.json` after adding the third, so it covers all three.
2. Save its contents as the GitHub Actions secret `GOOGLE_SERVICES_JSON`, or put the file in the main folder
   for builds on your own computer. Git ignores it.
3. In Firebase, Project settings → Service accounts, generate a private key. Save its contents as the
   Supabase Edge Function secret `FIREBASE_SERVICE_ACCOUNT`. Never put this key in the repository.
4. Deploy `send-push` without JWT checks. It checks the secret in `push_config` instead. If the project is
   not the one in `push_config.url`, change that row.
5. For iPhones, make a key with Apple Push Notifications on Apple's developer site, under Keys. Save the whole `.p8`
   file as the Supabase secret `APPLE_PUSH_KEY`, with `APPLE_KEY_ID` and `APPLE_TEAM_ID`.

## iPhone

The "iPhone simulator tests" workflow builds the three apps for Apple's simulator and runs the full day on them.
Those builds don't open on a real iPhone. That needs a paid Apple developer account, with the ids
`app.yellobox.customer`, `app.yellobox.partner` and `app.yellobox.station`, each with Push Notifications and Sign in
with Apple switched on.

Sign in with Apple shows only on iPhones. To switch it on, enable the Apple provider in Supabase, under
Authentication, with those three ids as its client ids. An invited partner or staff member must share the same email
address the station registered, not Apple's hidden one.

## Checks

```sh
npm run typecheck  # all apps and packages
npm run test:db    # applies the database script to an in-memory Postgres and tests who can see what
```
