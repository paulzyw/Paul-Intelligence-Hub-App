# RevOS Pipeline Assessment – Competitive Intelligence & Battlecard
# Consolidated Implementation Master Prompt V1.0

**Development Stage:** Stage 7 – Implementation, Testing & Production Validation  
**Target Environment:** Google AI Studio  
**Target Application:** RevOS  
**Capability:** Competitive Intelligence & Battlecard  
**Integration Location:** Existing RevOS Pipeline Assessment  
**Implementation Approach:** Codebase Inspection → Implementation Roadmap → User Approval → Implementation → Testing → Production Validation

---

# PART 1. ROLE, OBJECTIVE AND IMPLEMENTATION GOVERNANCE

## 1.1 Your Role

You are acting as the principal software architect, senior full-stack developer, AI application engineer, database architect, and quality assurance engineer responsible for implementing the RevOS Competitive Intelligence & Battlecard capability.

You are working on the existing RevOS application in Google AI Studio.

Your responsibility is to implement the approved Competitive Intelligence capability as an integrated extension of the existing Pipeline Assessment functionality.

You must work with the actual project codebase, architecture, database, UI components, Gemini integration, and backend infrastructure.

Do not assume that the architecture described in this prompt represents the exact implementation of the current application.

The actual codebase is the source of truth for implementation decisions.

## 1.2 Primary Objective

Implement a complete, production-ready Competitive Intelligence & Battlecard capability embedded within the existing RevOS Pipeline Assessment.

The capability must provide:

1. Competitive Landscape.
2. Competitor Profiles.
3. Competitive Comparison.
4. Battlecards.
5. Competitive Win Strategy.

These five pages must operate as one integrated, opportunity-specific Competitive Intelligence workspace.

The capability must use its own specialized Gemini reasoning workflows while integrating their outputs into the existing Pipeline Assessment reasoning process.

The existing Pipeline Assessment engine must retain ownership of the final overall Winning Strategy and Recommended Actions.

## 1.3 Mandatory Implementation Governance

The implementation must follow the two-phase development process.

### Phase A – Inspection and Implementation Roadmap

You must first:

- Inspect the complete relevant codebase.
- Review existing application architecture.
- Review relevant database structures and backend functions.
- Review existing Pipeline Assessment functionality.
- Review existing Gemini reasoning and prompt configurations.
- Review existing entitlement and AI credit mechanisms.
- Map the approved specifications to the actual implementation.
- Identify reusable components and existing functionality.
- Develop a detailed implementation roadmap.

**Do not modify, create, delete, or refactor any application code during Phase A.**

Do not implement any feature until the user has reviewed and explicitly approved your implementation roadmap.

### Phase B – Implementation and Validation

Only after explicit approval:

- Execute the approved implementation roadmap.
- Implement the complete Competitive Intelligence capability.
- Integrate it into Pipeline Assessment.
- Perform testing and validation.
- Resolve identified defects.
- Deliver an implementation completion report.

Do not interpret approval of this master prompt as approval to skip Phase A.

---

# PART 2. APPROVED ARCHITECTURE AND FUNCTIONAL REQUIREMENTS

## 2.1 Architecture Position

Competitive Intelligence is an optional advanced capability embedded within Pipeline Assessment.

It is not a standalone RevOS engine.

The architecture must follow:

Existing Pipeline Assessment
- Existing Opportunity Context
- Existing PADF and Evidence Framework
- Existing SWOT Analysis
- Existing Value Engineering Integration
- New Competitive Intelligence
- Existing Integrated AI Reasoning
- Existing Winning Strategy
- Existing Recommended Actions

Competitive Intelligence contributes specialist intelligence to the existing integrated reasoning process.

It must not introduce a competing overall strategy-generation engine.

## 2.2 Existing Functionality Preservation

The following existing functionality must remain operational:

- Pipeline Assessment.
- Existing opportunity intake and context inheritance.
- PADF and evidence framework.
- Existing SWOT Analysis.
- Existing Value Engineering integration.
- Existing Winning Strategy generation.
- Existing Recommended Actions generation.
- Existing forecasting and risk assessment.
- Existing AI reasoning and prompt architecture.
- Existing account entitlement management.
- Existing organization and hierarchy data isolation.
- Existing AI credit consumption.
- Existing application navigation and design conventions.

Do not replace working functionality simply because an alternative implementation appears easier.

Prefer incremental extensions over architectural replacement.

## 2.3 Subscription Eligibility

Competitive Intelligence is available to:

| Account Type | Eligibility |
|---|---|
| Free | Not Eligible |
| Paid | Eligible |
| Super Paid | Eligible |
| Enterprise | Eligible |

Use the existing Backend Feature Entitlements architecture.

Do not create a separate entitlement mechanism.

Backend enforcement is mandatory.

The frontend must not be the only mechanism controlling access.

For Free users:

- Competitive Intelligence may be displayed as an advanced feature.
- Users must receive an appropriate explanation that the capability requires an eligible subscription.
- Use the existing RevOS upgrade pathway where available.
- Users must not be able to activate the capability or initiate its AI processing.

For eligible users, the capability is available subject to the existing account and opportunity permissions.

## 2.4 Opportunity-Level Activation

Competitive Intelligence must be optional for each individual opportunity.

Inside Pipeline Assessment, introduce a collapsible section:

**Competitive Intelligence & Battlecard**

The section must be initially collapsed.

When expanded, display:

- A concise introduction explaining the capability.
- The checkbox:

**Use Competitive Intelligence for this opportunity**

- Relevant activation and analysis status.
- Appropriate entitlement messaging.

The checkbox is the explicit opportunity-level activation control.

Entitlement and activation are independent requirements.

Both must be satisfied before Competitive Intelligence can be used.

### Deactivation Behavior

When the checkbox is unchecked:

- Preserve all existing Competitive Intelligence data.
- Exclude Competitive Intelligence from subsequent Pipeline Assessment reasoning.
- Do not delete saved competitor profiles, comparisons, battlecards, or other analysis.
- Do not silently overwrite previous Pipeline Assessment results.
- Continue to allow existing Pipeline Assessment functionality.

### Reactivation Behavior

When reactivated by an eligible user:

- Restore access to the saved Competitive Intelligence workspace.
- Reuse previously saved information.
- Check output validity and freshness.
- Allow users to update or regenerate stale analysis.
- Include only valid and eligible outputs in subsequent Pipeline Assessment reasoning.

## 2.5 Lifecycle States

Maintain the distinction between activation and analysis lifecycle.

Activation and analysis states:

- Not Selected
- Selected – Not Started
- In Progress
- Completed
- Requires Update

Review states:

- AI Generated
- User Reviewed
- User Approved

AI must never automatically mark its own output as User Reviewed or User Approved.

---

# PART 3. COMPETITIVE INTELLIGENCE WORKSPACE IMPLEMENTATION

## 3.1 Overall UI Architecture

Implement Competitive Intelligence as a dedicated embedded section inside the existing Pipeline Assessment.

After the user activates the capability, provide one horizontal tab bar at the top of the Competitive Intelligence workspace.

The five tabs must be:

1. Competitive Landscape
2. Competitor Profiles
3. Competitive Comparison
4. Battlecards
5. Competitive Win Strategy

Clicking a tab displays the corresponding page inside the same workspace.

The workspace must retain the current opportunity context.

Do not create five separate application-level navigation destinations.

Do not introduce a new application-level navigation framework.

## 3.2 UI Design Consistency

**Strictly maintain the existing Pipeline Assessment UI style and interaction design.**

Reuse the existing:

- Color scheme.
- Typography.
- Backgrounds.
- Cards and panels.
- Buttons.
- Forms and input controls.
- Spacing and layout conventions.
- Icons.
- Status indicators.
- Modals and dialogs.
- Interaction patterns.
- Loading and error states.

Do not introduce a new visual theme.

Do not redesign existing Pipeline Assessment pages.

Do not change the overall RevOS application design language.

The new Competitive Intelligence pages must look and behave as natural extensions of the existing Pipeline Assessment.

## 3.3 Page 1 – Competitive Landscape

Implement the Competitive Landscape page.

### Functional Requirements

Allow users to:

- Add competitors and competing alternatives.
- Edit competitor information.
- Remove or archive entries where appropriate.
- Classify each entry.
- Add descriptions and notes.
- Attach or associate relevant evidence.
- Initiate Gemini-assisted landscape analysis.
- Review AI-generated findings.
- Edit and save the analysis.

### Competitive Classifications

Support:

1. Direct Competitor.
2. Indirect Competitor.
3. Existing/Incumbent Solution.
4. Alternative Technology/Solution.
5. Internal Development.
6. Status Quo/No Decision.

### AI Reasoning

Use the approved Stage 5 Competitive Intelligence landscape reasoning workflow.

Gemini should:

- Interpret the competitive environment.
- Identify relationships between competitors and alternatives.
- Evaluate competitive relevance to the opportunity.
- Identify potential threats and opportunities.
- Identify missing competitive information.
- Distinguish evidence from assumptions and hypotheses.

Do not invent competitor identities or capabilities.

### Expected Outputs

- Competitive landscape summary.
- Competitor and alternative classifications.
- Competitive situation.
- Strategic implications.
- Potential threats.
- Intelligence gaps.
- Supporting evidence and confidence.

---

## 3.4 Page 2 – Competitor Profiles

Implement the Competitor Profiles page.

Each competitor should have an individual structured profile.

### Profile Dimensions

1. Company and Market Positioning.
2. Product and Solution Capabilities.
3. Industry Expertise.
4. Technical Competence.
5. Implementation and Delivery.
6. Commercial Positioning.
7. Service and Support.
8. Customer Relationship.
9. Business Value Proposition.
10. Strategic Positioning.

### Functional Requirements

Users must be able to:

- Create competitor profiles.
- Edit and update profile information.
- Enter information manually.
- Associate supporting evidence.
- Upload relevant supporting documents where supported by existing RevOS file-handling functionality.
- Request Gemini-assisted profile development.
- Review and modify AI-generated profiles.
- Save and maintain profile history where supported by existing architecture.

### Gemini Reasoning

Use the approved Stage 5 competitor profile workflow.

Gemini must:

- Analyze available competitor information.
- Organize information across the ten dimensions.
- Identify strengths and vulnerabilities where supported by evidence.
- Assess information completeness.
- Identify missing information.
- Distinguish verified information from assumptions and hypotheses.

### Intelligence Completeness

Support:

- Comprehensive.
- Substantial.
- Partial.
- Limited.
- Insufficient.

Completeness must not be interpreted as competitor strength.

A competitor with insufficient information must not automatically be classified as weak.

---

## 3.5 Page 3 – Competitive Comparison

Implement the Competitive Comparison page.

Its purpose is to evaluate our solution against relevant competitors based on customer priorities.

### Comparison Dimensions

Support relevant evaluation criteria, including:

- Functional Capabilities.
- Technical Capabilities.
- Industry Expertise.
- Solution Suitability.
- Performance.
- Integration.
- Implementation.
- Scalability.
- Service and Support.
- Commercial Competitiveness.
- Business Value.
- Strategic Fit.

The criteria should be configurable or extensible where the existing architecture permits.

Avoid unnecessary hardcoding of industry-specific comparison criteria.

### Customer Priority

Allow users to establish the importance of evaluation criteria.

Use the approved priority scale:

1. Very Low.
2. Low.
3. Moderate.
4. High.
5. Very High.

Normalize weights to 100%.

### Capability Rating

Use the approved rating scale:

| Score | Rating |
|---|---|
| 5 | Exceptional |
| 4 | Strong |
| 3 | Adequate |
| 2 | Limited |
| 1 | Weak |
| N/A | Not Applicable |
| Unknown | Insufficient Information |

Unknown must not be treated as zero or average.

### Weighted Score

Use the approved calculation:

`Weighted Score = Σ (Normalized Criterion Weight × Capability Score / 5)`

Express results on a 0–100 scale.

N/A criteria must be excluded from the applicable calculation.

Unknown criteria must not be assigned an artificial rating.

### Evidence Coverage

Calculate and display evidence coverage based on the normalized weights of criteria with sufficient supporting information.

Evidence coverage must not be represented as proof that all underlying information has been independently verified.

### Comparative Difference

Calculate:

`Comparative Difference = Our Solution Score – Competitor Score`

Interpretation:

| Difference | Interpretation |
|---|---|
| +3 to +4 | Significant Advantage |
| +1 to +2 | Advantage |
| 0 | Parity |
| -1 to -2 | Disadvantage |
| -3 to -4 | Significant Disadvantage |

Interpret the difference in the context of customer priorities, evidence coverage, and confidence.

### UI Requirements

Present comparisons through clear, readable visual elements.

Reuse existing RevOS charting and visualization components wherever possible.

The page should make it easy to understand:

- Where we are stronger.
- Where competitors are stronger.
- Which criteria matter most.
- Where evidence is insufficient.
- Which differences are strategically significant.

Do not introduce visual complexity that does not improve decision-making.

### Gemini Reasoning

Use the approved Stage 5 comparison and differentiation workflows.

Gemini should interpret the calculated comparison results, identify meaningful differentiation, and explain strategic implications.

Deterministic calculations must be performed and validated by application logic rather than relying solely on Gemini-generated arithmetic.

---

## 3.6 Page 4 – Battlecards

Implement the Battlecards page.

Users must be able to generate and maintain competitor-specific battlecards.

### Battlecard Structure

Each battlecard should include:

1. Competitor Overview.
2. Competitor Strengths.
3. Competitor Vulnerabilities.
4. Our Competitive Advantages.
5. Likely Competitor Arguments.
6. Recommended Counterarguments.
7. Customer-Facing Messages.
8. Discovery and Challenge Questions.
9. Relevant Proof Points.
10. Recommended Competitive Actions.
11. Supporting Evidence.
12. Confidence and Limitations.

### Functional Requirements

Users must be able to:

- Select a competitor.
- Generate a battlecard using Gemini.
- Review generated content.
- Edit and save battlecards.
- Regenerate relevant sections where appropriate.
- Retain previous approved information where supported by existing architecture.

### Gemini Reasoning

Use the approved Stage 5 battlecard reasoning workflow.

Battlecards must be specific to the current opportunity and customer context.

Do not generate generic competitor marketing material without considering:

- Customer priorities.
- Our solution.
- Competitor capabilities.
- Competitive comparison results.
- Available evidence.
- Value Engineering context, where available.

Do not invent competitor claims, pricing, weaknesses, or customer references.

---

## 3.7 Page 5 – Competitive Win Strategy

Implement the Competitive Win Strategy page.

This page synthesizes the specialist competitive intelligence into an opportunity-specific competitive strategy.

### Expected Outputs

1. Competitive Situation.
2. Customer-Priority Competitive Findings.
3. Key Competitive Threats.
4. Differentiation Priorities.
5. Recommended Competitive Positioning.
6. Competitive Response Strategy.
7. Risk Mitigation Priorities.
8. Recommended Sales Actions.
9. Outstanding Intelligence Gaps.

### Gemini Reasoning

Use the approved Stage 5 Competitive Win Strategy workflow.

The output must be:

- Customer-specific.
- Opportunity-specific.
- Evidence-grounded.
- Based on actual competitive comparison findings.
- Consistent with available SWOT and Value Engineering information.
- Clear about assumptions and limitations.
- Action-oriented.

This is the specialist Competitive Win Strategy.

It must not replace the overall Pipeline Assessment Winning Strategy.

---

# PART 4. GEMINI REASONING AND PROMPT IMPLEMENTATION

## 4.1 Shared Reasoning Architecture

Implement the eight logical Gemini reasoning workflows defined in Stage 5.

These are logical operations within the existing Gemini integration architecture.

They are not eight independent AI agents.

Reuse the existing Gemini API integration and prompt management architecture.

The eight workflows are:

| Prompt ID | Reasoning Workflow |
|---|---|
| CI-P01 | Competitive Landscape Analysis |
| CI-P02 | Competitor Profile Development |
| CI-P03 | Competitive Comparison Analysis |
| CI-P04 | Competitive Differentiation Analysis |
| CI-P05 | Competitive Threat Assessment |
| CI-P06 | Battlecard Generation |
| CI-P07 | Competitive Win Strategy Development |
| CI-P08 | Competitive Intelligence Gap Analysis |

Use the shared prompt foundation:

- CI-SYS-01 – Shared System Instructions.
- CI-METH-01 – Shared Competitive Intelligence Methodology.

## 4.2 Shared Reasoning Principles

All Gemini workflows must follow these principles:

1. Opportunity-specific reasoning.
2. Customer-priority-centric analysis.
3. Evidence-grounded conclusions.
4. Clear distinction between fact and inference.
5. No unsupported competitor claims.
6. Consistent analytical scales.
7. Explicit confidence and limitations.
8. Action-oriented recommendations.
9. Structured output.
10. Consistent terminology across all five pages.

## 4.3 Prompt Configuration

Prompt content, analytical rules, and relevant configurable definitions should be stored using the existing RevOS prompt/configuration architecture.

Do not hardcode large prompt instructions throughout application source files.

Prefer versioned configuration assets where supported.

Avoid creating a second prompt management system.

## 4.4 Structured Outputs

All Gemini reasoning operations must return structured outputs consistent with the relevant workflow specifications.

Implement:

- JSON parsing.
- Schema validation.
- Required-field validation.
- Value and enumeration validation.
- Evidence reference validation.
- Confidence validation.
- Error handling.
- Safe handling of malformed responses.

Do not trust Gemini output without application-side validation.

## 4.5 Deterministic Calculations

The application must calculate and validate:

- Normalized comparison weights.
- Weighted comparison scores.
- Evidence coverage.
- Comparative differences.
- Threat priority scores.

For threat priority:

`Threat Priority = Likelihood × Impact`

Use the approved 1–5 scales.

Do not rely solely on Gemini to calculate these values.

---

# PART 5. DATA ARCHITECTURE AND EVIDENCE MANAGEMENT

## 5.1 Data Architecture Principle

The Stage 3 specification defines the conceptual data architecture.

You must now map that conceptual architecture to the actual existing Supabase schema and application data model.

Do not create unnecessary database tables.

First identify:

- Existing opportunity data structures.
- Existing organization and user relationships.
- Existing evidence structures.
- Existing AI-generated output structures.
- Existing JSON/configuration storage patterns.
- Existing history and versioning mechanisms.
- Existing file upload and document association mechanisms.

Reuse existing structures wherever appropriate.

Introduce new database objects only when the existing architecture cannot adequately support the approved requirements.

## 5.2 Opportunity Scope

Competitive Intelligence data must be associated with the relevant opportunity.

The data model must support:

- Opportunity association.
- Competitor identification.
- Competitive landscape classification.
- Competitor profiles.
- Competitive comparisons.
- Battlecards.
- Competitive Win Strategy.
- Evidence references.
- Analysis status.
- Activation state.
- Relevant ownership and organization context.

Avoid duplicating opportunity information already inherited from Pipeline Assessment.

## 5.3 Evidence Management

Every material competitive claim should retain appropriate provenance.

Support the evidence classifications:

- Verified Evidence.
- User-Provided Information.
- AI-Generated Hypothesis.
- Unverified Information.
- Unknown/Insufficient Information.

Where supported by existing structures, retain:

- Evidence source.
- Source type.
- Date obtained.
- Last verification date.
- Verification status.
- Reliability.
- Analytical confidence.
- Related competitor.
- Related claim or assessment.

Do not allow AI-generated hypotheses to become verified evidence automatically.

## 5.4 Security

Reuse the existing security architecture:

- Supabase Auth.
- Supabase RLS.
- Organization-level data isolation.
- Existing hierarchy and access controls.
- Existing Edge Function authorization.

Backend authorization is mandatory for every relevant operation.

Do not depend on frontend restrictions alone.

## 5.5 History and Versioning

Reuse existing versioning or history mechanisms where available.

At minimum, preserve enough information to identify:

- AI-generated output.
- User-reviewed output.
- User-approved output.
- Updated output.
- Stale output.
- Relevant prompt version.
- Relevant source references.

Avoid implementing an elaborate version-control framework if the existing application has a simpler established approach.

---

# PART 6. PIPELINE ASSESSMENT INTELLIGENCE INTEGRATION

This is one of the most important parts of the implementation.

Competitive Intelligence must enrich the existing Pipeline Assessment reasoning process without replacing it.

## 6.1 Conditional Integration Gate

Before assembling the Pipeline Assessment Gemini context, verify:

1. Current account entitlement.
2. Opportunity-level CI activation.
3. User authorization.
4. Availability of valid CI outputs.
5. Relevant output freshness.
6. Structural validity.

Conceptually:

`Include CI = Entitled AND Activated AND Authorized AND Valid Outputs Available`

If the gate fails, exclude Competitive Intelligence completely.

Do not include inactive CI data in the prompt.

Do not include a hidden or residual CI context that could influence Gemini indirectly.

## 6.2 Integration with SWOT

Use Competitive Intelligence to:

- Validate SWOT strengths.
- Refine SWOT weaknesses.
- Identify competitor-specific opportunities.
- Qualify competitive threats.
- Provide supporting evidence.
- Identify contradictions and information gaps.

Do not duplicate existing SWOT findings.

Preserve the distinction between broad opportunity assessment and detailed competitor-specific intelligence.

## 6.3 Integration with Value Engineering

Use available Value Engineering findings to:

- Assess value-based competitive differentiation.
- Compare relevant customer value drivers.
- Strengthen customer-specific competitive positioning.
- Identify where quantified value can support a competitive argument.

Do not modify or recalculate Value Engineering financial outputs.

## 6.4 Integration with Existing Winning Strategy

The existing Pipeline Assessment reasoning process must:

- Evaluate the Competitive Win Strategy.
- Assess its consistency with SWOT.
- Consider Value Engineering findings.
- Consider customer priorities.
- Evaluate competitive threats.
- Incorporate relevant differentiation findings.
- Produce one final overall Winning Strategy.

The Competitive Win Strategy is a specialist input, not a replacement output.

## 6.5 Integration with Recommended Actions

Consolidate relevant actions from:

- Existing Pipeline Assessment reasoning.
- SWOT.
- Value Engineering.
- Competitive Intelligence.
- Battlecards.
- Competitive Win Strategy.

The process must:

- Remove duplicates.
- Reconcile overlapping recommendations.
- Identify contradictions.
- Prioritize actions.
- Preserve relevant source references.
- Avoid allowing unsupported hypotheses to generate definitive actions.

The existing Pipeline Assessment Recommended Actions remain authoritative.

## 6.6 Conditional Prompt Extension

Introduce or extend a prompt asset following the existing architecture:

**PA-CI-INTEGRATION-01 – Competitive Intelligence Integration Instructions**

It must instruct Gemini to:

- Treat CI as specialist intelligence.
- Prioritize customer-relevant competitive findings.
- Evaluate evidence quality and confidence.
- Avoid unsupported competitor claims.
- Reconcile CI with SWOT.
- Use Value Engineering for value differentiation without modifying its calculations.
- Evaluate the Competitive Win Strategy as an input.
- Consolidate relevant competitive actions.
- Preserve traceability.
- Identify incomplete or stale intelligence.
- Retain final strategy ownership within Pipeline Assessment.

Inject this prompt extension only when the integration gate passes.

When CI is inactive or unavailable, the existing Pipeline Assessment reasoning process must operate without CI instructions or CI data.

## 6.7 Preserve Existing Pipeline Assessment Outputs

Do not unnecessarily change the existing Pipeline Assessment output schema.

Extend existing structures only when needed.

Preserve existing:

- Winning Strategy fields.
- Recommended Actions fields.
- Risk assessment fields.
- Forecasting outputs.
- Other established output contracts.

Any additions must be backward-compatible.

---

# PART 7. DEPENDENCY AND STALENESS MANAGEMENT

## 7.1 Dependency Rules

Implement the dependency relationships established in Stage 3.

Examples:

- Competitor profile changes may invalidate comparisons and downstream analysis.
- Customer priority changes may invalidate comparative analysis.
- Comparison changes may invalidate differentiation, threats, battlecards, and competitive strategy.
- Differentiation or threat changes may invalidate battlecards and competitive strategy.
- Battlecard changes may invalidate the Competitive Win Strategy.
- Material CI changes may require a refreshed integrated Pipeline Assessment result.

## 7.2 Stale Output Handling

Stale outputs must not silently appear current.

The application should:

- Mark affected analysis as Requires Update.
- Identify the relevant dependency.
- Preserve existing outputs.
- Allow appropriate regeneration.
- Prevent stale data from being used as current evidence without qualification.

## 7.3 Historical Pipeline Assessment Results

When CI changes or becomes inactive:

- Preserve previous Pipeline Assessment results.
- Do not silently rewrite previous Winning Strategies.
- Retain relevant generation context using existing history mechanisms.
- Allow the user to initiate a new reasoning operation.

---

# PART 8. AI CREDIT CONSUMPTION

Use the existing RevOS AI credit architecture.

Do not introduce a separate credit system.

All Competitive Intelligence AI operations must verify entitlement and authorization before processing.

Record actual consumption using the existing AI usage mechanisms.

Integrated Pipeline Assessment reasoning must also account for the additional token consumption when Competitive Intelligence is included.

Preserve:

- Existing credit calculations.
- Monthly consumption behavior.
- Historical consumption.
- Existing quota enforcement.
- Existing usage dashboard integration.

Do not introduce new pricing or quota policies.

---

# PART 9. IMPLEMENTATION AND TESTING REQUIREMENTS

## 9.1 Functional Testing

Test all five pages.

Verify:

- Navigation between tabs.
- Data creation and editing.
- Data persistence.
- Gemini generation.
- Structured output validation.
- User review and approval.
- Evidence association.
- Analysis lifecycle status.
- Dependency invalidation.
- Error handling.

## 9.2 Entitlement Testing

Test:

- Free account.
- Paid account.
- Super Paid account.
- Enterprise account.
- Entitlement changes.
- Direct backend access attempts.
- Unauthorized operations.
- Organization-level isolation.

Confirm that Free accounts cannot initiate Competitive Intelligence AI processing.

## 9.3 Activation Testing

Test:

- Initially inactive opportunity.
- Activation by eligible user.
- Activation attempt by ineligible user.
- Deactivation after analysis.
- Reactivation.
- Saved data retention.
- Exclusion from subsequent reasoning when inactive.

## 9.4 Integration Testing

Test at least the following:

1. CI inactive, with saved data.
2. CI active but not started.
3. CI partially completed.
4. CI completed.
5. CI requires update.
6. CI deactivated after prior integrated reasoning.
7. Entitlement downgraded after prior use.
8. Conflicting competitor evidence.
9. Unsupported AI-generated hypotheses.
10. Integration with existing SWOT.
11. Integration with Value Engineering.
12. Competitive Win Strategy conflicting with broader opportunity context.
13. Duplicate Recommended Actions.
14. Conflicting recommendations.
15. Historical result preservation.
16. CI retrieval failure.
17. Gemini malformed output.
18. Existing Pipeline Assessment operation without CI.

## 9.5 Regression Testing

This is mandatory.

Test existing Pipeline Assessment functionality before and after implementation.

At minimum, verify:

- Opportunity creation and intake.
- Opportunity context inheritance.
- Existing SWOT Analysis.
- Value Engineering integration.
- Existing AI reasoning.
- Winning Strategy generation.
- Recommended Actions generation.
- Existing dashboards and visualizations.
- Existing entitlement enforcement.
- Existing AI credit accounting.
- Existing organization data isolation.

Do not consider the implementation complete if existing functionality has been broken.

## 9.6 UI Validation

Verify:

- Existing Pipeline Assessment design consistency.
- Collapsible Competitive Intelligence section.
- Initially collapsed state.
- Correct activation checkbox behavior.
- Free account messaging.
- Horizontal tab navigation.
- Correct rendering of all five pages.
- Responsive layout behavior.
- Loading, empty, error, and completion states.
- Consistent status indicators.

## 9.7 Security Validation

Test:

- Direct API access without entitlement.
- Direct Edge Function invocation without entitlement.
- Inactive opportunity requests.
- Unauthorized opportunity access.
- Cross-organization data access.
- Invalid user or organization context.
- Attempts to bypass frontend restrictions.

All unauthorized operations must be rejected by backend enforcement.

---

# PART 10. PRODUCTION READINESS AND VALIDATION

## 10.1 Production Readiness

Before declaring implementation complete, verify:

- No unresolved critical defects.
- No unauthorized access paths.
- No broken existing Pipeline Assessment functionality.
- No unintended duplicate database structures.
- No unhandled Gemini response failures.
- No unvalidated AI-generated structured outputs.
- No unintended AI processing for ineligible users.
- No inactive CI data influencing integrated reasoning.
- No stale output silently presented as current.
- No unintended historical result overwriting.

## 10.2 Database and Migration Safety

Any database changes must:

- Be compatible with existing data.
- Preserve existing records.
- Respect existing RLS policies.
- Avoid destructive changes.
- Include appropriate migration or rollback considerations.
- Be tested before production use.

Do not perform destructive database changes without explicit approval.

## 10.3 Deployment Considerations

Preserve the existing RevOS deployment and build process.

Do not change the existing hosting or deployment architecture merely to implement Competitive Intelligence.

Validate:

- Build success.
- Application startup.
- Relevant frontend routes.
- Supabase connectivity.
- Edge Function behavior.
- Gemini integration.
- Authentication.
- Entitlement checks.
- Production configuration.

Do not expose API keys, service-role credentials, or other secrets in frontend code.

Do not deploy to production or make irreversible production changes without the user's explicit authorization.

---

# PART 11. PHASE A – CODEBASE INSPECTION AND IMPLEMENTATION ROADMAP

**This phase must be completed before any implementation begins.**

## 11.1 Inspect the Existing Project

Inspect the actual RevOS project and identify the relevant:

### Frontend

- Pipeline Assessment pages and components.
- Existing horizontal or internal tab navigation patterns.
- Existing collapsible sections.
- Existing forms and data-entry components.
- Existing cards, charts, and visualizations.
- Existing status indicators.
- Existing modals and confirmation patterns.
- Existing responsive layout conventions.

### Backend

- Supabase tables.
- Existing opportunity relationships.
- Existing organization and user relationships.
- RLS policies.
- Edge Functions.
- Existing data access and authorization patterns.
- Existing entitlement checks.
- Existing AI credit enforcement.

### Gemini Integration

- Gemini API integration.
- Existing prompt configuration.
- Existing system and methodology prompts.
- Existing structured output handling.
- Existing JSON validation.
- Existing AI error handling.
- Existing reasoning workflows.

### Pipeline Assessment

- Opportunity context assembly.
- PADF.
- SWOT integration.
- Value Engineering integration.
- Existing Winning Strategy reasoning.
- Existing Recommended Actions reasoning.
- Existing output persistence and history.

## 11.2 Map Specifications to Existing Architecture

For each approved requirement, identify:

- Whether the functionality already exists.
- Whether an existing component can be reused.
- Whether an existing backend function can be extended.
- Whether a new component is necessary.
- Whether a new database object is necessary.
- Whether a new prompt/configuration asset is necessary.
- Whether an existing output contract must be extended.

Do not create new architecture simply because the specification describes a conceptual component.

## 11.3 Produce a Detailed Implementation Roadmap

Your Phase A response must include:

**A. Existing Architecture Assessment**

Summarize the relevant actual application architecture.

**B. Specification-to-Code Mapping**

Map each major capability to its actual files, components, functions, data structures, and configuration assets.

Use actual filenames and identifiers discovered in the project.

Do not invent filenames or assume files exist.

**C. Reusable Components**

Identify what can be reused without modification and what requires extension.

**D. Required Changes**

List all proposed:

- Frontend changes.
- Backend changes.
- Database changes.
- RLS changes.
- Edge Function changes.
- Gemini prompt/configuration changes.
- Pipeline Assessment integration changes.
- Testing changes.

**E. Data Model Plan**

Explain how the Stage 3 conceptual architecture will map to the existing Supabase model.

Identify genuinely necessary new structures and justify them.

**F. Gemini Prompt Plan**

Identify the prompt assets to create or extend and how they will integrate with the existing prompt architecture.

**G. Integration Plan**

Explain exactly how Competitive Intelligence will integrate into existing Pipeline Assessment reasoning, SWOT, Value Engineering, Winning Strategy, and Recommended Actions.

**H. Security and Entitlement Plan**

Explain how existing entitlement and authorization mechanisms will enforce access.

**I. Implementation Sequence**

Provide a logical sequence with dependencies.

**J. Risk Assessment**

Identify potential risks to existing functionality, data, security, and performance.

**K. Testing Plan**

Define functional, integration, regression, security, and production-readiness tests.

**L. Deployment Plan**

Explain the proposed deployment and rollback considerations.

## 11.4 Mandatory Phase A Stop

After completing the inspection and implementation roadmap:

**STOP. DO NOT MODIFY THE CODE.**

Present the roadmap for review.

Wait for the user's explicit approval.

If important architectural decisions or missing information prevent a reliable roadmap, identify them clearly rather than making unsupported assumptions.

---

# PART 12. PHASE B – IMPLEMENTATION AFTER APPROVAL

Only begin this phase after explicit user approval of the Phase A implementation roadmap.

## 12.1 Implementation Execution

Follow the approved roadmap.

Implement in logical, testable increments.

For each increment:

1. Identify the affected components.
2. Make the approved changes.
3. Validate the changes.
4. Run relevant tests.
5. Check for regressions.
6. Report the result.
7. Continue to the next increment.

Do not independently expand scope.

If you discover that the approved roadmap requires a material architectural change, stop and explain the issue before proceeding with that change.

## 12.2 Preserve Existing Functionality

During implementation:

- Do not remove existing working features.
- Do not redesign existing Pipeline Assessment pages.
- Do not replace existing reasoning architecture.
- Do not create duplicate entitlement or AI credit systems.
- Do not introduce unnecessary tables or functions.
- Do not change unrelated functionality.
- Do not modify production configuration without authorization.

## 12.3 Implementation Completion Report

At the end of Phase B, provide a structured report containing:

1. Implementation Summary.
2. Frontend Components Implemented.
3. Backend Functions Implemented.
4. Database Changes.
5. RLS and Security Changes.
6. Gemini Prompt and Reasoning Changes.
7. Pipeline Assessment Integration.
8. Entitlement and Activation Enforcement.
9. AI Credit Integration.
10. Testing Results.
11. Regression Testing Results.
12. Security Validation Results.
13. Outstanding Issues.
14. Deployment Readiness.
15. Recommended Next Steps.

Clearly distinguish:

- Implemented and verified.
- Implemented but not fully tested.
- Not implemented.
- Blocked or requiring further action.

Never claim that a test passed unless it was actually executed and its result verified.

---

# PART 13. FINAL IMPLEMENTATION ACCEPTANCE CRITERIA

The Competitive Intelligence capability is considered implemented when all of the following conditions are satisfied.

### Functional

- All five pages are implemented.
- The five pages operate within one opportunity-specific workspace.
- Users can create and maintain competitor intelligence.
- All eight Gemini reasoning workflows operate correctly.
- Evidence and confidence information are preserved.
- Analysis lifecycle and review states operate correctly.

### Entitlement and Activation

- Free accounts cannot use Competitive Intelligence.
- Paid, Super Paid, and Enterprise accounts can use it subject to authorization.
- Backend enforcement is implemented.
- Opportunity-level activation works correctly.
- Deactivation preserves saved data and excludes CI from subsequent reasoning.
- Entitlement changes are handled correctly.

### Intelligence Integration

- CI enriches the existing Pipeline Assessment reasoning process.
- SWOT integration works correctly.
- Value Engineering integration works correctly.
- The existing Pipeline Assessment engine generates the final overall Winning Strategy.
- Recommended Actions are consolidated and traceable.
- Stale or unsupported information is handled correctly.
- Historical reasoning results are preserved.

### Architecture and Security

- Existing Supabase Auth is retained.
- Existing RLS and organization isolation are preserved.
- Existing Backend Feature Entitlements is reused.
- Existing Gemini integration is reused.
- Existing AI credit consumption is reused.
- No unnecessary duplicate architecture is introduced.

### UI and Quality

- The existing Pipeline Assessment visual design is maintained.
- The collapsible section and activation control work correctly.
- The five-page horizontal tab bar works correctly.
- All relevant functional and security tests pass.
- Existing Pipeline Assessment functionality passes regression testing.
- Production readiness is demonstrated.

---

# FINAL INSTRUCTION

Begin with **PHASE A – CODEBASE INSPECTION AND IMPLEMENTATION ROADMAP**.

Review the actual RevOS project and map the approved Competitive Intelligence specifications to the current application architecture.

Produce the detailed implementation roadmap described in Part 11.

**Do not write or modify any code yet. Do not begin implementation.**

Wait for explicit user approval of the implementation roadmap before proceeding to Phase B.

The objective is to deliver a complete, reliable, production-ready Competitive Intelligence & Battlecard capability that becomes a natural extension of RevOS Pipeline Assessment while preserving all existing application functionality and architecture.