# Deployment

Run Odysseus on a Node.js web service with HTTPS. Install dependencies with `npm ci --omit=dev` and start the app with `npm start`.

| Variable | Production setting |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Atlas connection string including the application database name |
| `JWT_SECRET` | Random secret shared by all instances; changing it invalidates existing sign-ins |
| `SITE_URL` | Public HTTPS origin, without a path or query |
| `PORT` | Port assigned by the host; defaults to 3000 |
| `TRUST_PROXY` | Trusted proxy IPs or CIDRs if the host terminates TLS before forwarding requests |
| `GA4_MEASUREMENT_ID` | Optional GA4 web-stream ID; leave empty to disable analytics |

Set secrets in the host's environment settings. Grant the app's Atlas user read/write access to its database and allow the host's outbound IP in Atlas. Use real catalog data for production; the development seed creates demonstration accounts.

## Verify a deployment

- Check that HTTP redirects to the HTTPS origin and that `/health` responds. A TLS-terminating proxy must overwrite forwarded headers; trusting the wrong proxy can cause redirect loops or incorrect client IPs.
- Open `/robots.txt` and `/sitemap.xml`. Check that URLs use the deployed domain and that a made-up URL returns 404.
- Sign in, review a quote and select Continue to payment. Choose a simulated method and enter the on-screen OTP. This demo can reserve inventory and must only be used for test sailings. Verify that the ticket appears immediately with a cabin and one seat per traveler. Open the same ticket from My trips. No payment is collected.
- Rate limits run per Node process. If deploying multiple instances, enforce a shared limit at the ingress or use a shared store.

## Privacy, analytics, and content

Review the privacy template at `/privacy` and supply the operator identity, contact details, and retention information before launch. When GA4 is configured, the site asks for consent worldwide. Disable enhanced measurement in the web stream if only the explicit page views described in the template should be collected.

To count completed customer submissions, create a GA4 event named `submission_complete` from `page_view` where `page_location` equals the full HTTPS URL ending in `/thank-you`. Mark it as a key event, accept analytics, submit a new registration or quote, and check Realtime. [Google Analytics setup guide](https://support.google.com/analytics/answer/12966437)

Add reviewed questions and answers in [faq.js](../src/config/faq.js). Replace the [reviews placeholder](../src/views/review-placeholder.ejs) with customer material published with permission. The [default social image](../public/images/odysseus-share.png) is 1200 x 630 pixels.
