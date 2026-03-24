# Requirements

## Scope
Extend existing conference room booking system to support multi-tenancy (companies) and hierarchical approval workflows.

## Features

### 1. Hierarchy & Approvals
- [ ] Add `Manager` and `Superadmin` roles to UserProfile.
- [ ] Implement approval workflow for bookings (Employee -> Manager -> Admin).
- [ ] Define what requires approval vs auto-approval.

### 2. Multi-tenancy & Companies
- [ ] `Company` model with server connection ID.
- [ ] Link `UserProfile` and `Room` to a `Company`.
- [ ] Company-specific frontend dashboard and URL routing if needed.

### 3. Subscriptions & Billing
- [ ] Payment gateway integration (Razorpay) for auto-renewal.
- [ ] Multi-currency logic: Process payments in INR if in India, else USD.
- [ ] Dynamic per-user pricing: Calculate total as (rate * users) + taxes (e.g., 100 INR * 5 users = 500 INR + tax).
- [ ] Subscription tracking (status, expiry date, plan type, user limit).
- [ ] Block app access for users if company subscription has expired.
- [ ] Vendor portal / Superadmin tool to activate/deactivate companies with date bounds.

### 4. Profiles
- [ ] Employee profile page improvements.
- [ ] Support for dynamic/custom fields in user profiles.

### 5. Rooms & Locations
- [ ] Conference room registration wizard.
- [ ] Enriched location data (building, floor, map/coordinates if requested).

### 6. Email & SSO
- [ ] Integrate SMTP settings (Gmail, Outlook) per company or global.
- [ ] Implement SAML/OAuth Active Directory SSO.

### 7. Developer & Support
- [ ] Public API documentation (Swagger/Redoc) for third-party integrations.
- [ ] Support / FAQ page for troubleshooting.

## Out of Scope
None.
