# Technical Approach & Architecture

This document describes the architectural layout, database models, internal workings, and stretch goal accommodations for the Cruise Booking System.

## 1. Architectural Decisions

We follow a modular MVC/Service pattern to ensure high testability, maintainability, and clean separation of concerns:

* **Database Layer (Sequelize + SQLite)**: An SQLite database is used for fast, local execution. For unit tests, an isolated in-memory database is run to guarantee independent test lifecycles.
* **Dynamic Configuration (Req 10)**: All pricing engine parameters (age bands, group discount percentages, optional service rates, global tax rates) are database-driven to allow changes without code updates.
* **Quote-Locked Booking (Req 9)**: The checkout flow offers a two-stage transaction. First, generating a quote persists the breakdown to a `Quote` model. Second, confirmation locks the booking to this quote ID to guarantee the quoted price equals the charged price.
* **Concurrency Safety (Req 5, Req 6, & Assumption 8)**: Cruise capacity decrements and promo uses increments are handled inside database transactions using atomic conditional updates (conditional `WHERE` check with `sequelize.literal` calculations).
* **Web Interface Layer**: A modern, responsive web UI built with EJS templates and Tailwind CSS provides an intuitive booking flow while leveraging the same underlying API services for consistency.

---

## 2. Database Schema (Sequelize)

```mermaid
erDiagram
    CUSTOMER ||--o{ ORDER : places
    CRUISE ||--o{ ORDER : "selected in"
    CUSTOMER ||--o{ QUOTE : requests
    CRUISE ||--o{ QUOTE : "quoted for"
    PROMO_CODE ||--o{ PROMO_REDEMPTION : "tracks usage"
    CUSTOMER ||--o{ PROMO_REDEMPTION : "uses"
    ORDER ||--o| PROMO_REDEMPTION : "associated with"

    CUSTOMER {
        integer id PK
        string firstName
        string lastName
        string email
    }

    CRUISE {
        integer id PK
        string cruiseLine
        string ship
        string destination
        integer nights
        decimal basePrice
        date departureDate
        integer capacityLeft
    }

    PROMO_CODE {
        integer id PK
        string code UNIQUE
        string discountType
        decimal discountValue
        date expirationDate
        integer maxUses
        integer usesCount
        decimal minSpend
        integer maxUsesPerCustomer
    }

    ORDER {
        integer id PK
        integer customerId FK
        integer cruiseId FK
        integer adultsCount
        text children
        text optionalServices
        string promoCode
        decimal totalPrice
        text frozenPriceBreakdown
        string status
    }

    QUOTE {
        integer id PK
        integer customerId FK
        integer cruiseId FK
        integer adultsCount
        text children
        text optionalServices
        string promoCode
        date bookingDate
        text frozenPriceBreakdown
        date expiresAt
    }

    PROMO_REDEMPTION {
        integer id PK
        integer promoCodeId FK
        integer customerId FK
        integer orderId FK
        date redeemedAt
    }

    AGE_BAND {
        integer id PK
        string name
        integer minAge
        integer maxAge
        decimal discountMultiplier
    }

    GROUP_DISCOUNT_TIER {
        integer id PK
        integer minPassengers
        integer maxPassengers
        decimal discountPercentage
    }

    OPTIONAL_SERVICE_CONFIG {
        integer id PK
        string name UNIQUE
        decimal price
        string billingType
    }

    GLOBAL_SETTING {
        integer id PK
        string key UNIQUE
        string value
    }
```

---

## 3. Web Interface Architecture

### A. View Layer (EJS Templates)
The web interface uses server-side rendering with EJS templates for a seamless user experience:

- **layout.ejs**: Base template with navigation, footer, and common styling
- **cruises.ejs**: Cruise listing page with grid layout and booking buttons
- **quote.ejs**: Booking form with passenger selection, optional services, and promo code input
- **quote-display.ejs**: Detailed price breakdown with itemized costs and promo application
- **confirmation.ejs**: Booking confirmation with frozen price breakdown and reference number
- **error.ejs**: User-friendly error pages for booking failures

### B. UI Controller Layer
The `uiController.js` handles web-specific logic while reusing core services:

- **listCruises()**: Fetches and renders available cruises
- **showBookingForm()**: Displays booking form for selected cruise
- **getQuoteDisplay()**: Calculates and displays price breakdown with promo validation
- **confirmBooking()**: Processes booking confirmation via internal API call

### C. UI Routes
Separate UI routes (`uiRoutes.js`) handle the web booking flow:

- `GET /`: Cruise listing page
- `POST /booking/form`: Display booking form
- `POST /booking/quote`: Calculate and display price quote
- `POST /booking/confirm`: Confirm and process booking

### D. Styling Strategy
- **Tailwind CSS CDN**: Primary styling framework for responsive design
- **Custom CSS fallback**: `/public/styles.css` for enhanced styling and browser compatibility
- **Static file serving**: Express middleware serves CSS and other static assets

---

## 4. Core Logic & Services

### A. Pricing Service (`pricingService.js`)
Calculates the dynamic price breakdown step-by-step:
1. Validates passenger limits (min 1 adult, max 6 total passengers).
2. Categorizes passengers into adults and children.
3. Performs database-driven age-band multiplier lookups to calculate passenger fares.
4. Determines group size discount applying to cruise fare only.
5. Calculates optional services (flat fees vs. per-night fees) based on database rules.
6. Computes pre-tax subtotal.
7. Applies promo code deductions (percentage or flat, capped at subtotal).
8. Applies flat tax rate (12%) from database settings on the post-promo subtotal.

### B. Promo Service (`promoService.js`)
Validates a promotional code:
1. Resolves promo code by name.
2. Checks validity date window (`validFrom` / `validTo` / `expirationDate`).
3. Checks global usage count (`usesCount < maxUses`).
4. Checks minimum spend threshold against pre-tax subtotal.
5. Queries `PromoRedemption` to verify customer does not exceed `maxUsesPerCustomer`.

---

## 5. API Endpoints

* `GET /api/cruises`: Lists all cruises in the catalog.
* `GET /api/customers`: Lists all registered customer profiles.
* `POST /api/bookings/quote`: Generates a dynamic pricing quote and persists it, returning a `quoteId`.
* `POST /api/bookings`: Confirms a booking. Accepts either a `quoteId` (guaranteeing price matching) or direct parameters. Executes capacity/promo checks atomically within a transaction.
* `GET /api/bookings/:id`: Retrieves a completed order and its immutable `frozenPriceBreakdown`.
* `GET /health`: Outputs server status and db connectivity checks.

---

## 5. Stretch Goals Accommodation Strategy (Section 7)

Per Section 7 of the brief, here is how the architecture is designed to accommodate advanced features:

### A. Admin Capability (CRUD Interfaces)
* **Design Integration**: Because all pricing parameters (`AgeBand`, `GroupDiscountTier`, `OptionalServiceConfig`, `GlobalSetting`, `Cruise`, `PromoCode`) live in database models, building an admin capability simply requires exposing CRUD controllers (`/api/admin/cruises`, `/api/admin/promos`, `/api/admin/rules`).
* **Audit Trail**: Any edits to pricing rules immediately affect new quotes, while historical orders remain 100% untouched due to `Order.frozenPriceBreakdown`.

### B. Three-Role System (Admin, Agent, Customer)
* **RBAC Matrix**:
  * **Customer**: Can search cruises, generate quotes, enter promo codes, and confirm their own bookings.
  * **Agent**: Can search cruises, generate quotes, place bookings on behalf of any customer, apply agent-exclusive override codes, and view booking lookup records.
  * **Admin**: Full read/write access to catalog, pricing rules, promo management, capacity adjustments, and system analytics.

### C. System Infrastructure (Auth, Rate Limiting, Logging, Monitoring)
1. **Authentication & Authorization**:
   * Integrate JSON Web Tokens (JWT) using `jsonwebtoken` and `bcryptjs`.
   * Pass bearer tokens in HTTP headers (`Authorization: Bearer <token>`). Attach `req.user` with role claims (`CUSTOMER`, `AGENT`, `ADMIN`) to evaluate middleware access control.
2. **Rate Limiting**:
   * Implement `express-rate-limit` middleware on critical endpoints to mitigate DDoS and brute-force promo redemption attempts (e.g., max 10 quote requests per minute per IP).
3. **Structured Logging**:
   * Integrate `winston` and `morgan` HTTP loggers to write JSON-structured log files (`combined.log`, `error.log`) for all transaction attempts, promo code rejections, and capacity failures.
4. **Health & Monitoring**:
   * Expose Prometheus metrics at `/metrics` using `prom-client` to monitor API latency, transaction failure rates, active database connections, and memory usage.
