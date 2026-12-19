# Odysseus cruise booking

Odysseus uses Node.js, Express, EJS and MongoDB through Mongoose.

## Run locally

Use Node.js 22. Run `npm ci` and copy `.env.example` to `.env`. Set `MONGODB_URI` to your MongoDB connection string with the application database name in its path. Set `JWT_SECRET` to a random secret. Run `npm start` and open http://localhost:3000.

## Deploy

Configure your Node web service to run `npm ci` for installation and `npm start` for startup. Set `SITE_URL` to the public HTTPS origin and set `NODE_ENV=production`, `MONGODB_URI` and `JWT_SECRET` in its environment settings. Atlas must allow the service's outbound IP and the database user needs read and write access to the application database. The app listens on the host-provided PORT and serves /health.

## Development data

Run `npm run seed` only with an empty development database. It creates demo accounts and sample cruises. Production startup never seeds data.

Production serves the catalog and quote builder. Paid checkout stays closed until a payment provider verifies transactions. Use /robots.txt and /sitemap.xml to check the configured origin. The default social card is public/images/odysseus-share.png (1200 ? 630).
