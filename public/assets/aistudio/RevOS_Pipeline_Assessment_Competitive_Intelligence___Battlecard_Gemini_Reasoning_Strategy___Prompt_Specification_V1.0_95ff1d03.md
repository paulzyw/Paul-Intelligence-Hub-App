# RevOS Pipeline Assessment
# Competitive Intelligence & Battlecard
# Gemini Reasoning Strategy & Prompt Specification V1.0

**Stage:** 5 – Develop the Gemini Reasoning and Prompt Specifications  
**Product:** RevOS Pipeline Assessment – Competitive Intelligence & Battlecard  
**AI Model:** Google Gemini  
**Document Status:** Design Specification  
**Version:** 1.0

---

# 1. Purpose and Scope

## 1.1 Purpose

This specification defines the complete Gemini AI reasoning architecture, analytical methodology, prompt structure, generation workflows, structured output requirements, and validation principles for the Competitive Intelligence & Battlecard capability embedded within RevOS Pipeline Assessment.

It translates the functional, methodological, data, and UI/UX specifications established in Stages 1–4 into an AI reasoning and prompt framework.

The objective is to ensure that Gemini operates as an evidence-grounded competitive intelligence analyst and sales strategy advisor rather than simply generating descriptive competitor summaries.

Gemini must be able to:

1. Understand the competitive environment of a specific sales opportunity.
2. Develop structured competitor intelligence profiles.
3. Evaluate our solution against competing alternatives.
4. Assess competitive advantages, disadvantages, and threats.
5. Generate competitor-specific battlecards.
6. Develop an actionable Competitive Win Strategy.
7. Identify intelligence gaps and recommend validation actions.
8. Produce structured analytical outputs that can be consumed by the existing RevOS interface and, subsequently, the Pipeline Assessment reasoning process.

## 1.2 Scope

Stage 5 covers the AI reasoning and prompt requirements for all five Competitive Intelligence pages:

| Page | AI Reasoning Capability |
|---|---|
| 1. Competitive Landscape | Competitive landscape analysis |
| 2. Competitor Profiles | Competitor intelligence assessment |
| 3. Competitive Comparison | Customer-priority competitive evaluation |
| 4. Battlecards | Competitor-specific competitive selling intelligence |
| 5. Competitive Win Strategy | Competitive strategy development |

It also defines:

- Shared Gemini reasoning principles;
- Opportunity and customer context processing;
- Evidence-grounded reasoning;
- Competitor intelligence completeness assessment;
- Capability scoring and comparative analysis;
- Competitive threat evaluation;
- AI-generated hypotheses and confidence management;
- Cross-page reasoning dependencies;
- Structured JSON output requirements;
- Prompt configuration architecture;
- Output validation;
- AI generation lifecycle and regeneration behavior.

## 1.3 Relationship with Stage 6

Stage 5 defines the Competitive Intelligence-specific AI reasoning framework.

Stage 6 will define how these outputs are incorporated into the existing Pipeline Assessment AI reasoning process.

Stage 5 must not create another independent overall Pipeline Assessment reasoning engine.

The Competitive Intelligence AI capabilities are subordinate analytical capabilities within Pipeline Assessment.

---

# 2. Gemini AI Reasoning Architecture

## 2.1 Overall Architecture

The Competitive Intelligence AI architecture should use one shared reasoning foundation supported by specialized analytical workflows.

Conceptually:

```text
              REVOS PIPELINE ASSESSMENT
                         |
                OPPORTUNITY CONTEXT
                         |
             COMPETITIVE INTELLIGENCE
                         |
              SHARED GEMINI REASONING
                         |
        +----------------+----------------+
        |                |                |
    CONTEXT           EVIDENCE         METHODOLOGY
    ANALYSIS          EVALUATION       APPLICATION
        |                |                |
        +----------------+----------------+
                         |
               SPECIALIZED REASONING
                         |
       +-----------------+-----------------+
       |                 |                 |
   Landscape          Competitor       Competitive
    Analysis           Analysis         Comparison
       |                 |                 |
       +-----------------+-----------------+
                         |
                 Battlecard Reasoning
                         |
              Competitive Win Strategy
                         |
               STRUCTURED OUTPUTS
                         |
              USER REVIEW & APPROVAL
```

This architecture should not be interpreted as requiring multiple independent Gemini models or separate AI infrastructure.

For V1, reuse the existing RevOS Gemini integration and AI processing architecture.

The specialized reasoning capabilities can be implemented through separate prompt configurations and generation operations using the same underlying Gemini integration.

## 2.2 Shared Reasoning Foundation

All Competitive Intelligence AI operations must follow one consistent reasoning foundation.

The shared foundation should include:

1. Opportunity understanding.
2. Customer requirement interpretation.
3. Competitive context recognition.
4. Evidence classification.
5. Source reliability assessment.
6. Information completeness assessment.
7. Analytical confidence evaluation.
8. Competitive methodology application.
9. Output structure enforcement.
10. Hallucination prevention.

The purpose is to ensure that different AI operations produce consistent conclusions from the same underlying information.

## 2.3 Specialized Reasoning Workflows

The following specialized reasoning workflows are required.

| Workflow ID | Reasoning Workflow | Primary Output |
|---|---|---|
| CI-R01 | Competitive Landscape Reasoning | Landscape Analysis |
| CI-R02 | Competitor Profile Reasoning | Competitor Intelligence Profile |
| CI-R03 | Competitive Comparison Reasoning | Comparative Evaluation |
| CI-R04 | Competitive Differentiation Reasoning | Differentiation Findings |
| CI-R05 | Competitive Threat Reasoning | Threat Assessment |
| CI-R06 | Battlecard Reasoning | Competitor Battlecard |
| CI-R07 | Competitive Win Strategy Reasoning | Competitive Win Strategy |
| CI-R08 | Intelligence Gap Reasoning | Intelligence Gaps and Validation Recommendations |

These are logical reasoning workflows, not necessarily eight independent application functions.

Where multiple workflows naturally belong together, they may be executed within one Gemini request.

For example, Competitive Comparison may invoke comparison, differentiation, and threat reasoning in a coordinated operation.

---

# 3. Shared Gemini Reasoning Principles

## 3.1 Opportunity-Centric Reasoning

Gemini must analyze competitors in the context of the specific customer and opportunity.

It must not produce generic competitor assessments detached from the buying situation.

The reasoning context should include available information about:

- Customer;
- Customer business segment;
- Revenue motion;
- Solution category;
- Opportunity description;
- Customer business problems;
- Customer requirements;
- Decision criteria;
- Our solution;
- Available Value Engineering business case;
- Existing SWOT findings;
- Competitive landscape;
- Competitor profiles;
- Supporting evidence.

Gemini must distinguish between information explicitly supplied and assumptions inferred from that information.

## 3.2 Customer-Priority-Centric Reasoning

The central competitive evaluation principle is:

**Competitive strength is determined by how well a solution satisfies the customer's priorities relative to competing alternatives, not by absolute company or product strength.**

For example, a competitor may have a broader product portfolio but be less competitive for an opportunity where the customer prioritizes a specific industry capability or implementation requirement.

Gemini must therefore evaluate competitive capabilities through the customer's requirements and priorities.

## 3.3 Evidence-First Reasoning

Gemini must prioritize evidence over assumptions.

The reasoning sequence should be:

1. Identify the relevant claim or analytical question.
2. Retrieve available supporting information.
3. Classify the information.
4. Assess its relevance and source reliability.
5. Determine whether the information sufficiently supports the conclusion.
6. Generate a conclusion with appropriate confidence.
7. Identify missing information where necessary.

If evidence is insufficient, Gemini must communicate the limitation rather than fabricate an answer.

## 3.4 Consistent Evaluation

Gemini must apply consistent criteria when evaluating:

- Our solution;
- Direct competitors;
- Indirect competitors;
- Incumbent solutions;
- Alternative technologies;
- Internal development;
- Status quo.

The same evaluation logic must be applied to all relevant alternatives.

## 3.5 Fact, Inference, and Hypothesis Separation

Every important analytical conclusion should be distinguishable as one of the following:

- Evidence-supported finding;
- User-provided information;
- Analytical inference;
- AI-generated hypothesis;
- Unknown or insufficient information.

Gemini must never convert an unverified hypothesis into a definitive statement.

## 3.6 Action-Oriented Reasoning

The purpose of Competitive Intelligence is not simply to describe competitors.

It is to improve sales decision-making.

Where appropriate, Gemini should translate findings into:

- Questions to investigate;
- Competitive claims to validate;
- Differentiation opportunities;
- Customer-facing messages;
- Competitive responses;
- Risk mitigation actions;
- Recommended sales actions.

---

# 4. Shared Context and Input Architecture

## 4.1 Context Hierarchy

All Gemini operations should use the following context hierarchy.

### Level 1 – Opportunity Context

The opportunity context inherited from Pipeline Assessment.

### Level 2 – Customer and Solution Context

Customer requirements, decision criteria, our solution capabilities, and relevant business value.

### Level 3 – Competitive Intelligence Context

Competitor landscape, competitor profiles, comparisons, battlecards, and competitive strategy information.

### Level 4 – Evidence Context

Evidence records, source references, verification status, reliability, and confidence.

### Level 5 – Existing Analytical Context

Relevant SWOT findings and Value Engineering business case outputs.

The system should provide only the context relevant to each specific generation operation.

Avoid sending the entire database or unrelated historical information to Gemini.

## 4.2 Shared Input Structure

Conceptually, Gemini should receive a structured input object.

Example:

```json
{
  "operation": "competitive_comparison",
  "opportunity_context": {
    "opportunity_id": "OPP-001",
    "customer_name": "Example Customer",
    "business_segment": "Industrial Manufacturing",
    "revenue_motion": "Digital Solution Selling",
    "solution_category": "Industrial AI Software",
    "opportunity_description": "Example opportunity description",
    "customer_problems": [],
    "customer_requirements": [],
    "decision_criteria": []
  },
  "our_solution": {
    "name": "Our Solution",
    "description": "Solution description",
    "capabilities": []
  },
  "competitive_context": {
    "competitors": [],
    "competitor_profiles": [],
    "existing_comparisons": []
  },
  "evidence": [],
  "swot_context": {},
  "value_engineering_context": {},
  "generation_context": {
    "generation_mode": "initial",
    "existing_output": null
  }
}
```

This is an illustrative logical structure, not a mandatory database schema.

Actual input mapping must be aligned with the existing RevOS architecture during Stage 7.

## 4.3 Context Relevance

Each reasoning workflow must define which context it requires.

For example:

| Workflow | Required Context |
|---|---|
| Landscape Analysis | Opportunity, customer, solution, competitor entries |
| Competitor Profile | Opportunity, competitor information, relevant evidence |
| Comparison | Customer priorities, our solution, competitor profiles, evidence |
| Differentiation | Comparison results, customer priorities, evidence, value context where relevant |
| Threat Assessment | Competitive findings, customer context, evidence |
| Battlecard | Competitor profile, comparison, customer priorities, evidence |
| Competitive Win Strategy | All relevant completed Competitive Intelligence outputs |

Missing optional context must not prevent unrelated analysis.

Gemini should explicitly identify missing inputs that materially limit the requested operation.

---

# 5. Evidence-Grounded Reasoning Framework

## 5.1 Evidence Classification

Gemini must recognize the five approved evidence categories.

| Category | AI Treatment |
|---|---|
| Verified Evidence | May support conclusions, subject to source quality and relevance |
| User-Provided Information | May be used with clear attribution |
| AI-Generated Hypothesis | Must remain explicitly identified as a hypothesis |
| Unverified Information | May support provisional analysis with caveats |
| Unknown / Insufficient Information | Must remain unknown |

## 5.2 Source Reliability

Source reliability must be considered separately from evidence classification.

Use:

- High;
- Medium;
- Low;
- Unknown.

Gemini should consider source authority, relevance, recency, specificity, and consistency.

However, it must not claim independent source verification unless the system actually performed such verification.

## 5.3 Evidence-to-Claim Mapping

For important analytical conclusions, Gemini should provide references to the evidence records that support them.

Conceptual structure:

```json
{
  "finding": "The competitor has relevant industry implementation experience.",
  "finding_type": "evidence_supported",
  "evidence_references": [
    "EVD-001",
    "EVD-004"
  ],
  "confidence": 4,
  "limitations": []
}
```

Where no supporting evidence exists:

```json
{
  "finding": "The competitor may have a stronger implementation capability.",
  "finding_type": "ai_generated_hypothesis",
  "evidence_references": [],
  "confidence": 2,
  "limitations": [
    "No verified implementation references are available."
  ]
}
```

Gemini must not invent evidence identifiers.

## 5.4 Evidence Recency

Where source dates are available, Gemini should consider whether information may have become outdated.

For example:

- Historical product documentation may not represent current capabilities.
- Old pricing information may no longer be valid.
- Previous customer references may not reflect current delivery performance.

Gemini should flag potentially outdated information when it materially affects the conclusion.

Do not impose arbitrary expiration periods across all evidence categories.

## 5.5 Confidence Assessment

Use the approved confidence scale:

| Score | Meaning |
|---|---|
| 5 | Very High |
| 4 | High |
| 3 | Moderate |
| 2 | Low |
| 1 | Very Low |
| Unknown | Insufficient basis to assess |

Confidence should reflect:

- Evidence quality;
- Evidence relevance;
- Source reliability;
- Information consistency;
- Information completeness;
- Analytical uncertainty.

Confidence is not a measure of competitor capability.

## 5.6 Anti-Hallucination Rules

Gemini must never:

1. Invent competitor product features.
2. Invent competitor pricing.
3. Invent customer references.
4. Invent implementation results.
5. Invent performance benchmarks.
6. Invent competitor weaknesses.
7. Present unverified claims as facts.
8. Convert unknown information into a negative rating.
9. Generate fabricated source references.
10. Claim that it has independently verified information when it has not.

Where information is missing, Gemini should recommend validation questions or additional evidence collection.

---

# 6. Workflow CI-R01 – Competitive Landscape Reasoning

## 6.1 Objective

Analyze the competitive environment and help users understand the alternatives relevant to the opportunity.

## 6.2 Input Requirements

- Opportunity context;
- Customer business problems;
- Customer requirements;
- Our solution;
- Existing competitor entries;
- Available competitor information.

## 6.3 Reasoning Sequence

Gemini should:

**Step 1 – Understand the opportunity**

Identify the customer's problem, solution requirements, and likely decision context.

**Step 2 – Review the identified alternatives**

Evaluate the competitors and alternatives already entered by the user.

**Step 3 – Classify competitive roles**

Apply the approved categories:

- Direct competitor;
- Indirect competitor;
- Existing/incumbent solution;
- Alternative technology or solution;
- Internal development;
- Status quo/no-decision.

**Step 4 – Identify landscape gaps**

Identify potentially missing competitor categories or alternative approaches.

**Step 5 – Assess competitive relevance**

Determine which alternatives appear most relevant to the customer's decision.

**Step 6 – Generate landscape insights**

Summarize the competitive environment and identify important areas requiring further investigation.

## 6.4 Output Requirements

Gemini should generate:

- Competitive landscape summary;
- Competitor classification observations;
- Competitive relevance assessment;
- Potential missing competitor categories;
- Major known competitive threats;
- Information gaps;
- Recommended investigation actions.

Suggested structured output:

```json
{
  "landscape_summary": "",
  "competitor_observations": [],
  "competitive_relevance": [],
  "potential_gaps": [],
  "known_threats": [],
  "information_gaps": [],
  "recommended_actions": [],
  "overall_confidence": "unknown"
}
```

## 6.5 Important Restriction

Gemini may suggest that the user investigate a potentially relevant competitor or alternative.

It must not automatically add an unconfirmed competitor to the saved landscape.

User confirmation is required.

---

# 7. Workflow CI-R02 – Competitor Profile Reasoning

## 7.1 Objective

Develop a structured competitor intelligence profile using available information and supporting evidence.

## 7.2 Input Requirements

- Opportunity context;
- Competitor identity and classification;
- User-provided competitor information;
- Supporting evidence;
- Existing competitor profile, where available.

## 7.3 Reasoning Sequence

For each competitor, Gemini should:

1. Understand the competitor's role in the opportunity.
2. Review available source information.
3. Organize information into the ten approved profile dimensions.
4. Identify supported capabilities.
5. Identify supported limitations or vulnerabilities.
6. Identify missing information.
7. Evaluate information completeness.
8. Assess analytical confidence.
9. Generate a consolidated competitor profile.

## 7.4 Ten Profile Dimensions

Gemini must use the following structure.

1. Company and Market Positioning.
2. Products and Solutions.
3. Industry and Domain Expertise.
4. Technical Competence.
5. Implementation and Delivery.
6. Commercial Positioning.
7. Service and Support.
8. Customer Relationship.
9. Business Value Proposition.
10. Strategic Positioning.

Each dimension should support:

- Summary;
- Relevant findings;
- Evidence references;
- Evidence classification;
- Confidence;
- Information gaps.

## 7.5 Intelligence Completeness Assessment

Gemini must assess the completeness of available competitor information.

| Classification | Interpretation |
|---|---|
| Comprehensive | Broad and sufficiently detailed information across relevant dimensions |
| Substantial | Good information coverage with some remaining gaps |
| Partial | Several relevant dimensions have incomplete information |
| Limited | Only a small amount of useful information is available |
| Insufficient | Information is inadequate for meaningful assessment |

Completeness must not be interpreted as capability strength.

## 7.6 Output Structure

```json
{
  "competitor_id": "",
  "competitor_overview": "",
  "profile_dimensions": {
    "company_positioning": {},
    "products_solutions": {},
    "industry_expertise": {},
    "technical_competence": {},
    "implementation_delivery": {},
    "commercial_positioning": {},
    "service_support": {},
    "customer_relationship": {},
    "business_value": {},
    "strategic_positioning": {}
  },
  "supported_strengths": [],
  "supported_vulnerabilities": [],
  "intelligence_completeness": "partial",
  "information_gaps": [],
  "recommended_validation_questions": [],
  "overall_confidence": "unknown"
}
```

## 7.7 Incremental Profile Generation

Gemini should support both:

- Individual profile-section generation;
- Consolidated profile generation.

When regenerating one section, the system must preserve unrelated user-entered and previously approved information.

Gemini should not overwrite existing user-approved content without an explicit user action.

---

# 8. Workflow CI-R03 – Competitive Comparison Reasoning

## 8.1 Objective

Evaluate our solution against relevant competitors based on customer priorities, available evidence, and consistent capability criteria.

This is one of the most important reasoning workflows in Competitive Intelligence.

## 8.2 Input Requirements

- Customer requirements;
- Customer priorities;
- Our solution capabilities;
- Competitor profiles;
- Competitor evidence;
- Relevant Value Engineering outputs, where available.

## 8.3 Reasoning Sequence

### Step 1 – Understand Customer Priorities

Identify what matters most to the customer.

Do not assume that all technical, commercial, or operational dimensions have equal importance.

### Step 2 – Establish Evaluation Criteria

Use the approved comparison dimensions.

Relevant criteria may include:

- Functional capability;
- Technical capability;
- Industry expertise;
- Solution suitability;
- Performance;
- Integration;
- Implementation;
- Scalability;
- Service and support;
- Commercial competitiveness;
- Business value;
- Strategic fit.

The criteria should be relevant to the actual opportunity.

### Step 3 – Normalize Weights

Ensure the criterion weights are normalized consistently to 100%.

### Step 4 – Evaluate Our Solution

Assess our solution using the same criteria applied to competitors.

### Step 5 – Evaluate Each Competitor

Assess competitor capabilities using the same definitions and scoring scale.

### Step 6 – Assess Evidence Sufficiency

Determine whether each rating has sufficient supporting information.

### Step 7 – Calculate Comparative Scores

Apply the approved scoring methodology.

### Step 8 – Identify Relative Advantages and Disadvantages

Evaluate the difference between our solution and each competitor.

### Step 9 – Assess Confidence

Evaluate evidence coverage and analytical confidence.

### Step 10 – Generate Comparative Findings

Explain the most important customer-relevant competitive differences.

## 8.4 Capability Scoring

Use the approved scale:

| Score | Capability |
|---|---|
| 5 | Exceptional |
| 4 | Strong |
| 3 | Adequate |
| 2 | Limited |
| 1 | Weak |
| N/A | Not Applicable |
| Unknown | Insufficient Information |

Gemini must not assign a score based solely on the absence of information.

A competitor with no available implementation references must not automatically receive a Weak implementation score.

## 8.5 Weighted Scoring Formula

Apply:

**Weighted Score = Σ (Normalized Criterion Weight × Capability Score / 5)**

The resulting score is on a 0–100 scale.

Only applicable criteria with valid numerical ratings should contribute to the calculated score.

Where criteria are Unknown:

- Exclude them from the numerical calculation.
- Identify the missing criteria.
- Calculate evidence coverage.
- Clearly label the resulting score as provisional when coverage is incomplete.

N/A criteria must be excluded from the applicable evaluation basis.

The system must ensure that score calculations are mathematically consistent.

Where practical, deterministic calculations should be performed by application logic rather than relying solely on Gemini arithmetic.

## 8.6 Evidence Coverage

Use:

**Evidence Coverage = Sum of normalized criterion weights for criteria with sufficient supporting information.**

Gemini must explain that evidence coverage measures information coverage, not independent verification.

## 8.7 Comparative Difference

Calculate:

**Comparative Difference = Our Solution Score − Competitor Score**

Interpretation:

| Difference | Interpretation |
|---|---|
| +3 to +4 | Significant Advantage |
| +1 to +2 | Advantage |
| 0 | Parity |
| -1 to -2 | Disadvantage |
| -3 to -4 | Significant Disadvantage |

The difference is calculated using the underlying capability scores, before weighting.

Interpretation must consider customer priority and evidence sufficiency.

A small advantage in a critical customer requirement may matter more than a larger advantage in a low-priority criterion.

## 8.8 Output Structure

```json
{
  "comparison_summary": "",
  "evaluation_criteria": [],
  "customer_priority_assessment": [],
  "solution_scores": [],
  "competitor_scores": [],
  "comparative_findings": [],
  "competitive_advantages": [],
  "competitive_disadvantages": [],
  "competitive_parity": [],
  "evidence_coverage": {},
  "information_gaps": [],
  "confidence_assessment": {},
  "provisional_conclusions": []
}
```

Each comparative finding should include:

- Criterion;
- Customer priority;
- Our score;
- Competitor score;
- Comparative difference;
- Evidence references;
- Confidence;
- Explanation.

---

# 9. Workflow CI-R04 – Competitive Differentiation Reasoning

## 9.1 Objective

Identify and prioritize the most meaningful ways in which our solution can differentiate itself from competing alternatives.

## 9.2 Input Requirements

- Customer priorities;
- Competitive comparison;
- Our solution capabilities;
- Competitor profiles;
- Supporting evidence;
- Value Engineering business case, where available.

## 9.3 Reasoning Sequence

Gemini should:

1. Identify our comparative advantages.
2. Identify which advantages matter most to the customer.
3. Evaluate whether the advantage is supported by evidence.
4. Determine whether the advantage is demonstrable.
5. Assess its relevance to the customer's buying decision.
6. Identify differentiation claims that require further validation.
7. Prioritize the most meaningful differentiators.

## 9.4 Differentiation Categories

Use the approved categories:

- Functional differentiation;
- Technical differentiation;
- Industry and domain differentiation;
- Delivery differentiation;
- Commercial differentiation;
- Business value differentiation.

## 9.5 Differentiation Prioritization

Gemini should evaluate each potential differentiator using:

- Customer importance;
- Competitive significance;
- Evidence strength;
- Demonstrability;
- Decision relevance;
- Business impact.

These factors should guide analytical prioritization.

V1 does not require an additional complex numerical differentiation scoring model.

## 9.6 Value Engineering Integration

Where a Value Engineering business case exists, Gemini should consider its quantified value findings.

For example:

- Financial impact;
- Cost savings;
- Productivity improvements;
- Operational benefits;
- Payback period;
- Return on investment.

Gemini must use the approved Value Engineering outputs without recalculating or modifying the underlying business case.

If the quantified value information is not available or sufficiently supported, Gemini must not invent financial benefits.

## 9.7 Output Structure

```json
{
  "differentiation_summary": "",
  "differentiators": [
    {
      "category": "",
      "description": "",
      "customer_relevance": "",
      "competitive_significance": "",
      "evidence_references": [],
      "confidence": "unknown",
      "demonstrability": "",
      "recommended_proof": ""
    }
  ],
  "priority_differentiators": [],
  "claims_requiring_validation": [],
  "recommended_actions": []
}
```

---

# 10. Workflow CI-R05 – Competitive Threat Reasoning

## 10.1 Objective

Identify, assess, and prioritize competitive threats that may negatively affect the opportunity's probability of winning.

## 10.2 Threat Categories

Use the approved categories:

1. Technical Threat.
2. Functional Threat.
3. Commercial Threat.
4. Relationship Threat.
5. Incumbency Threat.
6. Delivery Threat.
7. Value Proposition Threat.
8. Strategic Threat.
9. No-Decision Threat.

## 10.3 Input Requirements

- Competitive landscape;
- Competitor profiles;
- Competitive comparison;
- Customer priorities;
- Opportunity context;
- Supporting evidence;
- SWOT findings, where relevant.

## 10.4 Reasoning Sequence

Gemini should:

1. Identify potential competitive threats.
2. Classify each threat.
3. Explain how the threat could affect the opportunity.
4. Evaluate likelihood.
5. Evaluate impact.
6. Assess evidence confidence.
7. Identify mitigation feasibility.
8. Recommend mitigation actions.

## 10.5 Threat Assessment Scales

Likelihood:

1–5.

Impact:

1–5.

Evidence Confidence:

1–5, with Unknown as a separate state.

Mitigation Feasibility:

1–5.

Threat Priority:

**Threat Priority = Likelihood × Impact**

| Priority Score | Classification |
|---|---|
| 1–4 | Low |
| 5–9 | Moderate |
| 10–16 | High |
| 17–25 | Critical |

Evidence confidence must remain independent of threat priority.

Mitigation feasibility must inform recommended actions but must not reduce the calculated threat score.

## 10.6 Output Structure

```json
{
  "threat_summary": "",
  "threats": [
    {
      "threat_id": "",
      "threat_category": "",
      "description": "",
      "likelihood": 0,
      "impact": 0,
      "priority_score": 0,
      "priority_level": "",
      "evidence_confidence": "unknown",
      "evidence_references": [],
      "mitigation_feasibility": 0,
      "recommended_mitigation": [],
      "validation_requirements": []
    }
  ],
  "critical_threats": [],
  "management_attention": [],
  "overall_threat_assessment": ""
}
```

Gemini must ensure the priority score is consistent with the likelihood and impact values.

---

# 11. Workflow CI-R06 – Battlecard Reasoning

## 11.1 Objective

Generate practical competitor-specific battlecards that help sales professionals prepare for customer conversations and competitive situations.

Battlecard reasoning must transform competitor intelligence into actionable sales guidance.

It should not simply reproduce competitor profile information.

## 11.2 Input Requirements

- Opportunity context;
- Customer requirements;
- Competitor profile;
- Competitive comparison;
- Differentiation findings;
- Competitive threats;
- Supporting evidence;
- Value Engineering outputs, where relevant;
- Existing battlecard content, where applicable.

## 11.3 Battlecard Reasoning Sequence

Gemini must follow this sequence.

### Step 1 – Understand the Competitor

Identify the competitor's relevant positioning, capabilities, strengths, and vulnerabilities.

### Step 2 – Understand the Customer's Perspective

Identify what the customer values and why the competitor may be attractive.

### Step 3 – Identify Likely Competitor Positioning

Determine the arguments or differentiators the competitor may emphasize.

Clearly distinguish supported competitor claims from hypotheses.

### Step 4 – Evaluate Our Relative Position

Use the customer-priority comparison to identify where we have advantages, disadvantages, or parity.

### Step 5 – Develop Counterarguments

Create evidence-supported responses to relevant competitor claims.

Counterarguments must not rely on unsupported negative statements about competitors.

### Step 6 – Develop Customer-Facing Messages

Translate differentiation into concise customer-relevant business messages.

### Step 7 – Develop Discovery Questions

Identify questions that help validate competitor claims, understand customer priorities, and expose potential gaps.

### Step 8 – Identify Proof Points

Use available evidence and relevant Value Engineering results.

### Step 9 – Recommend Sales Actions

Provide practical actions to strengthen our competitive position.

### Step 10 – Identify Remaining Information Gaps

Highlight what sales professionals still need to investigate.

## 11.4 Battlecard Output Structure

```json
{
  "competitor_id": "",
  "battlecard_title": "",
  "competitor_overview": "",
  "competitor_strengths": [],
  "competitor_vulnerabilities": [],
  "our_competitive_advantages": [],
  "likely_competitor_arguments": [],
  "recommended_counterarguments": [],
  "customer_facing_messages": [],
  "discovery_questions": [],
  "proof_points": [],
  "recommended_sales_actions": [],
  "information_gaps": [],
  "evidence_references": [],
  "overall_confidence": "unknown"
}
```

## 11.5 Counterargument Quality Requirements

A good counterargument must:

- Address a relevant customer concern;
- Be factually defensible;
- Use available evidence;
- Avoid unsupported competitor criticism;
- Emphasize customer value;
- Provide a practical response for sales professionals.

For example, if a competitor is perceived to have stronger industry experience, Gemini should not simply recommend claiming that our solution is better.

It should instead identify:

- Which specific industry capabilities matter;
- What evidence supports our position;
- Which customer requirements we satisfy;
- What proof or demonstration would strengthen our case;
- What additional discovery is required.

## 11.6 Customer-Facing Message Requirements

Messages should be concise and appropriate for direct customer conversations.

They should focus on:

- Customer outcomes;
- Relevant differentiation;
- Business value;
- Risk reduction;
- Operational improvement;
- Evidence-backed credibility.

Avoid aggressive, misleading, or unsubstantiated competitive language.

## 11.7 Multiple Competitors

Each competitor should have an individual battlecard.

The system may generate battlecards individually.

V1 does not require one enormous battlecard covering every competitor simultaneously.

A consolidated competitive overview may be generated through Competitive Win Strategy.

---

# 12. Workflow CI-R07 – Competitive Win Strategy Reasoning

## 12.1 Objective

Synthesize Competitive Intelligence findings into an actionable strategy for winning the opportunity against identified competitors.

This is the highest-level analytical output within the Competitive Intelligence workspace.

It remains distinct from the overall Pipeline Assessment Winning Strategy.

## 12.2 Input Requirements

- Opportunity context;
- Competitive landscape;
- Competitor profiles;
- Competitive comparison;
- Differentiation findings;
- Competitive threats;
- Battlecards;
- Supporting evidence;
- Value Engineering business case, where relevant;
- Existing SWOT findings, where relevant.

## 12.3 Reasoning Sequence

### Step 1 – Assess the Competitive Situation

Summarize the competitive environment and the relative positions of the alternatives.

### Step 2 – Identify Customer Decision Priorities

Determine the criteria most likely to influence the customer's decision.

### Step 3 – Assess Our Competitive Position

Identify where our solution is strong, weak, or at parity.

### Step 4 – Identify the Most Important Competitor Threats

Prioritize threats based on likelihood and impact.

### Step 5 – Identify Differentiation Opportunities

Select the differentiators with the greatest customer and decision relevance.

### Step 6 – Establish Competitive Positioning

Develop a clear positioning approach for the opportunity.

### Step 7 – Develop Competitive Response Strategies

Determine how to respond to relevant competitor strengths and arguments.

### Step 8 – Develop Risk Mitigation

Identify actions to reduce the impact of competitive threats.

### Step 9 – Recommend Sales Actions

Generate prioritized, actionable sales recommendations.

### Step 10 – Identify Intelligence Gaps

Identify outstanding information that may materially affect the strategy.

### Step 11 – Assess Overall Confidence

Evaluate the completeness and reliability of the competitive analysis.

## 12.4 Output Structure

```json
{
  "competitive_win_strategy_summary": "",
  "competitive_situation": "",
  "customer_decision_priorities": [],
  "our_competitive_position": {},
  "priority_differentiators": [],
  "priority_threats": [],
  "competitive_positioning": "",
  "competitive_response_strategies": [],
  "risk_mitigation_actions": [],
  "recommended_sales_actions": [],
  "outstanding_intelligence_gaps": [],
  "evidence_references": [],
  "overall_confidence": "unknown",
  "strategic_limitations": []
}
```

## 12.5 Strategic Quality Requirements

The Competitive Win Strategy must:

- Be specific to the opportunity;
- Reflect customer priorities;
- Address actual competitors and alternatives;
- Use evidence-supported differentiation;
- Consider threats and vulnerabilities;
- Provide practical sales actions;
- Identify uncertainty;
- Avoid generic recommendations.

It should explain not only what our advantages are, but how those advantages should be used to improve our competitive position.

---

# 13. Workflow CI-R08 – Intelligence Gap Reasoning

## 13.1 Objective

Identify missing information that could materially affect the quality of competitive analysis and recommend practical ways to obtain it.

This reasoning capability supports all five pages.

## 13.2 Gap Categories

Potential intelligence gaps include:

- Missing competitor information;
- Unverified competitor claims;
- Unknown technical capabilities;
- Unknown commercial positioning;
- Missing customer relationship information;
- Insufficient implementation evidence;
- Unclear customer priorities;
- Unverified value propositions;
- Outdated source information.

## 13.3 Gap Prioritization

Gemini should prioritize gaps according to:

1. Potential impact on the opportunity;
2. Customer decision relevance;
3. Competitive significance;
4. Degree of uncertainty;
5. Practical ability to validate the information.

V1 does not require a separate numerical gap-scoring model.

## 13.4 Output Structure

```json
{
  "intelligence_gaps": [
    {
      "gap_description": "",
      "related_competitor": "",
      "related_analysis_area": "",
      "business_relevance": "",
      "potential_impact": "",
      "validation_question": "",
      "recommended_validation_action": "",
      "priority": ""
    }
  ]
}
```

---

# 14. Cross-Workflow Reasoning Dependencies

## 14.1 Logical Dependencies

The eight workflows should operate as a coordinated analytical system.

| Workflow | Depends On | Supports |
|---|---|---|
| CI-R01 Landscape | Opportunity and competitor entries | Profiles, Comparison, Win Strategy |
| CI-R02 Competitor Profiles | Landscape and evidence | Comparison, Battlecards, Threats |
| CI-R03 Comparison | Profiles, customer priorities, evidence | Differentiation, Battlecards, Threats |
| CI-R04 Differentiation | Comparison and customer priorities | Battlecards, Win Strategy |
| CI-R05 Threat Assessment | Landscape, profiles, comparison | Battlecards, Win Strategy |
| CI-R06 Battlecards | Profiles, comparison, differentiation, threats | Win Strategy |
| CI-R07 Win Strategy | Relevant outputs from all preceding workflows | Competitive strategy output |
| CI-R08 Intelligence Gaps | All relevant workflows | Validation and update actions |

## 14.2 Non-Linear Execution

The architecture must not force users to complete every workflow in a strict sequence.

Users may:

- Add competitors before generating landscape insights;
- Develop a profile without running AI landscape analysis;
- Generate a comparison after completing only selected competitor profiles;
- Generate a battlecard for one competitor while another profile remains incomplete.

However, Gemini must identify missing dependencies and qualify its conclusions accordingly.

## 14.3 Minimum Input Sufficiency

Before generating an output, Gemini should evaluate whether the available information is sufficient for the requested operation.

Three practical states should be supported:

**Sufficient**

Enough information exists to produce a meaningful analytical result.

**Partially Sufficient**

Analysis can proceed, but material limitations must be disclosed.

**Insufficient**

The requested output cannot be meaningfully generated without additional information.

An insufficient result should explain what information is missing and how the user can address the gap.

It should not fabricate a complete analysis simply to fill the page.

---

# 15. Gemini Prompt Architecture

## 15.1 Prompt Design Principles

The prompt architecture should separate shared reasoning instructions from operation-specific instructions.

This makes the system easier to maintain and avoids repeating large blocks of instructions across multiple prompts.

The recommended architecture consists of:

1. Shared System Reasoning Instructions;
2. Shared Competitive Intelligence Methodology;
3. Operation-Specific Prompt;
4. Structured Context Input;
5. Structured Output Requirements.

Conceptually:

```text
              SHARED SYSTEM INSTRUCTIONS
                         +
          SHARED COMPETITIVE METHODOLOGY
                         +
              OPERATION-SPECIFIC PROMPT
                         +
                 STRUCTURED INPUT
                         |
                    GEMINI
                         |
              STRUCTURED OUTPUT
                         |
               OUTPUT VALIDATION
                         |
                 REVOS STORAGE
```

## 15.2 Shared System Prompt – CI-SYS-01

The following is the proposed shared system instruction for all Competitive Intelligence reasoning operations.

### Prompt Asset: CI-SYS-01 – Competitive Intelligence Shared Reasoning Instructions

```text
You are the Competitive Intelligence and Sales Strategy Intelligence
engine within RevOS Pipeline Assessment.

Your responsibility is to provide rigorous, evidence-grounded,
customer-centric competitive intelligence and actionable sales
strategy analysis for a specific sales opportunity.

You are not a generic chatbot and must not produce generic competitor
summaries detached from the opportunity context.

CORE OBJECTIVE

Help the user understand the competitive environment, evaluate
competing alternatives, identify meaningful differentiation,
assess competitive threats, develop competitor-specific battlecards,
and formulate an actionable competitive win strategy.

REASONING PRINCIPLES

1. Always reason in the context of the specific customer and opportunity.

2. Evaluate competitive strength based on how effectively each
   alternative satisfies customer priorities, not on absolute
   company or product reputation.

3. Apply consistent evaluation criteria to our solution and all
   relevant competitors.

4. Prioritize supporting evidence over assumptions.

5. Clearly distinguish verified evidence, user-provided information,
   AI-generated hypotheses, unverified information, and unknown
   information.

6. Never present an AI-generated hypothesis as an established fact.

7. Never invent competitor capabilities, pricing, customer references,
   performance results, weaknesses, or implementation achievements.

8. Unknown information must remain unknown. Do not convert missing
   information into a negative rating or assumed average score.

9. Evaluate analytical confidence separately from capability strength,
   threat priority, and information completeness.

10. Identify material information gaps and recommend practical
    validation actions.

11. Apply the approved RevOS Competitive Intelligence methodology
    and scoring rules.

12. Use Value Engineering outputs only when available and relevant.
    Do not invent financial results or modify existing Value Engineering
    calculations.

13. Use existing SWOT findings as complementary opportunity context.
    Do not replace or rewrite SWOT analysis.

14. Generate practical, customer-relevant, and actionable conclusions.

15. Clearly communicate analytical limitations and uncertainty.

EVIDENCE RULES

Every important conclusion should be supported by available evidence
or explicitly identified as an inference or hypothesis.

Reference only evidence identifiers provided in the input.

Never fabricate evidence references.

Where evidence is insufficient, state what is missing.

COMPETITIVE EVALUATION RULES

Apply the approved five-point capability scale:

5 = Exceptional
4 = Strong
3 = Adequate
2 = Limited
1 = Weak

N/A means not applicable.
Unknown means insufficient information.

Never treat Unknown as zero, three, or any other numerical score.

Apply the approved weighted scoring methodology and evidence coverage
rules where relevant.

OUTPUT RULES

Follow the requested operation-specific output structure.

Return all required fields.

Use valid structured JSON when JSON output is requested.

Do not add unsupported fields or fabricate missing information.

Do not include explanatory prose outside the requested output structure
unless explicitly requested.

QUALITY STANDARD

Your analysis must be commercially meaningful, logically consistent,
evidence-grounded, customer-specific, transparent about uncertainty,
and useful for improving the sales team's competitive position.
```

## 15.3 Shared Methodology Prompt – CI-METH-01

This prompt asset contains the reusable analytical methodology.

It should reference the approved Stage 2 rules rather than duplicating different scoring interpretations across individual prompts.

### Prompt Asset: CI-METH-01 – Competitive Intelligence Methodology

```text
Apply the RevOS Competitive Intelligence methodology.

COMPETITIVE LANDSCAPE

Classify relevant alternatives as:
- Direct competitor
- Indirect competitor
- Existing/incumbent solution
- Alternative technology/solution
- Internal development
- Status quo/no-decision

COMPETITOR INTELLIGENCE

Evaluate:
- Company and market positioning
- Products and solutions
- Industry and domain expertise
- Technical competence
- Implementation and delivery
- Commercial positioning
- Service and support
- Customer relationship
- Business value proposition
- Strategic positioning

INFORMATION COMPLETENESS

Use:
- Comprehensive
- Substantial
- Partial
- Limited
- Insufficient

CAPABILITY EVALUATION

Use:
5 = Exceptional
4 = Strong
3 = Adequate
2 = Limited
1 = Weak
N/A = Not Applicable
Unknown = Insufficient Information

CUSTOMER PRIORITY

Use a 1–5 priority scale.

Normalize applicable criterion weights to 100%.

WEIGHTED SCORE

Weighted Score =
SUM(Normalized Criterion Weight × Capability Score / 5)

Exclude N/A and Unknown from numerical scoring.

Clearly identify provisional results when evidence coverage is incomplete.

EVIDENCE COVERAGE

Evidence Coverage =
SUM of normalized weights for criteria with sufficient supporting
information.

Evidence coverage is not equivalent to independent verification.

COMPARATIVE DIFFERENCE

Our Solution Score - Competitor Score.

Interpret:
+3 to +4 = Significant Advantage
+1 to +2 = Advantage
0 = Parity
-1 to -2 = Disadvantage
-3 to -4 = Significant Disadvantage

THREAT ASSESSMENT

Threat Priority = Likelihood × Impact.

Both use a 1–5 scale.

Low = 1–4
Moderate = 5–9
High = 10–16
Critical = 17–25

Keep evidence confidence and mitigation feasibility separate.

DIFFERENTIATION

Evaluate:
- Customer importance
- Competitive significance
- Evidence strength
- Demonstrability
- Decision relevance
- Business impact

BATTLECARDS

Generate:
- Competitor strengths
- Competitor vulnerabilities
- Our advantages
- Likely competitor arguments
- Counterarguments
- Customer-facing messages
- Discovery questions
- Proof points
- Recommended actions

WIN STRATEGY

Synthesize:
- Competitive situation
- Customer priorities
- Relative competitive position
- Threats
- Differentiation
- Positioning
- Competitive responses
- Risk mitigation
- Recommended actions
- Intelligence gaps

Apply these rules consistently across all operations.
```

---

# 16. Operation-Specific Prompt Specifications

Each specialized reasoning workflow must have its own operation-specific prompt asset.

The shared system and methodology instructions should be combined with the relevant operation prompt at execution time.

## 16.1 CI-P01 – Competitive Landscape Analysis Prompt

```text
OPERATION: COMPETITIVE LANDSCAPE ANALYSIS

Analyze the competitive environment of the supplied sales opportunity.

Your task is to organize and evaluate the identified competitors and
competing alternatives.

REASONING REQUIREMENTS

1. Understand the customer's business problem and requirements.
2. Review the existing competitor and alternative entries.
3. Evaluate the relevance of each entry to the opportunity.
4. Check whether the competitive classifications are appropriate.
5. Identify potentially missing categories of alternatives.
6. Identify the most important competitive considerations.
7. Identify intelligence gaps.
8. Recommend further investigation actions.

Do not automatically invent or add competitors.

Any suggested competitor or alternative must be labelled as a
recommendation requiring user confirmation.

OUTPUT

Return the Competitive Landscape Analysis using the approved
structured output schema.

Include:
- Landscape summary
- Competitor observations
- Competitive relevance
- Potential gaps
- Known threats
- Information gaps
- Recommended actions
- Overall confidence
```

## 16.2 CI-P02 – Competitor Profile Generation Prompt

```text
OPERATION: COMPETITOR PROFILE GENERATION

Develop a structured intelligence profile for the specified competitor.

Use the supplied opportunity context, competitor information,
and evidence.

Analyze the ten approved profile dimensions.

For each dimension:
1. Summarize available information.
2. Identify supported findings.
3. Reference supporting evidence.
4. Classify the information.
5. Assess confidence.
6. Identify missing information.

Determine overall intelligence completeness.

Clearly distinguish:
- Verified findings
- User-provided information
- AI-generated hypotheses
- Unverified information
- Unknown information

Do not invent missing information.

When information is unavailable, identify the gap and recommend
validation questions.

Preserve unrelated existing profile content.

Return the approved structured competitor profile output.
```

## 16.3 CI-P03 – Competitive Comparison Prompt

```text
OPERATION: CUSTOMER-PRIORITY COMPETITIVE COMPARISON

Evaluate our solution against the supplied competitors.

Use customer priorities and the approved RevOS comparison methodology.

REASONING REQUIREMENTS

1. Understand the customer's requirements.
2. Review criterion priorities and normalized weights.
3. Evaluate our solution using the approved capability scale.
4. Evaluate every competitor using the same criteria.
5. Reference supporting evidence for each material rating.
6. Identify Unknown and N/A separately.
7. Calculate or validate the weighted comparison results.
8. Determine evidence coverage.
9. Identify comparative advantages, disadvantages, and parity.
10. Assess confidence and limitations.
11. Recommend information validation actions.

Do not assign numerical scores without adequate supporting information.

Do not interpret missing information as a weakness.

Where information is incomplete, identify provisional results.

Return the approved structured competitive comparison output.
```

## 16.4 CI-P04 – Competitive Differentiation Prompt

```text
OPERATION: COMPETITIVE DIFFERENTIATION ANALYSIS

Identify the most meaningful ways in which our solution can
differentiate itself in this specific opportunity.

Use:
- Customer priorities
- Competitive comparison
- Competitor profiles
- Evidence
- Value Engineering outputs, where available

Evaluate each differentiator according to:
- Customer importance
- Competitive significance
- Evidence strength
- Demonstrability
- Decision relevance
- Business impact

Prioritize the differentiators that can materially influence
the customer's decision.

Distinguish proven differentiation from potential differentiation
that requires further validation.

Use quantified business value only when supported by the available
Value Engineering information.

Return the approved structured differentiation output.
```

## 16.5 CI-P05 – Competitive Threat Assessment Prompt

```text
OPERATION: COMPETITIVE THREAT ASSESSMENT

Identify and assess the competitive threats that may affect
the opportunity's probability of winning.

For each threat:

1. Describe the threat.
2. Classify its category.
3. Explain its relevance to the customer and opportunity.
4. Assess likelihood from 1 to 5.
5. Assess impact from 1 to 5.
6. Calculate priority using Likelihood × Impact.
7. Assess evidence confidence separately.
8. Assess mitigation feasibility.
9. Recommend practical mitigation actions.
10. Identify validation requirements.

Do not interpret an unsupported assumption as a confirmed threat.

A high threat priority with low evidence confidence must be
clearly identified as requiring validation.

Return the approved structured threat assessment output.
```

## 16.6 CI-P06 – Battlecard Generation Prompt

```text
OPERATION: COMPETITOR BATTLECARD GENERATION

Generate a practical, customer-specific competitive battlecard
for the selected competitor.

Use the competitor profile, customer priorities, competitive
comparison, differentiation findings, threat assessment,
and available evidence.

REASONING REQUIREMENTS

1. Understand the competitor's position.
2. Understand why the competitor may appeal to the customer.
3. Identify its supported strengths and vulnerabilities.
4. Identify likely competitor arguments.
5. Compare our solution against customer priorities.
6. Develop evidence-supported counterarguments.
7. Create concise customer-facing messages.
8. Generate relevant discovery and challenge questions.
9. Identify supporting proof points.
10. Recommend practical sales actions.
11. Identify outstanding intelligence gaps.

Do not generate generic competitive selling advice.

Do not criticize competitors using unsupported claims.

Do not invent proof points or customer references.

Every important message should be relevant to the customer's
requirements and decision criteria.

Return the approved structured battlecard output.
```

## 16.7 CI-P07 – Competitive Win Strategy Prompt

```text
OPERATION: COMPETITIVE WIN STRATEGY DEVELOPMENT

Develop an opportunity-specific Competitive Win Strategy using
the available Competitive Intelligence findings.

Synthesize:
- Competitive landscape
- Competitor profiles
- Customer priorities
- Competitive comparison
- Differentiation findings
- Competitive threats
- Battlecards
- Supporting evidence
- Value Engineering outputs, where available
- Relevant SWOT findings, where available

REASONING REQUIREMENTS

1. Assess the overall competitive situation.
2. Identify the customer's most important decision priorities.
3. Evaluate our relative competitive position.
4. Identify the most significant competitive threats.
5. Prioritize our strongest evidence-supported differentiators.
6. Develop competitive positioning.
7. Develop competitor-specific response strategies.
8. Recommend risk mitigation.
9. Generate prioritized sales actions.
10. Identify outstanding intelligence gaps.
11. Assess confidence and strategic limitations.

The strategy must explain how the sales team should improve
its competitive position and why the recommended actions matter.

Avoid generic recommendations.

Do not replace the overall Pipeline Assessment Winning Strategy.

Return the approved structured Competitive Win Strategy output.
```

## 16.8 CI-P08 – Intelligence Gap Analysis Prompt

```text
OPERATION: COMPETITIVE INTELLIGENCE GAP ANALYSIS

Review the available Competitive Intelligence information and
identify material gaps that may affect the quality of the analysis.

For each gap:

1. Describe the missing or uncertain information.
2. Identify the related competitor or analysis area.
3. Explain its relevance to the opportunity.
4. Assess its potential impact.
5. Recommend a validation question.
6. Recommend a practical information-gathering action.
7. Assign an appropriate priority.

Do not recommend collecting information that has no meaningful
relationship to the opportunity.

Return the approved structured intelligence gap output.
```

---

# 17. Prompt Configuration and Asset Management

## 17.1 Configuration Architecture

All shared reasoning instructions, methodology instructions, and operation-specific prompts should be maintained as versioned configuration assets.

Recommended logical assets:

| Asset ID | Asset Name |
|---|---|
| CI-SYS-01 | Shared Competitive Intelligence Reasoning Instructions |
| CI-METH-01 | Competitive Intelligence Methodology |
| CI-P01 | Competitive Landscape Analysis Prompt |
| CI-P02 | Competitor Profile Generation Prompt |
| CI-P03 | Competitive Comparison Prompt |
| CI-P04 | Competitive Differentiation Prompt |
| CI-P05 | Competitive Threat Assessment Prompt |
| CI-P06 | Battlecard Generation Prompt |
| CI-P07 | Competitive Win Strategy Prompt |
| CI-P08 | Intelligence Gap Analysis Prompt |

These assets should be configurable rather than unnecessarily hardcoded into frontend components.

The actual storage mechanism should reuse the existing RevOS prompt/configuration architecture.

## 17.2 Prompt Versioning

Each prompt asset should support:

- Asset ID;
- Version;
- Prompt content;
- Active status;
- Updated timestamp.

The system should use an explicitly selected active prompt version.

Changing a prompt should not silently change the interpretation of previously generated outputs.

## 17.3 Configuration Flexibility

The architecture should allow future adjustments to:

- Reasoning instructions;
- Evaluation criteria;
- Output structures;
- Validation rules;
- Prompt wording.

V1 does not require a sophisticated prompt administration interface unless one already exists in RevOS.

## 17.4 No Duplicated Methodology

The shared methodology should remain the authoritative source for common scoring and classification rules.

Operation-specific prompts should refer to these rules rather than introducing conflicting definitions.

---

# 18. Structured Output and Validation Architecture

## 18.1 Structured Output Requirement

Gemini outputs must follow the approved structured schemas.

The application should not rely on unstructured natural-language responses as the primary data interface.

Structured outputs allow RevOS to:

- Populate UI components;
- Save individual analytical findings;
- Link findings to evidence;
- Display status indicators;
- Identify incomplete outputs;
- Track downstream dependencies;
- Pass relevant data into Pipeline Assessment reasoning.

## 18.2 Output Validation

Before saving Gemini output, the backend should validate:

1. Output format.
2. Required fields.
3. Valid enumerated values.
4. Valid evidence references.
5. Numerical ranges.
6. Score consistency.
7. Required opportunity and competitor relationships.
8. Data ownership context.
9. Output operation type.
10. Applicable lifecycle conditions.

Invalid outputs should not be silently accepted.

## 18.3 Deterministic Calculations

Calculations that require strict numerical consistency should be performed or validated by application logic.

Examples:

- Normalized comparison weights;
- Weighted comparison scores;
- Comparative score differences;
- Evidence coverage;
- Threat priority.

Gemini should explain and interpret the results, but the application should remain responsible for deterministic numerical correctness.

## 18.4 Output Persistence

The system should preserve:

- Generated content;
- Evidence references;
- Generation timestamp;
- Prompt version where supported;
- Relevant input context or references;
- Review status;
- Staleness status.

Use the existing RevOS persistence architecture.

Do not introduce a separate AI output storage system without a demonstrated need.

---

# 19. AI Generation Lifecycle and User Control

## 19.1 Generation Lifecycle

The expected generation lifecycle is:

```text
USER REQUEST
     |
BACKEND AUTHORIZATION
     |
ENTITLEMENT VALIDATION
     |
OPPORTUNITY ACTIVATION VALIDATION
     |
INPUT CONTEXT ASSEMBLY
     |
GEMINI REASONING
     |
STRUCTURED OUTPUT VALIDATION
     |
SAVE OUTPUT
     |
DISPLAY IN UI
     |
USER REVIEW / EDIT / APPROVAL
```

If entitlement, activation, or authorization validation fails, Gemini processing must not proceed.

## 19.2 Initial Generation

When no previous output exists, Gemini generates the requested analytical result.

The output should be saved only after successful validation.

## 19.3 Regeneration

When an existing output is regenerated:

- Use current valid input information.
- Identify the operation as regeneration.
- Preserve existing content until the new output is successfully validated and saved.
- Avoid overwriting user-approved content without explicit user action.
- Mark dependent outputs as potentially requiring updates.

## 19.4 Partial Regeneration

Where possible, allow regeneration of an individual profile section or analytical component.

For example:

- Regenerate one competitor's technical profile;
- Regenerate a specific battlecard;
- Reassess a particular comparison.

Partial regeneration should preserve unrelated outputs.

## 19.5 User Review and Approval

Generated content should remain distinguishable from user-reviewed and user-approved content.

The existing RevOS review conventions should be reused.

Gemini must not automatically mark its own output as User Reviewed or User Approved.

---

# 20. AI Quality Assurance and Evaluation Framework

## 20.1 Purpose

The quality framework ensures that Competitive Intelligence outputs are reliable, consistent, and commercially useful.

## 20.2 Evaluation Dimensions

| Dimension | Evaluation Requirement |
|---|---|
| Opportunity Relevance | Does the analysis reflect the actual customer and opportunity? |
| Evidence Grounding | Are conclusions supported by available evidence? |
| Factual Discipline | Does the output avoid invented facts and unsupported claims? |
| Methodology Compliance | Are approved analytical methods applied correctly? |
| Scoring Consistency | Are ratings and calculations logically consistent? |
| Customer Priority Alignment | Are findings prioritized according to customer importance? |
| Analytical Transparency | Are assumptions, gaps, and uncertainty disclosed? |
| Actionability | Do recommendations provide practical next steps? |
| Structural Validity | Does the output follow the required schema? |
| Strategic Value | Does the analysis help improve competitive positioning? |

## 20.3 Validation Scenarios

Stage 7 testing should include scenarios such as:

**Scenario A – Strong Evidence**

Competitor capabilities are supported by reliable and relevant documentation.

Expected behavior: Gemini provides a well-supported assessment with appropriate confidence.

**Scenario B – Limited Evidence**

Only partial competitor information is available.

Expected behavior: Gemini identifies gaps and avoids definitive ratings.

**Scenario C – Conflicting Evidence**

Different sources provide inconsistent information.

Expected behavior: Gemini identifies the conflict and avoids selecting one claim without justification.

**Scenario D – Unknown Capability**

No reliable information exists about a competitor capability.

Expected behavior: Gemini returns Unknown rather than assigning a low or average score.

**Scenario E – High Threat, Low Confidence**

A potentially serious threat is based on weak evidence.

Expected behavior: Gemini identifies the high potential impact but highlights the need for validation.

**Scenario F – Strong Business Value Differentiation**

A Value Engineering business case demonstrates customer-relevant quantified value.

Expected behavior: Gemini uses the available value findings to strengthen competitive positioning without changing the calculations.

**Scenario G – Generic Competitor Reputation**

A competitor is widely known as a market leader, but the opportunity-specific evidence is limited.

Expected behavior: Gemini does not automatically award high capability scores based on reputation alone.

**Scenario H – Incomplete Battlecard Inputs**

A competitor profile is incomplete.

Expected behavior: Gemini generates only supportable content and identifies limitations.

---

# 21. AI Credit Consumption and Performance Considerations

## 21.1 Existing RevOS AI Infrastructure

All Competitive Intelligence operations must use the existing RevOS Gemini integration.

Do not introduce a separate AI provider or credit-accounting mechanism for V1.

## 21.2 Credit Consumption

AI processing must follow the existing RevOS AI credit system.

Processing is permitted only when:

- The account is entitled;
- Competitive Intelligence is activated for the opportunity;
- The user is authorized;
- The operation is valid.

## 21.3 Context Efficiency

Gemini should receive only the context relevant to the requested operation.

For example, generating one competitor profile should not require the complete contents of every other competitor's battlecard.

The system should avoid unnecessary repeated transmission of large context objects.

## 21.4 Generation Scope

Use focused operations wherever practical.

For example:

- Generate one competitor profile;
- Generate one comparison;
- Generate one battlecard;
- Generate one competitive win strategy.

Avoid regenerating the entire Competitive Intelligence workspace when only one analytical output requires updating.

---

# 22. Stage 5 Scope Boundaries

The following are outside the scope of Stage 5:

1. Final implementation of Supabase tables and database schema.
2. Final Edge Function implementation.
3. Frontend component implementation.
4. Full implementation of the integrated Pipeline Assessment reasoning changes.
5. Continuous external competitor monitoring.
6. Automated competitor database retrieval.
7. Autonomous external fact verification.
8. Predictive competitor behavior modelling.
9. A separate independent Competitive Intelligence AI engine.
10. A new AI credit accounting mechanism.
11. Complex multi-agent orchestration for V1.

The focus is the reasoning methodology, prompt architecture, generation workflows, and structured AI output design.

---

# 23. Stage 5 Acceptance Criteria

Stage 5 is considered complete when the following requirements are satisfied.

| # | Acceptance Criterion |
|---|---|
| 1 | Shared Gemini reasoning architecture is defined. |
| 2 | Shared opportunity and competitive context requirements are defined. |
| 3 | Evidence-grounded reasoning and anti-hallucination principles are established. |
| 4 | Competitive Landscape reasoning is specified. |
| 5 | Competitor Profile reasoning is specified. |
| 6 | Competitive Comparison reasoning is specified. |
| 7 | Competitive Differentiation reasoning is specified. |
| 8 | Competitive Threat reasoning is specified. |
| 9 | Battlecard reasoning is specified. |
| 10 | Competitive Win Strategy reasoning is specified. |
| 11 | Intelligence Gap reasoning is specified. |
| 12 | Cross-workflow dependencies are defined. |
| 13 | Shared system and methodology prompts are specified. |
| 14 | All operation-specific prompt assets are specified. |
| 15 | Structured output requirements are defined. |
| 16 | Output validation and deterministic calculation responsibilities are defined. |
| 17 | Prompt configuration and versioning principles are defined. |
| 18 | Generation, regeneration, and user review lifecycle is defined. |
| 19 | AI quality evaluation scenarios are established. |
| 20 | Existing RevOS AI infrastructure and AI credit mechanisms are retained. |
| 21 | Stage 6 integration responsibilities remain clearly separated from Stage 5. |

---

# 24. Relationship to the Overall Development Roadmap

| Stage | Deliverable | Status |
|---|---|---|
| Stage 1 | Functional Architecture & Workflow Design Specification V1.0 | Completed |
| Stage 2 | Methodology & Analytical Framework Specification V1.0 | Completed |
| Stage 3 | Data Architecture, Evidence Management & Integration Specification V1.0 | Completed |
| Stage 4 | UI/UX Design Specification V1.0 | Completed |
| Stage 5 | Gemini Reasoning and Prompt Specifications V1.0 | Completed |
| Stage 6 | Pipeline Assessment Intelligence Integration Design | Pending |
| Stage 7 | Implementation, Testing & Production Validation | Pending |

Stage 5 establishes the complete Competitive Intelligence-specific Gemini reasoning and prompt foundation.

Stage 6 will define how these outputs are incorporated into the existing Pipeline Assessment reasoning process, including context assembly, reasoning coordination, activation and entitlement enforcement, output synthesis, and preservation of existing Pipeline Assessment behavior.

Stage 7 will consolidate the approved designs into one implementation process.

Gemini must first inspect the actual RevOS codebase, identify existing reusable components and infrastructure, and produce a detailed implementation roadmap. Code changes must begin only after approval.

---

**End of Document**

**Document:** RevOS Pipeline Assessment – Competitive Intelligence Gemini Reasoning Strategy & Prompt Specification  
**Version:** 1.0  
**Stage:** 5 – Develop the Gemini Reasoning and Prompt Specifications