import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Coins,
  Cpu,
  Database,
  Loader2,
  Save,
  Trash2
} from 'lucide-react';
import {
  AI_CREDIT_CURRENCIES,
  AiCreditDefinitionRecord,
  formatCreditEquivalentNumber,
  formatFourDecimalPrice,
  getCurrencySymbol,
  isValidFourDecimalPriceInput,
  parseDecimalInput
} from '../services/aiCreditDefinitionService';
import {
  calculateOneUnitAiCreditEquivalentBackend,
  deleteAiCreditDefinitionBackend,
  listAiCreditDefinitionsBackend,
  saveAiCreditDefinitionBackend
} from '../services/entitlementAdminService';
import { subscribeRevOSUserChange } from '../utils/userIsolation';

interface AiCreditDefinitionSectionProps {
  userId?: string | null;
  onDefinitionsUpdated?: () => void;
}

export function AiCreditDefinitionSection({
  userId,
  onDefinitionsUpdated
}: AiCreditDefinitionSectionProps) {
  const [aiModel, setAiModel] = useState<string>('');
  const [inputPriceCurrency, setInputPriceCurrency] = useState<string>('USD');
  const [inputTokenPriceRaw, setInputTokenPriceRaw] = useState<string>('0.0000');
  const [outputPriceCurrency, setOutputPriceCurrency] = useState<string>('USD');
  const [outputTokenPriceRaw, setOutputTokenPriceRaw] = useState<string>('0.0000');
  const [creditInputTokensRaw, setCreditInputTokensRaw] = useState<string>('0');
  const [creditOutputTokensRaw, setCreditOutputTokensRaw] = useState<string>('0');
  const [equivalentCurrency, setEquivalentCurrency] = useState<string>('USD');

  const [calculatedEquivalent, setCalculatedEquivalent] = useState<number | null>(null);
  const [isCalculationStale, setIsCalculationStale] = useState<boolean>(false);

  const [savedDefinitions, setSavedDefinitions] = useState<AiCreditDefinitionRecord[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState<boolean>(true);
  const [isCalculating, setIsCalculating] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const applyRecordToForm = useCallback((record: AiCreditDefinitionRecord) => {
    setAiModel(record.aiModel);
    setInputPriceCurrency(record.inputPriceCurrency);
    setInputTokenPriceRaw(formatFourDecimalPrice(record.inputTokenPricePerMillion));
    setOutputPriceCurrency(record.outputPriceCurrency);
    setOutputTokenPriceRaw(formatFourDecimalPrice(record.outputTokenPricePerMillion));
    setCreditInputTokensRaw(String(record.creditInputTokens));
    setCreditOutputTokensRaw(String(record.creditOutputTokens));
    setEquivalentCurrency(record.equivalentCurrency);
    setCalculatedEquivalent(record.oneUnitCreditEquivalent);
    setIsCalculationStale(false);
  }, []);

  const loadSavedDefinitions = useCallback(
    async (hydrateFirst = false) => {
      if (!userId) {
        setSavedDefinitions([]);
        setIsLoadingRecords(false);
        return;
      }
      setIsLoadingRecords(true);
      const { records, error } = await listAiCreditDefinitionsBackend();
      if (error) {
        setFeedbackError(error);
        setSavedDefinitions([]);
      } else {
        setSavedDefinitions(records);
        if (hydrateFirst && records.length > 0) {
          applyRecordToForm(records[0]);
        }
      }
      setIsLoadingRecords(false);
    },
    [userId, applyRecordToForm]
  );

  useEffect(() => {
    void loadSavedDefinitions(true);

    const unsubscribe = subscribeRevOSUserChange(() => {
      setAiModel('');
      setInputPriceCurrency('USD');
      setInputTokenPriceRaw('0.0000');
      setOutputPriceCurrency('USD');
      setOutputTokenPriceRaw('0.0000');
      setCreditInputTokensRaw('0');
      setCreditOutputTokensRaw('0');
      setEquivalentCurrency('USD');
      setCalculatedEquivalent(null);
      setIsCalculationStale(false);
      setFeedbackError(null);
      setFeedbackSuccess(null);
      void loadSavedDefinitions(true);
    });

    return () => unsubscribe();
  }, [loadSavedDefinitions]);

  const markNeedsRecalculation = () => {
    if (calculatedEquivalent !== null) {
      setIsCalculationStale(true);
    }
    setFeedbackError(null);
    setFeedbackSuccess(null);
  };

  const handleInputCurrencyChange = (nextCurrency: string) => {
    const prevInputCurrency = inputPriceCurrency;
    setInputPriceCurrency(nextCurrency);
    if (outputPriceCurrency === prevInputCurrency) {
      setOutputPriceCurrency(nextCurrency);
    }
    if (equivalentCurrency === prevInputCurrency) {
      setEquivalentCurrency(nextCurrency);
    }
    markNeedsRecalculation();
  };

  const handleOutputCurrencyChange = (nextCurrency: string) => {
    setOutputPriceCurrency(nextCurrency);
    markNeedsRecalculation();
  };

  const handlePriceChange = (
    raw: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    if (!isValidFourDecimalPriceInput(raw)) return;
    setter(raw);
    markNeedsRecalculation();
  };

  const handlePriceBlur = (
    raw: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    if (!raw.trim()) {
      setter('0.0000');
      return;
    }
    setter(formatFourDecimalPrice(raw));
  };

  const handleCalculate = async () => {
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const parsedInputPrice = parseDecimalInput(inputTokenPriceRaw);
    if (parsedInputPrice === null) {
      setFeedbackError('Please enter a valid Input token price per million (up to 4 decimals).');
      return;
    }

    const parsedOutputPrice = parseDecimalInput(outputTokenPriceRaw);
    if (parsedOutputPrice === null) {
      setFeedbackError('Please enter a valid Output token price per million (up to 4 decimals).');
      return;
    }

    const parsedInputTokens = Number(creditInputTokensRaw);
    if (!Number.isFinite(parsedInputTokens) || parsedInputTokens < 0) {
      setFeedbackError('Please enter a valid non-negative number of Input tokens.');
      return;
    }

    const parsedOutputTokens = Number(creditOutputTokensRaw);
    if (!Number.isFinite(parsedOutputTokens) || parsedOutputTokens < 0) {
      setFeedbackError('Please enter a valid non-negative number of Output tokens.');
      return;
    }

    setIsCalculating(true);
    try {
      const res = await calculateOneUnitAiCreditEquivalentBackend({
        inputPriceCurrency,
        inputTokenPricePerMillion: parsedInputPrice,
        outputPriceCurrency,
        outputTokenPricePerMillion: parsedOutputPrice,
        creditInputTokens: parsedInputTokens,
        creditOutputTokens: parsedOutputTokens,
        equivalentCurrency
      });

      setInputTokenPriceRaw(formatFourDecimalPrice(res.input_token_price_per_million));
      setOutputTokenPriceRaw(formatFourDecimalPrice(res.output_token_price_per_million));
      setCreditInputTokensRaw(String(res.credit_input_tokens));
      setCreditOutputTokensRaw(String(res.credit_output_tokens));
      setCalculatedEquivalent(res.one_unit_credit_equivalent);
      setIsCalculationStale(false);
    } catch (err: any) {
      setFeedbackError(err?.message || 'Unable to calculate One Unit AI Credit Equivalent on backend.');
    } finally {
      setIsCalculating(false);
    }
  };

  const handleSave = async () => {
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const trimmedModel = aiModel.trim();
    if (!trimmedModel) {
      setFeedbackError('Please enter an AI Model before saving.');
      return;
    }

    if (calculatedEquivalent === null || isCalculationStale) {
      setFeedbackError('Please click Calculate first to compute One Unit AI Credit Equivalent.');
      return;
    }

    const parsedInputPrice = parseDecimalInput(inputTokenPriceRaw) ?? 0;
    const parsedOutputPrice = parseDecimalInput(outputTokenPriceRaw) ?? 0;
    const parsedInputTokens = Math.max(0, Math.round(Number(creditInputTokensRaw) || 0));
    const parsedOutputTokens = Math.max(0, Math.round(Number(creditOutputTokensRaw) || 0));

    setIsSaving(true);
    const { record, error } = await saveAiCreditDefinitionBackend({
      aiModel: trimmedModel,
      inputPriceCurrency,
      inputTokenPricePerMillion: parsedInputPrice,
      outputPriceCurrency,
      outputTokenPricePerMillion: parsedOutputPrice,
      creditInputTokens: parsedInputTokens,
      creditOutputTokens: parsedOutputTokens,
      equivalentCurrency,
      oneUnitCreditEquivalent: calculatedEquivalent
    });
    setIsSaving(false);

    if (error || !record) {
      setFeedbackError(error || 'Unable to save AI Credit Definition to Supabase.');
      return;
    }

    setCalculatedEquivalent(record.oneUnitCreditEquivalent);
    setIsCalculationStale(false);
    setFeedbackSuccess(`Saved AI Credit Definition for "${record.aiModel}" to Supabase.`);
    await loadSavedDefinitions(false);
    onDefinitionsUpdated?.();
  };

  const handleDelete = async (record: AiCreditDefinitionRecord) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setDeletingId(record.id);

    const { deleted, error } = await deleteAiCreditDefinitionBackend(record.id);
    setDeletingId(null);

    if (!deleted || error) {
      setFeedbackError(error || 'Unable to delete saved AI Credit Definition.');
      return;
    }

    setFeedbackSuccess(`Removed AI Credit Definition for "${record.aiModel}".`);
    await loadSavedDefinitions(false);
    onDefinitionsUpdated?.();
  };

  const canSave =
    !isSaving &&
    !isCalculating &&
    aiModel.trim().length > 0 &&
    calculatedEquivalent !== null &&
    !isCalculationStale;

  const currenciesDiffer = inputPriceCurrency !== outputPriceCurrency;

  return (
    <section
      aria-labelledby="ai-credit-definition-heading"
      className="p-5 sm:p-7 rounded-2xl border border-border bg-bg-surface shadow-md space-y-6"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 text-accent flex items-center justify-center shrink-0">
            <Coins size={20} />
          </div>
          <div>
            <h2
              id="ai-credit-definition-heading"
              className="text-base sm:text-lg font-black uppercase tracking-wider text-text-primary"
            >
              AI Credit Definition
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Define token pricing, token quantities per AI credit, and compute unit credit cost equivalent.
            </p>
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {feedbackSuccess && (
        <div className="p-3.5 rounded-xl bg-green-500/10 border border-green-500/25 text-green-400 text-xs sm:text-sm flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
          <span className="flex-1 font-medium">{feedbackSuccess}</span>
          <button
            type="button"
            onClick={() => setFeedbackSuccess(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100"
            aria-label="Dismiss success notice"
          >
            ✕
          </button>
        </div>
      )}

      {feedbackError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 text-xs sm:text-sm flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />
          <span className="flex-1 font-medium">{feedbackError}</span>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100"
            aria-label="Dismiss error notice"
          >
            ✕
          </button>
        </div>
      )}

      {/* Primary Form Controls */}
      <div className="space-y-5">
        {/* AI Model */}
        <div>
          <label
            htmlFor="ai-credit-model-input"
            className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1.5"
          >
            AI Model
          </label>
          <div className="relative max-w-md">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-text-secondary">
              <Cpu size={15} />
            </span>
            <input
              id="ai-credit-model-input"
              type="text"
              value={aiModel}
              onChange={(e) => {
                setAiModel(e.target.value);
                setFeedbackError(null);
                setFeedbackSuccess(null);
              }}
              placeholder="e.g. gemini-3.1-flash-lite"
              className="w-full pl-9 pr-3.5 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent transition-colors"
            />
          </div>
        </div>

        {/* Token Prices per Million */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Input Token Price per Million */}
          <div>
            <label
              htmlFor="input-token-price-input"
              className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1.5"
            >
              Input token price per million
            </label>
            <div className="flex items-stretch gap-2">
              <select
                aria-label="Input token price currency"
                value={inputPriceCurrency}
                onChange={(e) => handleInputCurrencyChange(e.target.value)}
                className="px-3 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-bold text-text-primary focus:outline-none focus:border-accent shrink-0"
              >
                {AI_CREDIT_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                id="input-token-price-input"
                type="text"
                inputMode="decimal"
                value={inputTokenPriceRaw}
                onChange={(e) => handlePriceChange(e.target.value, setInputTokenPriceRaw)}
                onBlur={() => handlePriceBlur(inputTokenPriceRaw, setInputTokenPriceRaw)}
                placeholder="0.0000"
                className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono tabular-nums text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent transition-colors"
              />
            </div>
            <span className="text-[10px] text-text-secondary mt-1 block">
              Decimal precision up to 4 digits after dot (e.g. 0.0750)
            </span>
          </div>

          {/* Output Token Price per Million */}
          <div>
            <label
              htmlFor="output-token-price-input"
              className="block text-xs uppercase tracking-wider font-extrabold text-text-secondary mb-1.5"
            >
              Output token price per million
            </label>
            <div className="flex items-stretch gap-2">
              <select
                aria-label="Output token price currency"
                value={outputPriceCurrency}
                onChange={(e) => handleOutputCurrencyChange(e.target.value)}
                className="px-3 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-bold text-text-primary focus:outline-none focus:border-accent shrink-0"
              >
                {AI_CREDIT_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                id="output-token-price-input"
                type="text"
                inputMode="decimal"
                value={outputTokenPriceRaw}
                onChange={(e) => handlePriceChange(e.target.value, setOutputTokenPriceRaw)}
                onBlur={() => handlePriceBlur(outputTokenPriceRaw, setOutputTokenPriceRaw)}
                placeholder="0.0000"
                className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono tabular-nums text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent transition-colors"
              />
            </div>
            <span className="text-[10px] text-text-secondary mt-1 block">
              Decimal precision up to 4 digits after dot (e.g. 0.3000)
            </span>
          </div>
        </div>

        {/* One AI Credit Token Allocation */}
        <div className="p-4 sm:p-5 rounded-xl border border-border bg-bg-primary/40 space-y-3">
          <div className="text-xs uppercase tracking-wider font-extrabold text-text-primary">
            One AI Credit
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="one-credit-input-tokens"
                className="block text-[11px] uppercase tracking-wider font-bold text-text-secondary mb-1.5"
              >
                Input tokens
              </label>
              <input
                id="one-credit-input-tokens"
                type="number"
                min={0}
                step={1}
                value={creditInputTokensRaw}
                onChange={(e) => {
                  setCreditInputTokensRaw(e.target.value);
                  markNeedsRecalculation();
                }}
                placeholder="e.g. 1000"
                className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-accent transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="one-credit-output-tokens"
                className="block text-[11px] uppercase tracking-wider font-bold text-text-secondary mb-1.5"
              >
                Output tokens
              </label>
              <input
                id="one-credit-output-tokens"
                type="number"
                min={0}
                step={1}
                value={creditOutputTokensRaw}
                onChange={(e) => {
                  setCreditOutputTokensRaw(e.target.value);
                  markNeedsRecalculation();
                }}
                placeholder="e.g. 500"
                className="w-full px-3.5 py-2.5 border border-border rounded-xl bg-bg-primary text-xs sm:text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-accent transition-colors"
              />
            </div>
          </div>
        </div>

        {/* One Unit AI Credit Equivalent Result Panel */}
        <div className="p-4 sm:p-5 rounded-xl border border-accent/30 bg-accent/5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase tracking-wider font-extrabold text-text-primary">
                One Unit AI Credit Equivalent
              </span>
              {isCalculationStale && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  Recalculation required
                </span>
              )}
            </div>
            <p className="text-[11px] text-text-secondary font-mono">
              (Input price/1M × Input tokens / 1,000,000) + (Output price/1M × Output tokens / 1,000,000)
            </p>
            {currenciesDiffer && (
              <p className="text-[11px] text-amber-400">
                Note: Input and Output currencies differ ({inputPriceCurrency} vs {outputPriceCurrency}). Select the equivalent display currency on the right.
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              aria-label="Equivalent currency"
              value={equivalentCurrency}
              onChange={(e) => {
                setEquivalentCurrency(e.target.value);
                setFeedbackError(null);
                setFeedbackSuccess(null);
              }}
              className="px-3 py-2 border border-border rounded-xl bg-bg-primary text-xs font-bold text-text-primary focus:outline-none focus:border-accent"
            >
              {AI_CREDIT_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>

            <div className="px-4 py-2 rounded-xl border border-border bg-bg-primary min-w-[160px] text-right">
              <span className="text-xs font-bold text-text-secondary mr-1.5">
                {getCurrencySymbol(equivalentCurrency)}
              </span>
              <span
                data-testid="one-unit-credit-equivalent-value"
                className={`text-base sm:text-lg font-black font-mono tabular-nums ${
                  calculatedEquivalent !== null && !isCalculationStale
                    ? 'text-accent'
                    : 'text-text-secondary/60'
                }`}
              >
                {calculatedEquivalent !== null
                  ? formatCreditEquivalentNumber(calculatedEquivalent)
                  : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => void handleCalculate()}
            disabled={isCalculating || isSaving}
            className="px-5 py-2.5 rounded-xl border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 font-extrabold text-xs sm:text-sm transition-all flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {isCalculating ? <Loader2 size={16} className="animate-spin" /> : <Calculator size={16} />}
            <span>{isCalculating ? 'Calculating...' : 'Calculate'}</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            title={
              !aiModel.trim()
                ? 'Enter an AI Model first'
                : calculatedEquivalent === null || isCalculationStale
                  ? 'Click Calculate before saving'
                  : 'Save AI Credit Definition to Supabase'
            }
            className="px-5 py-2.5 rounded-xl bg-accent text-black font-extrabold text-xs sm:text-sm hover:bg-accent/90 transition-all flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed shadow-md shadow-accent/15 cursor-pointer"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            <span>Save</span>
          </button>
        </div>
      </div>

      {/* Saved Supabase Records Table */}
      <div className="pt-4 border-t border-border/70 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-text-secondary">
            <Database size={14} className="text-accent" />
            <span>Saved AI Credit Definitions</span>
          </div>
          <span className="text-[11px] font-mono text-text-secondary">
            {savedDefinitions.length} {savedDefinitions.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {isLoadingRecords ? (
          <div className="p-6 rounded-xl border border-border bg-bg-primary/30 flex items-center justify-center gap-2 text-xs text-text-secondary">
            <Loader2 size={15} className="animate-spin text-accent" />
            <span>Loading saved definitions...</span>
          </div>
        ) : savedDefinitions.length === 0 ? (
          <div className="p-5 rounded-xl border border-dashed border-border bg-bg-primary/20 text-center text-xs text-text-secondary">
            No AI Credit Definitions saved in Supabase yet. Enter model rates above, click Calculate, then click Save.
          </div>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden bg-bg-primary/20">
            <div className="overflow-x-auto custom-scrollbar-horizontal">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-bg-primary/60 border-b border-border text-[10px] uppercase font-black text-text-secondary tracking-wider">
                    <th className="p-3 pl-4 whitespace-nowrap">AI Model</th>
                    <th className="p-3 whitespace-nowrap">Input Price / 1M</th>
                    <th className="p-3 whitespace-nowrap">Output Price / 1M</th>
                    <th className="p-3 whitespace-nowrap">One AI Credit (In / Out)</th>
                    <th className="p-3 whitespace-nowrap">1 Unit Equivalent</th>
                    <th className="p-3 whitespace-nowrap">Updated</th>
                    <th className="p-3 pr-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 text-xs">
                  {savedDefinitions.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-bg-primary/40 transition-colors"
                    >
                      <td className="p-3 pl-4 font-bold text-text-primary whitespace-nowrap">
                        {item.aiModel}
                      </td>
                      <td className="p-3 font-mono tabular-nums text-text-primary whitespace-nowrap">
                        {item.inputPriceCurrency} {getCurrencySymbol(item.inputPriceCurrency)}
                        {formatFourDecimalPrice(item.inputTokenPricePerMillion)}
                      </td>
                      <td className="p-3 font-mono tabular-nums text-text-primary whitespace-nowrap">
                        {item.outputPriceCurrency} {getCurrencySymbol(item.outputPriceCurrency)}
                        {formatFourDecimalPrice(item.outputTokenPricePerMillion)}
                      </td>
                      <td className="p-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                        {item.creditInputTokens.toLocaleString()} / {item.creditOutputTokens.toLocaleString()} tokens
                      </td>
                      <td className="p-3 font-mono tabular-nums font-bold text-accent whitespace-nowrap">
                        {item.equivalentCurrency} {getCurrencySymbol(item.equivalentCurrency)}
                        {formatCreditEquivalentNumber(item.oneUnitCreditEquivalent)}
                      </td>
                      <td className="p-3 text-text-secondary whitespace-nowrap">
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="p-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              applyRecordToForm(item);
                              setFeedbackError(null);
                              setFeedbackSuccess(null);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-border text-[11px] font-bold text-text-secondary hover:text-accent hover:border-accent/40 transition-colors cursor-pointer"
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item)}
                            disabled={deletingId === item.id}
                            className="p-1.5 rounded-lg border border-transparent text-red-400 hover:bg-red-500/10 hover:border-red-500/20 transition-colors disabled:opacity-40 cursor-pointer"
                            title="Delete definition"
                            aria-label={`Delete ${item.aiModel}`}
                          >
                            {deletingId === item.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Trash2 size={13} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
