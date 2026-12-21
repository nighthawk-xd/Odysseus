# Odysseus

Odysseus is a cruise catalog and fare calculator built with Node.js, Express, EJS, and MongoDB through Mongoose. Travelers can compare itineraries and calculate a quote by cabin, passenger age, optional services, and promo code. Fleet owners manage listings, and administrators manage accounts and promotions.

A quote leaves availability unchanged. Checkout confirms the entire party in one cabin and assigns a seat to each traveler. If the group no longer fits, checkout returns HTTP 409. Submitting the same quote again returns the original booking.

My trips puts current sailings and the nearest upcoming departure first. Search by ship, port, cabin or booking reference, filter by trip status, and open a ticket to print it or save a PDF. All payments are simulated in USD. Operator cancellation releases the cabin and seats and leaves a cancelled ticket in My trips.

Owners can adjust the passenger limit under Manage capacity. The limit must cover confirmed guests and fit the available cabins. MongoDB stores the limit and allocations. The app generates cabin numbers per sailing and category. They are internal identifiers until mapped to an operator's deck plan.

## Journey photos

Each demo listing has six photographs. The catalog, booking form, trip cards and share previews use the first photo. The gallery credits each photographer and links to the original on [Unsplash](https://unsplash.com/license). Regional views may show nearby scenery. Ship photos illustrate the experience and may show other vessels.

To curate a new itinerary, add the exact listing title and six photo keys to `src/config/voyage-routes.json`. The photo descriptions and credits are in `src/config/voyage-photos.json`. Each key has a full-size JPEG and a smaller `-sm.jpg` under `public/images/voyages`. New listings without a match use the operator’s captioned photo and general cruise examples.

## Demo payments

Open Account > Wallet to add demo funds using a fictional card or UPI account. At checkout, choose either method or spend your wallet balance. Enter the six-digit code shown on the page within five minutes. Five incorrect attempts invalidate the code. No SMS, banking service or real payment is involved.

Only a confirmed booking debits the wallet. An operator cancellation reverses the full demo payment to the original method. Travelers can cancel from My trips or their ticket before departure. Their refund goes only to the app wallet, including for card and UPI payments. More than five days earns 90%, over 24 hours through five days earns 50%, and 24 hours or less earns 10%. Demo bookings use inventory, so keep this checkout on test sailings.

## Cancellations

Hold the confirmation button for 1.5 seconds with a mouse or touch, or focus it and hold Space or Enter. A light red fill moves at constant speed across the button and submits the action when it reaches the right edge. Releasing early or moving outside the button resets it. This browser safeguard requires JavaScript.

In My fleet, choose Cancel booking for one party or Cancel sailing for an entire future departure. Enter a reason and confirm. Everyone affected sees the reason on their next signed-in page and can look it up later in My trips or on their ticket. Archiving a listing after departure leaves existing tickets unchanged.

## Sign-in sessions

The browser receives two HttpOnly cookies. Access lasts 15 minutes. The next request after expiry renews access automatically and replaces the refresh token. Sessions end seven days after sign-in, even after rotation. Production cookies require HTTPS.

MongoDB stores the refresh token hash and the session expiry. Each access check verifies the session and reads the current account role. Reusing a rotated token ends that session. Clients that explicitly call `POST /auth/refresh` must serialize renewals. The server returns 204 and sets both cookies on success.

Sign out to end the current session. Under Account, choose Change password to sign out on every device. Existing single-token sign-ins require a fresh login after this upgrade.

## Account settings

Open Account in the navigation bar to edit your name and phone number, change your password, or sign out other sessions. Saved cruises are specific to the current browser.

Deletion requires your password and typed confirmation. Resolve upcoming or ongoing bookings and archive active listings first. The last administrator cannot delete their account. Deletion removes the profile, sessions, quotes and reviews. Historical booking records remain without the account link, contact details or passenger names.

## Quick start

Use Node.js 24, npm, and MongoDB 6.0 or later locally or on Atlas.

1. Clone the repository and install the locked dependencies.

   ```sh
   git clone https://github.com/nighthawk-xd/Odysseus.git
   cd Odysseus
   npm ci
   ```

2. Copy `.env.example` to `.env` in the project root. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS and Linux.
3. Set `MONGODB_URI` to the database you want to use. The example points to a local database named `odysseus`. Generate a signing secret with the following command and put its output in `JWT_SECRET` in your local environment.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

4. Optionally, set `DEMO_SEED_PASSWORD` to a private development-only value (16 characters minimum, 72 bytes maximum), then run `npm run seed` against an **empty development database** before starting the app. It creates 35 fictional sailings across six destinations and demo accounts for two fleet owners, travelers and an administrator. These are sample routes and fares, not published cruise schedules.
5. Run `npm run dev` and open [localhost:3000](http://localhost:3000).

## Deploy on Vercel

See [Vercel setup](docs/vercel.md) for project settings, Atlas access, preview environments and verification. Payments remain simulated. Use a dedicated database for fictional inventory.

## Security and deployment

- Keep `.env` local. Use a separate random `JWT_SECRET` per environment. Changing the secret invalidates existing tokens. Leave `DEMO_SEED_PASSWORD` unset on the server.
- Set `NODE_ENV=production` and `SITE_URL` to the public HTTPS origin. Terminate TLS at a reverse proxy, restrict direct access to Node and set `TRUST_PROXY` to the proxy addresses only. The proxy must overwrite forwarded headers.
- Use a dedicated MongoDB user limited to this application's database. Remote connections require a username, password and verified TLS. Restrict Atlas network access to the application hosts. Development binds to 127.0.0.1.
- Registration creates customers. Provision the first administrator through a trusted database operator using a verified account, increment its authVersion and revoke existing sessions. Later promotions require the administrator's password and invalidate the affected sessions. Never reuse historical demo credentials. The five seed identities cannot sign in to production.
- The public API exposes active cruise listings. Quote calculations and promo validation require a session. Send same-origin browser requests. A non-browser client can use a bearer token without cookies. Vercel instances share MongoDB rate limits. Other hosts use one set of limits per process.
- Run `npm audit`, `npm test` and `node --test tests/*.mongo.js` after updates. The MongoDB tests need a local test server on port 27017. The glob and minimatch overrides patch the Jest dependency tree. Recheck them when updating Jest.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the server and reload it when files change |
| `npm start` | Start the server using the current environment |
| `npm test` | Run the Jest and Supertest suites |
| `npm run test:mongo` | Run all local MongoDB tests, including the Vercel rehearsal |
| `npm run test:deployment` | Check cold starts, shared limits and preview behavior |
| `npm run test:cancellations` | Check reasons, notices and sailing cancellations in an isolated local database |
| `npm run test:account` | Check profiles, sessions and account deletion in an isolated database on local MongoDB |
| `npm run test:security` | Verify role restrictions, password hash upgrades and session invalidation using local MongoDB |
| `npm run test:auth` | Check token expiry, rotation, replay and revocation in an isolated database on local MongoDB |
| `npm run test:payments` | Check OTP expiry, wallet spending and refunds in an isolated local database |
| `npm run test:inventory` | Race six customer checkouts against two seats in an isolated temporary database on local MongoDB |
| `npm run seed` | Populate an empty development database with demo data |

## Project layout

| Location | Contents |
| --- | --- |
| [src/server.js](src/server.js) | Express app, middleware, and startup |
| [src/routes](src/routes) and [src/controllers](src/controllers) | Page requests, JSON endpoints, and dashboard actions |
| [src/models](src/models) and [src/services](src/services) | Mongoose models and fare calculations |
| [src/views](src/views) and [public](public) | EJS pages, styles, browser scripts, and share artwork |
| [tests](tests) | Pricing, validation, form submission, routing, and discovery tests |

## Deployment and site content

See the [deployment guide](docs/deployment.md) for HTTPS, Atlas access, analytics consent, and launch checks. The [page review](docs/page-review.md) lists titles, descriptions, and indexing settings. Use the [environment template](.env.example) when configuring a new installation. Git ignores the real `.env`.
