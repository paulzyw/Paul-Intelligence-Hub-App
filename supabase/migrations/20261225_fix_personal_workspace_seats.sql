-- ==============================================================================
-- Migration: 20261225_fix_personal_workspace_seats.sql
-- Purpose:
--   Repairs any Personal organizations converted from Enterprise that retained
--   stale Enterprise subscription seat counts (e.g., 25 seats) or seat
--   allocations in membership_license_allocations.
-- ==============================================================================

UPDATE public.organization_subscriptions os
SET
  purchased_licenses = 1,
  plan_code = CASE
    WHEN os.plan_code = 'enterprise_standard' THEN 'personal_free'
    ELSE os.plan_code
  END,
  plan_name = CASE
    WHEN os.plan_name = 'Enterprise Standard' THEN 'Personal Workspace'
    ELSE os.plan_name
  END,
  updated_at = NOW()
FROM public.organizations o
WHERE o.id = os.organization_id
  AND o.org_type = 'Personal'
  AND (
    os.purchased_licenses <> 1
    OR os.plan_code = 'enterprise_standard'
    OR os.plan_name = 'Enterprise Standard'
  );

DELETE FROM public.membership_license_allocations mla
USING public.organizations o
WHERE o.id = mla.organization_id
  AND o.org_type = 'Personal';
