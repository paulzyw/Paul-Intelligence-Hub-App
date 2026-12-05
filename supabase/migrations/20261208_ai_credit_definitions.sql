-- ==============================================================================
-- Migration: 20261208_ai_credit_definitions.sql
-- Module: RevOS Console - Entitlement Management (AI Credit Definition)
-- Purpose:
--   Stores AI model token pricing, token quantities defining One AI Credit,
--   and the calculated One Unit AI Credit Equivalent in Supabase.
-- Standards:
--   - Post-May 2026 Supabase Data API explicit GRANTs
--   - RevOS Strict Per-User Data Isolation Protocol (no anon access)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.ai_credit_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  ai_model TEXT NOT NULL,
  input_price_currency TEXT NOT NULL DEFAULT 'USD',
  input_token_price_per_million NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (input_token_price_per_million >= 0),
  output_price_currency TEXT NOT NULL DEFAULT 'USD',
  output_token_price_per_million NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (output_token_price_per_million >= 0),
  credit_input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (credit_input_tokens >= 0),
  credit_output_tokens BIGINT NOT NULL DEFAULT 0 CHECK (credit_output_tokens >= 0),
  equivalent_currency TEXT NOT NULL DEFAULT 'USD',
  one_unit_credit_equivalent NUMERIC(20, 10) NOT NULL DEFAULT 0 CHECK (one_unit_credit_equivalent >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_credit_definitions_owner_model UNIQUE (created_by, ai_model)
);

CREATE INDEX IF NOT EXISTS idx_ai_credit_definitions_created_by
  ON public.ai_credit_definitions(created_by);

CREATE INDEX IF NOT EXISTS idx_ai_credit_definitions_updated_at
  ON public.ai_credit_definitions(created_by, updated_at DESC);

-- Revoke anonymous access & grant explicit Data API privileges
REVOKE ALL ON TABLE public.ai_credit_definitions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_credit_definitions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_credit_definitions TO service_role;

ALTER TABLE public.ai_credit_definitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Strict owner access on ai_credit_definitions"
  ON public.ai_credit_definitions;
CREATE POLICY "Strict owner access on ai_credit_definitions"
  ON public.ai_credit_definitions
  FOR ALL
  TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Service role full access on ai_credit_definitions"
  ON public.ai_credit_definitions;
CREATE POLICY "Service role full access on ai_credit_definitions"
  ON public.ai_credit_definitions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
