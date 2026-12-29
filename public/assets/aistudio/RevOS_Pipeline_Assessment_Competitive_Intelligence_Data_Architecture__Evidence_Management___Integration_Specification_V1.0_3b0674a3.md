# RevOS Pipeline Assessment
# Competitive Intelligence Data Architecture, Evidence Management & Integration Specification V1.0

**Stage:** 3 – Data Architecture & Evidence Management  
**Product:** RevOS Pipeline Assessment – Competitive Intelligence & Battlecard  
**Document Status:** Design Specification  
**Version:** 1.0

---

# 1. Purpose and Design Objectives

## 1.1 Purpose

This specification defines the data architecture, evidence management principles, data relationships, lifecycle management, access controls, and integration requirements for the Competitive Intelligence & Battlecard capability embedded within RevOS Pipeline Assessment.

It translates the functional architecture established in Stage 1 and the analytical methodology established in Stage 2 into a coherent data design.

The objective is to ensure that Competitive Intelligence:

1. Maintains structured, opportunity-specific competitive intelligence.
2. Supports evidence-based competitor analysis and comparison.
3. Preserves traceability between source information, analytical findings, and AI-generated recommendations.
4. Supports the five-page Competitive Intelligence workspace.
5. Integrates correctly with existing Pipeline Assessment data and AI reasoning.
6. Respects subscription entitlements and opportunity-level activation.
7. Preserves historical information and generated assessment results.
8. Reuses existing RevOS data architecture, security mechanisms, and AI consumption controls wherever practical.

## 1.2 Core Design Principles

The following principles govern the architecture.

| Principle | Design Requirement |
|---|---|
| Opportunity-centric | Competitive Intelligence is associated with a specific Pipeline Assessment opportunity. |
| Evidence-first | Analytical findings must be traceable to supporting information wherever possible. |
| Structured intelligence | Competitor information and comparisons must use defined data structures rather than unstructured AI-generated text alone. |
| Explicit activation | Competitive Intelligence contributes to integrated reasoning only when explicitly activated for the opportunity. |
| Entitlement-controlled | Only Paid, Super Paid, and Enterprise accounts are eligible to use the feature. |
| Lifecycle separation | Feature activation, analysis progress, and AI review/approval are separate concepts. |
| Historical preservation | Deactivation or entitlement changes must not automatically delete previously saved data. |
| Controlled integration | Existing Pipeline Assessment reasoning must receive only eligible, sufficiently complete, and valid Competitive Intelligence outputs. |
| Reuse existing architecture | Existing Supabase structures, entitlement mechanisms, AI functions, and data-isolation patterns should be reused where appropriate. |
| V1 simplicity | Avoid unnecessary tables, duplicated information, excessive audit mechanisms, and speculative functionality. |

---

# 2. Data Architecture Overview

## 2.1 Logical Architecture

The Competitive Intelligence data architecture consists of six logical layers.

**Layer 1 – Opportunity Context**

Provides the existing Pipeline Assessment opportunity information that Competitive Intelligence needs.

**Layer 2 – Competitive Intelligence Workspace**

Stores the opportunity's competitor landscape, competitor profiles, comparative assessments, battlecards, and competitive win strategy.

**Layer 3 – Evidence Management**

Maintains supporting evidence, source information, provenance, verification status, confidence, and relationships between evidence and analytical findings.

**Layer 4 – Analytical Outputs**

Stores structured analytical results generated through the Competitive Intelligence methodology.

**Layer 5 – Lifecycle and Access Management**

Controls feature activation, subscription eligibility, analysis status, review status, and access permissions.

**Layer 6 – Pipeline Assessment Integration**

Provides validated Competitive Intelligence outputs to the existing Pipeline Assessment AI reasoning process when all integration conditions are satisfied.

Conceptually:

```text
                    REVOS PLATFORM
                         |
                  PIPELINE ASSESSMENT
                         |
                  Opportunity Context
                         |
              COMPETITIVE INTELLIGENCE
                         |
        +----------------+----------------+
        |                |                |
  Competitive       Competitor       Competitive
   Landscape          Profiles         Comparison
        |                |                |
        +----------------+----------------+
                         |
                   Battlecards
                         |
               Competitive Win Strategy
                         |
                Analytical Outputs
                         |
                Evidence Management
                         |
              Activation & Entitlement
                         |
              Integration Eligibility
                         |
              PIPELINE ASSESSMENT AI
                         |
             Integrated Winning Strategy
             and Recommended Actions
```

This represents the logical relationships, not a required physical database structure.

## 2.2 Opportunity-Level Data Ownership

Each Competitive Intelligence workspace belongs to one Pipeline Assessment opportunity.

The opportunity is the primary business context and should provide the relationship between:

- Opportunity ID
- Customer
- Customer business segment
- Revenue motion
- Solution category
- Opportunity description
- Customer business problems
- Customer requirements
- Existing Pipeline Assessment findings
- SWOT analysis
- Value Engineering business case, where available

Competitive Intelligence should reference this existing context rather than duplicate it unnecessarily.

Where opportunity context changes, the system should identify dependent Competitive Intelligence outputs that may require review or regeneration.

## 2.3 Organization and User Context

Competitive Intelligence must follow the existing RevOS organization and data-isolation architecture.

Each record must be associated with the appropriate ownership and access context, using existing fields or equivalent mechanisms where available:

- Organization ID
- Opportunity ID
- Created by user ID
- Last updated by user ID, where supported

For individual accounts, the organization context should follow the existing RevOS personal-account model.

For Enterprise accounts, access must respect the organization's existing hierarchy, opportunity visibility, and permissions.

V1 does not introduce a separate organization-wide competitor intelligence repository.

Future organization-level reuse may be considered, but it is outside this specification.

---

# 3. Core Data Objects and Relationships

The following are conceptual data objects. They do not mandate one database table per object.

During Stage 7, Gemini must inspect the existing Supabase schema and determine whether each object should be implemented as:

- An extension of an existing table;
- A structured JSON object;
- A related child record;
- A new database table; or
- A combination of these approaches.

The implementation must use the simplest architecture that preserves data integrity, access control, and maintainability.

## 3.1 Competitive Intelligence Workspace

Represents the Competitive Intelligence workspace for an opportunity.

Conceptual attributes:

| Attribute | Description |
|---|---|
| Workspace ID | Unique identifier, if required by the existing architecture |
| Opportunity ID | Associated Pipeline Assessment opportunity |
| Organization ID | Associated organization or personal-account context |
| Activation Status | Whether Competitive Intelligence is selected for this opportunity |
| Analysis Status | Current analysis lifecycle status |
| Created By | User who initiated the workspace |
| Created At | Creation timestamp |
| Updated By | Last updating user |
| Updated At | Last update timestamp |

The workspace serves as the logical container for the five functional pages.

It should not independently duplicate the opportunity's business information.

## 3.2 Competitive Landscape Object

Stores the competitors and competing alternatives identified for the opportunity.

Each landscape entry should contain:

| Attribute | Description |
|---|---|
| Competitor ID | Unique identifier |
| Opportunity ID | Associated opportunity |
| Competitor Name | Company, solution, technology, or alternative name |
| Competitor Type | Direct, indirect, incumbent, alternative technology, internal development, or status quo/no-decision |
| Competitive Role | Description of its role in the opportunity |
| Current Position | Known position in the customer's decision process |
| Description | Relevant background information |
| Intelligence Status | Current information completeness |
| Evidence References | Related supporting evidence |
| Created/Updated Information | Ownership and timestamps |

The competitor type must follow the classifications established in Stage 2.

A competitor entry must not automatically be interpreted as a verified competitive threat.

For example, the presence of an incumbent solution does not establish that the incumbent is technically superior or commercially preferable.

## 3.3 Competitor Profile Object

Stores structured intelligence about each competitor.

The profile should support the following information categories:

1. Company and market positioning.
2. Products and solutions.
3. Industry and domain expertise.
4. Technical competence.
5. Implementation and delivery capabilities.
6. Commercial positioning.
7. Service and support.
8. Customer relationship.
9. Business value proposition.
10. Strategic positioning.

Each profile should support:

- User-entered information;
- AI-assisted analysis;
- Evidence references;
- Unknown or incomplete information;
- Analytical confidence;
- Last updated timestamp.

The architecture should allow profile information to be updated incrementally.

Updating one profile section should not unnecessarily overwrite unrelated profile information.

## 3.4 Competitive Comparison Object

Stores the structured comparison between our solution and relevant competitors.

The comparison should contain:

| Attribute | Description |
|---|---|
| Comparison ID | Identifier for the comparison |
| Opportunity ID | Associated opportunity |
| Competitor ID | Competitor being compared |
| Comparison Criteria | Applicable customer-relevant evaluation criteria |
| Customer Priority | Priority score from 1–5 |
| Criterion Weight | Normalized criterion weight |
| Our Capability Score | Our solution's rating |
| Competitor Capability Score | Competitor's rating |
| Comparative Difference | Difference between the two scores |
| Evidence Coverage | Coverage of applicable criteria with sufficient information |
| Confidence | Confidence in the analytical assessment |
| Analytical Findings | Advantages, disadvantages, and parity areas |

The comparison must follow the Stage 2 methodology.

The architecture must preserve the distinction between:

- Unknown information;
- Not applicable criteria;
- Insufficient evidence;
- A genuine low capability score.

Unknown must never be converted into a numerical zero or an assumed average score.

## 3.5 Battlecard Object

Stores competitor-specific battlecard information.

Each battlecard should be associated with:

- Opportunity ID;
- Competitor ID;
- Relevant comparison findings;
- Supporting evidence;
- Generated analytical content.

Its structured content should support:

1. Competitor overview.
2. Competitor strengths.
3. Competitor vulnerabilities.
4. Our competitive advantages.
5. Likely competitor arguments.
6. Recommended counterarguments.
7. Customer-facing messages.
8. Discovery and challenge questions.
9. Relevant proof points.
10. Recommended sales actions.

A battlecard should retain the relationship between its conclusions and the underlying comparison or evidence.

It must not introduce unsupported competitor claims.

## 3.6 Competitive Win Strategy Object

Stores the Competitive Intelligence-specific competitive win strategy.

Its content should include:

- Competitive situation summary;
- Customer priorities;
- Key competitive threats;
- Differentiation priorities;
- Competitive positioning;
- Recommended responses;
- Risk mitigation;
- Competitive sales actions;
- Remaining intelligence gaps.

This object represents the competitive analysis perspective.

It must not replace or duplicate the overall Pipeline Assessment Winning Strategy.

The overall Pipeline Assessment reasoning process remains responsible for combining:

- Opportunity context;
- SWOT findings;
- Value Engineering business case;
- Competitive Intelligence findings, when eligible;
- Other applicable Pipeline Assessment inputs.

## 3.7 Analytical Output Object

Analytical outputs may be stored as structured fields, JSON objects, or related records depending on the existing architecture.

Each important AI-generated analytical output should retain sufficient metadata to support traceability:

- Output type;
- Associated opportunity;
- Associated competitor, where applicable;
- Related evidence references;
- Generation timestamp;
- AI generation or model metadata, where already supported;
- Analytical confidence;
- Review status;
- Approval status, where applicable.

The purpose is to distinguish the underlying source information from the conclusions derived from it.

---

# 4. Evidence Management Architecture

## 4.1 Evidence Management Principles

Evidence management is central to Competitive Intelligence.

The system must distinguish between:

1. Information supplied by the user;
2. Information supported by identifiable sources;
3. Information independently verified by the user;
4. AI-generated analytical hypotheses;
5. Information that remains unverified;
6. Information that is unknown or insufficient.

The system must not present AI-generated hypotheses as established facts.

## 4.2 Evidence Categories

The following evidence categories must be supported.

| Evidence Category | Definition | Treatment |
|---|---|---|
| Verified Evidence | Information reviewed and explicitly confirmed by an authorized user or supported by a verification process | May support conclusions subject to source quality |
| User-Provided Information | Information entered or supplied by the user without independent verification | Retain its origin and distinguish it from verified evidence |
| AI-Generated Hypothesis | An analytical assumption or hypothesis generated by AI | Must be explicitly labelled as a hypothesis |
| Unverified Information | Information from a source or user input that has not been sufficiently validated | May support provisional analysis with appropriate caveats |
| Unknown / Insufficient Information | Information that is unavailable or inadequate | Must remain unknown; cannot be converted into a negative assessment |

These classifications must remain visible in the evidence and analytical workflows.

## 4.3 Evidence Record – Conceptual Structure

Each evidence item should support the following attributes.

| Attribute | Description |
|---|---|
| Evidence ID | Unique identifier |
| Opportunity ID | Associated opportunity |
| Competitor ID | Related competitor, where applicable |
| Evidence Title | Short descriptive title |
| Evidence Description | Summary of the information |
| Evidence Category | One of the defined evidence categories |
| Source Type | User input, document, website, customer statement, internal record, or other source |
| Source Reference | Source name, document reference, URL, or other traceable identifier |
| Source Date | Date of the original information, if known |
| Recorded Date | Date the evidence was added |
| Verification Status | Verified, unverified, or pending verification |
| Source Reliability | Assessment of source reliability |
| Confidence | Analytical confidence where applicable |
| Related Criteria | Relevant comparison criteria or analytical dimensions |
| Related Outputs | Associated findings, comparisons, or battlecard conclusions |
| Created By | User or system origin |
| Updated At | Last update timestamp |

Not every field must be mandatory.

For example, a user-entered observation may not have an external source URL. The system should preserve its origin without forcing artificial source references.

## 4.4 Evidence Provenance

Every important analytical conclusion should be traceable to one or more of the following:

- A specific evidence item;
- A user-provided observation;
- An existing opportunity record;
- A clearly labelled AI-generated hypothesis.

Where an AI-generated conclusion has no supporting evidence, the system must identify it as an inference or hypothesis.

The system should not fabricate:

- Competitor product capabilities;
- Competitor pricing;
- Customer references;
- Performance results;
- Implementation capabilities;
- Market positions;
- Competitor weaknesses.

Where supporting evidence is unavailable, the AI should state that the information is unknown or requires validation.

## 4.5 Evidence Reliability and Analytical Confidence

Evidence reliability and analytical confidence are related but different concepts.

**Source Reliability** concerns the credibility and quality of the information source.

**Analytical Confidence** concerns how strongly the available information supports a particular conclusion.

The system should avoid treating these as interchangeable scores.

For V1, source reliability may use a simple qualitative classification:

- High;
- Medium;
- Low;
- Unknown.

Analytical confidence follows the Stage 2 five-point scale:

| Score | Interpretation |
|---|---|
| 5 | Very High Confidence |
| 4 | High Confidence |
| 3 | Moderate Confidence |
| 2 | Low Confidence |
| 1 | Very Low Confidence |
| Unknown | Insufficient basis to assess confidence |

The confidence score should reflect the quality, relevance, consistency, and completeness of the available evidence.

An unknown confidence level must not be silently converted into a numerical score.

## 4.6 Evidence-to-Analysis Relationships

Evidence may support multiple analytical outputs.

For example, a customer reference or technical document may support:

- A competitor profile;
- A technical capability rating;
- A competitive comparison;
- A battlecard argument;
- A competitive differentiation finding.

The architecture should therefore allow evidence to be associated with multiple relevant analytical records without unnecessarily duplicating the original evidence.

Where the existing data architecture supports it, use reusable evidence references.

Where that would require disproportionate complexity, a simpler structured relationship is acceptable for V1.

## 4.7 Evidence Coverage

Evidence Coverage must follow the Stage 2 methodology.

For competitive comparison:

**Evidence Coverage = Sum of normalized criterion weights for criteria with sufficient supporting information.**

Evidence Coverage should be expressed as a percentage.

It indicates how much of the weighted evaluation has adequate information.

It does not mean that all supporting information has been independently verified.

The system must distinguish:

- High evidence coverage with verified evidence;
- High evidence coverage with user-provided or unverified information;
- Low evidence coverage;
- High analytical uncertainty despite apparently complete information.

The AI must communicate these distinctions in its findings.

---

# 5. Lifecycle and Status Management

## 5.1 Three Separate Status Dimensions

The architecture must maintain three distinct status dimensions.

### A. Opportunity-Level Activation Status

Indicates whether the user has selected Competitive Intelligence for the opportunity.

| Status | Meaning |
|---|---|
| Not Selected | Competitive Intelligence has not been activated |
| Selected | The user has explicitly activated the feature for the opportunity |

Activation is a user decision, not an indication of analysis completion.

### B. Analysis Lifecycle Status

Indicates the progress of the Competitive Intelligence analysis.

| Status | Meaning |
|---|---|
| Not Started | Feature selected, but no substantive analysis has been completed |
| In Progress | Some competitive intelligence work has been completed |
| Completed | The defined analysis has reached a sufficiently complete state |
| Requires Update | Existing analysis has become outdated or materially affected by changes |

The lifecycle status must remain separate from activation.

### C. AI Review and Approval Status

Indicates the review state of AI-generated content.

The existing RevOS conventions should be reused where possible, including:

- AI Generated;
- User Reviewed;
- User Approved.

These states must not be used as substitutes for the analysis lifecycle.

For example, a Competitive Intelligence workspace may be Completed while some AI-generated findings remain unapproved.

## 5.2 Activation Workflow

The activation workflow must follow the frozen V1.1 amendments.

1. User opens Pipeline Assessment.
2. Competitive Intelligence appears as a collapsible section, initially collapsed.
3. User expands the section.
4. The section displays a short feature introduction and the activation control:

   **Use Competitive Intelligence for this opportunity**

5. The system checks the user's current entitlement.
6. If eligible, the user may activate the feature.
7. Once activated, the five-page Competitive Intelligence workspace becomes accessible.
8. If not activated, Competitive Intelligence remains excluded from integrated Pipeline Assessment reasoning.

The five-page workspace consists of:

- Competitive Landscape;
- Competitor Profiles;
- Competitive Comparison;
- Battlecards;
- Competitive Win Strategy.

The pages are accessed through one horizontal tab bar within the Competitive Intelligence section.

## 5.3 Entitlement Status

Competitive Intelligence is an advanced Pipeline Assessment feature.

| Account Type | Eligibility |
|---|---|
| Free | Not Eligible |
| Paid | Eligible |
| Super Paid | Eligible |
| Enterprise | Eligible |

The existing Backend Feature Entitlements architecture must determine eligibility.

No separate Competitive Intelligence entitlement system should be introduced.

## 5.4 Activation and Entitlement Are Independent

The system must evaluate two independent conditions:

**Entitlement:** Is the account allowed to use Competitive Intelligence?

**Activation:** Has the user explicitly selected Competitive Intelligence for this opportunity?

Both conditions must be satisfied before the feature can contribute to Pipeline Assessment AI reasoning.

An eligible user who has not activated Competitive Intelligence must not have their saved Competitive Intelligence information incorporated into future reasoning.

An activated opportunity belonging to an ineligible account must also be excluded.

## 5.5 Deactivation

When a user unchecks the activation control:

- Competitive Intelligence becomes inactive for that opportunity.
- Existing Competitive Intelligence records remain saved.
- No existing records are deleted.
- Future Pipeline Assessment AI reasoning excludes Competitive Intelligence inputs.
- Existing generated Pipeline Assessment results are not silently overwritten.
- If the user subsequently requests refreshed reasoning, Competitive Intelligence must be excluded.

Reactivation restores access to previously saved Competitive Intelligence analysis, subject to current entitlement and authorization.

## 5.6 Entitlement Downgrade or Expiration

If an account loses its entitlement:

- Competitive Intelligence functionality must become unavailable.
- New Competitive Intelligence AI processing must be blocked.
- Direct API and Edge Function access must be rejected.
- Previously saved data should be retained.
- Competitive Intelligence must be excluded from future integrated reasoning.

Whether a downgraded user may view or export previously saved Competitive Intelligence data should follow the broader RevOS account and data-retention policies.

This specification does not grant continued access to the feature merely because historical records exist.

---

# 6. Data Dependency and Freshness Management

## 6.1 Purpose

Competitive Intelligence outputs are interdependent.

Changes to upstream information may invalidate downstream analysis.

The system must identify when previously generated outputs are potentially outdated.

It must not silently present stale analysis as current.

## 6.2 Dependency Relationships

The following dependency model applies.

| Updated Information | Potentially Affected Outputs |
|---|---|
| Competitive landscape | Competitor profiles, comparison, battlecards, competitive win strategy |
| Competitor profile | Competitive comparison, battlecards, competitive win strategy |
| Customer priorities | Competitive comparison, differentiation analysis, battlecards, competitive win strategy |
| Our solution capabilities | Competitive comparison, differentiation analysis, battlecards, competitive win strategy |
| Evidence supporting comparison | Relevant comparison ratings and downstream outputs |
| Competitive comparison | Battlecards and competitive win strategy |
| Battlecards | Competitive win strategy |
| Opportunity context | Any Competitive Intelligence output materially dependent on the changed context |
| Value Engineering business case | Competitive differentiation and competitive win strategy, where the changed value information is relevant |

## 6.3 Staleness Handling

When an upstream object changes:

1. Identify affected downstream outputs.
2. Mark affected outputs as potentially outdated or requiring update.
3. Preserve existing output content.
4. Notify the user where appropriate.
5. Allow regeneration or review of affected outputs.

The system should avoid automatically regenerating every downstream output after a minor edit.

A change should only invalidate outputs that materially depend on the modified information.

## 6.4 Workspace-Level Status

The workspace-level analysis status should reflect the condition of its underlying components.

For example:

- A workspace may remain In Progress while some pages are complete.
- A completed workspace may transition to Requires Update after a material change.
- Regenerating one battlecard should not automatically mark every unrelated competitor profile as incomplete.

The implementation should reuse existing RevOS status conventions where practical.

## 6.5 Generated Output Versioning

Where the existing RevOS architecture supports it, the system should retain enough information to distinguish earlier and newer AI-generated outputs.

At minimum, important generated outputs should have:

- Generation timestamp;
- Relevant source or input references;
- Current/stale status;
- Review status.

V1 does not require a sophisticated version-control engine.

A lightweight approach that preserves previous content where practical and clearly identifies the latest valid output is sufficient.

---

# 7. Pipeline Assessment Integration Architecture

## 7.1 Integration Objective

Competitive Intelligence is an optional analytical input to the existing Pipeline Assessment reasoning process.

It is not a separate Pipeline Assessment engine.

The overall Pipeline Assessment AI reasoning process remains responsible for synthesizing the relevant findings into:

- Winning Strategy;
- Recommended Actions;
- Risk considerations;
- Opportunity assessment conclusions.

Competitive Intelligence contributes competitor-specific intelligence and competitive positioning.

## 7.2 Integration Eligibility Gate

Before Competitive Intelligence data is passed to the Pipeline Assessment AI reasoning process, the system must evaluate the following conditions.

**Condition 1 – Current Entitlement**

The account must currently be eligible.

**Condition 2 – Opportunity Activation**

The user must have explicitly selected Competitive Intelligence for the opportunity.

**Condition 3 – Valid Available Outputs**

Relevant Competitive Intelligence outputs must exist and satisfy the minimum validity and completeness requirements.

**Condition 4 – Authorization**

The requesting user must have permission to access the opportunity and its Competitive Intelligence data.

Conceptually:

```text
IF current_entitlement = TRUE
AND opportunity_activation = TRUE
AND user_authorized = TRUE
AND valid_competitive_outputs_exist = TRUE

THEN
    INCLUDE eligible Competitive Intelligence outputs
    IN Pipeline Assessment reasoning

ELSE
    EXCLUDE Competitive Intelligence outputs
```

This gate must be enforced by the backend.

Frontend visibility or checkbox state alone is insufficient.

## 7.3 Integration Behavior by Scenario

| Scenario | Competitive Intelligence in Integrated Reasoning |
|---|---|
| Free account | Excluded |
| Eligible account, not activated | Excluded |
| Eligible account, activated, Not Started | Excluded because no valid outputs exist |
| Eligible account, activated, In Progress | Include only sufficiently complete and valid outputs, with limitations clearly identified |
| Eligible account, activated, Completed | Include relevant valid outputs |
| Eligible account, activated, Requires Update | Use only outputs still considered valid, with update warnings and appropriate caveats |
| Eligible account, previously activated but now deactivated | Excluded |
| Previously eligible account, now downgraded | Excluded |
| Unauthorized user | Request rejected |

An incomplete workspace must not be treated as a completed competitive assessment.

## 7.4 Integration Data Package

The integration layer should provide a structured Competitive Intelligence data package to the existing Pipeline Assessment reasoning process.

Conceptual content:

**A. Competitive Context**
- Competitor landscape;
- Competitor classifications;
- Relevant incumbent and alternative solutions.

**B. Competitor Intelligence**
- Key competitor capabilities;
- Relevant competitor strengths and vulnerabilities;
- Important information gaps.

**C. Comparative Findings**
- Customer-priority comparison;
- Our relative advantages and disadvantages;
- Areas of parity;
- Evidence coverage;
- Analytical confidence.

**D. Competitive Threats**
- Major identified threats;
- Likelihood and impact;
- Evidence confidence;
- Recommended mitigation.

**E. Battlecard Findings**
- Relevant competitor arguments;
- Counterarguments;
- Customer-facing messages;
- Recommended sales responses.

**F. Competitive Win Strategy**
- Differentiation priorities;
- Competitive positioning;
- Competitive response strategy;
- Recommended competitive actions.

**G. Evidence and Limitations**
- Supporting evidence references;
- Evidence classifications;
- Unverified claims;
- Unknown information;
- Stale or incomplete outputs.

The package should contain only relevant information.

It should not duplicate the complete opportunity context, SWOT analysis, or Value Engineering business case when those are already available to the main Pipeline Assessment reasoning process.

## 7.5 Integration with SWOT

SWOT and Competitive Intelligence serve complementary purposes.

- SWOT provides the broader opportunity-level assessment of strengths, weaknesses, opportunities, and threats.
- Competitive Intelligence provides detailed competitor-specific information, comparison, and competitive response analysis.

The integration process should allow competitive findings to enrich relevant SWOT-related strategic conclusions.

It must not automatically overwrite existing SWOT findings.

## 7.6 Integration with Value Engineering

Value Engineering provides the quantified customer business case.

Competitive Intelligence can use its outputs to evaluate:

- Relative business value;
- Economic differentiation;
- Financial advantages;
- Value proposition competitiveness;
- Customer-specific value positioning.

Competitive Intelligence must not modify the underlying Value Engineering calculations.

Where Value Engineering information is unavailable, Competitive Intelligence must not invent quantified financial advantages.

## 7.7 Integrated Reasoning Output

The existing Pipeline Assessment AI reasoning process should consider Competitive Intelligence alongside other applicable opportunity evidence.

For example, it may determine that:

- Our solution has a meaningful technical advantage but insufficient proof.
- An incumbent competitor presents a significant relationship risk.
- A competitor has stronger implementation references in the customer's industry.
- Our quantified business case provides a differentiation opportunity.
- A particular competitor objection requires additional discovery.
- The opportunity requires further competitive validation before a confident win strategy can be established.

These are examples of the type of synthesis expected, not predefined conclusions.

The final Winning Strategy and Recommended Actions remain outputs of the existing Pipeline Assessment reasoning process.

---

# 8. Backend Security and Data Access Architecture

## 8.1 Security Principles

Competitive Intelligence must follow the existing RevOS security architecture.

The implementation must not introduce an independent authentication or authorization mechanism.

Supabase Auth remains the sole authentication system.

The existing Backend Feature Entitlements architecture remains the authority for subscription-based eligibility.

## 8.2 Authorization Requirements

Every Competitive Intelligence read, write, update, delete, generation, and integration operation must validate the applicable permissions.

The backend should verify:

1. User identity.
2. Current account entitlement.
3. Organization context.
4. Opportunity ownership or access rights.
5. User permissions under the existing organization hierarchy.
6. Competitive Intelligence activation where relevant.
7. Whether the requested operation is permitted for the current state.

## 8.3 Supabase Row-Level Security

Supabase RLS policies must protect Competitive Intelligence records.

The implementation should ensure that:

- Users cannot access another user's personal opportunity data.
- Enterprise users cannot access opportunities outside their permitted organizational scope.
- Competitive Intelligence records inherit the correct opportunity and organization access restrictions.
- Direct database requests cannot bypass the intended access rules.

Where the existing architecture provides reusable RLS patterns, those patterns should be extended rather than replaced.

## 8.4 Edge Function Authorization

AI-related Competitive Intelligence operations must be protected by backend authorization.

Edge Functions must not trust:

- A frontend checkbox alone;
- Client-supplied entitlement values;
- Client-supplied organization IDs without validation;
- Client-supplied opportunity ownership claims.

The backend must independently validate the relevant account, opportunity, and permission context.

Unauthorized direct Edge Function calls must be rejected.

## 8.5 AI Processing Restrictions

No Competitive Intelligence AI processing may be performed for an ineligible account.

No Competitive Intelligence AI processing may be initiated for an opportunity where the feature is not activated.

The same restrictions apply to direct API requests and background processing.

---

# 9. AI Credit Consumption and Usage Tracking

## 9.1 Credit Consumption

Competitive Intelligence AI operations must use the existing RevOS AI credit consumption mechanism.

No separate credit accounting system should be introduced.

AI processing may occur only when:

- The account is currently entitled;
- Competitive Intelligence is activated for the opportunity;
- The user is authorized;
- The requested operation is valid.

## 9.2 Usage Recording

Where supported by the existing consumption architecture, AI usage records should identify the relevant feature or operation.

Potential operation categories include:

- Competitor profile generation;
- Competitor intelligence analysis;
- Competitive comparison;
- Battlecard generation;
- Competitive win strategy generation;
- Integrated Pipeline Assessment reasoning involving Competitive Intelligence.

The implementation should preserve existing usage-accounting conventions and historical consumption records.

## 9.3 No Consumption for Blocked Requests

If a request fails entitlement or activation validation before AI processing begins, it must not incur AI processing consumption.

If processing has already begun and fails subsequently, consumption should follow the existing RevOS AI usage accounting policy.

---

# 10. Data Retention and Historical Preservation

## 10.1 Deactivation

Deactivation must not delete Competitive Intelligence data.

Previously saved profiles, comparisons, evidence, battlecards, and competitive win strategy information should remain preserved.

The activation state controls future use, not data existence.

## 10.2 Subscription Downgrade

A subscription downgrade must not automatically delete previously saved Competitive Intelligence records.

However, access to the feature and new AI processing must be blocked when the account is no longer entitled.

## 10.3 Historical Pipeline Assessment Results

Previously generated Pipeline Assessment results must remain unchanged unless the user explicitly requests a new assessment or refresh.

If the feature is deactivated, a new assessment must exclude Competitive Intelligence.

The system must not silently rewrite an existing historical assessment simply because the activation state changes.

## 10.4 Deletion

Competitive Intelligence data deletion should follow the broader RevOS opportunity, organization, and account data-retention policies.

This specification does not introduce a separate deletion or retention policy.

---

# 11. Lightweight Audit and Change Traceability

The architecture should reuse existing RevOS audit and metadata conventions.

At minimum, important records should retain:

- Created timestamp;
- Created by;
- Last updated timestamp;
- Last updated by.

For AI-generated outputs, generation time and relevant input references should also be preserved.

Where existing audit infrastructure supports it, the system may record important lifecycle events such as:

- Competitive Intelligence activated;
- Competitive Intelligence deactivated;
- Analysis completed;
- Analysis marked Requires Update;
- AI output generated;
- AI output reviewed or approved.

V1 does not require a separate comprehensive event-sourcing or audit platform.

The objective is practical traceability and accountability.

---

# 12. Data Quality and Validation Rules

The following validation rules apply across the Competitive Intelligence workspace.

| Area | Validation Requirement |
|---|---|
| Competitor records | Competitor name and classification must be valid |
| Competitor profiles | Missing information must remain identifiable as unknown or incomplete |
| Comparison criteria | Must follow the approved comparison methodology |
| Capability scores | Must use the approved scale and must not convert Unknown into a numerical score |
| Customer priorities | Must use the approved 1–5 priority scale |
| Criterion weights | Must be normalized consistently |
| Evidence | Must preserve its category and source information where available |
| Analytical findings | Must identify material uncertainty and limitations |
| Battlecards | Must not contain unsupported competitor claims |
| Win strategy | Must distinguish supported conclusions from hypotheses |
| Activation | Must be explicitly controlled at opportunity level |
| Entitlement | Must be validated by the backend |
| Integration | Must exclude inactive, unauthorized, or ineligible Competitive Intelligence data |
| Stale outputs | Must be identifiable and not silently presented as current |

---

# 13. V1 Scope Boundaries

The following items are explicitly outside the V1 data architecture.

1. Organization-wide shared competitor intelligence repository.
2. Automated continuous competitor monitoring.
3. Paid external competitor intelligence database integration.
4. Automated competitor news tracking.
5. Automated competitor pricing intelligence.
6. Predictive competitor behavior modelling.
7. Autonomous verification of all competitor claims.
8. Complex data lineage or enterprise knowledge graph infrastructure.
9. Comprehensive event-sourcing architecture.
10. A separate Competitive Intelligence entitlement or credit management system.
11. A separate Competitive Intelligence AI reasoning engine.
12. A sophisticated automated version-control framework.

These capabilities may be evaluated in future releases if justified by actual customer requirements.

---

# 14. Stage 7 Implementation Guidance

This specification defines the logical architecture and required behavior.

It does not authorize Gemini to implement a predetermined database design without first inspecting the existing RevOS project.

During Stage 7, Gemini must:

1. Inspect the existing Supabase database schema.
2. Identify existing opportunity, organization, and user relationship structures.
3. Inspect existing RLS policies and authorization patterns.
4. Inspect the Backend Feature Entitlements implementation.
5. Identify existing AI Edge Functions and prompt/configuration structures.
6. Inspect existing AI consumption and usage-tracking mechanisms.
7. Identify existing status, review, approval, and audit conventions.
8. Identify reusable Pipeline Assessment data structures and components.
9. Map the conceptual objects in this specification to the actual existing implementation.
10. Identify the minimum required database, backend, frontend, and AI changes.

Gemini must then produce a detailed implementation roadmap and wait for approval before modifying code.

The implementation should:

- Reuse existing structures wherever appropriate.
- Avoid duplicate tables and duplicated business logic.
- Avoid changing unrelated Pipeline Assessment functionality.
- Preserve existing authentication and entitlement mechanisms.
- Enforce all authorization requirements on the backend.
- Preserve historical data and existing assessment results.
- Implement only the functionality required for the approved V1 scope.

---

# 15. Stage 3 Acceptance Criteria

Stage 3 is considered complete when the architecture establishes the following.

| # | Acceptance Criterion |
|---|---|
| 1 | Competitive Intelligence has a clearly defined opportunity-level data ownership model. |
| 2 | All five functional pages have defined conceptual data objects and relationships. |
| 3 | Competitor information is structured and associated with the relevant opportunity. |
| 4 | Evidence has defined provenance, classification, source, verification, and confidence attributes. |
| 5 | AI-generated hypotheses are distinguishable from verified facts and user-provided information. |
| 6 | Evidence can be associated with relevant analytical findings. |
| 7 | Activation, entitlement, analysis lifecycle, and AI review/approval are separate status dimensions. |
| 8 | Free accounts are ineligible; Paid, Super Paid, and Enterprise accounts are eligible. |
| 9 | Deactivation preserves existing Competitive Intelligence data. |
| 10 | Subscription downgrade preserves historical data while blocking feature access and AI processing. |
| 11 | Data dependencies and stale-output handling are defined. |
| 12 | Pipeline Assessment integration has an explicit backend eligibility gate. |
| 13 | Inactive or unauthorized Competitive Intelligence data is excluded from future integrated reasoning. |
| 14 | SWOT and Value Engineering integration relationships are defined without duplicating their existing functions. |
| 15 | Security requirements cover RLS, Edge Functions, organization isolation, and opportunity authorization. |
| 16 | AI credit consumption reuses the existing RevOS mechanism. |
| 17 | Historical Pipeline Assessment results are preserved unless explicitly refreshed. |
| 18 | Stage 7 requires codebase inspection and an approved implementation roadmap before code changes. |

---

# 16. Relationship to the Overall Development Roadmap

The completed and planned development stages are:

| Stage | Deliverable | Status |
|---|---|---|
| Stage 1 | Functional Architecture & Workflow Design Specification V1.0 | Completed |
| Stage 2 | Methodology & Analytical Framework Specification V1.0 | Completed |
| Stage 3 | Data Architecture, Evidence Management & Integration Specification V1.0 | Completed |
| Stage 4 | UI/UX Design Specification | Pending |
| Stage 5 | AI Reasoning & Battlecard Generation Design | Pending |
| Stage 6 | Pipeline Assessment Intelligence Integration Design | Pending |
| Stage 7 | Implementation, Testing & Production Validation | Pending |

Stage 3 establishes the data and integration foundation.

Stage 4 will translate the functional architecture into detailed page layouts and interactions.

Stage 5 will define how AI uses the data and evidence to generate competitive intelligence and battlecards.

Stage 6 will define the detailed integration behavior between Competitive Intelligence and the existing Pipeline Assessment reasoning process.

Stage 7 will consolidate the approved designs into one implementation process, beginning with codebase inspection and an implementation roadmap before any code changes.

---

**End of Document**

**Document:** RevOS Pipeline Assessment – Competitive Intelligence Data Architecture, Evidence Management & Integration Specification  
**Version:** 1.0  
**Stage:** 3 – Data Architecture & Evidence Management