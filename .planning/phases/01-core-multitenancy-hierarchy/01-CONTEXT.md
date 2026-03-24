# Phase 01: Core Multitenancy & Hierarchy - Context

**Gathered:** 2026-03-24
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase establishes the foundational multi-tenant architecture and user hierarchy. It delivers the `Company` and `Subscription` models, updates `UserProfile` with extended roles and custom fields, and ensures data isolation across the system.

</domain>

<decisions>
## Implementation Decisions

### Multitenancy Strategy
- **D-01:** Use a shared-database, shared-schema approach (discriminator). A `company` foreign key will be added to all tenant-specific models (`UserProfile`, `Room`, `Booking`).
- **D-02:** Implement a `Company` model to store organizational data and the `server_connection_id` (used as a unique slug/identifier).

### User Hierarchy & Roles
- **D-03:** Extend `UserProfile.ROLE_CHOICES` to include: `employee`, `manager`, `it_manager`, `hr_admin`, and `superadmin`.
- **D-04:** Implement global permissions logic where `superadmin` can access all companies, while other roles are restricted to their own `company`.

### Subscriptions & Pricing
- **D-05:** Implement a `Subscription` model linked to `Company`.
- **D-06:** Store `pricing_rate_per_user` and `tax_percentage` in the `Subscription` or a related `Plan` model.
- **D-07:** Calculate total monthly cost as `(pricing_rate_per_user * company.user_count) * (1 + tax_percentage)`.

### Custom Fields
- **D-08:** Add a `custom_fields` `JSONField` to `UserProfile` to support dynamic employee metadata.

### blocking Logic
- **D-09:** Add a middleware that checks the active `Subscription` status for the user's `Company`. If expired, restrict access to all non-billing/non-support routes.

### the agent's Discretion
- Technical implementation of the multitenancy middleware (e.g., using a thread-local or request-attribute to store current company).
- Specific UI layout for the company registration/edit pages (unless follow-up requested).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Backend
- `backend/api/models.py` — Existing model structures to be updated.
- `backend/api/views.py` — Standard ViewSets to be made tenant-aware.
- `backend/confroom/settings.py` — To register new middleware.

</canonical_refs>

---

*Phase: 01-core-multitenancy-hierarchy*
*Context gathered: 2026-03-24 via autonomous analysis*
