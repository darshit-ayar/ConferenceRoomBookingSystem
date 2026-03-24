## Context

The user wants to extend an existing conference room booking system.
The system currently exists and runs on a Django REST Framework (backend) and React/Vite (frontend) stack.

### Business Value
Provide fine-grained access control, vendor/subscription management, enhanced user profiles, and API accessibility.

## Requirements

### Validated (Existing Features)
- ✓ View and book conference rooms
- ✓ Check-in / check-out of rooms
- ✓ Admin dashboard with analytics 
- ✓ Basic user profiles with roles (employee, admin)
- ✓ Email login + JWT authentication

### Active (New Features)
- [ ] 1. Approval workflow hierarchy for bookings (Manager -> Admin)
- [ ] 2. Company creation page with server connection ID
- [ ] 3. Subscription system with expiry and per-user pricing (e.g., rate * users + tax)
- [ ] 4. Vendor subscription control (activate/deactivate with dates)
- [ ] 5. Employee profile with custom fields
- [ ] 6. Conference room registration with location
- [ ] 7. Email settings (Gmail, Outlook) + SSO (Active Directory)
- [ ] 8. API documentation for third-party integrations
- [ ] 9. Payment integration (Razorpay) for subscription auto-renewal (INR for India, USD otherwise)
- [ ] 10. FAQ page for troubleshooting

### Out of Scope
None specified yet.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Implement multitenancy via 'Company' model | Required for server connection ID and subscription isolation | Pending |
| Add 'Manager' and 'Superadmin' roles | Explicit requirement for hierarchical approvals | Pending |

---
*Last updated: 2026-03-24 after initialization*
