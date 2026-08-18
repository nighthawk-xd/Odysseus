# Cruise Booking & Dynamic Pricing System

This is a comprehensive cruise booking backend server featuring an isolated, dynamic pricing engine and promotional code validation framework. Built on Node.js/Express, Sequelize, and SQLite.

## Table of Contents
1. [Directory Structure](#directory-structure)
2. [Setup and Installation](#setup-and-installation)
3. [Running the Application](#running-the-application)
4. [Web Interface](#web-interface)
5. [API Endpoints](#api-endpoints)
6. [Running Tests](#running-tests)
7. [Business Logic Details](#business-logic-details)

---

## Directory Structure

```
cruise-booking-system/
├── README.md
├── BusinessRequirements.md
├── TechnicalApproach.md
├── UnitTestCases.md
├── package.json
├── .env.example
├── .env
├── src/
│   ├── server.js
│   ├── config/
│   │   └── db.js
│   ├── models/
│   │   ├── Cruise.js
│   │   ├── Customer.js
│   │   ├── Order.js
│   │   ├── PromoCode.js
│   │   ├── PromoRedemption.js
│   │   └── index.js
│   ├── services/
│   │   ├── pricingService.js
│   │   └── promoService.js
│   ├── controllers/
│   │   ├── bookingController.js
│   │   ├── cruiseController.js
│   │   ├── customerController.js
│   │   └── uiController.js
│   ├── routes/
│   │   ├── bookingRoutes.js
│   │   ├── cruiseRoutes.js
│   │   ├── customerRoutes.js
│   │   ├── uiRoutes.js
│   │   └── index.js
│   ├── views/
│   │   ├── layout.ejs
│   │   ├── cruises.ejs
│   │   ├── quote.ejs
│   │   ├── quote-display.ejs
│   │   ├── confirmation.ejs
│   │   └── error.ejs
│   └── seed/
│       └── seed.js
├── public/
│   └── styles.css
└── tests/
    ├── pricing.test.js
    └── integration.test.js
```

---

## Setup and Installation

### Prerequisites
- Node.js (version 18 or higher recommended)
- npm (Node Package Manager)

### Install Dependencies
Navigate to the root directory `cruise-booking-system/` and install npm modules:
```bash
npm install
```

---

## Running the Application

### 1. Database Seeding
Initialize the SQLite database schema and load seed tables containing test cruises, customers, and promotional codes:
```bash
npm run seed
```
*(This creates `database.sqlite` in the root folder).*

### 2. Run the Development Server
Start the Express server with nodemon for live reloading:
```bash
npm run dev
```
The server will bind to `http://localhost:3000` (default) or the port configured in `.env`.

---

## Web Interface

The system includes a modern, responsive web interface built with EJS templates and Tailwind CSS for styling. Access the web interface at `http://localhost:3000` after starting the server.

### Features

- **Cruise Listing Page** (`/`): Browse all available cruises with capacity information
- **Booking Form** (`/booking/form`): Select passengers, optional services, and enter promo codes
- **Price Quote Display** (`/booking/quote`): View detailed itemized price breakdown before confirming
- **Confirmation Page** (`/booking/confirm`): Receive booking confirmation with frozen price breakdown
- **Error Handling**: User-friendly error pages for booking failures

### User Flow

1. Browse available cruises on the homepage
2. Click "Book Now" on a desired cruise
3. Specify number of adults and children (with ages)
4. Select optional services (insurance, Wi-Fi, shore excursions)
5. Apply promo codes (optional)
6. Review detailed price breakdown
7. Confirm booking and receive confirmation with booking reference

### Styling

The web interface uses:
- **Tailwind CSS** via CDN for responsive, modern styling
- **Custom CSS** (`/public/styles.css`) as fallback for enhanced styling
- **EJS templates** for server-side rendering with dynamic data

---

## API Endpoints

### 1. Retrieve Available Cruises
Returns all cruises with remaining capacity (satisfies Req 1).

- **Endpoint**: `GET /api/cruises`
- **Response**: Array of cruise objects with details (destination, nights, base price, capacity left)
- **Example**:
  ```json
  [
    {
      "id": 1,
      "cruiseLine": "Royal Caribbean",
      "ship": "Wonder of the Seas",
      "destination": "Caribbean",
      "nights": 7,
      "basePrice": 1200,
      "capacityLeft": 12
    }
  ]
  ```

### 2. Retrieve Registered Customers
Returns list of all customers for reference (for payment history and promotional redemption tracking).

- **Endpoint**: `GET /api/customers`
- **Response**: Array of customer objects with contact details

### 3. Generate Pricing Quote (Dry-Run)
Calculates a detailed price breakdown **without** modifying the database or consuming capacity/promo limits. Returns a `quoteId` that can be used to lock the price for 24 hours (Req 9). Validates passenger counts, age bands, group discounts, optional services, and promo codes (Req 3, Req 4).

- **Endpoint**: `POST /api/bookings/quote`
- **Request Body**:
  ```json
  {
    "customerId": 1,
    "cruiseId": 1,
    "adultsCount": 2,
    "children": [
      { "age": 8 },
      { "age": 4 }
    ],
    "optionalServices": {
      "insurance": true,
      "wifi": false,
      "shoreExcursion": true
    },
    "promoCode": "SUMMER10",
    "bookingDate": "2026-09-01"
  }
  ```
- **Response** (201 Created):
  ```json
  {
    "quoteId": 5,
    "expiresAt": "2026-09-02T14:30:00Z",
    "quote": {
      "inputs": { ... },
      "breakdown": {
        "passengerFares": [ ... ],
        "subtotalFare": 3400,
        "groupDiscountPercentage": 5,
        "groupDiscountAmount": 170,
        "discountedFare": 3230,
        "optionalServices": [
          { "name": "insurance", "price": 50, "billingType": "flat", "totalCost": 200 },
          { "name": "shoreExcursion", "price": 100, "billingType": "flat", "totalCost": 400 }
        ],
        "servicesTotal": 600,
        "preTaxSubtotal": 3830,
        "promoApplied": { "code": "SUMMER10", "discountType": "percentage", "discountValue": 10 },
        "promoDiscount": 383,
        "postPromoAmount": 3447,
        "taxRate": 0.12,
        "taxAmount": 413.64,
        "totalPrice": 3860.64
      }
    },
    "promoApplied": "SUMMER10"
  }
  ```

### 4. Place Booking (Confirm & Lock Order)
Executes the booking **within an atomic database transaction**. Either references an existing quote (via `quoteId`) to lock the price (Req 9), or processes a direct payload for immediate booking. Performs atomic checks for:
- Cruise capacity (Req 5)
- Promo code validity, expiration, global usage, per-customer limits, and minimum spend (Req 4, Req 6)

Stores the frozen price breakdown permanently (Req 8), issues a unique booking reference (Req 7), and logs the promo redemption for audit trails.

- **Endpoint**: `POST /api/bookings`
- **Option A — Via Quote (Recommended)**:
  ```json
  {
    "quoteId": 5
  }
  ```
- **Option B — Direct Payload**:
  ```json
  {
    "customerId": 1,
    "cruiseId": 1,
    "adultsCount": 2,
    "children": [
      { "age": 8 },
      { "age": 4 }
    ],
    "optionalServices": {
      "insurance": true,
      "wifi": false,
      "shoreExcursion": true
    },
    "promoCode": "SUMMER10",
    "bookingDate": "2026-09-01"
  }
  ```
- **Response** (201 Created):
  ```json
  {
    "message": "Booking placed successfully.",
    "order": {
      "id": 3,
      "customerId": 1,
      "cruiseId": 1,
      "adultsCount": 2,
      "childrenCount": 2,
      "totalPrice": 3860.64,
      "status": "confirmed",
      "createdAt": "2026-09-01T14:30:00Z"
    },
    "priceBreakdown": { ... }
  }
  ```

### 5. Retrieve Booking Details (with Frozen Price Breakdown)
Fetches a confirmed booking including its immutable, historical price breakdown (Req 8). This breakdown can be used at any point in the future to reconstruct exactly what was sold, to whom, and for how much—even after fares, discounts, taxes, or promo rules have all changed.

- **Endpoint**: `GET /api/bookings/:id`
- **Response** (200 OK):
  ```json
  {
    "order": {
      "id": 3,
      "customerId": 1,
      "cruiseId": 1,
      "adultsCount": 2,
      "children": [ ... ],
      "totalPrice": 3860.64,
      "status": "confirmed",
      "createdAt": "2026-09-01T14:30:00Z"
    },
    "customer": {
      "id": 1,
      "firstName": "Alice",
      "lastName": "Johnson",
      "email": "alice.johnson@example.com"
    },
    "cruise": {
      "id": 1,
      "cruiseLine": "Royal Caribbean",
      "ship": "Wonder of the Seas",
      "destination": "Caribbean",
      "nights": 7,
      "basePrice": 1200
    },
    "frozenPriceBreakdown": { ... }
  }
  ```

---

## Running Tests

Automated unit tests validate the pricing service logic (cabin surcharges, group discount tiers, early bird / last minute surcharges, tax & port fees calculations) and promo service validators (expiry, global caps, min-spend, and customer history limits).

Run the tests using Jest:
```bash
npm test
```

---

## Business Logic Details

Refer to the following documents for comprehensive explanations of the design, pricing logic, and testing strategy:
- `BusinessRequirements.md`: Detailing the mathematical formulas and customer/promo constraints.
- `TechnicalApproach.md`: Explaining the MVC/Service design, SQLite setup, and database relations.
- `UnitTestCases.md`: Mapping of the automated test coverage.
