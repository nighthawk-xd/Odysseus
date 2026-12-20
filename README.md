# Odysseus cruise booking

Odysseus uses Node.js, Express, EJS and MongoDB through Mongoose.

## Run locally

Use Node.js 22. Run `npm ci` and copy `.env.example` to `.env`. Set `MONGODB_URI` to your MongoDB connection string with the application database name in its path. Set `JWT_SECRET` to a random secret. Run `npm start` and open http://localhost:3000.

## Deploy

Configure your Node web service to run `npm ci` for installation and `npm start` for startup. Set `SITE_URL` to the public HTTPS origin and set `NODE_ENV=production`, `MONGODB_URI` and `JWT_SECRET` in its environment settings. Atlas must allow the service's outbound IP and the database user needs read and write access to the application database. The app listens on the host-provided PORT and serves /health.

## Development data

Run `npm run seed` only with an empty development database. It creates demo accounts and sample cruises. Production startup never seeds data.

Production serves the catalog and quote builder. Paid checkout stays closed until a payment provider verifies transactions. Use /robots.txt and /sitemap.xml to check the configured origin. The default social card is public/images/odysseus-share.png (1200 ? 630).

## Launch settings and verification

- Set `SITE_URL` to the final HTTPS origin and enable TLS on the hosting service. If TLS terminates at a reverse proxy, set `TRUST_PROXY` to the hosting service's trusted proxy IP addresses or CIDRs. The proxy must overwrite incoming forwarded headers. Without this configuration, the app can redirect a proxied HTTPS request repeatedly.
- With `NODE_ENV=production`, HTTP requests return a 308 redirect to the configured origin. Verify the deployed certificate, redirect and browser console against the actual domain.
- The server applies field allowlists, a honeypot and per-IP limits on form routes. Counters are per Node process. For multiple instances, configure shared rate limits at the ingress or use a shared store. Introduce CAPTCHA only if abuse persists.
- Set `GA4_MEASUREMENT_ID` to the real web-stream ID. The example ID disables collection. The consent banner applies worldwide. Disable **Enhanced measurement** in the GA4 web stream if you only want the explicit page views described in the privacy template. Review the property's retention and sharing settings.
- In GA4, open **Admin ? Data display ? Events ? Create event**. Create an event named `submission_complete` without code, use `page_view` as the source and match **page_location equals** the exact HTTPS URL ending in `/thank-you`. Turn on **Mark as key event**. Accept analytics and complete a new registration or quote, then open **Reports ? Realtime**. Direct visits without a submission receipt redirect to the homepage. Staff receipts do not load analytics.
- Review the template at `/privacy` and supply the operator and privacy contact details before launch. The homepage FAQ reads reviewed question-and-answer pairs from `src/config/faq.js`. The homepage and voyage detail pages share the clearly labeled placeholder in `src/views/review-placeholder.ejs`. Replace it with permissioned customer material when available.

[Google Analytics key event setup](https://support.google.com/analytics/answer/12966437)
