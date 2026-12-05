-- ==============================================================================
-- Migration: 20261207_update_revos_roles.sql
-- Purpose:
--   Adds the new 'super_paid_user' and 'strategic_partner' values to the
--   public.user_role ENUM so profiles.role accepts all roles in the updated
--   RevOS User Role Hierarchy & Authorization list.
--   (Existing legacy enum values remain untouched so historical rows do not break.)
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON e.enumtypid = t.oid
      WHERE t.typname = 'user_role' AND e.enumlabel = 'super_paid_user'
    ) THEN
      ALTER TYPE public.user_role ADD VALUE 'super_paid_user';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON e.enumtypid = t.oid
      WHERE t.typname = 'user_role' AND e.enumlabel = 'strategic_partner'
    ) THEN
      ALTER TYPE public.user_role ADD VALUE 'strategic_partner';
    END IF;
  END IF;
END $$;
