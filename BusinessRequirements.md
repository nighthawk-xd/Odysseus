# Business Requirements — Cruise Booking System

This document outlines the core business logic, rules, and mathematical formulas implemented for the Cruise Booking System's pricing engine, promo validation workflows, and transaction-safe checkout. The system includes both a REST API and a modern web interface for end-to-end booking functionality.

## 1. What This System Must Do

The system focuses on a robust **pricing and audit-trail solution** designed to handle complex dynamic price calculations and enforce strict concurrency checks:
* **Charged amount reconstructable forever (Req 8)**: The amount charged for any booking must be fully reconstructable from stored data, even after fares, discounts, taxes, or promotional code rules change in the database.
* **Business rules changeable without redeploy (Req 10)**: Fares, age bands, group discount tiers, optional service pricing, tax rates, and promo codes are stored in database models rather than application code.

---

## 2. Functional Rules & Interpretations

| # | Requirement | Implementation Detail |
|---|---|---|
| **1** | **Find bookable cruises** | Catalog queries return cruises where `capacityLeft > 0`. |
| **2** | **Specify travellers** | Requires specifying the number of adults plus a list of children with individual ages to determine age-band fare reductions. |
| **3** | **Pricing breakdown** | Response itemizes: per-passenger age-adjusted fares, group discount, selected optional services, promo code discount, 12% tax, and final grand total. |
| **4** | **Promo rejections** | Invalid, expired, or exhausted codes return specific validation error reasons (e.g., "Promo code has expired.", "Promo code usage limit reached.", etc.). |
| **5** | **Never oversell a cruise** | Cruise capacity checks and decrements are handled via atomic database transactions using conditional SQL updates. |
| **6** | **Never over-redeem promo** | Global uses count and per-customer usage checks are executed inside db transactions to prevent concurrent over-redemption. |
| **7** | **Quotable reference** | Booking confirmation generates an immutable order record with a unique auto-incremented order ID. |
| **8** | **Reconstructable history** | Order record contains a **frozen JSON snapshot** of the pricing breakdown generated at booking time. |
| **9** | **Quoted price = charged price** | Quoting generates a persisted `Quote` record in the database. Confirming via `quoteId` copies the identical frozen breakdown into the final order. |
| **10**| **No hardcoded rules** | All pricing parameters (AgeBand, GroupDiscountTier, OptionalServiceConfig, GlobalSetting) live in database tables. |

---

## 3. Dynamic Pricing Rules

### A. Cruise Fare & Passenger Age Bands
* **Adults (Age 18+)**: Pay full cruise `basePrice`.
* **Children (Age 0-17)**: Pay a percentage of the adult base price based on age-band parameters:
  - **Infants (0-4)**: 0% of base fare (free).
  - **Kids (5-11)**: 50% of base fare.
  - **Teens (12-17)**: 75% of base fare.

### B. Booking Headcount Limits
* A minimum of **1 adult** is required per booking.
* A maximum of **6 total passengers** (adults + children combined) is allowed per booking. Infants (0-4) count towards this cap.

### C. Group Discounts
Applies to the cumulative cruise-fare total only (undiscounted optional services are excluded). Tiered by total passenger headcount (adults + children):
* **1–2 passengers**: 0% discount
* **3–4 passengers**: 5% discount on fares
* **5–6 passengers**: 10% discount on fares

### D. Optional Services
Charged at full rate for every passenger regardless of age:
* **Insurance**: flat **$50.00** per passenger.
* **Shore Excursion**: flat **$100.00** per passenger.
* **Wi-Fi**: **$15.00** per passenger per night (duration days).

### E. Promo Codes
One code can be applied per booking. Validated against:
* Validity window (active / expired).
* Global maximum uses limit.
* Per-customer utilization cap.
* Minimum order spend (tested against the pre-tax subtotal).

### F. Taxes & Fees
A flat **12% tax** is applied to the post-promo amount.

---

## 4. Calculation Order Formula

The dynamic pricing calculations are sequentially evaluated as follows:

$$\text{Cruise Fare Subtotal} = (\text{Adults Count} \times \text{Base Price}) + \sum (\text{Child Age Band Multiplier} \times \text{Base Price})$$

$$\text{Discounted Fare} = \text{Cruise Fare Subtotal} \times (1 - \text{Group Discount Percentage})$$

$$\text{Services Total} = \sum (\text{Service Price} \times \text{Total Passengers} \times \text{Billing Duration})$$

$$\text{Pre-Tax Subtotal} = \text{Discounted Fare} + \text{Services Total}$$

$$\text{Promo Discount} = \text{Promo Type Factor (Flat or Percentage of Pre-Tax Subtotal)}$$
*(Capped at Pre-Tax Subtotal)*

$$\text{Post-Promo Amount} = \text{Pre-Tax Subtotal} - \text{Promo Discount}$$

$$\text{Tax Amount} = \text{Post-Promo Amount} \times 0.12$$

$$\text{Grand Total} = \text{Post-Promo Amount} + \text{Tax Amount}$$
