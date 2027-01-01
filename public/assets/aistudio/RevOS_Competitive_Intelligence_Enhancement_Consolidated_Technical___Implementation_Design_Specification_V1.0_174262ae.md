# RevOS Competitive Intelligence Enhancement
## Consolidated Technical & Implementation Design Specification V1.0

**Stage:** 5 — Consolidated Technical & Implementation Design  
**Specification Version:** 1.0  
**Product:** RevOS Pipeline Assessment — Competitive Intelligence & Battlecard  
**Status:** Design Baseline  
**Implementation Environment:** Existing RevOS Application  
**AI Platform:** Existing Gemini Integration  
**Backend:** Supabase  
**Frontend:** React / Vite / TypeScript  
**Implementation Principle:** Extend the existing implementation with minimal necessary changes.

---

# 1. Executive Summary

## 1.1 Background

RevOS already includes an implemented Competitive Intelligence & Battlecard capability embedded within the Pipeline Assessment engine.

The existing tool contains five pages:

1. Competitive Landscape.
2. Competitor Profiles.
3. Competitive Comparison.
4. Battlecards.
5. Competitive Win Strategy.

Its existing capabilities include competitor discovery, competitor intelligence, comparative evaluation, battlecard generation, threat assessment, and competitive strategy development.

However, an important analytical gap was identified.

The existing reasoning process may understand competitors without having sufficiently structured information about:

- The company selling the solution.
- The specific solution being proposed to the customer.
- The comparative strengths and weaknesses of the selling company and its solution.
- The competitive implications of those strengths and weaknesses.

This enhancement addresses that gap.

## 1.2 Enhancement Objectives

The enhanced Competitive Intelligence capability will introduce three principal capabilities:

**A. Our Company Profile**

Establish a structured understanding of the selling company's organizational capabilities, industry expertise, market positioning, delivery capabilities, and strategic strengths and limitations.

**B. Our Solution Profile**

Establish a structured understanding of the actual product or solution being proposed to the customer, including its functions, technical capabilities, customer value, differentiation, and limitations.

**C. Competitive SWOT**

Generate an evidence-based comparative SWOT analysis that evaluates our company and proposed solution against relevant competitors in the context of the customer opportunity.

These capabilities will enhance the existing Competitive Win Strategy reasoning and, conditionally, the existing Pipeline Assessment reasoning.

## 1.3 Technical Design Principles

The implementation must follow these principles:

1. Extend the existing Competitive Intelligence implementation; do not rebuild it.
2. Retain the existing five-page navigation.
3. Do not introduce a sixth page.
4. Do not create a separate Competitive SWOT engine.
5. Reuse existing Supabase tables and data structures wherever practical.
6. Reuse existing Gemini integration, Edge Functions, prompt management, and AI credit accounting.
7. Reuse existing entitlement and authorization mechanisms.
8. Preserve existing Competitive Intelligence functionality.
9. Maintain separation between company-level and solution-level intelligence.
10. Preserve evidence provenance and user review/approval controls.
11. Keep deterministic calculations within application logic.
12. Maintain the existing Pipeline Assessment ownership of the overall Winning Strategy and Recommended Actions.

---

# 2. Scope and Frozen Roadmap

The enhancement follows the previously approved and frozen six-stage roadmap.

| Stage | Design Deliverable | Status |
|---|---|---|
| Stage 1 | Functional Architecture & Workflow Design Specification V1.0 | Completed |
| Stage 2 | Company, Solution & Competitive SWOT Methodology Specification V1.0 | Completed |
| Stage 3A | Data Architecture & Evidence Management Specification V1.0 | Completed |
| Stage 3B | UI/UX Design Specification V1.0 | Completed |
| Stage 4 | Gemini Reasoning Strategy & Prompt Specification V1.0 | Completed |
| Stage 5 | Consolidated Technical & Implementation Design Specification V1.0 | Current |

Stage 5 consolidates the approved requirements into an implementation blueprint.

It does not change the frozen roadmap.

## 2.1 Included Implementation Scope

The implementation includes:

- Our Company Profile.
- Our Solution Profile.
- AI Autofill for both profiles.
- Profile editing, saving, review, and approval.
- Profile evidence and provenance.
- AI Discover Landscape exclusion enhancement.
- Company-level and solution-level competitive comparison.
- Competitive SWOT generation and management.
- Enhanced Competitive Win Strategy reasoning.
- Enhanced battlecard reasoning where necessary.
- Enhanced Pipeline Assessment intelligence integration.
- Lifecycle, dependency, and staleness management.
- Backend authorization, entitlement, and AI credit integration.
- Testing, regression validation, and production readiness.

## 2.2 Explicitly Excluded

The following are outside the scope:

- Rebuilding the existing Competitive Intelligence tool.
- Adding a sixth tab.
- Creating a standalone Competitive SWOT application.
- Replacing the existing Gemini integration.
- Replacing Supabase Auth.
- Introducing another entitlement system.
- Introducing another AI credit mechanism.
- Implementing continuous competitor monitoring.
- Integrating paid external competitive intelligence databases.
- Automated competitor pricing surveillance.
- Autonomous verification of all company or competitor claims.
- Predictive competitor behavior modeling.
- Replacing the existing Pipeline Assessment reasoning process.

---

# 3. Target Application Architecture

## 3.1 Existing Architecture Reuse

The implementation must preserve the existing RevOS architecture.

The target architecture is:

**Existing RevOS Frontend**

React / Vite / TypeScript

↓

Existing Competitive Intelligence Workspace

Five existing horizontal tabs

↓

Enhanced UI Components

- Company Profile.
- Solution Profile.
- Enhanced Competitive Landscape.
- Enhanced Competitive Comparison.
- Competitive SWOT.
- Enhanced Battlecards.
- Enhanced Competitive Win Strategy.

↓

Existing Backend Integration

Supabase Auth  
Supabase Database  
Supabase RLS  
Existing Supabase Edge Functions

↓

Existing Gemini Integration

Shared System Prompt  
Shared Methodology  
Existing CI Prompt Workflows  
Three New Logical Prompt Workflows

↓

Existing Data and Governance Mechanisms

- Backend Feature Entitlements.
- UOAMS and organization isolation.
- AI credit accounting.
- Evidence management.
- Analysis lifecycle.
- Audit and metadata mechanisms, where available.

↓

Existing Pipeline Assessment Reasoning

Conditional integration of valid Competitive Intelligence outputs.

## 3.2 Architecture Reuse Requirements

Before implementation, identify the actual existing components responsible for:

| Architecture Area | Required Investigation |
|---|---|
| Frontend | Existing Competitive Intelligence page and component hierarchy |
| Navigation | Existing five-tab horizontal navigation implementation |
| Forms | Existing form components and validation patterns |
| Database | Existing CI tables, JSONB fields, relationships, and identifiers |
| Backend | Existing CI-related Supabase Edge Functions |
| Gemini | Existing Gemini request and response handling |
| Prompts | Existing prompt templates and configuration mechanism |
| Entitlements | Existing Backend Feature Entitlements implementation |
| AI Credits | Existing credit consumption and usage logging |
| Evidence | Existing evidence storage and provenance mechanisms |
| Lifecycle | Existing status and review mechanisms |
| Pipeline Assessment | Existing reasoning input assembly and conditional CI integration |
| Security | Existing Supabase Auth, RLS, and backend authorization |

The implementation should reuse existing mechanisms even if their names or internal organization differ from this specification.

Do not create a second implementation simply because an existing component has a different name.

---

# 4. Frontend Technical Design

## 4.1 Existing Navigation

Retain the existing five-page navigation:

1. Competitive Landscape.
2. Competitor Profiles.
3. Competitive Comparison.
4. Battlecards.
5. Competitive Win Strategy.

Do not introduce a sixth tab or a separate navigation structure.

All new UI elements must be integrated into these existing pages.

## 4.2 Competitive Landscape Page

Add two foundational profile sections before the existing competitive landscape content:

- Our Company Profile.
- Our Solution Profile.

Retain the existing AI Discover Landscape feature.

### A. Our Company Profile Component

The component should support:

**Mandatory Initial Inputs**

- Company Name.
- Official Company Website.
- Company Overview / Business Description.

**Generated Profile Dimensions**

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

**Actions**

- AI Autofill Company Profile.
- Edit Profile.
- Save Changes.
- Regenerate Profile.
- Mark as Reviewed.
- Approve Profile.

### B. Our Solution Profile Component

**Mandatory Initial Inputs**

- Solution / Product Name.
- Solution Category.
- Solution Description.
- Target Industry / Customer Segment.

**Generated Profile Dimensions**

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

**Actions**

- AI Autofill Solution Profile.
- Edit Profile.
- Save Changes.
- Regenerate Profile.
- Mark as Reviewed.
- Approve Profile.

### C. Component Reuse

Use existing:

- Form controls.
- Input validation.
- Accordion or collapsible sections.
- Cards.
- Status badges.
- Buttons.
- Loading indicators.
- Error messages.
- Confirmation dialogs.
- Save and edit interactions.

Do not create a new design system.

## 4.3 AI Autofill Interaction

The frontend should validate mandatory inputs before enabling the AI Autofill action.

However, the backend must independently validate the same requirements.

Expected interaction:

1. User completes mandatory inputs.
2. AI Autofill button becomes available.
3. User explicitly clicks the button.
4. Frontend invokes the authorized backend workflow.
5. Backend validates entitlement, authorization, input completeness, and usage eligibility.
6. Gemini generates structured profile content.
7. Backend validates the response.
8. Valid output is returned as a draft.
9. Frontend presents editable generated content.
10. User reviews and saves the content.

Do not automatically generate a profile simply because mandatory inputs have been saved.

## 4.4 Competitive Comparison Page

Retain the existing comparison interface.

Introduce clearly distinguishable sections:

**Company-Level Comparison**

Evaluates the selling company against relevant competitor organizations.

**Solution-Level Comparison**

Evaluates the proposed solution against competing products, solutions, and alternatives.

Both sections must use the existing comparison and scoring mechanisms wherever possible.

## 4.5 Competitive Win Strategy Page

Add a Competitive SWOT section before the existing Competitive Win Strategy generation/results section.

The enhanced page structure should be:

1. Existing page header.
2. Competitive Analysis Readiness Summary.
3. Competitive SWOT Analysis.
4. Existing Competitive Win Strategy generation.
5. Existing strategy results.
6. Existing recommended actions.

Use the existing page style and components.

---

# 5. Backend and Data Architecture

## 5.1 Core Design Decision

This specification does not mandate a new database table for every logical object.

The existing database must first be inspected to identify whether the new functionality can be supported through:

- Existing opportunity-scoped CI records.
- Existing JSONB profile fields.
- Existing competitor relationships.
- Existing evidence records.
- Existing analysis result structures.
- Existing lifecycle and metadata fields.

Only introduce new tables or columns when the existing architecture cannot reasonably support the required functionality.

The objective is to minimize database complexity and migration risk.

## 5.2 Logical Data Objects

The following logical objects must be supported:

1. Opportunity Context.
2. Our Company Profile.
3. Our Solution Profile.
4. Competitive Landscape.
5. Competitor Profiles.
6. Company-Level Comparison.
7. Solution-Level Comparison.
8. Competitive SWOT.
9. Competitive Threat Assessment.
10. Battlecards.
11. Competitive Win Strategy.
12. Evidence and Provenance.
13. Analysis Lifecycle and Dependencies.

These are conceptual data objects, not a mandatory physical schema design.

## 5.3 Company Profile Persistence

The system must persist:

- Company identity.
- Mandatory initial inputs.
- Generated profile dimensions.
- User edits.
- Evidence references.
- Information classifications.
- Confidence and validation requirements.
- Review status.
- Approval status.
- Generation metadata.
- Update timestamps.
- Relevant opportunity and organization ownership.

## 5.4 Solution Profile Persistence

The system must persist:

- Solution identity.
- Mandatory initial inputs.
- Generated profile dimensions.
- User edits.
- Evidence references.
- Information classifications.
- Confidence and validation requirements.
- Review status.
- Approval status.
- Generation metadata.
- Update timestamps.
- Relevant opportunity and organization ownership.

Company and solution profiles must maintain separate lifecycle states.

## 5.5 Competitive SWOT Persistence

The system must support:

- SWOT analysis identity.
- Opportunity relationship.
- SWOT category.
- Finding identity.
- Finding description.
- Assessment level.
- Related competitor.
- Customer priority.
- Competitive significance.
- Evidence references.
- Evidence classification.
- Confidence.
- Strategic implication.
- Recommended response.
- Review and approval status.
- Generation metadata.
- Analysis version or update history, following existing patterns.

SWOT findings should be individually identifiable where the existing architecture supports it.

Avoid unnecessarily creating a separate database structure for every SWOT category.

## 5.6 Data Ownership and Isolation

All new records must follow existing RevOS organization and opportunity isolation conventions.

Where applicable, retain:

- organization_id.
- opportunity_id.
- created_by_user_id.
- last_updated_by_user_id.
- created_at.
- updated_at.

Use the existing UOAMS and hierarchy-based access model.

Company and solution profiles are opportunity-level in V1.

Organization-wide reusable profiles are outside this enhancement.

## 5.7 Existing Pipeline Assessment SWOT Separation

Competitive SWOT must remain logically distinct from the existing Pipeline Assessment SWOT.

The two may be combined as reasoning inputs during final Pipeline Assessment synthesis, but they must not overwrite each other's records or analytical results.

---

# 6. AI and Gemini Technical Integration

## 6.1 Existing Integration Reuse

Use the existing Gemini integration and backend request patterns.

Do not introduce:

- A second Gemini client architecture.
- A separate AI service.
- A second API key management mechanism.
- A separate credit accounting system.
- Independent prompt execution infrastructure.

The new workflows should be integrated into the existing authorized Gemini execution path.

## 6.2 Prompt Architecture

Retain and extend the existing prompt framework.

### Shared Prompts

| Prompt ID | Function |
|---|---|
| CI-SYS-01 | Enhanced shared system prompt |
| CI-METH-01 | Enhanced shared methodology |

### Existing Prompts

| Prompt ID | Function |
|---|---|
| CI-P01 | Enhanced Competitive Landscape |
| CI-P02 | Compatible Competitor Profile |
| CI-P03 | Enhanced Competitive Comparison |
| CI-P04 | Enhanced Differentiation Analysis |
| CI-P05 | Compatible Threat Assessment |
| CI-P06 | Enhanced Battlecard Generation |
| CI-P07 | Enhanced Competitive Win Strategy |
| CI-P08 | Enhanced Intelligence Gap Analysis |

### New Logical Prompts

| Prompt ID | Function |
|---|---|
| CI-P09 | Our Company Profile Generation |
| CI-P10 | Our Solution Profile Generation |
| CI-P11 | Competitive SWOT Generation |

### Pipeline Assessment Integration

| Prompt ID | Function |
|---|---|
| PA-CI-INTEGRATION-01 | Enhanced conditional CI integration |

These prompts should use the existing prompt configuration and version-management architecture.

Do not hardcode the same reasoning instructions independently in multiple Edge Functions.

## 6.3 Company Profile Generation Workflow

Backend workflow:

1. Authenticate the user through existing Supabase Auth.
2. Validate organization and opportunity access.
3. Check account entitlement.
4. Validate the three mandatory company inputs.
5. Check applicable usage eligibility.
6. Assemble company information and authorized evidence.
7. Retrieve the applicable system prompt, methodology, and CI-P09.
8. Execute Gemini.
9. Validate structured output.
10. Apply evidence and provenance rules.
11. Return a generated draft.
12. Persist through the existing data management mechanism when accepted or saved according to existing application patterns.
13. Record AI consumption through the existing credit mechanism.

The backend must not automatically approve generated content.

## 6.4 Solution Profile Generation Workflow

Follow the same architecture as the Company Profile workflow, using the four mandatory solution inputs and CI-P10.

The reasoning context must include the company profile where available, but company capabilities must not automatically become solution capabilities.

## 6.5 Competitive SWOT Generation Workflow

Backend workflow:

1. Authenticate the user.
2. Validate organization and opportunity access.
3. Check entitlement and activation.
4. Retrieve relevant company and solution profiles.
5. Retrieve competitor profiles.
6. Retrieve valid comparison results.
7. Retrieve relevant threat, differentiation, customer, and opportunity context.
8. Retrieve supporting evidence.
9. Identify stale or incomplete inputs.
10. Assemble the CI-P11 reasoning context.
11. Execute Gemini.
12. Validate the structured SWOT output.
13. Validate evidence references and classifications.
14. Persist valid findings.
15. Mark the result as AI Generated and not approved.
16. Record AI consumption through the existing credit mechanism.

Partial analysis is permitted where methodology allows it, but its limitations must be recorded and displayed.

---

# 7. AI Discover Landscape Exclusion

## 7.1 Objective

The existing AI Discover Landscape functionality must exclude:

- Our Company.
- Our Solution.

They must not appear as competitors or alternative solutions.

## 7.2 Technical Implementation

Extend the existing CI-P01 input context with:

- Company name.
- Known company aliases.
- Solution name.
- Known solution aliases.

Update the existing prompt instructions accordingly.

## 7.3 Backend Result Validation

Do not rely exclusively on Gemini to obey exclusion instructions.

Before results are persisted:

1. Normalize generated entity names.
2. Compare against known company and solution names.
3. Compare against known aliases.
4. Identify potential product/company relationships.
5. Flag ambiguous matches.
6. Prevent confirmed own-company and own-solution entities from being stored as competitors.
7. Preserve existing records and flag potential conflicts for review.

Use conservative matching.

An ambiguous entity should not be silently deleted or automatically classified as a competitor.

---

# 8. Competitive Comparison Technical Design

## 8.1 Company-Level and Solution-Level Separation

The comparison workflow must generate two distinct analytical result sets.

**Company-Level Comparison**

Evaluates organizational capabilities and their relevance to the customer opportunity.

**Solution-Level Comparison**

Evaluates the actual proposed solution against competing solutions and alternatives.

Both should use the existing comparison criteria and scoring mechanisms where applicable.

## 8.2 Deterministic Calculations

The application must remain responsible for:

- Customer priority normalization.
- Weighted scores.
- Evidence coverage.
- Comparative score differences.
- Score validation.

Weighted score:

**Weighted Score = Σ (Normalized Criterion Weight × Capability Score / 5)**

Evidence Coverage:

**Evidence Coverage = Sum of normalized weights for criteria with sufficient supporting information.**

Comparative Difference:

**Our Score − Competitor Score**

Existing interpretation remains:

| Difference | Interpretation |
|---|---|
| +3 to +4 | Significant Advantage |
| +1 to +2 | Advantage |
| 0 | Parity |
| -1 to -2 | Disadvantage |
| -3 to -4 | Significant Disadvantage |

Unknown must remain distinct from zero, three, or any other numerical value.

Gemini provides the supporting assessment and explanations; application logic validates and calculates the numerical outputs.

---

# 9. Competitive SWOT Technical Design

## 9.1 Logical Analysis Structure

Competitive SWOT should be implemented as an additional analysis capability within the existing Competitive Intelligence workspace.

It is not a separate application or independent engine.

The analysis must contain four categories:

- Strengths.
- Weaknesses.
- Opportunities.
- Threats.

Each finding must support:

- Finding ID.
- Title.
- Description.
- SWOT category.
- Assessment level.
- Related competitor, where applicable.
- Customer priority.
- Competitive significance.
- Supporting evidence.
- Evidence classification.
- Confidence.
- Strategic implication.
- Recommended response.
- Review and approval status.

## 9.2 Assessment Levels

Each finding must be classified as:

- Company-Level.
- Solution-Level.
- Combined Company and Solution.
- Opportunity/Market-Level.

This is essential to prevent confusion between company strengths and solution strengths.

## 9.3 SWOT Prioritization

Gemini should recommend priorities based on:

- Customer relevance.
- Competitive impact.
- Strategic significance.
- Evidence confidence.
- Influence on buying decisions.
- Feasibility of response.

The application should validate the permitted priority values and maintain consistent display.

## 9.4 SWOT-to-Strategy Mapping

Support the following reasoning relationships:

- SO: Use strengths to capture opportunities.
- WO: Address weaknesses to exploit opportunities.
- ST: Use strengths to defend against threats.
- WT: Reduce exposure to weaknesses and threats.

These are strategic relationships, not an additional scoring model.

---

# 10. Competitive Win Strategy and Battlecard Integration

## 10.1 Battlecard Enhancement

The existing battlecard workflow should be extended to use relevant:

- Company Profile.
- Solution Profile.
- Company-Level Comparison.
- Solution-Level Comparison.
- Competitive SWOT.
- Threat Assessment.
- Supporting evidence.

The existing battlecard structure remains.

New reasoning should distinguish:

- Company-level advantages.
- Solution-level advantages.
- Combined advantages.
- Competitor strengths.
- Competitor vulnerabilities.
- Customer-specific threats.

## 10.2 Competitive Win Strategy Enhancement

The existing CI-P07 workflow should be extended to consider:

1. Opportunity and customer context.
2. Our Company Profile.
3. Our Solution Profile.
4. Competitive Landscape.
5. Competitor Profiles.
6. Company-Level Comparison.
7. Solution-Level Comparison.
8. Differentiation Analysis.
9. Competitive SWOT.
10. Threat Assessment.
11. Battlecards.
12. Value Engineering business case.
13. Existing Pipeline Assessment SWOT.

The strategy should address:

- Competitive positioning.
- Differentiation priorities.
- Company-level advantage utilization.
- Solution-level differentiation.
- Weakness mitigation.
- Threat response.
- Customer value proposition.
- Commercial strategy.
- Recommended sales actions.
- Evidence and validation requirements.

## 10.3 Pipeline Assessment Ownership

The existing Pipeline Assessment reasoning process remains responsible for:

- Overall opportunity synthesis.
- Overall Winning Strategy.
- Final Recommended Actions.

Competitive Win Strategy is a specialist input, not a replacement.

---

# 11. Evidence, Provenance and Lifecycle Management

## 11.1 Evidence Classification

Retain the existing evidence classifications:

- Verified Evidence.
- User-Provided Information.
- AI-Generated Hypothesis.
- Unverified Information.
- Unknown / Insufficient Information.

Do not create an alternative evidence classification system.

## 11.2 Review and Approval

Maintain separate states:

- AI Generated.
- User Reviewed.
- User Approved.

Gemini must never set user review or approval states.

Only an authorized user action may change these states.

## 11.3 Profile Lifecycle

Company and solution profiles should independently support:

- Not Started.
- Initial Information Entered.
- AI Generated.
- User Reviewed.
- User Approved.
- Requires Update.

## 11.4 Regeneration Protection

Regeneration must not silently overwrite existing approved content.

The workflow should:

1. Preserve current saved content.
2. Generate updated content as a draft.
3. Present the proposed changes.
4. Allow the user to review and edit.
5. Require explicit acceptance before replacing approved information.

If generation fails, preserve the existing saved profile.

## 11.5 Dependency Management

The implementation must support the following dependency relationships.

| Changed Information | Outputs Requiring Update |
|---|---|
| Our Company Profile | Comparison, SWOT, Battlecards, Win Strategy |
| Our Solution Profile | Comparison, SWOT, Battlecards, Win Strategy |
| Competitor Profile | Comparison, SWOT, Threat Assessment, Battlecards, Win Strategy |
| Competitive Comparison | SWOT, Battlecards, Win Strategy |
| Competitive SWOT | Relevant Battlecards, Win Strategy |
| Threat Assessment | Battlecards, Win Strategy |
| Battlecards | Win Strategy |

The system should:

- Mark affected outputs as Requires Update.
- Preserve existing results.
- Avoid automatic cascading regeneration.
- Identify stale outputs before using them in new reasoning.
- Record input versions or timestamps where supported by existing architecture.

---

# 12. Supabase Security and Authorization

## 12.1 Authentication

Supabase Auth remains the sole authentication mechanism.

Do not introduce another identity or authentication provider.

## 12.2 Database Security

Reuse existing:

- Row Level Security policies.
- Organization isolation.
- Opportunity access restrictions.
- User ownership controls.
- Hierarchy-based visibility.

New records must follow the same security model.

## 12.3 Edge Function Authorization

Every enhanced AI workflow must validate server-side:

1. Authenticated user.
2. Organization access.
3. Opportunity access.
4. Account entitlement.
5. Competitive Intelligence activation.
6. Applicable usage eligibility.

Frontend visibility controls are not sufficient.

## 12.4 Data Exposure

Gemini context assembly must contain only authorized information.

Do not expose another organization's company profiles, solution profiles, competitor intelligence, evidence, or opportunity information.

---

# 13. Entitlement and AI Credit Integration

## 13.1 Entitlement

Reuse the existing Backend Feature Entitlements mechanism.

Existing eligibility remains:

- Paid.
- Super Paid.
- Enterprise.

Free users remain ineligible.

The backend must enforce entitlement for every enhanced AI operation.

The implementation must not introduce hardcoded frontend-only account restrictions.

## 13.2 Activation

Retain the existing opportunity-level activation checkbox:

**Use Competitive Intelligence for this opportunity.**

Entitlement and activation remain independent conditions.

If CI is deactivated:

- Preserve saved company and solution profiles.
- Preserve competitor intelligence.
- Preserve existing analysis records.
- Exclude CI information from new Pipeline Assessment reasoning.

If an account becomes ineligible following an entitlement downgrade:

- Preserve saved data.
- Deny unauthorized CI functionality and AI processing.
- Exclude CI information from new Pipeline Assessment reasoning.

## 13.3 AI Credit Consumption

Reuse the existing AI credit accounting mechanism.

New operations covered:

- Company Profile Autofill.
- Solution Profile Autofill.
- Competitive SWOT generation.
- Enhanced Competitive Win Strategy generation.
- Enhanced Battlecard generation.
- Other Gemini operations introduced by this enhancement.

The implementation must retain existing usage accounting, organization attribution, historical consumption, and reporting behavior.

Do not introduce a new credit system.

---

# 14. Error Handling and Operational Reliability

## 14.1 Gemini Failure

If Gemini generation fails:

- Preserve existing saved content.
- Do not mark the operation as completed.
- Display an understandable error.
- Allow a controlled retry.
- Apply existing credit accounting rules.

## 14.2 Invalid Structured Output

If Gemini returns invalid JSON or incomplete content:

- Validate the response.
- Use existing controlled correction mechanisms where available.
- Reject invalid outputs that cannot be corrected.
- Do not persist incomplete results as completed analysis.
- Preserve previously saved results.

## 14.3 Partial Analysis

Partial analysis is permitted when methodology allows it.

The application must:

- Identify missing inputs.
- Display Partial Information or Insufficient Information.
- Record analytical limitations.
- Prevent unsupported claims from being presented as verified facts.

## 14.4 Stale Analysis

When upstream information changes:

- Preserve existing results.
- Mark dependent analysis as Requires Update.
- Identify the changed inputs where practical.
- Prevent stale results from silently being treated as current in new reasoning.

---

# 15. Technical Implementation Workstreams

The implementation should be organized into a small number of consolidated workstreams.

These workstreams describe the implementation scope; they do not change the frozen design roadmap.

## Workstream 1 — Existing Codebase Inspection and Technical Mapping

Before making changes:

- Inspect the existing Competitive Intelligence implementation.
- Identify the five-page component structure.
- Map existing Supabase tables and relationships.
- Identify existing Edge Functions.
- Identify Gemini request/response mechanisms.
- Identify prompt configuration and versioning.
- Identify entitlement and credit mechanisms.
- Identify existing evidence and lifecycle structures.
- Identify Pipeline Assessment integration points.

**Deliverable:** Actual implementation mapping and a minimal-change technical implementation plan.

No code changes are permitted during this initial inspection.

## Workstream 2 — Company and Solution Profile Implementation

Implement:

- Company Profile UI.
- Solution Profile UI.
- Mandatory input validation.
- AI Autofill actions.
- Gemini profile generation.
- Editable generated content.
- Save and approval workflows.
- Evidence and provenance display.
- Regeneration protection.

Reuse existing database structures where practical.

## Workstream 3 — Competitive Landscape and Comparison Enhancement

Implement:

- Own-company and own-solution exclusion in AI Discover Landscape.
- Backend result validation.
- Ambiguous entity review.
- Company-level comparison.
- Solution-level comparison.
- Existing scoring and calculation reuse.

Do not rebuild competitor discovery or the existing comparison engine.

## Workstream 4 — Competitive SWOT Implementation

Implement:

- Competitive SWOT generation.
- Structured findings.
- Four SWOT categories.
- Company, solution, combined, and opportunity/market assessment levels.
- Evidence and confidence.
- Finding review and editing.
- Save and regeneration protection.
- Dependency and stale status handling.

Integrate it into the existing Competitive Win Strategy page.

## Workstream 5 — Competitive Win Strategy and Pipeline Assessment Integration

Implement:

- Enhanced CI-P07 reasoning.
- Enhanced battlecard reasoning where required.
- Competitive SWOT context assembly.
- Company and solution context assembly.
- Conditional Pipeline Assessment integration.
- Evidence and recommendation traceability where supported.

Preserve existing Pipeline Assessment ownership.

## Workstream 6 — Security, Entitlement, Credit and Validation

Validate:

- Supabase Auth.
- RLS.
- Edge Function authorization.
- Organization and opportunity isolation.
- Backend entitlement enforcement.
- AI credit accounting.
- Data persistence.
- Lifecycle and dependency handling.
- Regression behavior.
- Production readiness.

---

# 16. Database Migration Strategy

## 16.1 Inspection Before Schema Changes

No database migration should be prescribed before inspecting the actual Supabase schema.

The implementation must first identify whether existing records can support:

- Company profile data.
- Solution profile data.
- Competitive SWOT findings.
- Evidence relationships.
- Review and approval states.
- Generation metadata.
- Dependency tracking.

## 16.2 Minimal Migration Principle

If existing structures are sufficient, reuse them.

If extensions are necessary:

- Add only required fields or structures.
- Preserve existing records.
- Maintain existing relationships.
- Maintain organization and opportunity isolation.
- Use controlled migrations.
- Avoid destructive changes.
- Avoid duplicating existing functionality.

## 16.3 Migration Validation

Before production deployment:

1. Verify migration compatibility.
2. Verify existing CI records remain accessible.
3. Verify new fields and relationships.
4. Verify RLS policies.
5. Verify organization isolation.
6. Verify existing workflows.
7. Verify rollback or recovery procedures.

---

# 17. Testing and Regression Validation

The enhancement must be tested at multiple levels.

## 17.1 Functional Testing

| ID | Test | Expected Result |
|---|---|---|
| FT-01 | Company mandatory fields incomplete | AI Autofill unavailable. |
| FT-02 | Company mandatory fields valid | Company profile generation available. |
| FT-03 | Solution mandatory fields incomplete | AI Autofill unavailable. |
| FT-04 | Solution mandatory fields valid | Solution profile generation available. |
| FT-05 | Generate company profile | Ten dimensions generated or explicitly identified as insufficient. |
| FT-06 | Generate solution profile | Twelve dimensions generated or explicitly identified as insufficient. |
| FT-07 | Edit and save profiles | Changes persist correctly. |
| FT-08 | Regenerate approved profile | Existing approved content is protected. |
| FT-09 | Generate Competitive SWOT | Four SWOT categories are generated. |
| FT-10 | Edit SWOT findings | Changes persist correctly. |
| FT-11 | Refresh SWOT | Existing approved findings are not silently overwritten. |
| FT-12 | Generate Competitive Win Strategy | New company, solution, and SWOT context is considered. |

## 17.2 Competitive Intelligence Validation

| ID | Test | Expected Result |
|---|---|---|
| CI-01 | AI Discover Landscape | Our Company is excluded. |
| CI-02 | AI Discover Landscape | Our Solution is excluded. |
| CI-03 | Ambiguous entity | User review is requested. |
| CI-04 | Company comparison | Company-level evaluation is distinct. |
| CI-05 | Solution comparison | Solution-level evaluation is distinct. |
| CI-06 | Unknown capability | Not converted to zero or average. |
| CI-07 | Unsupported competitor claim | Flagged or excluded. |
| CI-08 | Missing information | Not automatically treated as weakness. |
| CI-09 | SWOT assessment level | Correct classification is maintained. |
| CI-10 | SWOT-to-strategy mapping | Recommendations align with SWOT findings. |
| CI-11 | Battlecard generation | Company and solution advantages are distinguishable. |
| CI-12 | Win Strategy | Competitive recommendations reflect customer priorities. |

## 17.3 Security and Entitlement Testing

| ID | Test | Expected Result |
|---|---|---|
| ST-01 | Free user attempts AI Autofill | Backend denies processing. |
| ST-02 | Ineligible user attempts SWOT generation | Backend denies processing. |
| ST-03 | CI deactivated | New PA reasoning excludes CI. |
| ST-04 | Entitlement downgrade | Data remains preserved; unauthorized processing is denied. |
| ST-05 | Unauthorized organization access | Access denied. |
| ST-06 | Unauthorized opportunity access | Access denied. |
| ST-07 | Direct Edge Function invocation | Server-side authorization enforced. |
| ST-08 | AI request | Existing credit accounting is applied. |

## 17.4 Regression Testing

The following existing functionality must remain operational:

- Competitive Intelligence activation.
- Existing five-tab navigation.
- Competitive Landscape.
- Existing AI Discover Landscape workflow.
- Competitor Profiles.
- Existing competitor editing.
- Competitive Comparison.
- Existing comparison scoring.
- Threat Assessment.
- Battlecards.
- Competitive Win Strategy.
- Existing Pipeline Assessment SWOT.
- Value Engineering business case integration.
- Existing Pipeline Assessment reasoning.
- Existing recommended actions.
- Existing entitlement management.
- Existing AI credit consumption.
- Existing organization and opportunity isolation.

No regression should be accepted merely because the new functionality works.

---

# 18. Production Readiness and Deployment

The implementation must preserve the existing deployment architecture.

The developer must not independently replace the hosting platform, build pipeline, or deployment process as part of this enhancement.

Before production release:

1. Complete implementation testing.
2. Complete regression testing.
3. Verify database migrations.
4. Verify RLS and Edge Function authorization.
5. Verify account entitlement behavior.
6. Verify AI credit consumption.
7. Verify Gemini structured output validation.
8. Verify existing Competitive Intelligence workflows.
9. Verify Pipeline Assessment integration.
10. Verify frontend responsiveness.
11. Verify production error handling.
12. Confirm that existing deployment workflows remain functional.

Production deployment should follow the existing RevOS release process.

---

# 19. Implementation Deliverables

The completed enhancement should provide the following deliverables.

| ID | Deliverable |
|---|---|
| D-01 | Enhanced Our Company Profile UI and persistence |
| D-02 | Enhanced Our Solution Profile UI and persistence |
| D-03 | Company Profile AI Autofill workflow |
| D-04 | Solution Profile AI Autofill workflow |
| D-05 | Profile evidence and provenance handling |
| D-06 | Enhanced AI Discover Landscape exclusion |
| D-07 | Company-level Competitive Comparison |
| D-08 | Solution-level Competitive Comparison |
| D-09 | Competitive SWOT generation and management |
| D-10 | Enhanced Battlecard reasoning |
| D-11 | Enhanced Competitive Win Strategy reasoning |
| D-12 | Enhanced Pipeline Assessment CI integration |
| D-13 | Lifecycle and dependency management |
| D-14 | Security, entitlement, and AI credit integration |
| D-15 | Testing and regression validation |
| D-16 | Production readiness validation |

These deliverables are the expected functional outcomes, not a requirement to create sixteen separate implementation modules.

---

# 20. Final Technical Acceptance Criteria

The enhancement is technically complete when all the following conditions are satisfied.

### Architecture

- Existing Competitive Intelligence architecture is retained.
- Existing five-page navigation is retained.
- Existing Gemini integration is reused.
- Existing Supabase Auth and security model are retained.
- Existing entitlement and AI credit mechanisms are reused.
- No unnecessary duplicate backend infrastructure is introduced.

### Profiles

- Our Company Profile is available within Competitive Landscape.
- Our Solution Profile is available within Competitive Landscape.
- Mandatory input validation works.
- AI Autofill works through the existing Gemini integration.
- Generated information is editable and persistable.
- Review and approval states are controlled by user actions.
- Regeneration does not silently overwrite approved content.

### Competitive Analysis

- AI Discover Landscape excludes Our Company and Our Solution.
- Ambiguous entity matches are flagged.
- Company-level and solution-level comparisons remain distinct.
- Existing scoring calculations are retained.
- Competitive SWOT is generated and persisted.
- SWOT findings are traceable to supporting information where available.

### Strategy

- Battlecards can use the enhanced competitive context.
- Competitive Win Strategy incorporates company, solution, and SWOT information.
- Value Engineering information remains available through the existing integration.
- Pipeline Assessment remains responsible for the overall Winning Strategy and Recommended Actions.

### Governance

- Evidence provenance is preserved.
- Unknown information is not converted into unsupported conclusions.
- Stale outputs are identified.
- Existing results are preserved during updates.
- Backend entitlement and authorization are enforced.
- AI credit consumption uses existing mechanisms.
- Organization and opportunity isolation are maintained.

### Quality

- Existing functionality passes regression testing.
- New functionality passes functional testing.
- Security and entitlement tests pass.
- Production deployment does not disrupt existing RevOS services.

---

# 21. Stage 5 Completion and Implementation Direction

Stage 5 completes the design roadmap for the Company, Solution & Competitive SWOT enhancement.

The five completed design stages now provide a consolidated implementation baseline:

| Stage | Design Coverage |
|---|---|
| Stage 1 | Functional architecture and workflow |
| Stage 2 | Company, solution, and Competitive SWOT methodology |
| Stage 3A | Data architecture and evidence management |
| Stage 3B | UI/UX design |
| Stage 4 | Gemini reasoning and prompt specifications |
| Stage 5 | Consolidated technical and implementation design |

The next activity is implementation.

However, implementation must begin with a controlled inspection of the existing RevOS codebase.

The first implementation activity must produce an actual technical mapping and implementation roadmap before any code changes are made.

The roadmap must identify:

1. Existing components that can be reused.
2. Existing database structures that can be extended.
3. Existing Edge Functions that can be enhanced.
4. New logical prompt workflows that need to be added.
5. Minimum necessary frontend changes.
6. Minimum necessary backend changes.
7. Required database migrations, if any.
8. Existing security, entitlement, and credit mechanisms to reuse.
9. Dependencies and implementation sequence.
10. Testing and regression strategy.

Only after the user reviews and explicitly approves that roadmap should implementation begin.

**Final implementation principle: Enhance the existing Competitive Intelligence & Battlecard tool. Do not rebuild it, redesign it, or introduce unnecessary complexity.**