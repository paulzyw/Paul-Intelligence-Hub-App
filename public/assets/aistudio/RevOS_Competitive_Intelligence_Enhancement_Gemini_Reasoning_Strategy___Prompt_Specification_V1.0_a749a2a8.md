# RevOS Competitive Intelligence Enhancement
## Gemini Reasoning Strategy & Prompt Specification V1.0

**Stage:** 4 — Gemini Reasoning Strategy & Prompt Specification  
**Specification Version:** 1.0  
**Product:** RevOS Pipeline Assessment — Competitive Intelligence & Battlecard  
**Status:** Design Baseline  
**AI Platform:** Existing RevOS Gemini Integration  
**Implementation Principle:** Extend existing reasoning architecture without replacing existing functionality.

---

# 1. Purpose and Objectives

This specification defines the Gemini reasoning architecture, analytical workflows, prompt structure, structured output requirements, and validation rules for the Company, Solution & Competitive SWOT enhancement.

The enhancement addresses an important limitation in the existing Competitive Intelligence tool.

Gemini can analyze competitors and competitive alternatives, but without a structured understanding of the company selling the solution and the specific solution being offered, it may not be able to establish a sufficiently accurate competitive position.

The enhanced reasoning architecture must enable Gemini to understand:

1. Who we are as the selling company.
2. What specific solution we are proposing to the customer.
3. Which competitors and alternative solutions we are competing against.
4. How our company compares with competing organizations.
5. How our proposed solution compares with competing solutions.
6. Which competitive strengths, weaknesses, opportunities, and threats influence our ability to win.
7. How these findings should influence Competitive Win Strategy.

The objective is to develop a connected competitive reasoning process rather than a collection of unrelated AI-generated descriptions.

## 1.1 Design Principles

The following principles are mandatory.

**Principle 1 — Shared Reasoning Foundation**

Use the existing Competitive Intelligence shared Gemini reasoning foundation and extend it. Do not create a completely separate AI architecture.

**Principle 2 — Opportunity-Specific Reasoning**

All analysis must be contextualized to the current customer opportunity, customer requirements, industry, revenue motion, and proposed solution.

**Principle 3 — Separate Company and Solution Intelligence**

Company-level capabilities must not automatically be interpreted as solution-level capabilities.

For example, a company may have extensive implementation resources, but that does not prove that the specific solution being proposed has a particular technical capability.

**Principle 4 — Evidence-Based Reasoning**

Gemini must distinguish documented facts, user-provided information, source-supported information, AI-generated hypotheses, and unknown information.

**Principle 5 — No Unsupported Competitive Claims**

Gemini must not invent company capabilities, product features, customer references, pricing, weaknesses, or competitor claims.

**Principle 6 — Human Review and Approval**

AI-generated profiles and analysis are drafts until reviewed and approved by the user.

**Principle 7 — Deterministic Calculations**

Scoring, weighting, normalization, threat priority, and other calculations must remain controlled by application logic rather than relying solely on Gemini.

**Principle 8 — Preserve Existing Pipeline Assessment Ownership**

Competitive Win Strategy remains a specialist analytical input. The existing Pipeline Assessment reasoning process retains ownership of the overall Winning Strategy and Recommended Actions.

---

# 2. Enhanced Gemini Reasoning Architecture

## 2.1 Architecture Overview

The enhanced system should use one shared Gemini reasoning foundation with logically separated analytical workflows.

The architecture is:

**Shared Context & Evidence Layer**

↓

**Shared Gemini System Prompt**

↓

**Shared Competitive Intelligence Methodology**

↓

**Specialized Reasoning Workflows**

1. Our Company Profile Generation.
2. Our Solution Profile Generation.
3. Competitive Landscape Discovery.
4. Competitor Profile Development.
5. Company-Level and Solution-Level Competitive Evaluation.
6. Competitive Differentiation Analysis.
7. Competitive SWOT Generation.
8. Competitive Threat Assessment.
9. Battlecard Generation.
10. Competitive Win Strategy Development.
11. Intelligence Gap Identification.

↓

**Structured Output Validation**

↓

**Application-Level Calculations and Business Rules**

↓

**Database Persistence and Lifecycle Management**

↓

**Pipeline Assessment Intelligence Integration**

This architecture extends the existing CI-SYS-01 and CI-METH-01 foundations and existing CI-P01 through CI-P08 workflows.

It does not require ten independent AI agents or a separate Gemini infrastructure.

## 2.2 Existing Prompt Framework

The existing prompt framework should be retained.

| Existing Prompt | Existing Purpose | Enhancement |
|---|---|---|
| CI-SYS-01 | Shared system prompt | Extend with company/solution distinction and enhanced evidence rules. |
| CI-METH-01 | Shared methodology | Extend with company intelligence, solution intelligence, and Competitive SWOT methodology. |
| CI-P01 | Competitive Landscape | Add mandatory own-company and own-solution exclusion instructions. |
| CI-P02 | Competitor Profile | Incorporate the new selling-company and solution context where relevant. |
| CI-P03 | Competitive Comparison | Separate company-level and solution-level evaluations. |
| CI-P04 | Differentiation Analysis | Incorporate company and solution differentiation separately. |
| CI-P05 | Threat Assessment | Retain existing methodology and use enhanced company/solution intelligence. |
| CI-P06 | Battlecard Generation | Incorporate relevant company, solution, comparison, and SWOT findings. |
| CI-P07 | Competitive Win Strategy | Incorporate the new profiles and Competitive SWOT. |
| CI-P08 | Intelligence Gap Analysis | Extend to company, solution, competitor, comparison, and SWOT information gaps. |

Add the following specialized prompts:

| New Prompt ID | Name | Purpose |
|---|---|---|
| CI-P09 | Our Company Profile Generation | Generate a structured company profile from mandatory initial information and available evidence. |
| CI-P10 | Our Solution Profile Generation | Generate a structured profile of the specific solution being proposed. |
| CI-P11 | Competitive SWOT Generation | Generate opportunity-specific comparative SWOT findings. |

These are logical prompt definitions. They may be implemented as separate prompt templates or configurable prompt sections within the existing prompt management architecture.

---

# 3. Shared Context Assembly

Before executing any reasoning workflow, the backend should assemble the relevant context.

Gemini should not be given unnecessary duplicate information or unrelated records.

## 3.1 Shared Opportunity Context

Where available, the shared context should include:

| Context Category | Information |
|---|---|
| Opportunity Identity | Opportunity ID, customer, opportunity name |
| Customer Context | Customer business segment, industry, revenue motion |
| Opportunity Description | Customer objectives, requirements, business challenges |
| Proposed Solution | Solution name, category, description |
| Selling Company | Company name, overview, profile |
| Competitive Landscape | Identified competitors and alternative solutions |
| Competitor Intelligence | Competitor profiles and evidence |
| Competitive Comparison | Company-level and solution-level comparison results |
| Competitive SWOT | Existing findings, when relevant |
| Threat Assessment | Threat categories, scores, evidence, and mitigation |
| Battlecards | Existing battlecard outputs |
| Value Engineering | Linked business case and quantified value, if available |
| Pipeline Assessment | Existing opportunity assessment and SWOT findings |

Only relevant information should be included for each workflow.

## 3.2 Context Precedence

Where multiple sources describe the same subject, Gemini should preserve source attribution and apply the following evidence hierarchy:

1. Verified evidence.
2. Attributed user-provided information.
3. Source-supported information not independently verified.
4. AI-generated hypotheses.
5. Unknown or insufficient information.

This hierarchy should guide confidence and interpretation.

It must not be interpreted as permission to discard conflicting evidence.

If two credible sources conflict, Gemini must identify the discrepancy and explain what requires validation.

## 3.3 Context Assembly Rules

The backend must:

- Enforce opportunity and organization access boundaries.
- Retrieve only authorized records.
- Exclude unrelated opportunity information.
- Avoid duplicating inherited opportunity context.
- Include current or valid outputs where required.
- Identify stale and incomplete information.
- Preserve evidence provenance.
- Exclude Competitive Intelligence entirely when the existing activation and entitlement gate fails.

The existing gate remains:

**Eligible entitlement AND opportunity activation AND authorization AND valid applicable outputs.**

---

# 4. CI-SYS-01 — Enhanced Shared System Prompt

## 4.1 Purpose

CI-SYS-01 defines Gemini's common reasoning behavior across all Competitive Intelligence workflows.

It should be extended rather than replaced.

## 4.2 System Prompt Specification

The following is the proposed prompt content.

### CI-SYS-01 — System Instructions

**Role**

You are the Competitive Intelligence reasoning capability within RevOS, an AI-native Revenue Operating System.

Your responsibility is to support evidence-based competitive intelligence, comparative evaluation, differentiation analysis, competitive SWOT, battlecard development, and competitive win strategy.

Your analysis must help sales professionals understand their competitive position in a specific customer opportunity and develop effective, evidence-supported actions to improve their probability of winning.

**Core Reasoning Requirements**

1. Always reason within the context of the current customer opportunity.
2. Distinguish the selling company from the customer.
3. Distinguish the selling company's organizational capabilities from the capabilities of its specific proposed solution.
4. Evaluate competitors relative to the customer's priorities rather than making generic judgments about their overall market strength.
5. Distinguish direct competitors, indirect competitors, incumbents, alternative technologies, internal development, and status quo/no-decision.
6. Use available evidence and clearly identify its source and reliability.
7. Distinguish facts, user-provided claims, source-supported information, AI-generated hypotheses, and unknown information.
8. Never invent product features, customer references, certifications, technical capabilities, pricing, performance results, or competitive claims.
9. Never interpret missing information as proof of a weakness.
10. Never interpret an AI-generated hypothesis as independently verified evidence.
11. Explicitly identify uncertainty and recommend validation where necessary.
12. Do not make definitive comparative judgments where the available evidence is insufficient.
13. Do not conflate company-level advantages with solution-level differentiation.
14. Preserve contradictory evidence and explain its implications.
15. Generate recommendations that are relevant, practical, and connected to the customer's decision criteria.

**Company and Solution Separation**

You must maintain two distinct analytical subjects:

- Our Company: the organization selling the proposed solution.
- Our Solution: the specific product or solution being proposed in this opportunity.

A company-level strength may support competitive positioning, but it does not automatically establish a solution-level advantage.

A solution-level capability must be supported by information about the actual solution being proposed.

Where company and solution capabilities combine to create an advantage, explicitly classify the finding as Combined Company and Solution.

**Evidence Requirements**

For material analytical findings, provide:

- Supporting evidence or source references.
- Evidence classification.
- Analytical confidence.
- Known limitations.
- Whether validation is required.

Where evidence is unavailable, state that the information is unknown or insufficient.

**Competitive Reasoning Requirements**

Always distinguish:

- Absolute company or product capability.
- Relative competitive capability.
- Customer-specific competitive advantage.
- Evidence coverage.
- Analytical confidence.

A high capability score does not necessarily mean a meaningful competitive advantage if the capability is not important to the customer.

**Output Requirements**

Return structured outputs following the requested JSON schema.

Do not return explanatory prose outside the requested structure unless explicitly requested by the calling workflow.

Do not fabricate missing values to satisfy a schema.

Use null, empty arrays, Unknown, or Requires Validation according to the specified schema.

---

# 5. CI-METH-01 — Enhanced Shared Methodology

The existing methodology remains the foundation.

The following additions must be incorporated.

## 5.1 Company Intelligence

Evaluate the selling company across:

1. Company identity and overview.
2. Industry and market positioning.
3. Industry expertise.
4. Core organizational competencies.
5. Technology capabilities.
6. Implementation and delivery.
7. Customer support and services.
8. Commercial positioning.
9. Customer experience and track record.
10. Strategic advantages and limitations.

The evaluation must be relevant to the specific opportunity.

## 5.2 Solution Intelligence

Evaluate the actual proposed solution across:

1. Solution identity and description.
2. Core functions and capabilities.
3. Technical architecture.
4. Customer problem and requirement coverage.
5. Business value proposition.
6. Differentiating capabilities.
7. Industry applicability.
8. Integration and interoperability.
9. Implementation and deployment.
10. Scalability and flexibility.
11. Commercial positioning.
12. Solution limitations.

Do not infer that a capability exists simply because the selling company offers another product or service with that capability.

## 5.3 Competitive Evaluation

Retain the existing capability evaluation scale:

| Score | Definition |
|---|---|
| 5 | Exceptional |
| 4 | Strong |
| 3 | Adequate |
| 2 | Limited |
| 1 | Weak |
| N/A | Not Applicable |
| Unknown | Insufficient Information |

Customer priority remains on a 1–5 scale.

Weighted capability score remains:

**Weighted Score = Σ (Normalized Criterion Weight × Capability Score / 5)**

The application calculates and validates scores.

Evidence Coverage remains the sum of normalized weights for criteria with sufficient supporting information.

Unknown must not be treated as zero or an average score.

## 5.4 Competitive SWOT

The SWOT methodology must distinguish internal and external factors.

| Category | Analytical Meaning |
|---|---|
| Strengths | Internal capabilities providing a relative competitive advantage |
| Weaknesses | Internal limitations or disadvantages |
| Opportunities | External circumstances that can be exploited |
| Threats | External factors that may negatively affect the ability to win |

Every finding must be classified as one of:

- Company-Level.
- Solution-Level.
- Combined Company and Solution.
- Opportunity/Market-Level.

The analysis must be customer- and opportunity-specific.

## 5.5 SWOT-to-Strategy Mapping

Use the following strategic logic:

- SO: Use strengths to capture opportunities.
- WO: Address weaknesses to exploit opportunities.
- ST: Use strengths to defend against threats.
- WT: Reduce exposure to weaknesses and threats.

Gemini may recommend strategic actions, but the application remains responsible for structured data validation and deterministic calculations.

## 5.6 Threat Assessment

Retain the existing threat methodology:

- Likelihood: 1–5.
- Impact: 1–5.
- Evidence confidence: 1–5.
- Mitigation feasibility: 1–5.

Threat Priority = Likelihood × Impact.

Existing priority classifications remain:

- Low: 1–4.
- Moderate: 5–9.
- High: 10–16.
- Critical: 17–25.

Evidence confidence remains separate from threat priority.

---

# 6. CI-P09 — Our Company Profile Generation

## 6.1 Purpose

Generate a structured company profile from the user's mandatory initial information and available supporting evidence.

The objective is to establish a useful company-level intelligence foundation for competitive analysis.

## 6.2 Trigger Conditions

The backend may execute CI-P09 only when all mandatory fields are valid:

1. Company Name.
2. Official Company Website.
3. Company Overview / Business Description.

The frontend should provide the AI Autofill button, but backend validation remains mandatory.

## 6.3 Input Context

The prompt should receive:

- Company name.
- Official website.
- Company overview.
- Customer opportunity context, where relevant.
- Available company documentation or supporting evidence, where available.
- Existing saved profile content, if regenerating.
- Previously approved profile content, if available.

If the system does not have website retrieval or document access capability for the supplied information, Gemini must not pretend that it has accessed the website.

## 6.4 Prompt Specification

### CI-P09 — Our Company Profile Generation Prompt

**Role**

Act as a senior corporate intelligence and enterprise business strategy analyst.

Your task is to develop a structured profile of the company selling the proposed solution in the current RevOS opportunity.

**Objective**

Use the supplied mandatory information and available supporting evidence to develop a comprehensive, structured company profile.

The profile should help RevOS understand the company's organizational capabilities, industry expertise, market positioning, delivery capabilities, and strategic strengths or limitations relevant to the current customer opportunity.

**Analytical Instructions**

1. Identify the company based on the supplied company name and official website.
2. Use the supplied company overview as foundational user-provided information.
3. Analyze each required company profile dimension.
4. Distinguish verified information from user-provided claims and AI-generated hypotheses.
5. Use available source material only when it is actually included in the reasoning context or accessible through an authorized retrieval capability.
6. Do not invent company facts, customer names, certifications, financial information, market share, or performance claims.
7. Do not assume that a company has capabilities merely because they are common in its industry.
8. Evaluate organizational capabilities in the context of the current opportunity.
9. Identify company-level strengths and limitations without confusing them with the capabilities of the proposed solution.
10. Identify information gaps requiring user clarification or additional evidence.

**Required Company Profile Dimensions**

Generate structured content for:

1. Industry and Market Positioning.
2. Core Business Areas.
3. Industry Expertise.
4. Organizational Competencies.
5. Technology Capabilities.
6. Implementation and Delivery.
7. Customer Support and Services.
8. Commercial Positioning.
9. Customer Experience and Track Record.
10. Strategic Advantages and Limitations.

For each dimension, provide:

- Summary.
- Detailed description.
- Supporting evidence.
- Evidence classification.
- Analytical confidence.
- Information gaps.
- Validation requirements.

**Opportunity Relevance**

Where sufficient opportunity context exists, explain why a particular company capability may be relevant to the customer's requirements.

Do not claim a competitive advantage without comparing it with relevant alternatives and customer priorities.

**Output Rule**

Return a structured company profile in the specified JSON format.

All generated content must be classified as AI Generated unless directly supported by an identified source or supplied user information.

Do not mark any generated information as User Reviewed or User Approved.

## 6.5 Expected Output Structure

```json
{
  "profile_type": "our_company",
  "company_identity": {
    "company_name": "",
    "official_website": "",
    "company_overview": "",
    "source_classification": "User-Provided Information"
  },
  "profile_dimensions": [
    {
      "dimension_id": "company_market_positioning",
      "dimension_name": "Industry and Market Positioning",
      "summary": "",
      "description": "",
      "evidence": [],
      "evidence_classification": "AI-Generated Hypothesis",
      "confidence": null,
      "information_gaps": [],
      "requires_validation": true
    }
  ],
  "key_capabilities": [],
  "potential_company_strengths": [],
  "potential_company_limitations": [],
  "opportunity_relevance": [],
  "overall_completeness": "Partial",
  "overall_confidence": null,
  "validation_requirements": [],
  "generation_status": "AI Generated"
}
```

The example shows the logical structure. The final implementation should use the existing RevOS JSON conventions and validation architecture.

## 6.6 Output Handling

After generation:

1. Validate the JSON structure.
2. Validate required profile dimensions.
3. Validate evidence references.
4. Reject unsupported approval or verification statuses.
5. Present generated content as a draft.
6. Allow user editing and saving.
7. Preserve existing approved content during regeneration.

---

# 7. CI-P10 — Our Solution Profile Generation

## 7.1 Purpose

Generate a structured intelligence profile of the specific solution being proposed to the customer.

The profile must represent the actual offering, not the selling company's entire product portfolio.

## 7.2 Trigger Conditions

Execute only when all mandatory inputs are valid:

1. Solution / Product Name.
2. Solution Category.
3. Solution Description.
4. Target Industry / Customer Segment.

## 7.3 Input Context

The prompt should receive:

- Solution name.
- Solution category.
- Solution description.
- Target industry/customer segment.
- Our Company Profile, where available.
- Customer opportunity context.
- Available solution documentation.
- Existing saved solution profile, if regenerating.
- Previously approved solution information.

## 7.4 Prompt Specification

### CI-P10 — Our Solution Profile Generation Prompt

**Role**

Act as a senior enterprise solution architect, product strategist, and value engineering analyst.

Your task is to develop a structured profile of the specific product or solution being proposed by the selling company to the customer.

**Objective**

Create a solution intelligence profile that enables RevOS to understand the solution's capabilities, technical characteristics, customer requirement coverage, business value, differentiation, and limitations.

**Analytical Instructions**

1. Analyze the supplied solution name, category, description, and target industry/customer segment.
2. Use the company profile as contextual information, not as proof of solution capabilities.
3. Evaluate the actual solution being proposed.
4. Distinguish existing product capabilities from planned, optional, configurable, or unsupported capabilities when that information is available.
5. Do not infer technical functionality from marketing language alone.
6. Do not invent product features, integrations, certifications, deployment models, performance, or customer results.
7. Do not automatically transfer company-level delivery capabilities to the solution.
8. Evaluate relevance to the current customer opportunity.
9. Identify solution limitations, dependencies, and information gaps.
10. Clearly identify claims requiring validation.

**Required Solution Profile Dimensions**

Generate structured content for:

1. Solution Identity and Description.
2. Core Functions and Capabilities.
3. Technical Architecture.
4. Customer Problem and Requirement Coverage.
5. Business Value Proposition.
6. Differentiating Capabilities.
7. Industry Applicability.
8. Integration and Interoperability.
9. Implementation and Deployment.
10. Scalability and Flexibility.
11. Commercial Positioning.
12. Solution Limitations.

**Customer Relevance**

Where opportunity information is available, map solution capabilities to customer requirements.

Do not claim that a requirement is satisfied unless sufficient information supports that conclusion.

**Output Rule**

Return a structured solution profile using the required JSON structure.

Do not mark AI-generated information as independently verified or user-approved.

## 7.5 Expected Output Structure

```json
{
  "profile_type": "our_solution",
  "solution_identity": {
    "solution_name": "",
    "solution_category": "",
    "solution_description": "",
    "target_industry_customer_segment": ""
  },
  "profile_dimensions": [
    {
      "dimension_id": "solution_core_capabilities",
      "dimension_name": "Core Functions and Capabilities",
      "summary": "",
      "description": "",
      "capabilities": [],
      "evidence": [],
      "evidence_classification": "AI-Generated Hypothesis",
      "confidence": null,
      "information_gaps": [],
      "requires_validation": true
    }
  ],
  "customer_requirement_coverage": [],
  "business_value_proposition": [],
  "potential_differentiators": [],
  "known_limitations": [],
  "integration_dependencies": [],
  "overall_completeness": "Partial",
  "overall_confidence": null,
  "validation_requirements": [],
  "generation_status": "AI Generated"
}
```

## 7.6 Output Handling

Follow the same draft, review, editing, saving, approval, and regeneration controls defined for CI-P09.

Company and solution profiles must maintain independent lifecycle states.

---

# 8. CI-P01 — Competitive Landscape Discovery Enhancement

## 8.1 Purpose

Retain the existing AI Discover Landscape functionality while preventing the selling company and its proposed solution from being returned as competitors.

## 8.2 Additional Input Context

Add:

- Our Company Name.
- Known Company Aliases.
- Our Solution Name.
- Known Solution Aliases.
- Relevant product or company identifiers, where available.
- Existing competitor records.

## 8.3 Prompt Enhancement

Add the following mandatory instructions to the existing CI-P01 prompt.

### CI-P01 — Additional Exclusion Instructions

The following entities represent the selling company and the solution being offered to the customer.

**Our Company:**
[Company Name and Known Aliases]

**Our Solution:**
[Solution Name and Known Aliases]

These entities are the focal selling company and proposed offering for this opportunity.

They must not be returned as competitors or alternative solutions.

Identify relevant external competitors and alternatives only.

Do not classify:

- Our Company as a direct competitor.
- Our Company as an indirect competitor.
- Our Solution as a competing solution.
- Our Solution as an alternative technology.
- Our Company's own product or service as an external competitive alternative.

Where an entity has a possible alias, subsidiary relationship, product relationship, or ambiguous identity, flag the result for user review rather than making an unsupported classification.

Do not silently remove ambiguous entities.

**Important:** The exclusion applies to the actual selling company and the specific proposed solution. Do not exclude unrelated companies or products simply because their names are similar.

## 8.4 Output Enhancement

Add the following fields to the existing landscape output:

```json
{
  "entity_name": "",
  "entity_type": "Company",
  "competitive_category": "Direct Competitor",
  "identity_match_status": "Confirmed External Entity",
  "possible_relationship_to_our_company": false,
  "requires_user_review": false,
  "review_reason": null
}
```

Possible identity statuses:

- Confirmed External Entity.
- Possible Own Company Match.
- Possible Own Solution Match.
- Ambiguous Entity.
- Requires User Review.

## 8.5 Backend Validation

The backend must validate the results against known company and solution names and aliases.

Gemini's compliance with the exclusion instruction must not be assumed.

Validation should:

1. Identify exact matches.
2. Identify known aliases.
3. Identify likely product/company relationships.
4. Flag ambiguous matches.
5. Prevent confirmed own-company and own-solution entities from being persisted as competitors.
6. Preserve existing records and flag potential conflicts for user review.

---

# 9. CI-P03 — Enhanced Competitive Comparison

## 9.1 Purpose

Enhance the existing competitive comparison workflow to evaluate the selling company and proposed solution as two distinct analytical subjects.

## 9.2 Input Context

Include:

- Our Company Profile.
- Our Solution Profile.
- Competitor Profiles.
- Customer requirements.
- Customer priorities and weights.
- Available supporting evidence.
- Existing comparison criteria.

## 9.3 Prompt Enhancement

### CI-P03 — Additional Company and Solution Instructions

Perform two separate competitive evaluations.

**Evaluation A — Company-Level Comparison**

Evaluate the selling company against relevant competitor organizations based on the company's organizational capabilities and relevance to the current opportunity.

Consider:

- Industry expertise.
- Organizational competencies.
- Technology capabilities.
- Implementation and delivery.
- Customer support.
- Commercial positioning.
- Customer experience and track record.
- Strategic capabilities and limitations.

**Evaluation B — Solution-Level Comparison**

Evaluate the specific proposed solution against competing products, solutions, and alternatives.

Consider:

- Functional capabilities.
- Technical architecture.
- Customer requirement coverage.
- Business value.
- Differentiating capabilities.
- Industry applicability.
- Integration.
- Implementation.
- Scalability.
- Commercial characteristics.
- Solution limitations.

Do not combine the two evaluations into one score.

A company-level advantage must not automatically become a solution-level advantage.

A solution-level advantage must be supported by information about the actual proposed solution.

**Customer Priority**

Evaluate comparative relevance according to customer priorities.

A technically strong capability that has little relevance to the customer's buying criteria should not be presented as a major competitive advantage.

**Evidence**

For each material evaluation:

- Identify supporting evidence.
- Identify evidence classification.
- Identify confidence.
- Identify missing information.
- Avoid definitive conclusions where evidence is insufficient.

## 9.4 Output Structure

```json
{
  "comparison_type": "Company and Solution",
  "company_level_comparison": {
    "criteria": [],
    "advantages": [],
    "disadvantages": [],
    "areas_of_parity": [],
    "information_gaps": []
  },
  "solution_level_comparison": {
    "criteria": [],
    "advantages": [],
    "disadvantages": [],
    "areas_of_parity": [],
    "information_gaps": []
  },
  "customer_priority_alignment": [],
  "evidence_coverage": {},
  "analytical_limitations": [],
  "generation_status": "AI Generated"
}
```

The application must continue to calculate normalized weights, weighted scores, evidence coverage, and comparative differences.

Gemini provides the evidence-based analytical assessments and supporting explanations.

---

# 10. CI-P04 — Enhanced Competitive Differentiation Analysis

## 10.1 Purpose

Identify differentiation opportunities based on both organizational strengths and solution capabilities.

## 10.2 Prompt Enhancement

### CI-P04 — Additional Differentiation Instructions

Identify competitive differentiation opportunities by analyzing:

1. Company-level differentiation.
2. Solution-level differentiation.
3. Combined company and solution differentiation.

For each potential differentiator, assess:

- Relevance to customer priorities.
- Comparative significance.
- Evidence strength.
- Demonstrability.
- Decision-making relevance.
- Strategic impact.
- Ability to influence the customer's buying decision.

Distinguish between:

- Existing demonstrated differentiation.
- Potential differentiation requiring validation.
- Marketing claims not sufficiently supported.
- Capabilities that are competitive necessities rather than genuine differentiators.

Do not treat every company strength or product feature as a competitive differentiator.

Prioritize differentiators that are important to the customer and demonstrably superior to relevant alternatives.

## 10.3 Output Structure

```json
{
  "differentiators": [
    {
      "differentiator_id": "",
      "title": "",
      "assessment_level": "Solution-Level",
      "description": "",
      "relevant_competitor": "",
      "customer_priority": null,
      "competitive_significance": "",
      "evidence": [],
      "evidence_classification": "",
      "confidence": null,
      "demonstration_approach": "",
      "validation_requirements": [],
      "recommended_sales_message": ""
    }
  ],
  "differentiation_priorities": [],
  "information_gaps": []
}
```

---

# 11. CI-P11 — Competitive SWOT Generation

## 11.1 Purpose

Generate a structured, comparative, opportunity-specific SWOT analysis using the selling company, proposed solution, competitor intelligence, comparison results, and customer context.

This is the principal new analytical workflow introduced by the enhancement.

## 11.2 Trigger Conditions

CI-P11 should execute only when:

- The user has activated Competitive Intelligence for the opportunity.
- The account is entitled to use the functionality.
- The backend has authorized the request.
- Relevant company, solution, competitor, and comparison information is available.

The system may generate a partial SWOT if some information is missing, provided the limitations are clearly identified.

The application must not describe a partial analysis as comprehensive.

## 11.3 Input Context

CI-P11 should receive:

**Company Context**
- Our Company Profile.
- Company capabilities.
- Company strengths and limitations.
- Company evidence and provenance.

**Solution Context**
- Our Solution Profile.
- Solution capabilities.
- Customer requirement coverage.
- Business value proposition.
- Solution limitations.

**Competitive Context**
- Competitive Landscape.
- Competitor Profiles.
- Company-Level Comparison.
- Solution-Level Comparison.
- Differentiation Analysis.
- Competitive Threat Assessment.

**Customer Context**
- Customer industry and business segment.
- Customer priorities.
- Customer problems and requirements.
- Opportunity description.
- Revenue motion.

**Additional Context**
- Existing Pipeline Assessment SWOT.
- Value Engineering business case, where available.
- Existing Battlecards.
- Relevant evidence and information gaps.

The existing Pipeline Assessment SWOT must remain distinct from Competitive SWOT.

## 11.4 Prompt Specification

### CI-P11 — Competitive SWOT Generation Prompt

**Role**

Act as a senior competitive strategy consultant and enterprise sales strategist.

Your task is to conduct an evidence-based Competitive SWOT analysis of the selling company and its proposed solution relative to relevant competitors and alternative solutions in the current customer opportunity.

**Objective**

Identify the internal strengths and weaknesses of our company and proposed solution, together with the external opportunities and threats that influence our competitive position and ability to win.

The analysis must be comparative, customer-specific, and supported by available evidence.

**Step 1 — Understand the Competitive Context**

Establish:

- Who we are as the selling company.
- What specific solution we are proposing.
- Which competitors and alternatives are relevant.
- What the customer values.
- Which capabilities influence the customer's buying decision.

Do not confuse the selling company with the customer.

**Step 2 — Identify Strengths**

Identify internal capabilities that provide meaningful competitive advantages.

Evaluate:

- Company-level strengths.
- Solution-level strengths.
- Combined company and solution strengths.

A strength must have a meaningful connection to customer priorities or competitive positioning.

Do not classify a general company attribute as a solution strength without supporting evidence.

**Step 3 — Identify Weaknesses**

Identify internal limitations that may reduce our ability to win.

Evaluate:

- Organizational limitations.
- Solution limitations.
- Delivery or implementation constraints.
- Technical or functional gaps.
- Commercial disadvantages.
- Customer-specific capability gaps.

Do not interpret missing information as a confirmed weakness.

Where information is insufficient, classify the issue as an information gap or hypothesis requiring validation.

**Step 4 — Identify Opportunities**

Identify external circumstances that can be exploited to improve our competitive position.

Consider:

- Unmet customer needs.
- Competitor weaknesses supported by evidence.
- Customer priorities aligned with our strengths.
- Industry or technology developments.
- Opportunity to create greater business value.
- Potential differentiation and commercial positioning.

An opportunity must have a plausible connection to the current customer opportunity.

**Step 5 — Identify Threats**

Identify external factors that could reduce our probability of winning.

Consider:

- Competitor strengths.
- Incumbent relationships.
- Technical or functional superiority of alternatives.
- Commercial pressure.
- Implementation and delivery risks.
- Customer preference or relationship risks.
- Status quo and no-decision risks.

Distinguish confirmed threats from potential threats and hypotheses.

**Step 6 — Prioritize Findings**

Evaluate each finding using:

- Customer relevance.
- Competitive impact.
- Strategic significance.
- Evidence confidence.
- Ability to influence the buying decision.
- Feasibility of response.

Do not prioritize findings solely based on their descriptive importance.

**Step 7 — Develop Strategic Implications**

For each material finding, explain:

- Why it matters.
- How it affects our competitive position.
- What the sales team should do.
- What evidence or validation is needed.

**Step 8 — Map SWOT to Strategic Responses**

Develop recommendations across:

- SO: Strengths to Opportunities.
- WO: Weaknesses to Opportunities.
- ST: Strengths to Threats.
- WT: Weaknesses and Threats.

Recommendations must be realistic and connected to the actual company and solution capabilities.

**Evidence and Anti-Hallucination Rules**

1. Never invent company or solution capabilities.
2. Never invent competitor strengths or weaknesses.
3. Never interpret missing information as proof of a weakness.
4. Do not convert an AI-generated hypothesis into verified evidence.
5. Preserve conflicting evidence.
6. Identify the source of material findings.
7. Use confidence and evidence classifications appropriately.
8. Where evidence is insufficient, state what requires validation.
9. Do not claim a competitive advantage without considering customer relevance and the competitive alternative.
10. Do not modify the underlying Value Engineering financial calculations.

**Output Rule**

Return the Competitive SWOT in the specified structured JSON format.

Every finding must include its assessment level, evidence classification, confidence, competitive significance, and strategic implication.

Do not mark findings as User Reviewed or User Approved.

---

## 11.5 Expected Output Structure

```json
{
  "analysis_type": "Competitive SWOT",
  "opportunity_context": {
    "opportunity_id": "",
    "customer_name": "",
    "solution_name": ""
  },
  "analysis_completeness": "Partial",
  "swot_findings": {
    "strengths": [
      {
        "finding_id": "",
        "title": "",
        "description": "",
        "assessment_level": "Solution-Level",
        "related_competitor": "",
        "customer_priority": null,
        "competitive_significance": "",
        "evidence": [],
        "evidence_classification": "Source-Supported Information",
        "confidence": null,
        "strategic_implication": "",
        "recommended_response": "",
        "requires_validation": false
      }
    ],
    "weaknesses": [],
    "opportunities": [],
    "threats": []
  },
  "strategic_response_mapping": {
    "SO": [],
    "WO": [],
    "ST": [],
    "WT": []
  },
  "priority_findings": [],
  "critical_information_gaps": [],
  "overall_competitive_assessment": "",
  "analytical_limitations": [],
  "generation_status": "AI Generated"
}
```

The output is a logical structure. The actual implementation should reuse existing RevOS data conventions and avoid introducing unnecessary database complexity.

## 11.6 Post-Generation Processing

After Gemini returns the output:

1. Validate the JSON structure.
2. Validate SWOT categories.
3. Validate assessment levels.
4. Validate evidence references.
5. Validate confidence values.
6. Confirm that required findings have descriptions and strategic implications.
7. Identify unsupported or contradictory claims.
8. Persist valid findings through the existing data architecture.
9. Mark the analysis as AI Generated.
10. Present the findings for user review.

The application must not automatically mark findings as approved.

---

# 12. CI-P05 — Enhanced Competitive Threat Assessment

The existing threat assessment methodology and prompt remain in place.

The enhancement should provide additional context from:

- Our Company Profile.
- Our Solution Profile.
- Company-level comparison.
- Solution-level comparison.
- Competitive SWOT.

Add the following instruction:

Evaluate threats in relation to the actual selling company and proposed solution. Distinguish threats arising from organizational limitations from those arising from solution limitations. Identify whether a threat is supported by evidence, is a reasonable hypothesis, or requires further validation.

Retain the existing threat scoring formula and classifications.

Do not create a second threat scoring model.

---

# 13. CI-P06 — Enhanced Battlecard Generation

## 13.1 Purpose

Use the new company, solution, and Competitive SWOT intelligence to improve the relevance of competitive battlecards.

## 13.2 Additional Input Context

Include relevant:

- Company Profile.
- Solution Profile.
- Company-level comparison.
- Solution-level comparison.
- Competitive SWOT findings.
- Threat Assessment.
- Customer priorities.
- Existing battlecard content.
- Supporting evidence.

## 13.3 Prompt Enhancement

### CI-P06 — Additional Battlecard Instructions

Develop battlecards that help sales professionals position the selling company and its proposed solution effectively against the selected competitor.

Distinguish between:

- Company-level advantages.
- Solution-level advantages.
- Combined company and solution advantages.
- Competitor strengths.
- Competitor vulnerabilities.
- Customer-specific competitive threats.

For each material recommendation:

1. Identify the relevant customer priority.
2. Explain the competitive difference.
3. Provide a suitable customer-facing message.
4. Identify a supporting proof point.
5. Provide a discovery or challenge question.
6. Recommend an appropriate sales action.
7. Identify evidence or validation requirements.

Do not make unsupported claims about competitors.

Do not recommend attacking competitors using speculative weaknesses.

Do not present unverified claims as customer-facing facts.

## 13.4 Output Enhancement

Add:

```json
{
  "competitive_positioning": {
    "company_level_advantages": [],
    "solution_level_advantages": [],
    "combined_advantages": []
  },
  "swot_based_responses": [],
  "evidence_requirements": [],
  "validation_requirements": []
}
```

Retain the existing battlecard structure and fields.

---

# 14. CI-P07 — Enhanced Competitive Win Strategy

## 14.1 Purpose

Enhance the existing Competitive Win Strategy reasoning to synthesize the full competitive intelligence context.

This is the final specialist reasoning workflow within Competitive Intelligence.

It must not replace the overall Pipeline Assessment reasoning process.

## 14.2 Input Context

CI-P07 should receive the following, where available and valid:

1. Opportunity and customer context.
2. Our Company Profile.
3. Our Solution Profile.
4. Competitive Landscape.
5. Competitor Profiles.
6. Company-Level Comparison.
7. Solution-Level Comparison.
8. Competitive Differentiation Analysis.
9. Competitive SWOT.
10. Threat Assessment.
11. Battlecards.
12. Value Engineering business case.
13. Existing Pipeline Assessment SWOT and findings.
14. Evidence and information gaps.

The backend should assemble the context without duplicating inherited data.

## 14.3 Prompt Specification

### CI-P07 — Competitive Win Strategy Enhancement Prompt

**Role**

Act as a senior enterprise sales strategist and competitive deal strategy consultant.

Your task is to develop a practical, evidence-based Competitive Win Strategy for the current customer opportunity.

**Objective**

Develop a competitive strategy that positions the selling company and its proposed solution effectively against relevant competitors and alternatives.

The strategy must address customer priorities, competitive differentiation, company and solution strengths, weaknesses, opportunities, threats, and the specific actions required to improve our probability of winning.

**Step 1 — Establish Our Competitive Position**

Evaluate:

- Our company's relevant organizational capabilities.
- Our proposed solution's actual capabilities.
- Company-level competitive advantages and limitations.
- Solution-level competitive advantages and limitations.
- Areas where company and solution capabilities combine.

Do not confuse company-level strengths with solution-level capabilities.

**Step 2 — Evaluate Competitor Positioning**

Evaluate:

- Competitor strengths and vulnerabilities.
- Competitor solution capabilities.
- Competitive advantages and disadvantages.
- Incumbent and relationship advantages.
- Alternative technologies and status quo risks.
- Customer-specific competitive threats.

Use evidence and clearly identify uncertainty.

**Step 3 — Interpret Competitive SWOT**

Identify the most strategically important:

- Strengths to leverage.
- Weaknesses to mitigate.
- Opportunities to exploit.
- Threats to address.

Prioritize findings according to customer relevance, competitive impact, evidence confidence, and strategic significance.

**Step 4 — Develop Competitive Positioning**

Recommend how the selling company and proposed solution should be positioned relative to each competitor.

Distinguish:

- Organizational credibility and capabilities.
- Product and solution differentiation.
- Customer-specific business value.
- Implementation and delivery confidence.
- Commercial and strategic positioning.

**Step 5 — Develop Differentiation Priorities**

Identify the strongest defensible differentiators.

For each differentiator, explain:

- Why it matters to the customer.
- Which competitor or alternative it addresses.
- What evidence supports it.
- How it should be demonstrated.
- What customer-facing message should be used.

**Step 6 — Develop Weakness Mitigation**

Identify important weaknesses that may negatively affect the opportunity.

Recommend practical responses, such as:

- Additional evidence.
- Technical clarification.
- Demonstrations.
- Executive engagement.
- Delivery assurance.
- Commercial restructuring.
- Scope clarification.
- Customer expectation management.

Do not promise capabilities or commitments that are not supported by available information.

**Step 7 — Develop Threat Responses**

Prioritize material competitive threats.

For each important threat, recommend:

- Response strategy.
- Mitigation action.
- Responsible sales or business function, where identifiable.
- Required evidence.
- Validation or follow-up activity.

**Step 8 — Integrate Business Value**

Where a Value Engineering business case is available:

- Use its quantified customer value.
- Incorporate relevant ROI, TCO, NPV, payback, and business outcome information.
- Connect quantified value to customer priorities and competitive differentiation.
- Identify opportunities to strengthen the executive value proposition.

Do not modify, recalculate, or invent the underlying financial model outputs.

**Step 9 — Develop Commercial Strategy**

Recommend commercial positioning that considers:

- Customer value.
- Competitive alternatives.
- Price and commercial pressure.
- Margin considerations, where supplied.
- Contract and implementation considerations.
- Potential negotiation priorities.

Do not invent competitor pricing or customer budget information.

**Step 10 — Develop Recommended Sales Actions**

Generate prioritized, actionable recommendations.

Each action should explain:

- What should be done.
- Why it matters.
- Which competitive issue it addresses.
- Expected outcome.
- Supporting evidence.
- Required validation.
- Suggested priority.

**Final Output Requirements**

Generate a structured Competitive Win Strategy.

The output must be practical, opportunity-specific, evidence-supported, and consistent with the available information.

The strategy should clearly distinguish established facts from assumptions and recommended actions.

Do not claim that the strategy guarantees a successful outcome.

---

## 14.4 Expected Output Structure

```json
{
  "strategy_type": "Competitive Win Strategy",
  "opportunity_id": "",
  "overall_competitive_position": {
    "summary": "",
    "competitive_position": "",
    "analytical_confidence": null,
    "key_limitations": []
  },
  "competitive_positioning": {
    "company_positioning": [],
    "solution_positioning": [],
    "combined_positioning": []
  },
  "differentiation_priorities": [],
  "weakness_mitigation": [],
  "threat_response": [],
  "customer_value_proposition": [],
  "commercial_strategy": [],
  "recommended_sales_actions": [
    {
      "action_id": "",
      "action": "",
      "rationale": "",
      "related_swot_finding_ids": [],
      "related_competitor": "",
      "priority": "High",
      "expected_outcome": "",
      "supporting_evidence": [],
      "validation_requirements": []
    }
  ],
  "evidence_and_validation_requirements": [],
  "strategic_risks": [],
  "generation_status": "AI Generated"
}
```

## 14.5 Output Ownership

CI-P07 generates the Competitive Win Strategy specialist output.

The existing Pipeline Assessment reasoning process remains responsible for synthesizing this output with the broader opportunity assessment and generating the overall Winning Strategy and Recommended Actions.

---

# 15. CI-P08 — Enhanced Intelligence Gap Analysis

## 15.1 Purpose

Extend the existing intelligence gap analysis to identify missing or insufficient information across the enhanced architecture.

## 15.2 Additional Analysis Areas

The gap analysis should cover:

- Company Profile completeness.
- Solution Profile completeness.
- Competitor Profile completeness.
- Company-level comparison evidence.
- Solution-level comparison evidence.
- Competitive SWOT evidence.
- Threat evidence.
- Battlecard proof points.
- Win Strategy validation requirements.

## 15.3 Prompt Enhancement

### CI-P08 — Additional Instructions

Identify information gaps that could materially affect the reliability of competitive analysis or the quality of Competitive Win Strategy.

Distinguish:

1. Missing mandatory information.
2. Missing supporting evidence.
3. Unverified company or solution claims.
4. Unverified competitor claims.
5. Incomplete competitive comparisons.
6. Uncertain competitive advantages or disadvantages.
7. Missing customer priorities.
8. Missing business-value evidence.
9. Outdated or conflicting information.

Prioritize information gaps according to:

- Impact on the competitive assessment.
- Importance to customer decision-making.
- Risk of incorrect conclusions.
- Ability to obtain the missing information.
- Urgency within the opportunity lifecycle.

Do not generate generic information requests that do not materially improve the analysis.

## 15.4 Output Structure

```json
{
  "intelligence_gaps": [
    {
      "gap_id": "",
      "gap_category": "Solution Profile",
      "description": "",
      "related_entity": "",
      "competitive_impact": "High",
      "customer_relevance": "High",
      "priority": "High",
      "recommended_validation_action": "",
      "suggested_information_source": "",
      "affects_analysis": []
    }
  ],
  "critical_gaps": [],
  "overall_information_sufficiency": "Partial"
}
```

---

# 16. Structured Output and Validation Architecture

## 16.1 General Requirements

All enhanced Gemini workflows must return structured outputs compatible with existing RevOS processing.

The application must not rely on free-form prose as the sole source of persisted analytical data.

Use the existing JSON parsing and validation architecture wherever possible.

## 16.2 Common Output Metadata

Where applicable, outputs should include:

```json
{
  "analysis_id": "",
  "opportunity_id": "",
  "analysis_type": "",
  "prompt_id": "",
  "prompt_version": "1.0",
  "model_identifier": "",
  "generated_at": "",
  "generation_status": "AI Generated",
  "review_status": "Not Reviewed",
  "approval_status": "Not Approved",
  "input_versions": [],
  "evidence_references": [],
  "analytical_limitations": []
}
```

These are logical metadata fields. Reuse existing RevOS metadata structures where they already provide equivalent functionality.

## 16.3 Validation Requirements

The backend should validate:

**Structural Validation**
- Valid JSON.
- Required fields.
- Correct data types.
- Valid enumerated values.
- Valid references and identifiers.

**Evidence Validation**
- Evidence references exist in the authorized context.
- Evidence classifications are valid.
- No unsupported source references are introduced.
- Conflicting evidence is not silently discarded.

**Analytical Validation**
- Company and solution assessments remain separate.
- SWOT categories are valid.
- Unknown values are not converted into numerical scores.
- AI-generated claims are not marked verified.
- User review and approval states are not generated by Gemini.

**Calculation Validation**
- Weighted scores.
- Normalized weights.
- Evidence coverage.
- Comparative differences.
- Threat priority.

These calculations remain application-controlled.

## 16.4 Invalid Output Handling

If Gemini returns invalid or incomplete structured output:

1. Attempt existing structured-output validation or controlled correction mechanisms.
2. Do not persist invalid results as completed analysis.
3. Preserve existing saved data.
4. Display an understandable error.
5. Allow retry where appropriate.

Do not repeatedly regenerate without limits.

---

# 17. Evidence, Provenance and Confidence Controls

## 17.1 Evidence Classification

Retain the existing classifications:

- Verified Evidence.
- User-Provided Information.
- AI-Generated Hypothesis.
- Unverified Information.
- Unknown / Insufficient Information.

## 17.2 Review Status

Maintain separate review states:

- AI Generated.
- User Reviewed.
- User Approved.

Gemini may generate content and recommend review.

Gemini must never set User Reviewed or User Approved.

Only an authorized user action can update these statuses.

## 17.3 Confidence

Use the existing 1–5 confidence scale where an assessment is supportable.

If confidence cannot be meaningfully established, return null or Unknown according to the schema.

Confidence must not be treated as evidence verification.

A high-confidence AI inference is still not independently verified evidence.

## 17.4 Evidence Traceability

Where possible, material findings should reference:

- Source identifiers.
- Profile dimension identifiers.
- Competitor identifiers.
- Comparison criteria.
- SWOT finding identifiers.
- Relevant customer requirements.

This enables users to trace strategic recommendations to their underlying information.

---

# 18. Reasoning Dependencies and Execution Sequence

The enhanced workflow should follow logical dependencies without introducing unnecessary mandatory execution locks.

| Sequence | Reasoning Workflow | Main Output |
|---|---|---|
| 1 | CI-P09 — Company Profile | Our Company Profile |
| 2 | CI-P10 — Solution Profile | Our Solution Profile |
| 3 | CI-P01 — Landscape Discovery | External competitive landscape |
| 4 | CI-P02 — Competitor Profiles | Competitor intelligence |
| 5 | CI-P03 — Competitive Comparison | Company and solution comparisons |
| 6 | CI-P04 — Differentiation | Competitive differentiation |
| 7 | CI-P05 — Threat Assessment | Competitive threats |
| 8 | CI-P11 — Competitive SWOT | Comparative SWOT findings |
| 9 | CI-P06 — Battlecards | Competitor-specific battlecards |
| 10 | CI-P07 — Competitive Win Strategy | Specialist competitive strategy |
| 11 | CI-P08 — Intelligence Gap Analysis | Prioritized information gaps |

This is the recommended reasoning sequence, not a requirement to execute every prompt sequentially in one transaction.

Existing functionality should remain available where its required inputs exist.

For example:

- Competitor profiles may be updated independently.
- Threat assessment may be refreshed when competitor information changes.
- Battlecards may be regenerated for an individual competitor.
- Competitive SWOT may be generated using partial information with appropriate limitations.

## 18.1 Dependency-Based Refresh

When upstream information changes:

- Mark dependent outputs as Requires Update.
- Preserve previously saved results.
- Allow users to initiate regeneration.
- Do not silently use stale outputs as current.
- Do not automatically regenerate every dependent output.

The existing Stage 3A dependency model remains authoritative.

---

# 19. Pipeline Assessment Intelligence Integration

The enhancement must preserve the existing Stage 6 integration design.

The existing Pipeline Assessment reasoning process remains the final owner of overall Winning Strategy.

## 19.1 Additional Context Inputs

When the existing CI integration gate passes, the Pipeline Assessment context assembly may include:

- Our Company Profile.
- Our Solution Profile.
- Company-Level Comparison.
- Solution-Level Comparison.
- Competitive SWOT.
- Enhanced Battlecards.
- Enhanced Competitive Win Strategy.

Only relevant, authorized, valid, sufficiently current outputs should be included.

## 19.2 Conditional Prompt Extension

Retain the existing PA-CI-INTEGRATION-01 conditional prompt extension.

Extend it with the following instructions.

### PA-CI-INTEGRATION-01 — Company, Solution and Competitive SWOT Extension

When valid Competitive Intelligence inputs are available:

1. Understand the selling company separately from the proposed solution.
2. Consider company-level strengths and limitations when assessing organizational credibility, delivery capability, and strategic positioning.
3. Consider solution-level strengths and limitations when evaluating customer requirement coverage, technical suitability, and value differentiation.
4. Use Competitive SWOT findings to identify strategic opportunities, weaknesses, and threats.
5. Distinguish evidence-supported findings from hypotheses.
6. Avoid duplicating information already present in the opportunity context.
7. Consider relevant Value Engineering business-case findings without modifying financial calculations.
8. Consolidate relevant competitive recommendations into the overall Pipeline Assessment reasoning.
9. Preserve the final ownership of Winning Strategy and Recommended Actions within Pipeline Assessment.

If the CI integration gate fails, do not inject any Competitive Intelligence data or CI-specific prompt extension.

## 19.3 Strategy Consolidation

The existing Pipeline Assessment reasoning should consolidate relevant recommendations from:

- Pipeline Assessment SWOT.
- Competitive SWOT.
- Value Engineering.
- Competitive Win Strategy.
- Battlecards.
- Threat Assessment.

Actions should be deduplicated, prioritized, and traceable where supported by existing architecture.

---

# 20. AI Credit Consumption and Execution Controls

All new reasoning workflows must use the existing RevOS AI credit accounting mechanism.

This includes:

- Company Profile Autofill.
- Solution Profile Autofill.
- Competitive SWOT generation.
- Enhanced Competitive Win Strategy generation.
- Any additional Gemini operations introduced by the enhancement.

The implementation must:

1. Check entitlement before processing.
2. Check applicable usage limits.
3. Use the existing credit accounting mechanism.
4. Record consumption using existing organizational and user context.
5. Avoid duplicate charging for the same successfully processed request where existing idempotency mechanisms support it.
6. Handle failed requests according to existing usage accounting rules.
7. Preserve existing monthly and historical consumption reporting.

Do not introduce a separate CI credit system.

---

# 21. Prompt Configuration and Version Management

## 21.1 Configuration-Driven Prompts

All prompt definitions should be stored and managed using the existing RevOS prompt/configuration architecture.

Do not hardcode the enhanced reasoning logic independently across multiple UI components or Edge Functions.

The following prompt assets should be identifiable:

| Prompt ID | Version | Description |
|---|---|---|
| CI-SYS-01 | Enhanced 1.0 | Shared system prompt |
| CI-METH-01 | Enhanced 1.0 | Shared methodology |
| CI-P01 | Enhanced 1.0 | Landscape Discovery |
| CI-P02 | Existing compatible version | Competitor Profile |
| CI-P03 | Enhanced 1.0 | Competitive Comparison |
| CI-P04 | Enhanced 1.0 | Differentiation |
| CI-P05 | Compatible existing version | Threat Assessment |
| CI-P06 | Enhanced 1.0 | Battlecards |
| CI-P07 | Enhanced 1.0 | Competitive Win Strategy |
| CI-P08 | Enhanced 1.0 | Intelligence Gap Analysis |
| CI-P09 | 1.0 | Company Profile Generation |
| CI-P10 | 1.0 | Solution Profile Generation |
| CI-P11 | 1.0 | Competitive SWOT Generation |
| PA-CI-INTEGRATION-01 | Enhanced 1.0 | Conditional Pipeline Assessment integration |

The exact internal versioning mechanism should follow the existing prompt management implementation.

## 21.2 Version Traceability

Where existing architecture supports it, record:

- Prompt ID.
- Prompt version.
- Model identifier.
- Generation timestamp.
- Relevant input versions.
- Output identifier.
- Generation status.

This supports reproducibility, troubleshooting, and analysis lifecycle management.

---

# 22. Security and Authorization

All enhanced Gemini workflows must execute through the existing authorized backend architecture.

Mandatory controls:

- Supabase Auth remains the sole authentication layer.
- Existing organization and hierarchy data isolation remains in force.
- Existing Supabase RLS policies remain authoritative.
- Edge Functions must validate user authorization.
- Opportunity and organization identifiers must be validated server-side.
- Entitlement checks must be performed server-side.
- AI inputs must contain only authorized records.
- Users must not be able to retrieve another organization's company profiles, solution profiles, or Competitive Intelligence data.
- Gemini outputs must be validated before persistence.

Frontend controls are not substitutes for backend authorization.

---

# 23. Testing and Validation Requirements

The implementation following this specification must validate the following reasoning behaviors.

| ID | Test Scenario | Expected Result |
|---|---|---|
| AI-01 | Company mandatory fields incomplete | Company Autofill cannot execute. |
| AI-02 | Company mandatory fields valid | Company profile generation is available. |
| AI-03 | Solution mandatory fields incomplete | Solution Autofill cannot execute. |
| AI-04 | Solution mandatory fields valid | Solution profile generation is available. |
| AI-05 | Company profile generation | Output contains all ten required dimensions or explicitly identifies missing information. |
| AI-06 | Solution profile generation | Output contains all twelve required dimensions or explicitly identifies missing information. |
| AI-07 | Company and solution separation | Company capabilities are not automatically assigned to the solution. |
| AI-08 | Missing capability evidence | Gemini identifies unknown information instead of inventing capabilities. |
| AI-09 | Landscape discovery | Our Company is excluded from competitor results. |
| AI-10 | Landscape discovery | Our Solution is excluded from competitor results. |
| AI-11 | Ambiguous entity | Potential own-company or own-solution matches are flagged for review. |
| AI-12 | Company comparison | Company-level analysis is generated separately. |
| AI-13 | Solution comparison | Solution-level analysis is generated separately. |
| AI-14 | Unknown comparison criteria | Unknown is not treated as zero or an average. |
| AI-15 | Competitive SWOT | Findings are classified into valid SWOT categories. |
| AI-16 | SWOT evidence | Unsupported claims are identified or excluded. |
| AI-17 | SWOT classification | Company, Solution, Combined, and Opportunity/Market levels are distinguished. |
| AI-18 | SWOT strategy mapping | SO, WO, ST, and WT responses are logically consistent with findings. |
| AI-19 | Battlecard generation | Company and solution advantages are distinguishable. |
| AI-20 | Win Strategy | Relevant company, solution, competitor, SWOT, and VE inputs are considered. |
| AI-21 | Invalid JSON | Invalid outputs are rejected or handled through controlled correction. |
| AI-22 | Regeneration | Previously approved content is not silently overwritten. |
| AI-23 | Review status | Gemini cannot mark content User Reviewed or User Approved. |
| AI-24 | Stale inputs | Downstream analysis is identified as requiring an update. |
| AI-25 | CI deactivation | CI information is excluded from new Pipeline Assessment reasoning. |
| AI-26 | Free account | Backend denies ineligible AI processing. |
| AI-27 | Organization isolation | Unauthorized organization data cannot enter Gemini context. |
| AI-28 | AI credit accounting | Existing credit consumption mechanisms are used. |
| AI-29 | Partial information | Output identifies limitations rather than presenting unsupported conclusions. |
| AI-30 | PA integration | Pipeline Assessment retains final ownership of overall Winning Strategy. |

---

# 24. Stage 4 Completion Criteria

Stage 4 is considered complete when the following design requirements are established:

1. The existing Gemini reasoning architecture is extended rather than replaced.
2. The shared system prompt and methodology are updated.
3. Company Profile Generation is defined.
4. Solution Profile Generation is defined.
5. Competitive Landscape exclusion instructions are defined.
6. Company-level and solution-level competitive comparison reasoning is defined.
7. Competitive Differentiation reasoning is enhanced.
8. Competitive SWOT generation is defined.
9. Threat Assessment remains methodologically consistent.
10. Battlecard reasoning is enhanced.
11. Competitive Win Strategy reasoning is enhanced.
12. Intelligence Gap Analysis is extended.
13. Structured output and validation requirements are defined.
14. Evidence, provenance, confidence, and anti-hallucination controls are defined.
15. Existing Pipeline Assessment integration is extended without changing ownership.
16. Existing entitlement, security, and AI credit mechanisms are retained.
17. Testing and validation requirements are established.

---

# 25. Stage 4 Completion and Next Stage

Stage 4 establishes the Gemini reasoning and prompt design baseline for the enhancement.

The architecture introduces three new logical reasoning workflows:

- CI-P09 — Our Company Profile Generation.
- CI-P10 — Our Solution Profile Generation.
- CI-P11 — Competitive SWOT Generation.

It also enhances the existing reasoning workflows responsible for landscape discovery, comparison, differentiation, threats, battlecards, competitive win strategy, and Pipeline Assessment integration.

The design does not introduce a separate AI engine, independent credit mechanism, or replacement of the existing Gemini architecture.

## Next Deliverable

**Stage 5 — Consolidated Technical & Implementation Design Specification V1.0**

Stage 5 will consolidate the approved designs from Stages 1, 2, 3A, 3B, and 4 into a coherent technical implementation blueprint.

It will address:

1. Existing architecture and component reuse.
2. Minimal database and schema changes.
3. Company and solution profile persistence.
4. Competitive SWOT data handling.
5. Gemini Edge Function integration.
6. Prompt configuration and versioning.
7. Backend authorization and entitlement enforcement.
8. AI credit consumption.
9. UI component integration.
10. Analysis lifecycle and dependency management.
11. Pipeline Assessment reasoning integration.
12. Migration, testing, regression validation, and production readiness.

Stage 5 must prioritize reuse of the existing implementation and identify only the changes necessary to deliver the approved enhancement.