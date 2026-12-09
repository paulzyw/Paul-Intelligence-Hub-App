import { supabase } from '../../../lib/supabase';
import type { AiCreditDefinitionInput, AiCreditDefinitionRecord } from './aiCreditDefinitionService';

export interface BackendCalculateAiCreditEquivalentParams {
  inputPriceCurrency?: string;
  inputTokenPricePerMillion: number;
  outputPriceCurrency?: string;
  outputTokenPricePerMillion: number;
  creditInputTokens: number;
  creditOutputTokens: number;
  equivalentCurrency?: string;
}

export interface BackendCalculateAiCreditEquivalentResult {
  status: string;
  one_unit_credit_equivalent: number;
  input_price_currency: string;
  input_token_price_per_million: number;
  output_price_currency: string;
  output_token_price_per_million: number;
  credit_input_tokens: number;
  credit_output_tokens: number;
  equivalent_currency: string;
}

export interface OrgAiCreditConsumptionEntry {
  organization_id: string;
  input_token_per_month: number;
  output_token_per_month: number;
  ai_credits_consumed: number;
  ai_credit_reset_month: string;
  is_stale_month: boolean;
}

export interface UserAiCreditConsumptionEntry {
  user_id: string;
  org_id: string | null;
  input_token_per_month: number;
  output_token_per_month: number;
  ai_credits_consumed: number;
  is_stale_month: boolean;
}

export interface BackendAiCreditConsumptionSummary {
  status: string;
  current_pt_month: string;
  active_definition: {
    id: string;
    ai_model: string;
    input_token_price_per_million: number;
    output_token_price_per_million: number;
    one_unit_credit_equivalent: number;
    equivalent_currency: string;
  } | null;
  by_organization_id: Record<string, OrgAiCreditConsumptionEntry>;
  by_user_id: Record<string, UserAiCreditConsumptionEntry>;
}

const mapDbRowToRecord = (row: any): AiCreditDefinitionRecord => ({
  id: String(row.id),
  createdBy: String(row.created_by),
  aiModel: String(row.ai_model || ''),
  inputPriceCurrency: String(row.input_price_currency || 'USD'),
  inputTokenPricePerMillion: Number(row.input_token_price_per_million ?? 0),
  outputPriceCurrency: String(row.output_price_currency || 'USD'),
  outputTokenPricePerMillion: Number(row.output_token_price_per_million ?? 0),
  creditInputTokens: Number(row.credit_input_tokens ?? 0),
  creditOutputTokens: Number(row.credit_output_tokens ?? 0),
  equivalentCurrency: String(row.equivalent_currency || row.input_price_currency || 'USD'),
  oneUnitCreditEquivalent: Number(row.one_unit_credit_equivalent ?? 0),
  createdAt: String(row.created_at || new Date().toISOString()),
  updatedAt: String(row.updated_at || row.created_at || new Date().toISOString())
});

export const invokeEntitlementAdmin = async <T = any>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> => {
  const { data, error } = await supabase.functions.invoke('entitlement-admin', {
    body: { action, ...payload }
  });

  if (error) {
    let detailedMessage = error.message || 'Backend entitlement operation failed.';
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === 'function') {
        const errBody = await ctx.json();
        if (errBody?.error) detailedMessage = String(errBody.error);
      }
    } catch {
      // keep default error message
    }
    throw new Error(detailedMessage);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as any).error));
  }

  return data as T;
};

export const calculateOneUnitAiCreditEquivalentBackend = async (
  params: BackendCalculateAiCreditEquivalentParams
): Promise<BackendCalculateAiCreditEquivalentResult> => {
  return invokeEntitlementAdmin<BackendCalculateAiCreditEquivalentResult>(
    'calculate-ai-credit-equivalent',
    {
      input_price_currency: params.inputPriceCurrency || 'USD',
      input_token_price_per_million: params.inputTokenPricePerMillion,
      output_price_currency: params.outputPriceCurrency || 'USD',
      output_token_price_per_million: params.outputTokenPricePerMillion,
      credit_input_tokens: params.creditInputTokens,
      credit_output_tokens: params.creditOutputTokens,
      equivalent_currency: params.equivalentCurrency || params.inputPriceCurrency || 'USD'
    }
  );
};

export const listAiCreditDefinitionsBackend = async (): Promise<{
  records: AiCreditDefinitionRecord[];
  error: string | null;
}> => {
  try {
    const res = await invokeEntitlementAdmin<{ status: string; definitions: any[] }>(
      'list-ai-credit-definitions'
    );
    return {
      records: Array.isArray(res?.definitions) ? res.definitions.map(mapDbRowToRecord) : [],
      error: null
    };
  } catch (err: any) {
    return {
      records: [],
      error: err?.message || 'Failed to load AI credit definitions from backend.'
    };
  }
};

export const saveAiCreditDefinitionBackend = async (
  input: Omit<AiCreditDefinitionInput, 'oneUnitCreditEquivalent'> & {
    oneUnitCreditEquivalent?: number;
  }
): Promise<{ record: AiCreditDefinitionRecord | null; error: string | null }> => {
  try {
    const res = await invokeEntitlementAdmin<{ status: string; definition: any }>(
      'save-ai-credit-definition',
      {
        ai_model: input.aiModel,
        input_price_currency: input.inputPriceCurrency,
        input_token_price_per_million: input.inputTokenPricePerMillion,
        output_price_currency: input.outputPriceCurrency,
        output_token_price_per_million: input.outputTokenPricePerMillion,
        credit_input_tokens: input.creditInputTokens,
        credit_output_tokens: input.creditOutputTokens,
        equivalent_currency: input.equivalentCurrency,
        one_unit_credit_equivalent: input.oneUnitCreditEquivalent
      }
    );
    return {
      record: res?.definition ? mapDbRowToRecord(res.definition) : null,
      error: null
    };
  } catch (err: any) {
    return {
      record: null,
      error: err?.message || 'Unable to save AI Credit Definition.'
    };
  }
};

export const deleteAiCreditDefinitionBackend = async (
  id: string
): Promise<{ deleted: boolean; error: string | null }> => {
  try {
    await invokeEntitlementAdmin('delete-ai-credit-definition', { id });
    return { deleted: true, error: null };
  } catch (err: any) {
    return {
      deleted: false,
      error: err?.message || 'Unable to delete AI Credit Definition.'
    };
  }
};

export const calculateAiCreditConsumptionBackend = async (params?: {
  organizationIds?: string[];
  syncSubscriptions?: boolean;
}): Promise<BackendAiCreditConsumptionSummary> => {
  return invokeEntitlementAdmin<BackendAiCreditConsumptionSummary>(
    'calculate-ai-credit-consumption',
    {
      ...(params?.organizationIds ? { organization_ids: params.organizationIds } : {}),
      sync_subscriptions: params?.syncSubscriptions ?? true
    }
  );
};
