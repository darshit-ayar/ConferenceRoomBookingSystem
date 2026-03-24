# Project Roadmap

## Phase 1: Core Multitenancy & Hierarchy
- Define the `Company` model and associations (User, Room).
- Add `Subscription` model to manage company access and limits, incorporating per-user pricing structure (rate * user count + tax).
- Update `UserProfile` with new roles (`Manager`, `Superadmin`, `IT Manager`, `HR/Admin`) and custom fields support.
- Apply middleware/permissions to ensure data isolation per company.
- Implement vendor tools (Superadmin) to create companies, set server connection IDs, and manage subscription expiry/activation.

## Phase 2: Enhanced Booking Workflows
- Revamp the booking process to include a hierarchical approval flow (`Pending Approval` -> `Manager Approved` -> `Admin Approved`).
- Integrate email notifications (via SMTP settings) for each step of the approval flow.
- Add enhanced conference room registration flow (including specific location data). 

## Phase 3: Billing & Integrations
- Integrate payment gateway (Razorpay) for automated subscription renewals.
   - Implement multi-currency logic: Process in INR for India, USD otherwise.
- Implement company-specific or global email settings (Gmail/Outlook SMTP).
- Setup Active Directory SSO (SAML/OAuth).
- Build and expose public API documentation (Swagger/Redoc) for third-party integrations.
- Develop the FAQ / Troubleshooting portal.

---
*Last updated: 2026-03-24 after initialization*
