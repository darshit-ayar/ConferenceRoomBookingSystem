# Phase 01: Core Multitenancy & Hierarchy - Plan

## Objective
Establish multitenancy, hierarchical roles, and subscription models.

## Requirements Addressed
- [x] 1. Company model with server connection ID
- [x] 2. UserProfile role updates (Manager, IT Manager, HR/Admin, Superadmin)
- [x] 3. Custom fields in UserProfile
- [x] 4. Subscription model with per-user pricing logic
- [x] 5. Tenant isolation (middleware + model updates)
- [x] 6. Access blocking for expired subscriptions

## Proposed Changes

### Wave 1: Core Multitenancy Infrastructure
- **Plan 01: Multi-tenant Models**
  - Create `Company` and `Subscription` models in `api/models.py`.
  - Add `company` FK to `UserProfile`, `Room`, and `Booking`.
  - Implement `TenantModelMixin` and `TenantManager` for automatic filtering.
- **Plan 02: tenant Middleware**
  - Implement `TenantMiddleware` in `api/middleware.py`.
  - Register middleware in `confroom/settings.py`.

### Wave 2: User Hierarchy & Roles
- **Plan 03: Profile & Role Updates**
  - Update `UserProfile.ROLE_CHOICES` and add `custom_fields` JSONField.
  - Update `UserCreateSerializer` to handle new roles and company assignment.
- **Plan 04: Permissions & Admin Views**
  - Implement `IsCompanyAdmin`, `IsManager`, `IsITManager`, `IsSuperAdmin` in `api/permissions.py`.
  - Create `CompanyViewSet` and `SubscriptionViewSet` for Superadmins.
  - Update `UserViewSet` and `RoomViewSet` to be tenant-aware.

### Wave 3: Subscription Logic & Access Control
- **Plan 05: Pricing & Blocking Logic**
  - Implement per-user pricing calculation logic in `Subscription` model.
  - Add `SubscriptionBlockingMiddleware` to restrict access for expired tenants.
- **Plan 06: Razorpay Integration (Base)**
  - Add `razorpay` to `requirements.txt`.
  - Setup Razorpay client utility in `api/utils.py`.

## Verification Plan

### Automated Tests
- `python manage.py test api.tests_multitenancy` (New test for data isolation)
- `python manage.py test api.tests_roles` (New test for role-based access)
- `python manage.py test api.tests_subscriptions` (New test for pricing and blocking)

### Manual Verification
- Login as Superadmin: Create Company A and Company B.
- Login as HR Admin of Company A: Create a Room. Verify it's NOT visible to Company B.
- Set Company A subscription to expired. Verify HR Admin is blocked from booking but can see the billing page.
