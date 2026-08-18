# Test Suite Specifications

This document lists the test cases verified in both the unit and integration test suites. The system includes comprehensive testing for the pricing engine, promo validation, and API workflows. The web interface leverages the same underlying services and API endpoints, ensuring consistency between programmatic and web-based interactions.

## 1. Dynamic Pricing Engine Unit Tests (`tests/pricing.test.js`)

These tests cover the core arithmetic calculations and passenger validation logic.

### Passenger Fares & Age Bands
* **TC-PR-01**: Adult passengers pay full base fare (100% of adult rate).
* **TC-PR-02**: Child passengers age 0-4 are free (0% of base rate).
* **TC-PR-03**: Child passengers age 5-11 pay 50% of base fare.
* **TC-PR-04**: Child passengers age 12-17 pay 75% of base fare.

### Booking Limit Validations
* **TC-PR-08**: Validation: booking with 0 adults fails.
* **TC-PR-09**: Validation: booking with > 6 passengers fails.

### Group Discounts (Fare-Only)
* **TC-PR-05**: Group discount: 1-2 passengers receives 0% discount.
* **TC-PR-06**: Group discount: 3-4 passengers receives 5% discount.
* **TC-PR-07**: Group discount: 5-6 passengers receives 10% discount.

### Optional Services
* **TC-PR-10**: Optional services: flat price applies correctly to all passengers (e.g. flat Insurance).
* **TC-PR-11**: Optional services: per-night price (Wi-Fi) applies correctly based on cruise duration.

### Calculation Order
* **TC-PR-12**: Calculation sequence is correct: `Cruise Fare Subtotal → Apply Group Discount → Add Optional Services → Apply Promo Code → Apply 12% Tax`.

---

## 2. Promo Code Database Validations (`tests/pricing.test.js`)

These tests verify promo code conditions using the database-driven rules.

* **TC-PM-01**: Active promo code is validated successfully.
* **TC-PM-02**: Expired promo code fails validation.
* **TC-PM-03**: Promo code that has reached its maximum global usage fails validation.
* **TC-PM-04**: Booking total below promo minSpend fails validation.
* **TC-PM-05**: Customer exceeding their individual redemption limit fails validation.

---

## 3. API Integration Tests (`tests/integration.test.js`)

These tests verify Express routes and atomic transactions under concurrent conditions.

### Cruise Catalog API
* **GET `/api/cruises`**: Fetches all cruises in the catalog.

### Quoting API
* **POST `/api/bookings/quote`**:
  - Generates pricing quote and returns a `quoteId`.
  - Rejects quotes exceeding passenger caps.

### Booking API
* **POST `/api/bookings`**:
  - Confirms booking with `quoteId` and freezes the price breakdown snapshot.
  - Rejects bookings if cruise has no capacity (conditional decrement).
  - Rejects bookings if the promo code is expired.
  - Confirms bookings directly using payload inputs.

### Order Retrieve API
* **GET `/api/bookings/:id`**:
  - Fetches the placed order with its immutable `frozenPriceBreakdown`.
