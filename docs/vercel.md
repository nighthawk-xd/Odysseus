# Run Odysseus on Vercel

The public app simulates card, UPI and wallet payments. OTPs are shown in the browser. Checkout creates a booking and consumes inventory. Use a dedicated database with test sailings. Do not offer real cabins or accept money through this build.

## Project

1. Use the directory containing package.json and vercel.json as the project root. For the Odysseus repository this is the repository root. Include all new application files when publishing from Git. Leave .env, local data and .vercel out of Git.
2. Select Express and Node.js 24.x. Leave Build Command and Output Directory at their defaults. Keep Vercel system environment variables enabled. The Express entry point is src/server.js. Static assets come from public and the deployment explicitly bundles the EJS views.
3. In Project Settings, add the following environment variables before the first deployment. Use different databases and signing secrets for Production and Preview. Do not send credentials in chat, store them in vercel.json or use browser-exposed variables.

| Setting | Value |
| --- | --- |
| MONGODB_URI | Authenticated Atlas connection string with a named database, such as mongodb+srv://USER:PASSWORD@CLUSTER/odysseus_demo. URL-encode credentials. |
| JWT_SECRET | A new random 32-byte secret encoded as hex, shared across instances of this environment. |
| SITE_URL | Optional production override, for example https://cruises.example.com. Use only a live domain assigned to this project. |
| SHOW_FICTIONAL_REVIEWS | Set to true only for a simulated catalog to display disclosed examples on sailings with no customer feedback. Defaults to off in production. |
| GA4_MEASUREMENT_ID | Optional real GA4 ID for Production. Leave blank otherwise. |

Generate a fresh JWT_SECRET locally for each environment and save it directly in Vercel.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Leave PORT, TRUST_PROXY, DEMO_SEED_PASSWORD and all VERCEL_* variables unset in the project configuration. The hosted runtime uses production protections and trusts the direct Vercel proxy. Production prefers the project domain. Preview uses its individual deployment URL and returns noindex. Use the canonical URL for sign-in and form submissions.

## Atlas and data

- Grant one application user read/write access to its named database, including index creation. Permit network access from the deployment using restricted egress or private networking. Confirm connectivity from the selected function region. Do not disable TLS validation.
- Deployment does not copy local data, create users, run the seed command or reset bookings. An empty database will have an empty catalog. Back up existing data and check for duplicate emails, reservations and promo codes before indexing an existing database.
- Register using an account you control. Have the database operator confirm the account identity before provisioning the first admin as described in the README. Use that admin to promote the two verified operator accounts. Legacy seed identities cannot log in to production.
- Review the privacy template with the actual operator details, retention periods and contact information before opening the app to visitors. Use only synthetic passenger details for testing.

## Verification

Run npm ci, npm test and npm run test:mongo with local MongoDB on 127.0.0.1 port 27017. The deployment test starts with a simulated outage, connects to a unique local database, exercises concurrent requests, registration, authorization and shared rate counters, then drops only its test database.

After deployment, check /health for HTTP 200 and status OK. HTTP 503 indicates a connection, index or readiness problem. Inspect the deployment logs without posting credentials. Check /, /cruises, /login, /sitemap.xml, /robots.txt, an image and a missing path. Confirm that HTTPS works and a missing path returns 404. Complete a test booking, view the ticket, cancel it and verify the wallet balance in the dedicated test environment.

Each warm instance reuses a small connection pool. Request counters are stored in MongoDB with a TTL index. Active traffic triggers an inventory sweep at most once per minute across instances. No background timer is required on Vercel. Existing holds stop counting at expiration even while idle. Pending cancellation retries resume with the next request. Promo reconciliation runs during maintenance at most daily.

If a release fails, restore the previous deployment and check database compatibility before reopening traffic. Restoring a deployment does not restore MongoDB. Redeploy after changing environment variables.

See [Express on Vercel](https://vercel.com/docs/frameworks/backend/express) and [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables).
