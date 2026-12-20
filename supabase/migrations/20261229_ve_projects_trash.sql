-- ============================================================================
-- Migration: Value Engineering Project Soft-Delete (Trash) Support
-- Purpose: Add deleted_at / deleted_by columns to public.ve_projects so users
--          can move VE projects to Trash, restore them, or permanently delete.
-- ============================================================================

ALTER TABLE public.ve_projects
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ve_projects_deleted_at
  ON public.ve_projects(org_id, deleted_at);
