# RevOS Pipeline Assessment – Competitive Intelligence Pipeline Assessment Intelligence Integration Design Specification V1.0

**Stage 6 – Pipeline Assessment Intelligence Integration Design**

**Document Status:** Design Specification  
**Version:** 1.0  
**Development Roadmap:** RevOS Pipeline Assessment – Competitive Intelligence & Battlecard Development Roadmap V1.0

---

# 1. Purpose and Design Objectives

## 1.1 Purpose

This specification defines how the Competitive Intelligence & Battlecard capability integrates with the existing RevOS Pipeline Assessment intelligence and reasoning process.

Competitive Intelligence is designed to provide deeper, structured, competitor-specific intelligence that strengthens Pipeline Assessment's understanding of the competitive environment.

It is not intended to introduce another independent opportunity assessment engine or replace the existing Pipeline Assessment reasoning process.

The existing Pipeline Assessment AI reasoning process remains responsible for producing the final:

- Overall Winning Strategy.
- Recommended Actions.
- Opportunity risk assessment.
- Strategic priorities.
- Forecast-related insights.
- Other existing Pipeline Assessment outputs.

Competitive Intelligence contributes specialist findings to this existing reasoning process when the user explicitly activates the capability and the account is entitled to use it.

## 1.2 Design Objectives

The integration must achieve the following objectives:

1. Incorporate competitor-specific intelligence into the existing Pipeline Assessment reasoning process.
2. Preserve the existing Pipeline Assessment architecture, functionality, and output ownership.
3. Make Competitive Intelligence optional at the individual opportunity level.
4. Enforce subscription eligibility through the existing Backend Feature Entitlements architecture.
5. Ensure only valid, sufficiently complete, and appropriately qualified Competitive Intelligence outputs are considered.
6. Combine Competitive Intelligence with existing SWOT Analysis and Value Engineering findings without duplicating their respective functions.
7. Improve the quality of overall Winning Strategy and Recommended Actions through customer-priority-driven competitive insights.
8. Preserve traceability between integrated recommendations and their underlying evidence.
9. Prevent stale, unsupported, or AI-generated hypotheses from being treated as verified competitive facts.
10. Preserve historical Pipeline Assessment results when Competitive Intelligence is deactivated, updated, or becomes inaccessible following an entitlement change.

## 1.3 Fundamental Integration Principle

**Competitive Intelligence enriches Pipeline Assessment; Pipeline Assessment remains the final intelligence synthesis and decision-support engine.**

The integration should follow this relationship:

- SWOT Analysis provides broad opportunity-level strengths, weaknesses, opportunities, and threats.
- Value Engineering provides quantified business value, financial justification, and customer value realization context.
- Competitive Intelligence provides detailed competitor-specific intelligence, comparative positioning, differentiation opportunities, competitive threats, and battlecard insights.
- Pipeline Assessment integrates these inputs to generate the overall Winning Strategy and Recommended Actions.

No parallel overall Winning Strategy engine should be introduced.

---

# 2. Existing Pipeline Assessment Intelligence Architecture

## 2.1 Existing Intelligence Components

The integration must recognize the existing Pipeline Assessment capabilities and preserve their current responsibilities.

| Existing Component | Primary Responsibility | Role in Integrated Reasoning |
|---|---|---|
| Opportunity Context | Customer, opportunity, solution, business segment, revenue motion, and opportunity information | Provides the shared business context |
| PADF and Existing Evidence Framework | Organizes opportunity-related evidence and supporting information | Provides evidence context |
| SWOT Analysis | Identifies overall opportunity strengths, weaknesses, opportunities, and threats | Provides broad strategic assessment |
| Value Engineering Integration | Provides quantified customer value and business case information | Supports value-based differentiation and commercial positioning |
| Existing Pipeline Assessment Reasoning | Synthesizes opportunity intelligence and generates strategic conclusions | Retains final reasoning ownership |
| Winning Strategy | Produces the overall opportunity-winning strategy | Remains the authoritative final strategy |
| Recommended Actions | Identifies and prioritizes actions to advance the opportunity | Remains the authoritative action plan |

Competitive Intelligence must integrate with these existing components rather than replicate their functionality.

## 2.2 New Intelligence Contribution

Competitive Intelligence introduces five specialist information groups into the existing intelligence environment:

1. Competitive Landscape Intelligence.
2. Competitor Profile and Capability Intelligence.
3. Customer-Priority Competitive Comparison.
4. Competitive Differentiation and Threat Intelligence.
5. Battlecards and Competitive Win Strategy.

These groups are produced through the eight logical Gemini reasoning workflows defined in Stage 5.

They should be treated as structured intelligence inputs, not as independent final opportunity assessments.

---

# 3. Competitive Intelligence Activation and Integration Eligibility

## 3.1 Two Independent Conditions

Competitive Intelligence must satisfy two separate conditions before its outputs can participate in Pipeline Assessment reasoning:

**Condition A – Subscription Entitlement**

The account must be eligible to use Competitive Intelligence.

| Account Type | Competitive Intelligence Eligibility |
|---|---|
| Free | Not Eligible |
| Paid | Eligible |
| Super Paid | Eligible |
| Enterprise | Eligible |

Eligibility must be verified through the existing Backend Feature Entitlements architecture.

**Condition B – Opportunity-Level Activation**

The user must explicitly activate Competitive Intelligence for the individual opportunity using:

"Use Competitive Intelligence for this opportunity"

The checkbox is the explicit activation control defined in Stage 4.

Entitlement does not automatically activate Competitive Intelligence.

Similarly, activating the checkbox must not bypass entitlement verification.

## 3.2 Integration Gate

The following conditions must all be satisfied before Competitive Intelligence is included in a new Pipeline Assessment reasoning operation:

1. The current account entitlement permits Competitive Intelligence.
2. Competitive Intelligence is activated for the current opportunity.
3. The user has permission to access the relevant opportunity and its Competitive Intelligence data.
4. Relevant Competitive Intelligence outputs exist.
5. The outputs pass structural and validity checks.
6. Their dependency and freshness status is known.
7. Any limitations affecting their interpretation are identified.

Conceptually:

`Include CI = Entitled AND Activated AND Authorized AND Valid Outputs Available`

If any mandatory condition fails, Competitive Intelligence must not contribute to the new reasoning operation.

## 3.3 Activation and Analysis Lifecycle

The activation status remains independent of the analysis lifecycle.

The following lifecycle states defined in the previous stages should be preserved:

- Not Selected
- Selected – Not Started
- In Progress
- Completed
- Requires Update

AI Generated, User Reviewed, and User Approved remain separate review states.

The integration process must not interpret activation alone as evidence that Competitive Intelligence is complete or ready for reasoning.

## 3.4 Behavior When Competitive Intelligence Is Not Activated

If the user does not activate Competitive Intelligence:

- Existing Competitive Intelligence records remain saved.
- The Competitive Intelligence section remains inactive.
- No Competitive Intelligence information is included in subsequent Pipeline Assessment reasoning.
- Existing SWOT and Value Engineering integration continues normally.
- Existing Pipeline Assessment functionality remains unchanged.
- No Competitive Intelligence-specific AI processing is initiated.

The exclusion must be complete, not merely a reduction in the weight assigned to Competitive Intelligence.

## 3.5 Behavior Following Deactivation

If the user subsequently unchecks the activation checkbox:

- Retain all previously created Competitive Intelligence data.
- Exclude Competitive Intelligence from all subsequent Pipeline Assessment reasoning.
- Do not delete competitor profiles, comparisons, battlecards, or other saved analysis.
- Do not silently regenerate or overwrite previously generated Pipeline Assessment results.
- If the user requests a new Pipeline Assessment reasoning operation, process it without Competitive Intelligence.

Historical Pipeline Assessment results should retain their original generation context.

## 3.6 Behavior Following Entitlement Downgrade

If the account becomes ineligible after previously using Competitive Intelligence:

- Re-evaluate entitlement on subsequent requests.
- Prevent access to Competitive Intelligence generation and modification functions.
- Prevent Competitive Intelligence AI processing.
- Prevent Competitive Intelligence information from being injected into new Pipeline Assessment reasoning.
- Preserve previously saved Competitive Intelligence records.
- Preserve historical Pipeline Assessment results.

Previously generated data must not be deleted merely because entitlement changes.

Any historical viewing or export permissions must follow the existing account and data-access policies. Historical data retention does not imply continued entitlement to use the feature.

---

# 4. Competitive Intelligence Input Mapping

This section defines how the outputs of the five Competitive Intelligence pages contribute to the existing Pipeline Assessment intelligence process.

## 4.1 Page 1 – Competitive Landscape

**Primary contribution:** Understanding the competitive environment surrounding the opportunity.

Relevant outputs:

- Identified direct competitors.
- Identified indirect competitors.
- Existing or incumbent solutions.
- Alternative technologies or solutions.
- Internal development alternatives.
- Status quo and no-decision alternatives.
- Competitive landscape classification.
- Overall competitive situation.
- Identified intelligence gaps.

Integration into Pipeline Assessment:

| Pipeline Assessment Area | Contribution |
|---|---|
| Opportunity Context | Clarifies the available alternatives |
| SWOT – Threats | Identifies competitive threats and incumbent positions |
| Winning Strategy | Helps determine whether the opportunity requires displacement, differentiation, replacement, or status-quo disruption |
| Recommended Actions | Identifies competitors or alternatives requiring further investigation |

The landscape analysis must not automatically classify every identified competitor as a significant threat.

Its contribution depends on customer relevance, competitive position, and available evidence.

## 4.2 Page 2 – Competitor Profiles

**Primary contribution:** Understanding individual competitors and their capabilities.

Relevant outputs:

- Company and market positioning.
- Product and solution capabilities.
- Industry expertise.
- Technical competence.
- Implementation and delivery capabilities.
- Commercial positioning.
- Service and support.
- Customer relationship and incumbent position.
- Business value proposition.
- Strategic positioning.
- Strengths and vulnerabilities.
- Intelligence completeness and confidence.

Integration into Pipeline Assessment:

| Pipeline Assessment Area | Contribution |
|---|---|
| SWOT – Threats | Provides competitor-specific threat evidence |
| SWOT – Opportunities | Identifies potential competitive vulnerabilities or unmet customer needs |
| Winning Strategy | Supports differentiation and competitive positioning |
| Recommended Actions | Identifies areas requiring proof, validation, or competitive response |

Important interpretation rule:

A competitor profile with limited information must not be interpreted as evidence that the competitor is weak.

Unknown or insufficiently documented capabilities must remain unknown.

## 4.3 Page 3 – Competitive Comparison

**Primary contribution:** Understanding relative competitive positioning against customer priorities.

Relevant outputs:

- Customer evaluation criteria.
- Customer priority ratings.
- Normalized criterion weights.
- Our solution's capability ratings.
- Competitor capability ratings.
- Weighted comparative scores.
- Comparative advantages and disadvantages.
- Evidence coverage.
- Information gaps.
- Confidence and analytical limitations.

Integration into Pipeline Assessment:

| Pipeline Assessment Area | Contribution |
|---|---|
| SWOT – Strengths | Identifies customer-relevant competitive advantages |
| SWOT – Weaknesses | Identifies areas where our solution is comparatively disadvantaged |
| Winning Strategy | Identifies where to compete, where to differentiate, and where to mitigate weaknesses |
| Recommended Actions | Identifies proof points, demonstrations, validation activities, and customer engagement priorities |

The comparison must retain the methodology established in Stage 2.

The weighted score is:

`Weighted Score = Σ (Normalized Criterion Weight × Capability Score / 5)`

Scores are expressed on a 0–100 scale.

N/A criteria are excluded.

Unknown criteria must not be treated as zero or average.

Evidence coverage must accompany the comparative score so that Pipeline Assessment can distinguish a well-supported comparison from one based on limited information.

The numerical score must not independently determine the overall opportunity strategy.

Customer priorities, evidence quality, confidence, and strategic relevance must also be considered.

## 4.4 Page 4 – Battlecards

**Primary contribution:** Providing actionable competitive response intelligence.

Relevant outputs:

- Competitor overview.
- Competitor strengths.
- Competitor vulnerabilities.
- Our competitive advantages.
- Likely competitor arguments.
- Recommended counterarguments.
- Customer-facing messages.
- Discovery and challenge questions.
- Relevant proof points.
- Recommended competitive actions.
- Evidence and confidence limitations.

Integration into Pipeline Assessment:

| Pipeline Assessment Area | Contribution |
|---|---|
| Winning Strategy | Supports competitive positioning and response strategy |
| Recommended Actions | Provides concrete sales actions and customer engagement guidance |
| Risk Mitigation | Identifies responses to competitor claims and potential objections |
| Opportunity Development | Identifies questions and information required to validate the competitive situation |

Battlecard recommendations must be treated as proposed actions.

They should not automatically become final Pipeline Assessment actions without evaluating their relevance to the overall opportunity strategy.

## 4.5 Page 5 – Competitive Win Strategy

**Primary contribution:** Specialist competitive strategy for the opportunity.

Relevant outputs:

- Competitive situation.
- Customer-priority competitive findings.
- Key competitors and threats.
- Differentiation priorities.
- Recommended competitive positioning.
- Competitive response strategy.
- Risk mitigation priorities.
- Competitive sales actions.
- Outstanding intelligence gaps.

Integration into Pipeline Assessment:

The Competitive Win Strategy provides a specialist competitive perspective to the existing overall Winning Strategy.

It does not replace or independently override the Pipeline Assessment Winning Strategy.

The existing Pipeline Assessment reasoning process must evaluate this specialist strategy together with:

- SWOT findings.
- Value Engineering findings.
- Opportunity evidence.
- Customer requirements.
- Existing strategic assessment.
- Other relevant Pipeline Assessment inputs.

The result remains one integrated overall Winning Strategy.

---

# 5. Integration with SWOT Analysis

## 5.1 Complementary Responsibilities

SWOT and Competitive Intelligence have different analytical responsibilities.

| Dimension | SWOT Analysis | Competitive Intelligence |
|---|---|---|
| Scope | Overall opportunity | Competitor-specific |
| Strengths | Our overall opportunity strengths | Our relative advantages against competitors |
| Weaknesses | Overall opportunity weaknesses | Our comparative disadvantages |
| Opportunities | Opportunity-level growth and strategic opportunities | Competitive gaps and differentiation opportunities |
| Threats | Overall opportunity risks | Specific competitor, incumbent, and alternative-solution threats |
| Evidence | Opportunity-level evidence | Competitor-specific and comparative evidence |
| Output | Broad strategic assessment | Detailed competitive intelligence |

Competitive Intelligence should deepen and qualify SWOT findings rather than create a duplicate SWOT analysis.

## 5.2 Cross-Validation

The integrated reasoning process should identify where SWOT findings are supported, challenged, or refined by Competitive Intelligence.

Examples:

**Example A – Competitive Strength Validation**

SWOT identifies strong product differentiation.

Competitive Intelligence confirms that the differentiation is important to the customer and that competing alternatives have limited capability in this area.

Integrated interpretation:

The strength is more strategically significant because it is supported by customer-priority comparative evidence.

**Example B – Competitive Weakness Identification**

SWOT identifies a potential weakness in implementation capability.

Competitive Intelligence indicates that a major competitor has stronger implementation resources and relevant customer references.

Integrated interpretation:

The weakness represents a potentially important competitive disadvantage requiring mitigation.

**Example C – Threat Qualification**

SWOT identifies a strong incumbent relationship as a threat.

Competitive Intelligence confirms the incumbent's current solution position but finds insufficient evidence about customer satisfaction.

Integrated interpretation:

The incumbent represents a relevant threat, but the likelihood of displacement resistance requires further validation.

## 5.3 Avoiding Duplicate SWOT Findings

Competitive Intelligence findings should not simply be appended as additional SWOT entries.

Instead, the integrated reasoning process should:

1. Identify related existing SWOT findings.
2. Determine whether Competitive Intelligence provides supporting or contradictory evidence.
3. Refine the strategic significance where appropriate.
4. Preserve the original finding's source and traceability.
5. Avoid generating duplicate findings describing the same underlying issue.

The existing SWOT structure and functionality should remain intact.

---

# 6. Integration with Value Engineering

## 6.1 Complementary Responsibilities

Value Engineering provides quantified customer value and financial justification.

Competitive Intelligence identifies whether and how that value proposition differentiates our solution against competing alternatives.

| Value Engineering | Competitive Intelligence |
|---|---|
| Quantifies customer business problems | Identifies competitors addressing the same problems |
| Establishes baseline and improvement opportunities | Evaluates relative competitive capabilities |
| Calculates ROI, TCO, NPV, and payback | Assesses competitive value positioning |
| Develops business case | Identifies value-based differentiation |
| Defines value realization | Supports competitive proof points and positioning |

## 6.2 Competitive Value Differentiation

When a Value Engineering business case is available, the integrated reasoning process should use it to assess:

- Whether our quantified value proposition is competitively differentiated.
- Which value drivers matter most to the customer.
- Whether competing alternatives offer comparable or superior value.
- Whether the business case provides defensible competitive proof points.
- Whether further validation is needed to substantiate comparative value claims.

For example:

If Value Engineering establishes significant energy savings for a customer, Competitive Intelligence may identify whether competing solutions can achieve comparable savings.

Pipeline Assessment can then determine whether the quantified business case provides a meaningful competitive advantage.

## 6.3 Financial Calculation Integrity

Competitive Intelligence must not independently recalculate or modify Value Engineering financial outputs.

The following values must remain owned by the Value Engineering Engine:

- Baseline financial assumptions.
- Savings calculations.
- ROI.
- TCO.
- NPV.
- Payback period.
- Other established financial metrics.

If Competitive Intelligence identifies a potential discrepancy or alternative competitive value claim, it should flag the issue for validation rather than modify the business case.

## 6.4 When Value Engineering Is Unavailable

If no Value Engineering business case exists:

- Competitive Intelligence continues to function normally.
- No financial value assumptions should be invented.
- Pipeline Assessment can use other available competitive intelligence.
- The integrated reasoning process may identify value quantification as a recommended next action.

---

# 7. Integrated Intelligence Context Assembly

## 7.1 Design Principle

Pipeline Assessment should use a shared opportunity context and selectively assemble relevant intelligence inputs.

It should not repeatedly duplicate customer, opportunity, solution, or business-segment information already available in the existing Pipeline Assessment context.

Competitive Intelligence should contribute its specialist outputs and references to relevant underlying evidence.

## 7.2 Conceptual Context Structure

The integrated reasoning context should conceptually contain the following sections:

```json
{
  "opportunity_context": {
    "opportunity_id": "...",
    "customer_context": {},
    "business_segment": "...",
    "revenue_motion": "...",
    "solution_context": {},
    "opportunity_requirements": []
  },

  "pipeline_assessment_context": {
    "existing_assessment": {},
    "existing_winning_strategy": {},
    "existing_recommended_actions": []
  },

  "swot_context": {
    "strengths": [],
    "weaknesses": [],
    "opportunities": [],
    "threats": []
  },

  "value_engineering_context": {
    "business_case_available": true,
    "value_drivers": [],
    "financial_metrics": {},
    "business_case_status": "..."
  },

  "competitive_intelligence_context": {
    "included": true,
    "activation_status": "Selected",
    "analysis_status": "Completed",
    "freshness_status": "Current",

    "competitive_landscape": {},
    "competitor_profiles": [],
    "competitive_comparison": {},
    "differentiation_findings": [],
    "competitive_threats": [],
    "battlecard_findings": [],
    "competitive_win_strategy": {},

    "evidence_coverage": {},
    "confidence_assessment": {},
    "intelligence_gaps": [],
    "limitations": []
  }
}
```

This is a conceptual reasoning-context structure, not a prescribed database schema.

Stage 7 must determine how best to assemble this context using the actual RevOS data model, existing Edge Functions, and prompt architecture.

## 7.3 Context Assembly Rules

The context assembler should:

1. Retrieve the existing opportunity context through established Pipeline Assessment mechanisms.
2. Retrieve relevant SWOT findings.
3. Retrieve available Value Engineering business case information.
4. Evaluate Competitive Intelligence entitlement.
5. Evaluate opportunity-level activation.
6. Check authorization and data access.
7. Retrieve eligible Competitive Intelligence outputs.
8. Check output validity and freshness.
9. Identify incomplete or stale information.
10. Assemble the final reasoning context.

The same opportunity context should not be redundantly copied into every Competitive Intelligence output.

Where possible, existing context references and shared context assembly should be reused.

## 7.4 Conditional Competitive Intelligence Context

The Competitive Intelligence context must be conditional.

If the integration gate fails, the reasoning context must not contain a Competitive Intelligence section.

This is important because merely including inactive or inaccessible Competitive Intelligence data in a prompt could unintentionally influence Gemini's reasoning.

The exclusion must therefore happen before prompt construction.

---

# 8. Competitive Intelligence Output Validity and Freshness

## 8.1 General Principle

Competitive Intelligence must not be treated as a permanently valid source of intelligence.

Competitor information, comparisons, battlecards, and competitive strategies can become outdated when their underlying information changes.

Pipeline Assessment must therefore consider the validity and freshness of Competitive Intelligence outputs before using them.

## 8.2 Output Readiness

The following rules apply:

| Competitive Intelligence State | Integration Treatment |
|---|---|
| Not Selected | Exclude completely |
| Selected – Not Started | Exclude completely |
| In Progress, no valid outputs | Exclude completely |
| In Progress, valid partial outputs | Include eligible outputs with explicit limitations |
| Completed and current | Include valid outputs |
| Completed but partially stale | Include only outputs confirmed as still valid; disclose limitations |
| Requires Update | Do not silently treat affected outputs as current |
| Deactivated | Exclude completely from new reasoning |
| Entitlement unavailable | Exclude completely from new reasoning |

## 8.3 Partial Analysis

Competitive Intelligence does not need to be fully completed before any useful information can be considered.

For example:

- A validated competitor profile may be useful before the competitive comparison is completed.
- A completed comparison may be useful before all battlecards are generated.
- A verified competitive threat may be relevant even if the Competitive Win Strategy page is incomplete.

However, only outputs that independently pass their validity checks may be included.

The integrated reasoning process must explicitly recognize that the overall competitive analysis is incomplete.

It must not imply that a partial analysis represents a comprehensive competitive assessment.

## 8.4 Dependency and Staleness Management

The following dependency relationships should be enforced:

| Changed Information | Outputs Potentially Requiring Update |
|---|---|
| Competitive landscape | Relevant competitor profiles, comparisons, and downstream analysis |
| Competitor profile | Comparisons, differentiation, threats, battlecards, competitive win strategy |
| Customer priorities or evaluation criteria | Competitive comparison, differentiation, threats, battlecards, competitive win strategy |
| Competitive comparison | Differentiation, threats, battlecards, competitive win strategy |
| Differentiation findings | Battlecards and competitive win strategy |
| Threat assessment | Battlecards and competitive win strategy |
| Battlecards | Competitive win strategy |
| Competitive win strategy | Integrated Pipeline Assessment reasoning context |

The implementation should reuse existing dependency-management patterns if available.

It should not introduce an unnecessarily complicated workflow engine.

## 8.5 Refresh and Integration Behavior

When Competitive Intelligence information changes:

- Mark affected downstream analysis as requiring update.
- Identify which outputs are still valid and which are stale.
- Prevent stale outputs from being silently presented as current.
- Allow users to regenerate affected analysis through the relevant existing workflow.
- Mark the integrated Pipeline Assessment context as requiring refresh where its underlying CI inputs have materially changed.

A change to Competitive Intelligence does not automatically overwrite the existing Pipeline Assessment Winning Strategy.

The user must initiate a new integrated reasoning operation through the existing Pipeline Assessment workflow.

---

# 9. Integrated Gemini Reasoning Strategy

## 9.1 Fundamental Architecture

The existing Pipeline Assessment Gemini reasoning process remains the central reasoning operation.

Competitive Intelligence does not introduce a separate overall strategy-generation process.

Instead, the existing reasoning operation receives additional structured Competitive Intelligence context when the integration gate passes.

Conceptually:

`Existing Pipeline Assessment Reasoning`

`+ Opportunity Context`

`+ SWOT Findings`

`+ Value Engineering Context (if available)`

`+ Competitive Intelligence Context (if eligible and activated)`

`→ Integrated Pipeline Assessment Results`

The integration must preserve the existing reasoning architecture and output contracts.

## 9.2 Reasoning Responsibilities

When Competitive Intelligence is included, Gemini should perform the following additional reasoning tasks within the existing Pipeline Assessment operation:

1. Understand the competitive environment.
2. Evaluate customer-priority competitive advantages and disadvantages.
3. Identify relevant competitor threats.
4. Evaluate the strength and reliability of competitive evidence.
5. Consider competitive differentiation alongside quantified customer value.
6. Assess whether SWOT findings are supported or challenged by competitor-specific intelligence.
7. Evaluate the Competitive Win Strategy as a specialist strategic input.
8. Incorporate relevant competitive insights into the overall Winning Strategy.
9. Incorporate relevant battlecard recommendations into Recommended Actions.
10. Identify unresolved competitive intelligence gaps.

These activities enrich the existing Pipeline Assessment reasoning process.

They do not create an additional independent final assessment.

## 9.3 Reasoning Priority and Evidence Weighting

Competitive Intelligence findings should be evaluated according to their strategic relevance and supporting evidence.

The following principles must apply:

**A. Customer relevance**

Findings related to the customer's actual requirements and decision priorities should receive greater consideration than generic competitor strengths.

**B. Evidence quality**

Verified and well-supported evidence should carry more weight than unsupported claims or AI-generated hypotheses.

**C. Competitive significance**

A competitive advantage is important when it addresses a customer priority and meaningfully differentiates our solution.

**D. Analytical confidence**

Low-confidence findings must not dominate strategic conclusions.

**E. Business impact**

Competitive findings should be considered in terms of their potential effect on opportunity progression, competitive positioning, customer value, and win probability.

**F. Consistency**

Competitive Intelligence must be evaluated alongside other Pipeline Assessment evidence rather than automatically overriding it.

No fixed numerical multiplier should be introduced for Competitive Intelligence in V1.

The existing methodology and evidence-based reasoning should determine its influence.

## 9.4 Evidence Precedence and Conflict Resolution

The reasoning process must distinguish evidence categories:

1. Verified Evidence.
2. User-Provided Information.
3. AI-Generated Hypothesis.
4. Unverified Information.
5. Unknown or Insufficient Information.

Where evidence conflicts:

- Identify the conflicting claims.
- Preserve their respective sources.
- Evaluate source reliability and recency.
- Avoid arbitrarily selecting one claim as fact.
- Explain the uncertainty.
- Recommend validation where the conflict is strategically relevant.

AI-generated hypotheses must never be elevated to verified facts merely because they appear in a generated competitor profile, comparison, or battlecard.

## 9.5 Avoiding Hypothesis Dominance

A weakly supported competitive hypothesis must not become the foundation of a definitive overall Winning Strategy.

For example:

If an AI-generated hypothesis suggests that a competitor has weak implementation capability, but there is no supporting evidence, Pipeline Assessment must not conclude that implementation is a confirmed competitive advantage for us.

Instead, it should:

- Identify the hypothesis.
- Describe its limited confidence.
- Explain its potential strategic relevance.
- Recommend the appropriate validation activity.

## 9.6 Distinguishing Specialist and Overall Winning Strategies

Two different strategic outputs exist:

**Competitive Win Strategy**

Generated within Competitive Intelligence.

It focuses on the competitor-specific situation, differentiation, competitive threats, response strategy, and competitive sales actions.

**Overall Pipeline Assessment Winning Strategy**

Generated by the existing Pipeline Assessment reasoning process.

It integrates all relevant opportunity intelligence, including SWOT, Value Engineering, Competitive Intelligence when activated, and other existing assessment inputs.

The latter remains the final strategic output.

The overall strategy may:

- Adopt elements of the Competitive Win Strategy.
- Refine its recommendations.
- Prioritize only some of its competitive actions.
- Modify its direction based on SWOT or Value Engineering findings.
- Reject a competitive recommendation when the broader opportunity context does not support it.

The Competitive Win Strategy must never automatically overwrite the overall Winning Strategy.

---

# 10. Integrated Recommended Actions

## 10.1 Action Synthesis Principle

Competitive Intelligence can generate valuable sales actions, but the existing Pipeline Assessment Recommended Actions remain the final consolidated action plan.

The integration must synthesize recommendations from:

- Existing Pipeline Assessment reasoning.
- SWOT Analysis.
- Value Engineering.
- Competitive Intelligence.
- Battlecards.
- Competitive Win Strategy.

## 10.2 Action Integration Process

The existing reasoning process should:

1. Retrieve relevant actions from each available intelligence source.
2. Identify duplicate or substantially overlapping actions.
3. Identify actions that support the same strategic objective.
4. Identify contradictory or mutually exclusive recommendations.
5. Evaluate business impact and urgency.
6. Evaluate customer relevance.
7. Consider evidence and confidence.
8. Prioritize the consolidated actions.
9. Preserve the source and rationale for each action.

## 10.3 Action Prioritization

The following factors should guide prioritization:

| Factor | Consideration |
|---|---|
| Customer Priority | Does the action address an important customer requirement? |
| Competitive Significance | Does it materially improve our competitive position? |
| Business Impact | Could it improve opportunity progression or commercial value? |
| Urgency | Does it address an immediate competitive risk or decision milestone? |
| Evidence Confidence | Is the action supported by reliable information? |
| Feasibility | Can the sales team realistically execute it? |
| Strategic Alignment | Does it support the overall Winning Strategy? |

No additional complex numerical action-scoring mechanism is required for V1.

The existing Pipeline Assessment prioritization logic should be reused wherever possible.

## 10.4 Action Traceability

Each integrated action should retain its underlying source information.

Conceptually:

```json
{
  "action": "Validate the competitor's implementation capability",

  "source": [
    "Competitive Intelligence",
    "Competitor Profile",
    "Threat Assessment"
  ],

  "related_competitor": "...",

  "supporting_evidence": [],

  "confidence": "Medium",

  "strategic_rationale": "...",

  "priority": "High"
}
```

This is an illustrative output structure, not a prescribed database schema.

The implementation should reuse the existing Recommended Actions data structure where possible.

## 10.5 Contradictory Actions

If two sources recommend conflicting actions, Gemini should evaluate the broader opportunity context.

For example:

- SWOT recommends prioritizing customer relationship development.
- Competitive Intelligence recommends immediate technical differentiation.
- Value Engineering identifies an unresolved financial justification issue.

The integrated reasoning process should determine whether these actions are complementary, sequential, or genuinely conflicting.

It should not simply append all recommendations.

---

# 11. Existing Pipeline Assessment Prompt Integration

## 11.1 Prompt Architecture Principle

The existing Pipeline Assessment system prompt, methodology prompt, and reasoning prompts must remain the foundation.

Competitive Intelligence should be integrated through a conditional prompt extension.

The implementation should reuse the existing prompt configuration and versioning architecture.

It should not introduce a completely separate prompt framework.

## 11.2 Proposed Prompt Extension

A logical new prompt asset may be introduced:

**PA-CI-INTEGRATION-01 – Competitive Intelligence Integration Instructions**

Its purpose is to define how Gemini interprets and uses Competitive Intelligence information within the existing Pipeline Assessment reasoning process.

The prompt should be injected only when the Competitive Intelligence integration gate passes.

## 11.3 PA-CI-INTEGRATION-01 – Prompt Specification

The prompt extension should contain the following instructions.

### A. Role and Purpose

You are performing the existing RevOS Pipeline Assessment integrated reasoning process.

Competitive Intelligence is an additional specialist intelligence source for this opportunity.

Use it to improve the quality of competitive assessment, strategic positioning, and recommended actions.

Do not create a separate overall competitive assessment or replace the existing Pipeline Assessment reasoning process.

### B. Scope of Competitive Intelligence

Use the supplied Competitive Intelligence information to evaluate:

- Competitive landscape.
- Competitor capabilities.
- Customer-priority comparative positioning.
- Competitive advantages and disadvantages.
- Competitive differentiation.
- Competitive threats.
- Battlecard insights.
- Competitive Win Strategy.
- Outstanding intelligence gaps.

### C. Evidence and Confidence

Distinguish verified evidence, user-provided information, AI-generated hypotheses, unverified information, and unknown information.

Do not invent competitor capabilities, pricing, customer references, market positions, or weaknesses.

Do not treat missing information as evidence of competitor weakness.

Do not allow low-confidence hypotheses to become definitive strategic conclusions.

Identify conflicting evidence and preserve uncertainty.

### D. Customer-Priority Interpretation

Prioritize competitive findings according to their relevance to actual customer requirements and evaluation priorities.

Do not assume that a general competitor strength represents a competitive advantage in the current opportunity.

A competitive advantage must be relevant to the customer's decision criteria.

### E. SWOT Integration

Use Competitive Intelligence to validate, refine, or challenge existing SWOT findings.

Avoid creating duplicate SWOT findings.

Preserve the distinction between broad opportunity assessment and detailed competitor-specific intelligence.

### F. Value Engineering Integration

Use available Value Engineering outputs to understand quantified customer value and value-based differentiation.

Do not recalculate or modify existing Value Engineering financial metrics.

Do not invent competitor financial performance or value claims.

### G. Competitive Win Strategy Interpretation

Treat the supplied Competitive Win Strategy as a specialist strategic input.

Evaluate its relevance and consistency with the broader opportunity context.

Adopt, refine, or reject its recommendations where appropriate.

The final overall Winning Strategy must be generated by the existing Pipeline Assessment reasoning process.

### H. Recommended Actions

Integrate relevant competitive actions into the existing Recommended Actions output.

Remove duplication.

Resolve contradictions.

Prioritize according to customer relevance, business impact, urgency, feasibility, and evidence confidence.

Preserve traceability to the underlying intelligence.

### I. Incomplete or Stale Intelligence

Identify incomplete, stale, or insufficiently supported Competitive Intelligence outputs.

Do not present them as comprehensive or current.

Use valid partial information only with explicit limitations.

Identify material intelligence gaps as potential recommended actions.

### J. Final Output Ownership

Maintain the existing Pipeline Assessment output structure and ownership.

Do not introduce a competing overall Winning Strategy.

Do not overwrite existing output fields with standalone Competitive Intelligence results.

## 11.4 Conditional Prompt Injection

The integration process should follow these rules:

| Integration Gate | Prompt Behavior |
|---|---|
| Entitlement fails | Do not inject CI instructions or CI data |
| Opportunity activation is off | Do not inject CI instructions or CI data |
| No valid CI outputs | Do not inject CI data |
| Valid partial CI outputs | Inject relevant outputs and limitations |
| Valid completed CI outputs | Inject relevant outputs |
| Relevant outputs are stale | Exclude affected stale outputs or include only explicitly qualified information |
| All conditions pass | Inject the CI integration prompt and eligible context |

When Competitive Intelligence is excluded, the existing Pipeline Assessment prompt should continue operating without a Competitive Intelligence section.

This protects existing behavior and prevents inactive data from influencing Gemini.

## 11.5 Existing Prompt Compatibility

The implementation must preserve:

- Existing system instructions.
- Existing Pipeline Assessment methodology.
- Existing input and output contracts.
- Existing AI reasoning workflows.
- Existing prompt configuration and versioning patterns.
- Existing JSON validation and parsing.
- Existing error handling and fallback behavior.

Any prompt changes must be additive and backward-compatible wherever possible.

The implementation must not replace the entire existing Pipeline Assessment prompt merely to introduce Competitive Intelligence.

---

# 12. Orchestration and Processing Architecture

## 12.1 Logical Processing Sequence

The following is the logical integration sequence.

**Step 1 – Receive Pipeline Assessment Reasoning Request**

The user initiates the existing Pipeline Assessment reasoning operation.

**Step 2 – Retrieve Existing Opportunity Context**

Retrieve the established opportunity information and relevant Pipeline Assessment inputs.

**Step 3 – Retrieve Existing Intelligence Inputs**

Retrieve available SWOT findings and Value Engineering information using existing mechanisms.

**Step 4 – Evaluate Competitive Intelligence Entitlement**

Verify the current account entitlement through Backend Feature Entitlements.

**Step 5 – Evaluate Opportunity Activation**

Verify whether Competitive Intelligence is activated for the current opportunity.

**Step 6 – Verify Authorization**

Confirm user identity, opportunity access, organization context, and relevant permissions.

**Step 7 – Retrieve Eligible Competitive Intelligence Outputs**

Only retrieve outputs that are eligible for the current reasoning operation.

**Step 8 – Validate Outputs**

Check:

- Data completeness.
- Structural validity.
- Analysis status.
- Evidence references.
- Confidence.
- Dependency status.
- Freshness.

**Step 9 – Assemble Integrated Reasoning Context**

Assemble the existing Pipeline Assessment context and conditionally include Competitive Intelligence.

**Step 10 – Construct Gemini Prompt**

Use the existing Pipeline Assessment prompt architecture.

Inject the Competitive Intelligence integration instructions and data only when permitted.

**Step 11 – Execute Existing Pipeline Assessment Reasoning**

Execute the existing reasoning operation with the enriched context.

**Step 12 – Validate Results**

Validate the existing output structure and ensure the integrated results preserve the existing Pipeline Assessment output contracts.

**Step 13 – Present Results**

Present the integrated Winning Strategy and Recommended Actions through the existing Pipeline Assessment UI.

**Step 14 – Preserve Traceability**

Retain appropriate source references and reasoning context for the generated results.

## 12.2 Backend Enforcement

All entitlement, activation, authorization, and data-inclusion decisions must be enforced on the backend.

Frontend controls alone are insufficient.

The relevant backend processing must verify:

- Authenticated user identity.
- Account entitlement.
- Organization context where applicable.
- Opportunity ownership or authorized access.
- Competitive Intelligence activation.
- Permission to access the relevant records.
- Validity of the requested outputs.

Unauthorized direct API or Edge Function requests must be rejected.

No Competitive Intelligence AI processing should occur for ineligible accounts.

## 12.3 Existing Architecture Reuse

The implementation should reuse:

- Supabase Auth.
- Existing Backend Feature Entitlements.
- Existing organization and hierarchy data isolation.
- Existing Supabase RLS policies.
- Existing Edge Function architecture.
- Existing Gemini integration.
- Existing prompt/configuration management.
- Existing AI credit consumption and usage monitoring.
- Existing Pipeline Assessment reasoning and output handling.

Do not create a separate authentication, entitlement, AI processing, or consumption architecture for Competitive Intelligence.

---

# 13. AI Credit Consumption and Usage Monitoring

## 13.1 General Principle

Competitive Intelligence must use the existing RevOS AI credit consumption architecture.

No independent AI credit system should be introduced.

## 13.2 Consumption Conditions

Competitive Intelligence-specific AI processing is permitted only when:

- The account is entitled.
- The user is authorized.
- The opportunity-level feature is activated.
- The requested operation is valid.

The existing Pipeline Assessment reasoning operation should account for its actual AI usage under the existing consumption mechanism.

When Competitive Intelligence context is included in that reasoning operation, its additional token consumption must be reflected in the same usage accounting.

## 13.3 Usage Transparency

Where supported by the existing Consumption & Usage Intelligence Dashboard, Competitive Intelligence consumption should be identifiable as part of the relevant feature usage.

The implementation should preserve:

- Existing AI credit calculations.
- Existing monthly consumption behavior.
- Historical consumption records.
- Existing usage limits and enforcement.

No additional quota or pricing policy is defined in this Stage 6 specification.

---

# 14. Historical Results and Version Consistency

## 14.1 Historical Result Preservation

Pipeline Assessment results generated with Competitive Intelligence must preserve their historical context.

For example, if the user generates an overall Winning Strategy with Competitive Intelligence activated and subsequently deactivates it, the previous result must not be silently rewritten.

The historical result should remain identifiable as having been generated using Competitive Intelligence.

## 14.2 Reasoning Context Snapshot

Where supported by the existing architecture, retain a lightweight record of the inputs used for each reasoning operation.

Conceptually, this should identify:

- Pipeline Assessment reasoning operation/version.
- Competitive Intelligence included or excluded.
- Competitive Intelligence activation state at the time.
- Relevant CI output versions or references.
- SWOT input references.
- Value Engineering input references.
- Prompt version.
- Generation timestamp.

This does not require duplicating all source data.

References to existing records or existing versioning mechanisms should be preferred.

## 14.3 Subsequent Updates

If Competitive Intelligence is changed after a Pipeline Assessment result has been generated:

- Preserve the previous result.
- Mark the integrated assessment as potentially requiring refresh where appropriate.
- Allow the user to initiate a new reasoning operation.
- Use the latest eligible Competitive Intelligence outputs for the new operation.

The new result should not erase the historical context of the previous result.

## 14.4 Deactivation and Historical Context

When Competitive Intelligence is deactivated:

- Historical results generated with Competitive Intelligence remain historical results.
- New reasoning operations exclude Competitive Intelligence.
- The system must not silently reinterpret old results as though Competitive Intelligence had never been used.

---

# 15. User Experience and Presentation Integration

## 15.1 Existing Pipeline Assessment UI

The integration must preserve the existing Pipeline Assessment UI and interaction design.

Competitive Intelligence must remain embedded within the existing Pipeline Assessment section.

The implementation must not introduce a new application-level navigation framework or redesign the existing Pipeline Assessment pages.

## 15.2 Competitive Intelligence Section

The section remains collapsible and initially collapsed.

When expanded, it displays:

- Brief feature introduction.
- Activation checkbox.
- Current activation and analysis status.
- Appropriate entitlement information.

The checkbox remains:

"Use Competitive Intelligence for this opportunity"

Free users must see the appropriate upgrade explanation or existing upgrade pathway, without being able to activate the capability or initiate AI processing.

## 15.3 Integrated Reasoning Awareness

When Competitive Intelligence is activated and eligible, the existing Pipeline Assessment reasoning interface should provide an appropriate indication that Competitive Intelligence will be included in the next reasoning operation.

When it is inactive or unavailable, the interface should not imply that it will be used.

Where a prior result used Competitive Intelligence but the current configuration differs, the interface should make the distinction clear.

## 15.4 Results Presentation

The existing Winning Strategy and Recommended Actions presentation should remain the primary output experience.

Where appropriate, the existing UI may provide concise source indicators showing that a recommendation was informed by Competitive Intelligence.

For example:

- Competitive Intelligence
- SWOT Analysis
- Value Engineering
- Multiple Intelligence Sources

These should be integrated into existing UI conventions.

Do not create a separate overall Competitive Intelligence strategy dashboard within the Pipeline Assessment results area.

---

# 16. Error Handling and Fallback Behavior

## 16.1 Entitlement Verification Failure

If entitlement cannot be verified:

- Do not process Competitive Intelligence.
- Do not assume eligibility.
- Do not include CI data in the reasoning context.
- Return an appropriate access or verification message.

The existing Pipeline Assessment behavior should remain available where its other required conditions are satisfied.

## 16.2 Competitive Intelligence Data Retrieval Failure

If Competitive Intelligence retrieval fails:

- Do not invent or substitute competitive information.
- Exclude unavailable CI inputs.
- Record or surface the retrieval failure appropriately.
- Allow the existing Pipeline Assessment reasoning operation to continue without CI where technically safe.

## 16.3 Invalid or Malformed Outputs

If CI outputs fail validation:

- Exclude invalid outputs.
- Do not pass malformed structures to Gemini.
- Preserve valid independent outputs where possible.
- Identify the affected information as unavailable or requiring update.

## 16.4 Gemini Processing Failure

If the integrated reasoning operation fails:

- Follow existing Pipeline Assessment error handling.
- Do not silently present incomplete AI results as successful.
- Preserve previously generated results.
- Do not modify the source Competitive Intelligence records.

## 16.5 Partial Integration Fallback

If some Competitive Intelligence outputs are available but others are unavailable:

- Include only valid and relevant outputs.
- Explicitly identify the limitations.
- Do not imply that all five pages have been completed.
- Preserve the existing Pipeline Assessment output structure.

---

# 17. Security, Data Isolation, and Governance

The integration must follow existing RevOS security architecture.

Key requirements:

1. Supabase Auth remains the sole authentication mechanism.
2. Backend Feature Entitlements remains the entitlement authority.
3. Organization and hierarchy data isolation remains enforced.
4. Supabase RLS policies remain applicable.
5. Edge Functions must validate authorization before retrieving or processing CI data.
6. Users must not access another organization's or user's unauthorized Competitive Intelligence records.
7. Competitive Intelligence data must remain associated with the correct opportunity and authorized organization context.
8. Direct API or Edge Function requests must not bypass entitlement or activation controls.
9. Historical results must retain appropriate access restrictions.
10. AI-generated competitive claims must remain distinguishable from verified or user-provided evidence.

The implementation should reuse existing security controls rather than introducing a separate security framework.

---

# 18. Integration Testing and Acceptance Criteria

The following scenarios define the expected integration behavior.

| No. | Test Scenario | Expected Result |
|---|---|---|
| 1 | Paid user, CI not activated | CI completely excluded from new Pipeline Assessment reasoning |
| 2 | Super Paid user, CI not activated | CI completely excluded |
| 3 | Enterprise user, CI not activated | CI completely excluded |
| 4 | Free user attempts activation | Activation and AI processing denied; upgrade pathway presented |
| 5 | Ineligible user calls CI backend directly | Backend rejects request |
| 6 | Eligible user activates CI but has not started analysis | No CI outputs included |
| 7 | Eligible user has valid partial CI outputs | Only valid outputs included, with limitations |
| 8 | Eligible user has completed, current CI analysis | Relevant outputs included |
| 9 | CI has stale competitor profile information | Affected downstream outputs are not silently treated as current |
| 10 | CI is deactivated after prior use | Saved data retained; future reasoning excludes CI |
| 11 | CI is deactivated after an integrated result was generated | Historical result preserved |
| 12 | User account is downgraded | CI functionality and processing denied; saved data retained |
| 13 | Competitor profile changes | Dependent comparison and downstream outputs marked for update |
| 14 | Customer priorities change | Affected comparative analysis and downstream outputs marked for update |
| 15 | Conflicting competitor evidence exists | Conflict identified and uncertainty preserved |
| 16 | AI-generated competitor hypothesis has weak evidence | Hypothesis does not dominate the overall strategy |
| 17 | SWOT and CI identify the same issue | Findings are reconciled without unnecessary duplication |
| 18 | SWOT and CI contradict each other | Contradiction is evaluated and explained |
| 19 | Value Engineering business case is available | Quantified value informs competitive differentiation |
| 20 | No Value Engineering business case exists | CI continues without invented financial assumptions |
| 21 | Competitive Win Strategy conflicts with broader opportunity context | Existing Pipeline Assessment reasoning determines the final strategy |
| 22 | Battlecard actions overlap with existing recommendations | Duplicate actions are consolidated |
| 23 | CI recommends an action that conflicts with SWOT | Integrated reasoning evaluates and resolves the conflict |
| 24 | CI is not activated but saved records exist | No CI data or CI instructions are injected into Gemini |
| 25 | CI is included in an integrated reasoning operation | Source references and relevant generation context are retained |
| 26 | Gemini returns malformed integrated output | Existing validation and error handling apply |
| 27 | CI retrieval fails | Existing Pipeline Assessment can continue without CI where safe |
| 28 | Existing Pipeline Assessment operation runs without CI | Existing behavior and output contracts remain unchanged |

## 18.1 Core Acceptance Criteria

The integration is acceptable when:

- Competitive Intelligence is genuinely optional.
- Entitlement and activation are independently enforced.
- Inactive CI data cannot influence new Pipeline Assessment reasoning.
- Eligible and valid CI outputs can enrich the existing reasoning process.
- SWOT and Value Engineering integration remain intact.
- The existing Pipeline Assessment Winning Strategy remains the final strategic output.
- Recommended Actions are consolidated rather than duplicated.
- Evidence provenance, confidence, and limitations are preserved.
- Stale data is not silently treated as current.
- Historical results are preserved.
- Existing security and AI consumption mechanisms are reused.
- Existing Pipeline Assessment functionality remains operational when CI is unavailable or inactive.

---

# 19. V1 Scope Boundaries

The following are explicitly outside the scope of this integration:

1. Creating a standalone Competitive Intelligence engine.
2. Creating a second overall Winning Strategy engine.
3. Replacing the existing Pipeline Assessment reasoning architecture.
4. Replacing or redesigning SWOT Analysis.
5. Recalculating Value Engineering financial metrics.
6. Introducing a separate AI credit system.
7. Introducing a separate entitlement mechanism.
8. Introducing multi-agent orchestration.
9. Introducing autonomous competitor monitoring.
10. Introducing paid external competitor databases.
11. Introducing automated competitor pricing intelligence.
12. Introducing predictive competitor behavior modeling.
13. Introducing an independent competitive action-management platform.
14. Redesigning existing Pipeline Assessment pages or navigation.
15. Introducing unnecessary database structures or duplicate business logic.

Advanced capabilities can be considered in future versions if supported by actual user demand and the existing architecture.

---

# 20. Stage 7 Implementation Handoff

Stage 6 completes the design of the Competitive Intelligence integration into Pipeline Assessment.

Stage 7 will consolidate the approved specifications from Stages 1–6 into one Gemini Master Implementation Prompt.

The implementation must follow a two-phase approach.

## Phase A – Codebase Inspection and Implementation Roadmap

Before modifying any code, Gemini must:

1. Inspect the actual RevOS project and codebase.
2. Review the approved Competitive Intelligence specifications from Stages 1–6.
3. Identify existing Pipeline Assessment architecture and reasoning workflows.
4. Identify existing SWOT and Value Engineering integration mechanisms.
5. Identify existing Gemini prompt configuration and reasoning infrastructure.
6. Identify existing Supabase tables, relationships, RLS policies, and Edge Functions.
7. Identify existing Backend Feature Entitlements and AI credit consumption mechanisms.
8. Identify reusable UI components and existing Pipeline Assessment design conventions.
9. Map the approved conceptual data architecture to the actual existing data model.
10. Identify the minimum required code, configuration, and data changes.
11. Identify risks to existing functionality and backward compatibility.
12. Produce a detailed implementation roadmap with dependencies, sequence, affected components, validation, and testing.

Gemini must not modify code during this phase.

It must present the implementation roadmap for review and approval.

## Phase B – Approved Implementation

Only after approval should Gemini implement the capability.

The implementation must:

- Follow the approved roadmap.
- Reuse existing architecture wherever possible.
- Preserve all existing Pipeline Assessment functionality.
- Implement the five-page Competitive Intelligence workspace.
- Implement the eight logical Gemini reasoning workflows.
- Implement entitlement and activation enforcement.
- Implement evidence and freshness management.
- Integrate CI into the existing Pipeline Assessment reasoning process.
- Preserve existing SWOT and Value Engineering integration.
- Preserve existing security and AI consumption architecture.
- Implement the defined testing and acceptance criteria.

No unnecessary redesign or architectural replacement should occur.

---

# 21. Stage 6 Completion and Development Roadmap Status

With this specification, the Competitive Intelligence development design has now covered the complete seven-stage roadmap.

| Stage | Deliverable | Status |
|---|---|---|
| Stage 1 | Functional Architecture & Workflow Design | Completed |
| Stage 2 | Methodology & Analytical Framework | Completed |
| Stage 3 | Data Architecture, Evidence Management & Integration | Completed |
| Stage 4 | UI/UX Design Specification | Completed |
| Stage 5 | Gemini Reasoning and Prompt Specifications | Completed |
| Stage 6 | Pipeline Assessment Intelligence Integration Design | Completed |
| Stage 7 | Implementation, Testing & Production Validation | Next |

**Final Architecture Decision**

Competitive Intelligence is an optional, subscription-eligible, opportunity-level intelligence capability embedded within RevOS Pipeline Assessment.

It provides specialized competitor intelligence through five pages and eight logical Gemini reasoning workflows.

When activated and eligible, its validated outputs enrich the existing Pipeline Assessment reasoning process alongside SWOT and Value Engineering.

The existing Pipeline Assessment engine retains full ownership of the final integrated Winning Strategy and Recommended Actions.

This architecture preserves RevOS's existing intelligence framework while adding a deeper, evidence-grounded competitive dimension to opportunity assessment and strategy development.