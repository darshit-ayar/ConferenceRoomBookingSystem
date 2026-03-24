# Phase 01: Core Multitenancy & Hierarchy - Research

## Objective
Research implementation patterns for multitenancy, hierarchical roles, and Razorpay per-user subscription logic.

## Multitenancy Architecture
- **Pattern:** Shared Database, Shared Schema (Discriminator).
- **Tooling:** We can use `django-multitenant` or implement a custom lightweight middleware + manager. Given the existing project size, a custom middleware and a `TenantModel` mixin are sufficient.
- **Middleware:** A middleware will extract the tenant from the authenticated user (`request.user.profile.company`) and store it in a thread-local or `request` attribute.
- **Isolation:** All models requiring isolation will inherit from a `TenantModel` that includes a `Company` foreign key and a default manager that filters by the current tenant.

## Hierarchical Roles & Permissions
- **Roles:** `employee`, `manager`, `it_manager`, `hr_admin`, `superadmin`.
- **Logic:**
  - `employee`: View/Book for self.
  - `manager`: Approve bookings for their company.
  - `it_manager`: View audit logs for their company.
  - `hr_admin`: Manage users/rooms for their company.
  - `superadmin`: Global access (all companies, billing, system settings).
- **Implementation:** Custom DRF permission classes (e.g., `IsCompanyAdmin`, `IsManager`, `IsSuperAdmin`).

## Razorpay Subscription Implementation
- **Per-User Pricing:** Use the Razorpay Subscriptions API. The `total_count` and `quantity` parameters can represent the number of users.
- **Dynamic Calculation:** Total = `(Base Rate * User Quantity) * (1 + Tax)`.
- **Currency Logic:**
  - Use `INR` for users in India (address/country check).
  - Use `USD` for international users.
  - Note: Razorpay supports international payments but requires specific currency activation.
- **Webhooks:** Need a webhook handler to listen for `subscription.activated`, `subscription.charged`, and `subscription.halted` (to block access).

## Custom Fields in Profile
- **Storage:** `JSONField` in `UserProfile`.
- **Frontend:** Dynamic form rendering based on the `JSONField` schema (defined per company or global).

## Pitfalls & Gotchas
- **Data Leakage:** Forgetting to filter by `company_id` in a view or queryset. (Prevention: Use a base `TenantViewSet` and `TenantModelManager`).
- **SSO Pre-requisites:** Phase 1 must ensure `User` model isn't locked down such that SSO (Phase 3) becomes impossible. (Solution: Keep authentication decoupled).

---

*Phase: 01-core-multitenancy-hierarchy*
*Research date: 2026-03-24*
