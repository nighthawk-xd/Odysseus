# Odysseus

Odysseus is a cruise catalog and fare calculator built with Node.js, Express, EJS, and MongoDB through Mongoose. Travelers can compare itineraries and calculate a quote by cabin, passenger age, optional services, and promo code. Fleet owners manage listings, and administrators manage accounts and promotions.

**Reservations:** Sign in, review the fare and submit a request to the cruise operator. Requests appear under My trips. Pending requests leave capacity unchanged. In the Fleet Portal, the sailing owner can approve or reject each request. Approval assigns one cabin to the party and reserves one place per traveler. Customers see the cabin number under My trips. Customers can print their ticket or save it as a PDF. No payment is collected. Deleting a confirmed unpaid booking in My fleet releases its seats and cabin. The cancelled ticket remains in My trips.

Owners can adjust the passenger limit under Manage capacity. The limit must cover confirmed guests and fit the available cabins. MongoDB stores the limit and allocations. The app generates cabin numbers per sailing and category. They are internal identifiers until mapped to an operator's deck plan.

## Quick start

Use Node.js 22 or 24, npm, and a local MongoDB instance or Atlas database.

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

4. Optionally, run `npm run seed` against an **empty development database** before starting the app. It creates sample voyages and demo accounts.
5. Run `npm run dev` and open [localhost:3000](http://localhost:3000).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the server and reload it when files change |
| `npm start` | Start the server using the current environment |
| `npm test` | Run the Jest and Supertest suites |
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
