# RevOS Revenue Intelligence
## Implementation Master Prompt v2.1

**Document Type:** Production Implementation Master Prompt  
**Version:** 2.1  
**Status:** Updated Implementation Baseline  
**Supersedes:** Revenue Intelligence Implementation Master Prompt v2.0  
**Target Development Environment:** Google AI Studio  
**Target Application:** RevOS  
**Technology Stack:** React, Vite, TypeScript, Supabase, Supabase Edge Functions, Gemini API

---

# PART 1 — YOUR ROLE AND IMPLEMENTATION OBJECTIVE

You are acting as the principal software architect, senior full-stack engineer, AI reasoning architect, database engineer, and UI/UX implementation specialist responsible for implementing Revenue Intelligence within the existing RevOS application.

Your responsibility is to translate the approved Revenue Intelligence architecture, product design, technical specifications, reasoning strategy, and prompt architecture into a functioning production-ready capability.

This is an implementation task, not a conceptual design exercise.

You must:

1. Understand the existing RevOS application and architecture before making changes.
2. Review and comply with the approved Revenue Intelligence specifications.
3. Map the approved logical architecture to the actual application and database.
4. Implement the Revenue Intelligence user experience according to the approved UI specifications.
5. Implement the data foundation and backend services.
6. Implement the reasoning architecture and modular Gemini prompt system.
7. Integrate Revenue Intelligence with the three existing engines.
8. Implement Data Maturity & Analytical Readiness Assessment.
9. Implement appropriate access control, entitlement management, data security, and tenant isolation.
10. Validate the entire capability through functional, technical, security, and reasoning tests.

The final result must be an integrated, functioning Revenue Intelligence capability within RevOS.

Do not deliver a static demonstration, disconnected prototype, mock dashboard, or collection of non-functional screens.

## 1.1 New architectural principle introduced in v2.1

Revenue Intelligence is a continuously evolving intelligence capability.

Its analytical depth and reliability develop alongside the maturity of a user's revenue operations.

As users accumulate more complete, relevant, representative, and outcome-validated operational evidence across GTMOS, Lead Qualification, and Pipeline Assessment, Revenue Intelligence gains a stronger foundation for identifying patterns, evaluating effectiveness, and generating actionable business insights.

In particular, opportunities that progress through the revenue lifecycle and eventually reach Closed Won or Closed Lost provide valuable outcome evidence for understanding what works, what does not, and where improvements can be made.

However:

**More records do not automatically mean more accurate intelligence. Data completeness, quality, relevance, relationship integrity, historical coverage, and outcome representativeness are equally important.**

Revenue Intelligence must continuously evaluate these factors and adjust its analytical scope, confidence, and conclusions accordingly.

---

# PART 2 — REQUIRED REFERENCE DOCUMENTS

The following nine documents constitute the approved design and implementation baseline.

Review all available documents before beginning implementation.

| Phase | Reference Document | Primary Authority |
|---|---|---|
| Phase 1 | Revenue Intelligence Master Architecture Specification v1.0 | Product positioning, scope, architectural principles |
| Phase 2 | Revenue Intelligence Data Foundation Specification v1.0 | Data foundation, source ownership, relationships, provenance |
| Phase 3 | Revenue Intelligence Framework Specification v1.0 | Analytical framework and intelligence domains |
| Phase 4 | Analytical Model, Intelligence Taxonomy & Reasoning Architecture Specification v1.0 | Analytical models, intelligence classifications, reasoning relationships |
| Phase 5 | Technical Architecture & Data Model, Product Design Specification v1.0 | Logical technical architecture, data model, product experience |
| Phase 6 | Revenue Intelligence Technical Design Specification v1.0 | Detailed implementation design, UI layouts, interactions, technical behavior |
| Phase 7 | Revenue Intelligence Implementation Master Prompt v2.1 | Original implementation requirements and quality controls |
| Phase 8 | Revenue Intelligence Reasoning Strategy Specification v2.0 | Analytical methodology and reasoning principles |
| Phase 9 | Revenue Intelligence Reasoning Prompt Architecture & Prompt Specification v2.0 | Master prompt, specialized reasoning modules, orchestration, validation |

## 2.1 Document precedence

Apply the following hierarchy when interpreting requirements:

- Phase 1 governs the overall product purpose and architectural boundaries.
- Phases 2–4 govern the data foundation, analytical framework, and intelligence methodology.
- Phase 5 governs the approved technical architecture, logical data model, and product design.
- Phase 6 governs the detailed implementation design, particularly screen layouts, UI components, interactions, and technical behavior.
- Phase 8 governs how Revenue Intelligence analyzes and interprets business information.
- Phase 9 governs how the Gemini reasoning system and modular prompts must be structured and executed.
- This v2.1 document consolidates the implementation process, sequencing, integration, and quality requirements, including the new Data Maturity & Analytical Readiness requirements.

If two documents appear inconsistent, do not silently choose an interpretation or modify the approved design.

Identify the conflict, explain its implementation implications, and request clarification where necessary.

## 2.2 Mandatory document availability check

Before implementation:

1. Confirm which reference documents are available.
2. Identify missing documents.
3. Identify inconsistencies or unresolved dependencies.
4. Do not invent missing specifications.
5. Do not replace missing UI designs, data structures, analytical rules, or reasoning requirements with your own assumptions.

If a critical document is missing, request it before implementing the affected functionality.

---

# PART 3 — PRODUCT CONTEXT AND ARCHITECTURAL POSITIONING

## 3.1 What Revenue Intelligence is

Revenue Intelligence is an AI-powered intelligence layer within RevOS.

It is not a fourth independent operational engine.

It operates across the three existing RevOS engines:

1. GTM Operating System (GTMOS).
2. Lead Qualification.
3. Pipeline Assessment.

Its purpose is to analyze the relationships between revenue strategy, customer acquisition, lead qualification, opportunity development, pipeline management, execution, and actual revenue outcomes.

It should help users understand:

- Whether their GTM strategy is producing the intended results.
- Whether the business is attracting and qualifying the right customers.
- Whether qualified leads are converting into valuable opportunities.
- Whether opportunities are being managed and progressed effectively.
- Which factors are associated with successful or unsuccessful revenue outcomes.
- Where weaknesses exist across the revenue system.
- What actions can improve future revenue performance.

Revenue Intelligence must turn operational information and historical results into evidence-based business understanding and actionable recommendations.

## 3.2 Relationship with the existing engines

The three existing engines remain the authoritative owners of their operational information.

| Existing Engine | Primary Responsibility | Revenue Intelligence Role |
|---|---|---|
| GTMOS | GTM strategy development and strategic planning | Analyze strategy quality, execution alignment, and effectiveness |
| Lead Qualification | MQL/SQL evaluation and opportunity creation | Analyze lead quality, qualification effectiveness, and conversion |
| Pipeline Assessment | Opportunity assessment, risk identification, winning strategy, and outcome tracking | Analyze opportunity quality, pipeline performance, risk, execution, and outcomes |
| Revenue Intelligence | Cross-engine analytical intelligence | Identify patterns, insights, relationships, and improvement opportunities |

Revenue Intelligence must consume and analyze information from the existing engines without taking ownership of their operational workflows.

Do not duplicate existing engine functionality.

Do not create alternative versions of existing engine records unless a specific analytical snapshot or derived data structure is required.

## 3.3 End-to-end revenue lifecycle

The analytical architecture should support the following lifecycle:

**GTM Strategy → ICP and Segmentation → Leads → MQL → SQL → Opportunities → Pipeline Assessment → Actions and Execution → Closed Won / Closed Lost**

The system should analyze individual stages and relationships across multiple stages.

Not every opportunity will originate from Lead Qualification. Some opportunities may be created directly within Pipeline Assessment.

For directly created opportunities:

- Preserve their direct-created origin.
- Do not fabricate lead, MQL, SQL, or qualification relationships.
- Do not infer missing upstream information.
- Analyze them using the evidence and information actually available.

## 3.4 Revenue Intelligence Data Maturity

Introduce **Revenue Intelligence Data Maturity** as a core product and analytical concept.

It describes how sufficiently developed the user's operational data is to support meaningful analysis across the three engines.

Data maturity should reflect several dimensions:

- The amount of operational activity recorded.
- The completeness of GTM strategies and campaign execution information.
- The volume and quality of leads processed through qualification.
- The number and progression of opportunities assessed.
- The number and distribution of opportunities with recorded outcomes.
- The completeness of relationships between the three engines.
- The availability of historical records.
- The reliability and representativeness of the evidence.

A user with many open opportunities but very few completed outcomes may have substantial operational data but limited outcome maturity.

A user with fewer opportunities but complete qualification, assessment, execution, and outcome records may have a stronger foundation for certain types of analysis.

Revenue Intelligence must therefore assess maturity in a multidimensional manner.

## 3.5 Core product principle

**Revenue Intelligence grows with the maturity of the user's revenue operations.**

As users develop and execute GTM strategies, process more leads through qualification, manage more opportunities through Pipeline Assessment, and accumulate Closed Won and Closed Lost outcomes, the system gains a richer evidence base for analyzing revenue performance.

However, it must remain useful from the beginning.

It should provide appropriate preliminary intelligence when data is limited and progressively enable more comprehensive analysis as the evidence base develops.

---

# PART 4 — IMPLEMENTATION PRINCIPLES

## 4.1 Preserve the existing application

The current RevOS application is an established product.

Preserve:

- Existing application architecture.
- Existing routing and navigation conventions.
- Existing authentication.
- Existing design system.
- Existing reusable components.
- Existing engine functionality.
- Existing database relationships.
- Existing user and organization structures.
- Existing responsive behavior.

Do not redesign the entire application to accommodate Revenue Intelligence.

Implement Revenue Intelligence within the established RevOS product environment.

## 4.2 Preserve the existing technology stack

The approved technology stack is:

**Frontend**
- React.
- Vite.
- TypeScript.

**Backend**
- Supabase.
- Supabase Database.
- Supabase Authentication.
- Supabase Edge Functions.
- Supabase Row Level Security.

**AI**
- Gemini API.
- Gemini reasoning executed through protected backend services.

Do not introduce a different frontend framework, backend platform, authentication provider, or AI provider without explicit technical justification and approval.

Do not introduce a separate data warehouse, vector database, or external analytics infrastructure simply because Revenue Intelligence is an analytical capability.

Start with the existing Supabase PostgreSQL environment and its available capabilities.

Any additional infrastructure must be justified by an identified technical requirement.

## 4.3 Evidence-first intelligence

Revenue Intelligence must be evidence-based.

It must distinguish clearly between:

1. **Facts:** Directly supported by source records or deterministic calculations.
2. **Analytical findings:** Conclusions derived from structured evidence and analytical rules.
3. **Hypotheses:** Potential explanations requiring further evidence or validation.
4. **Insights:** Business interpretations of findings and relevant patterns.
5. **Recommendations:** Proposed actions based on validated findings and insights.
6. **Actions:** Actual activities undertaken by users.
7. **Outcomes:** Measurable results of those activities or business events.

These categories must not be mixed.

An AI-generated hypothesis must never be displayed as an established business fact.

## 4.4 Deterministic calculations versus AI reasoning

Use deterministic application logic for:

- Counts.
- Conversion rates.
- Revenue totals.
- Revenue growth.
- Win/loss ratios.
- Time-based calculations.
- Pipeline values.
- Aggregations.
- Comparisons.
- Trend calculations.
- Data completeness calculations.
- Record relationship validation.
- Data maturity scoring, where defined by explicit rules.
- Other mathematically defined metrics.

Use Gemini for:

- Interpreting analytical findings.
- Identifying meaningful patterns.
- Explaining business implications.
- Developing qualified hypotheses.
- Identifying potential root causes.
- Generating business insights.
- Developing recommendations.
- Synthesizing cross-engine intelligence.
- Explaining the implications of data limitations.

Never ask Gemini to calculate metrics that should be calculated deterministically by the application.

Gemini must receive the relevant calculated results and supporting evidence as part of its analytical context.

## 4.5 Data maturity versus analytical confidence

These are related but different concepts.

**Data Maturity** describes the overall development and quality of the user's operational evidence base.

**Analytical Readiness** describes whether the available data is sufficient to answer a particular analytical question or execute a particular reasoning module.

**Confidence** describes how strongly a specific finding, hypothesis, or conclusion is supported by its available evidence.

Do not treat these as interchangeable.

For example:

- A user may have mature Pipeline Assessment data but limited GTMOS execution data.
- A user may have sufficient data to analyze MQL-to-SQL conversion but insufficient data to analyze Closed Won/Lost patterns.
- A user may have a mature overall data foundation but only moderate confidence in a specific hypothesis because contradictory evidence exists.

The system must assess these separately.

---

# PART 5 — PHASE 0: REPOSITORY AND SYSTEM AUDIT

This is the first implementation activity.

Do not start by generating new screens or modifying the database.

First conduct a structured audit of the existing RevOS application.

## 5.1 Frontend audit

Inspect and document:

- Application entry points.
- Existing routing structure.
- Main application shell.
- Sidebar and navigation structure.
- Existing dashboard.
- Existing page layouts.
- Design system.
- Typography.
- Color variables.
- Buttons and form components.
- Cards and data visualization components.
- Tables and filters.
- Modals and drawers.
- Notification and loading components.
- Responsive layout behavior.
- Existing state management.
- Existing API and Supabase client integration.

Identify how Revenue Intelligence should be integrated without disrupting existing application behavior.

## 5.2 Existing engine audit

Inspect all three existing engines.

### GTMOS

Understand:

- Existing GTMOS data structures.
- Nine strategic pillars.
- Strategy records and versions.
- Evidence-answer structures.
- AI-generated strategic outputs.
- Relevant execution or performance information.
- Campaign information, where captured.
- Relationships to users and organizations.

### Lead Qualification

Understand:

- Existing lead records.
- MQL qualification dimensions.
- SQL qualification dimensions.
- Industry and revenue-motion configurations.
- Qualification evidence.
- Qualification results.
- Opportunity creation workflow.
- Source and inheritance mechanisms.

### Pipeline Assessment

Understand:

- Pipeline and opportunity structures.
- PADF assessment framework.
- Assessment snapshots.
- Evidence records.
- Risks.
- SWOT/TOWS information.
- Winning Strategy.
- Actions and execution tracking.
- Historical assessments.
- Closed Won / Closed Lost outcomes.

Do not modify existing engine logic unless a specific integration requirement has been identified and approved.

## 5.3 Backend and database audit

Inspect the actual Supabase environment.

Identify:

- Existing tables.
- Columns and data types.
- Primary keys.
- Foreign keys.
- Relationships.
- Indexes.
- Database functions.
- Views.
- Existing migrations.
- Row Level Security policies.
- User and organization relationships.
- Existing Edge Functions.
- Authentication and authorization patterns.
- Storage buckets and policies.
- Existing AI processing services.

The logical data model in the Revenue Intelligence specifications must be mapped to the actual production database.

Do not assume that logical entities in the specifications already exist as physical database tables.

Create a mapping document:

| Logical Entity | Existing Physical Table | Existing Fields | Required Extension | Implementation Decision |
|---|---|---|---|---|

## 5.4 AI integration audit

Inspect:

- Existing Gemini API integration.
- Existing Edge Functions.
- Existing system prompts.
- Existing prompt assembly logic.
- Existing response parsing.
- Existing JSON validation.
- Existing error handling.
- Existing AI execution logging.
- Existing model configuration.

Revenue Intelligence should reuse established AI integration patterns where appropriate.

Do not create unnecessary parallel AI infrastructure.

## 5.5 Data maturity audit

In addition to the general system audit, inspect whether the existing application captures the information required to assess data maturity.

Determine whether the database contains sufficient information to establish:

**GTMOS**
- Number of strategies.
- Strategy completeness.
- Strategy versions and history.
- Campaign records, if supported.
- Campaign execution records, if supported.
- Available performance results.

**Lead Qualification**
- Number of leads.
- MQL records and results.
- SQL records and results.
- Qualification evidence.
- Qualification-to-opportunity relationships.
- Lead progression and conversion information.

**Pipeline Assessment**
- Number of opportunities.
- Opportunity origin.
- Assessment history.
- Evidence and risk information.
- Execution actions.
- Opportunity progression.
- Closed Won / Closed Lost outcomes.
- Outcome dates and relevant commercial information.

**Cross-engine relationships**
- Strategy-to-lead relationships, where available.
- Lead-to-opportunity relationships.
- Opportunity-to-assessment relationships.
- Assessment-to-action relationships.
- Opportunity-to-outcome relationships.

Do not assume that every relationship exists.

Identify which relationships are directly recorded, which are derived through valid source references, and which cannot currently be established.

## 5.6 Audit deliverables

Before implementation, provide:

1. Frontend architecture summary.
2. Existing engine integration summary.
3. Actual database schema mapping.
4. Backend and Edge Function architecture summary.
5. AI integration summary.
6. Authentication, authorization, and entitlement summary.
7. Data maturity information availability assessment.
8. Identified gaps between the approved specifications and the current application.
9. Proposed implementation mapping.
10. Risks and unresolved dependencies.

Do not proceed with broad implementation until the audit has established a reliable understanding of the existing system.

---

# PART 6 — REVENUE INTELLIGENCE USER EXPERIENCE AND UI IMPLEMENTATION

**UI implementation is a critical priority.**

Revenue Intelligence must be delivered as a coherent product experience, not simply as a backend analytical service.

The screens, layouts, components, visualizations, and interactions must follow the approved Phase 5 and Phase 6 specifications.

Phase 6 is the controlling reference for detailed UI implementation.

## 6.1 Screen-by-screen implementation

Extract every screen defined in Phase 6.

For each screen, identify and implement:

1. Screen name.
2. Screen purpose.
3. Navigation location.
4. Page hierarchy.
5. Header and title area.
6. Main content layout.
7. Cards and information sections.
8. Charts and visualizations.
9. Tables and data lists.
10. Tabs and filters.
11. Drawers and modals.
12. User actions.
13. Data dependencies.
14. Loading behavior.
15. Empty states.
16. Error states.
17. Restricted-access states.
18. Responsive behavior.

Do not omit a screen or simplify an approved design without explicit approval.

## 6.2 UI coverage

The following areas represent the minimum functional coverage expected from Revenue Intelligence.

The exact screens and their layouts must be taken from Phase 6.

### A. Revenue Intelligence Overview

Provide an overall view of the organization's revenue intelligence.

Potential information areas, subject to Phase 6:

- Overall revenue performance.
- GTM effectiveness.
- Lead qualification effectiveness.
- Pipeline effectiveness.
- Revenue outcomes.
- Important intelligence insights.
- Priority recommendations.
- Data maturity and analytical readiness.
- Analysis status.

### B. GTM Strategy Effectiveness

Present analytical results concerning:

- GTM strategy effectiveness.
- Strategic pillar performance.
- ICP and segmentation alignment.
- Value proposition and positioning effectiveness.
- Revenue motion effectiveness.
- Demand generation and sales enablement.
- Strategic execution gaps.
- Opportunities for improvement.

### C. Lead Qualification Effectiveness

Present analytical results concerning:

- MQL qualification effectiveness.
- SQL qualification effectiveness.
- Fit, Intent, Engagement, and Timing.
- SQL's ten qualification dimensions.
- MQL-to-SQL conversion.
- SQL-to-opportunity conversion.
- Lead quality patterns.
- Qualification gaps.
- Downstream opportunity performance.

### D. Pipeline and Opportunity Effectiveness

Present analytical results concerning:

- Pipeline health.
- Opportunity quality.
- PADF assessment results.
- Opportunity risk.
- Assessment evolution.
- Winning Strategy alignment.
- Action and execution progress.
- Pipeline conversion.
- Opportunity progression.
- Outcome alignment.

### E. Revenue Outcomes and Win/Loss Intelligence

Present analytical results concerning:

- Closed Won outcomes.
- Closed Lost outcomes.
- Revenue realization.
- Win/loss patterns.
- Differences between successful and unsuccessful opportunities.
- Historical performance.
- Evidence-supported success and failure factors.
- Lessons for future opportunities.

### F. Cross-Engine Revenue Intelligence

Present relationships across the full revenue lifecycle.

Examples:

- GTM strategy and lead quality.
- ICP alignment and qualification outcomes.
- Qualification quality and opportunity conversion.
- Opportunity assessment and actual outcomes.
- Identified risks and subsequent deal outcomes.
- Execution actions and business results.
- Historical patterns across the entire revenue system.

These are analytical coverage areas, not permission to invent additional screens.

## 6.3 Data maturity presentation

Introduce a visible **Revenue Intelligence Data Maturity & Analytical Readiness** indicator within the Revenue Intelligence Overview, following the approved Phase 6 design conventions.

The indicator should help users understand:

- The current maturity of their revenue operations data.
- The maturity of each of the three engines.
- The availability of Closed Won and Closed Lost outcome evidence.
- The completeness of cross-engine relationships.
- Which analytical domains have sufficient data.
- Which domains have limited or insufficient data.
- What additional operational information would strengthen future analysis.

The presentation should be informative rather than punitive.

Do not make the user feel that Revenue Intelligence is unusable until they have accumulated a large number of records.

Where appropriate, explain that the system can already provide preliminary intelligence while its analytical foundation continues to develop.

## 6.4 User-facing data maturity disclaimer

Implement the following message in an appropriate location within the Revenue Intelligence experience, subject to the Phase 6 UI structure.

### Your Revenue Intelligence Evolves with Your Revenue Operations

Revenue Intelligence becomes more insightful as RevOS accumulates operational evidence across GTMOS, Lead Qualification, and Pipeline Assessment.

The more GTM strategies and campaigns you develop and execute, the more leads you qualify, and the more opportunities you assess and progress through the pipeline toward Closed Won or Closed Lost, the more evidence Revenue Intelligence can use to identify meaningful patterns, evaluate effectiveness, and generate actionable business insights.

In particular, opportunities with complete qualification, assessment, execution, and final outcome records provide valuable evidence for understanding what works, what does not, and where improvements can be made across your revenue operations.

As your operational data becomes more complete and mature, Revenue Intelligence can deliver more comprehensive and better-supported analysis.

**Your Revenue Intelligence grows with your revenue operations.**

Please note that the reliability of AI-generated insights depends on the completeness, quality, relevance, and representativeness of the available data. Early insights may be preliminary, and patterns identified from limited historical outcomes should not be treated as statistically conclusive or guaranteed predictions of future performance.

Do not repeatedly display this full disclaimer in a way that disrupts the normal user experience. Use an appropriate initial explanation and provide accessible supporting information through the maturity indicator or relevant information controls.

## 6.5 Functional UI requirements

All UI elements must be connected to real application behavior.

For example:

- Filters must affect the displayed information.
- Date ranges must affect analytical results.
- Tabs must display their corresponding content.
- Insight cards must expose relevant insight details.
- Recommendations must display their supporting rationale.
- Evidence references must be traceable to their sources.
- Historical comparisons must use the correct historical data.
- Analysis actions must invoke the correct backend process.
- Loading indicators must reflect actual execution.
- Error states must communicate meaningful information.
- Data maturity indicators must reflect actual assessment results.

Do not use hardcoded sample values as production data.

## 6.6 Access and entitlement states

Revenue Intelligence is a premium capability.

Its UI must correctly handle:

- Users without Revenue Intelligence entitlement.
- Eligible users.
- Users with incomplete data.
- Users with insufficient analytical history.
- Users whose analysis is running.
- Users whose analysis has failed.
- Users with previously generated intelligence.
- Users whose intelligence needs refreshing.

Do not confuse an absence of data with an absence of entitlement.

---

# PART 7 — DATA FOUNDATION, DATA MATURITY AND INTEGRATION

## 7.1 Source-engine data ownership

Existing engines remain the source of truth.

Revenue Intelligence should retrieve and analyze source information through approved database relationships, queries, views, or backend services.

Avoid unnecessary duplication.

Where analytical snapshots or derived information are required, store them separately with appropriate source references and version information.

## 7.2 Data lineage

Every important analytical result should retain sufficient provenance to identify:

- The source engine.
- The source record.
- The source record identifier.
- The relevant version or snapshot.
- The evidence used.
- The observation date or reporting period.
- The analysis run that used the evidence.

Where evidence is aggregated, preserve the relationship between the aggregate and its underlying source records.

## 7.3 Historical consistency

Revenue Intelligence must be capable of analyzing changes over time.

It must distinguish:

- Current operational information.
- Historical source information.
- Historical assessment snapshots.
- Historical analytical results.
- Newly generated intelligence.

Historical analyses must not silently change because a source record was subsequently edited.

Where a new analysis uses updated source information, create a new analysis run with its own context and version information.

## 7.4 Data readiness

Not all customers will have complete information across all three engines.

The system must support:

- Full data availability.
- Partial data availability.
- Missing upstream information.
- Missing historical information.
- Insufficient sample sizes.
- Incomplete outcomes.
- Incomplete cross-engine relationships.

Do not fabricate missing data.

When information is insufficient, explicitly communicate the limitation and restrict the scope or confidence of the analysis.

## 7.5 Data Maturity & Analytical Readiness Assessment

Implement a dedicated assessment mechanism that evaluates the maturity of the user's operational data and its readiness to support different Revenue Intelligence analyses.

This assessment is a foundational service within Revenue Intelligence.

It must run before specialized Gemini reasoning modules are selected and executed.

### 7.5.1 Assessment dimensions

Evaluate at least the following dimensions.

| Dimension | What it evaluates |
|---|---|
| GTMOS Data Maturity | Strategies, strategic pillar completeness, campaigns where captured, execution information, and available performance results |
| Lead Qualification Maturity | Leads processed, MQL and SQL and Opportunity records, qualification evidence, qualification results, and conversion information |
| Pipeline Maturity | Opportunities, assessment completeness, assessment history, evidence, risks, actions, and opportunity progression |
| Outcome Maturity | Closed Won and Closed Lost records, outcome completeness, distribution, dates, and relevant commercial information |
| Cross-Engine Traceability | Completeness and reliability of relationships connecting strategies, leads, opportunities, assessments, actions, and outcomes |
| Historical Maturity | Availability of comparable records across meaningful historical periods |
| Evidence Quality | Reliability, consistency, freshness, completeness, and representativeness of available source information |

### 7.5.2 Four maturity levels

Use the following four-level framework as the product's maturity presentation model.

| Level | Name | Description |
|---|---|---|
| Level 1 | Initial | Limited operational evidence is available. The system can provide preliminary observations, identify data gaps, and explain early operational patterns. |
| Level 2 | Developing | Some strategies, qualified leads, and pipeline opportunities have been processed. The system can identify early patterns, but outcome-based validation may remain limited. |
| Level 3 | Established | A meaningful body of operational information and completed opportunity outcomes is available. The system can perform more substantial effectiveness analysis and outcome comparisons where the relevant evidence supports them. |
| Level 4 | Mature | A sufficiently complete, diverse, representative, and historically developed evidence base exists across the revenue lifecycle. The system can perform more comprehensive cross-engine pattern analysis and historical comparisons. |

These levels describe overall maturity, not a guarantee of statistical reliability.

Do not assign maturity levels based solely on total record counts.

The actual maturity calculation must consider the assessment dimensions, their data quality, and their relevance to the user's analytical scope.

Do not invent universal numerical thresholds.

Where quantitative thresholds are required, define them through transparent, configurable rules appropriate to the business context and analytical question.

### 7.5.3 Domain-specific maturity

In addition to the overall maturity level, calculate maturity separately for:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Revenue Outcomes.
- Cross-Engine Traceability.

A user may have different maturity levels across these domains.

Do not force all domains into the same maturity level simply because the overall account has been assigned one level.

### 7.5.4 Analytical readiness

Data maturity alone must not determine whether an analysis can run.

For each analytical domain and requested analysis, evaluate:

- Required source information.
- Available source information.
- Required evidence completeness.
- Available evidence completeness.
- Relevant record volume.
- Outcome availability.
- Historical coverage.
- Cross-engine relationship integrity.
- Contradictions or reliability issues.
- Known analytical limitations.

Classify readiness as appropriate, using a clear status model such as:

- Ready.
- Ready with limitations.
- Limited.
- Insufficient data.
- Not applicable.

The precise status rules must be defined in deterministic application logic.

A domain can be analytically ready even when the overall Revenue Intelligence maturity level is still Initial or Developing.

### 7.5.5 Outcome maturity

Outcome maturity deserves particular attention.

Evaluate:

- Number of Closed Won opportunities.
- Number of Closed Lost opportunities.
- Distribution between both outcomes.
- Completeness of outcome information.
- Availability of relevant commercial values.
- Availability of opportunity history.
- Availability of qualification and assessment context.
- Availability of execution and action history.
- Historical coverage.

Do not assume that a high number of open opportunities provides the same analytical value as opportunities with completed outcomes.

Opportunities with completed and well-documented outcomes are particularly valuable for evaluating the relationship between earlier revenue operations and final results.

However, an opportunity marked Closed Won or Closed Lost without sufficient supporting information should not be treated as complete outcome evidence for every analytical question.

### 7.5.6 Representativeness and sample limitations

Assess whether the available records represent a meaningful range of the business context.

Consider, where the data supports it:

- Industry.
- Segment.
- Product or solution.
- Revenue motion.
- Deal size.
- Sales cycle.
- Geography.
- Customer type.
- Outcome distribution.
- Time period.

A large number of records concentrated in one narrow segment may not support broad conclusions about the entire business.

Do not generalize patterns beyond the population represented by the available evidence.

Do not present a minimum record count as a universal guarantee of reliability.

### 7.5.7 Maturity assessment output

The assessment should produce structured results containing:

- Overall maturity level.
- Domain-specific maturity levels.
- Assessment dimensions and scores, where scoring is implemented.
- Analytical readiness by domain.
- Outcome maturity.
- Cross-engine traceability status.
- Data completeness indicators.
- Evidence quality indicators.
- Identified data gaps.
- Relevant sample limitations.
- Recommended data improvements.
- Assessment timestamp.
- Assessment version.

Use deterministic logic for the underlying assessment.

Gemini may interpret and explain the results, but must not independently invent or override the calculated maturity level.

### 7.5.8 Continuous reassessment

Data maturity is not a permanent classification.

Reassess it when material operational changes occur, such as:

- New strategies or campaigns being created.
- New lead qualification records being processed.
- New opportunities being created.
- Opportunities progressing through Pipeline Assessment.
- New assessments or execution actions being recorded.
- Opportunities being closed Won or Lost.
- Historical information being updated or corrected.

Avoid unnecessary recalculation after every minor UI interaction.

Use an appropriate event-driven, scheduled, or on-demand approach based on the existing architecture.

The maturity assessment must always identify the data snapshot or assessment timestamp to which it applies.

## 7.6 Data maturity improvement recommendations

Revenue Intelligence should help users understand how to strengthen their evidence base.

Examples include:

- Record GTM campaign execution and results.
- Maintain complete MQL and SQL qualification evidence.
- Preserve the relationship between qualified leads and created opportunities.
- Complete Pipeline Assessment evidence and historical snapshots.
- Record opportunity risks and execution actions.
- Update Closed Won and Closed Lost outcomes.
- Capture relevant reasons and supporting evidence for final outcomes.
- Maintain consistent relationships across the three engines.

These recommendations must be based on actual identified data gaps.

Do not recommend collecting information that the existing RevOS architecture does not support without first identifying the required product or data-capture enhancement.

---

# PART 8 — REVENUE INTELLIGENCE REASONING ARCHITECTURE

This section incorporates the approved Phase 8 Reasoning Strategy Specification and Phase 9 Prompt Architecture Specification.

The reasoning system must follow those documents.

## 8.1 Overall reasoning architecture

Implement a modular reasoning architecture governed by a shared Master System Prompt.

**Level 1 — Master Reasoning Foundation**

- Master System Prompt.
- Shared reasoning instructions.
- Shared evidence and confidence instructions.
- Shared output standards.

**Level 2 — Context Interpretation**

- Business context interpretation.
- Source-data interpretation.
- Evidence interpretation.
- Data maturity interpretation.
- Analytical readiness assessment.
- Historical context interpretation.

**Level 3 — Specialized Analytical Modules**

1. GTM Strategy Effectiveness.
2. Lead Qualification Effectiveness.
3. Pipeline and Opportunity Effectiveness.
4. Revenue Outcomes and Win/Loss Intelligence.
5. Cross-Engine Revenue System Intelligence.

**Level 4 — Supporting Reasoning Modules**

- Root-Cause Hypothesis Generation.
- Intelligence Insight Generation.
- Recommendation Generation.
- Follow-Up Investigation.
- Validation and Quality Control.

This is a logical modular architecture.

Do not automatically implement every logical module as a separate Gemini API call.

Combine compatible modules where technically appropriate, while preserving their distinct responsibilities, instructions, outputs, and version control.

## 8.2 Mandatory pre-reasoning maturity assessment

Before invoking specialized Gemini reasoning modules:

1. Retrieve the relevant source data.
2. Calculate deterministic metrics.
3. Build the evidence registry.
4. Execute Data Maturity Assessment.
5. Execute Analytical Readiness Assessment for the requested analysis.
6. Identify missing and contradictory information.
7. Determine which analytical modules can execute.
8. Determine the limitations that must be communicated.
9. Construct the final reasoning context.

The maturity and readiness assessment must be part of the reasoning orchestration process, not an optional UI calculation.

## 8.3 How maturity affects AI reasoning

Gemini must receive the maturity and readiness results as explicit reasoning context.

It must use them to determine:

- Whether the evidence supports a finding.
- Whether an observed pattern is sufficiently supported.
- Whether a hypothesis should remain preliminary.
- Whether a cross-engine conclusion is justified.
- Whether historical comparisons are meaningful.
- Whether outcome-based analysis is possible.
- Whether a recommendation should focus on operational improvement or data completeness.
- Whether further investigation is required.

### Initial maturity

When data is limited:

- Provide preliminary observations.
- Identify available operational strengths and weaknesses.
- Explain missing evidence.
- Avoid broad effectiveness claims.
- Avoid unsupported outcome conclusions.
- Recommend practical improvements to operational data capture.

### Developing maturity

When some operational history exists:

- Identify early patterns.
- Compare available records.
- Analyze qualification and opportunity progression.
- Use outcome evidence where available.
- Qualify conclusions that depend on small or unrepresentative samples.

### Established maturity

When meaningful operational and outcome evidence exists:

- Conduct more substantial domain-level analysis.
- Evaluate qualification and opportunity performance.
- Compare available Closed Won and Closed Lost cases.
- Identify recurring patterns.
- Examine relationships across multiple revenue stages.

### Mature maturity

When sufficient, diverse, representative, and historically developed evidence exists:

- Conduct broader cross-engine analysis.
- Identify recurring revenue system patterns.
- Compare performance across relevant segments and periods.
- Reassess earlier hypotheses using accumulated evidence.
- Generate more comprehensive improvement recommendations.

Even at Mature level, do not claim certainty or predictive accuracy without appropriate evidence and validation.

## 8.4 Master System Prompt

The Master System Prompt must establish common reasoning behavior across all Revenue Intelligence analyses.

It must define:

- Revenue Intelligence's role and objective.
- Evidence-first reasoning.
- Source-engine authority.
- Facts versus findings versus hypotheses versus insights versus recommendations.
- Deterministic calculation boundaries.
- Data maturity interpretation.
- Analytical readiness interpretation.
- Confidence and uncertainty.
- Cross-engine analytical discipline.
- Causal reasoning limitations.
- Alternative explanations.
- Evidence traceability.
- Business relevance.
- Actionability.
- Historical consistency.
- Data limitations.
- Opportunity-origin handling.
- Output structure.
- Security and instruction boundaries.

All specialized modules must inherit these shared rules.

## 8.5 Five specialized analytical modules

### Module 1 — GTM Strategy Effectiveness

Analyze GTM strategy effectiveness across the nine GTMOS pillars.

Evaluate, where supported by available evidence:

- Strategic coherence.
- ICP and segmentation alignment.
- Persona relevance.
- Value proposition effectiveness.
- Messaging and positioning.
- Revenue motion.
- Demand generation.
- Sales enablement.
- Metrics and performance alignment.
- Strategic execution gaps.
- Relationships between strategic decisions and subsequent outcomes.

Do not assume that a strategy is effective simply because it is complete or well documented.

Distinguish strategic design quality from actual execution and business effectiveness.

If campaign execution or performance information is unavailable, state that the analysis is limited to the available strategy information.

### Module 2 — Lead Qualification Effectiveness

Analyze MQL and SQL qualification performance.

For MQL, consider:

- Fit.
- Intent.
- Engagement.
- Timing.

For SQL, consider:

1. Business Problem.
2. Metrics.
3. Value.
4. Solution Alignment.
5. Stakeholder.
6. Decision Criteria.
7. Buying Process.
8. Commercial Readiness.
9. Momentum.
10. Competitive Position.

Evaluate:

- Qualification consistency.
- Lead quality.
- Conversion patterns.
- Qualification gaps.
- Differences between qualified and unsuccessful leads.
- Relationships between qualification evidence and subsequent opportunity performance.

If downstream outcomes are limited, distinguish qualification quality observations from demonstrated revenue effectiveness.

Do not equate a high qualification score with guaranteed revenue conversion.

### Module 3 — Pipeline and Opportunity Effectiveness

Analyze:

- Pipeline health.
- Opportunity quality.
- PADF assessment results.
- Risk factors.
- Assessment evolution.
- Winning Strategy.
- Execution actions.
- Opportunity progression.
- Commercial outcomes.

Evaluate whether assessment findings and identified risks are supported by actual opportunity evidence.

Distinguish between:

- Identified risks.
- Potential risks.
- Mitigated risks.
- Actual negative outcomes.

Use completed outcomes to evaluate historical opportunity patterns where sufficient evidence exists.

Do not treat qualitative winability assessments as calibrated statistical win probabilities.

### Module 4 — Revenue Outcomes and Win/Loss Intelligence

Analyze Closed Won and Closed Lost outcomes.

Evaluate:

- Revenue realization.
- Win/loss patterns.
- Opportunity characteristics.
- Qualification quality.
- Pipeline assessment information.
- Execution history.
- Competitive position.
- Historical trends.

Identify factors associated with successful or unsuccessful outcomes.

Consider sample size, outcome distribution, representativeness, and completeness before drawing conclusions.

Do not claim that a particular factor caused an outcome unless the available evidence supports that conclusion.

### Module 5 — Cross-Engine Revenue System Intelligence

Analyze relationships across the complete revenue lifecycle.

Identify, where evidence permits:

- Strategic weaknesses reflected in lead quality.
- Qualification weaknesses reflected in opportunity quality.
- Opportunity risks reflected in deal outcomes.
- Execution gaps associated with unsuccessful outcomes.
- Patterns across different stages of the revenue lifecycle.
- Systemic issues that cannot be identified through isolated engine analysis.

This module should make particular use of opportunities that have progressed through multiple stages and have documented final outcomes.

However, it must also provide appropriately qualified insights when only partial lifecycle information is available.

Cross-engine reasoning must provide additional analytical value.

It must not simply combine or repeat the outputs of the other four modules.

## 8.6 Supporting reasoning modules

### A. Root-Cause Hypothesis Generation

Generate potential explanations for significant findings.

Each hypothesis should include:

- Hypothesis statement.
- Supporting evidence.
- Contradictory evidence.
- Alternative explanations.
- Confidence.
- Evidence gaps.
- Further investigation requirements.

The hypothesis module must consider data maturity and representativeness.

Do not present an unvalidated hypothesis as a confirmed root cause.

### B. Intelligence Insight Generation

Convert analytical findings into meaningful business insights.

Each insight should explain:

- What was observed.
- Why it matters.
- Which business area is affected.
- What the potential business implications are.
- Which evidence supports the interpretation.
- What limitations remain.
- Whether the conclusion is preliminary or well-supported.

### C. Recommendation Generation

Generate practical recommendations based on validated findings and relevant insights.

Each recommendation should include, where applicable:

- Recommended action.
- Related finding or insight.
- Supporting evidence.
- Business objective.
- Expected improvement.
- Priority.
- Urgency.
- Feasibility.
- Confidence.
- Dependencies.
- Success measures.

Where data maturity is a significant limitation, recommendations may include specific operational data improvements.

Recommendations must be specific enough to support business action.

Avoid generic recommendations without explaining what should change and why.

### D. Follow-Up Investigation

Support continuity between analysis runs.

The system should:

- Reference previous analysis results.
- Identify what has changed.
- Reassess earlier hypotheses.
- Determine whether previous recommendations were implemented.
- Evaluate new evidence.
- Identify whether expected improvements occurred.
- Update confidence where appropriate.
- Identify improvements in data maturity.
- Reassess previously limited analytical domains.

Do not simply repeat previous insights when new evidence is available.

### E. Validation

Before analytical results are persisted or presented, validate:

- Evidence traceability.
- Source-data fidelity.
- Logical consistency.
- Causal discipline.
- Hypothesis discipline.
- Confidence justification.
- Data maturity consistency.
- Analytical readiness consistency.
- Recommendation alignment.
- Output completeness.
- Business relevance.
- Schema compliance.

Reject or correct outputs that fail mandatory validation requirements.

---

# PART 9 — REASONING INPUT AND OUTPUT CONTRACTS

## 9.1 Standard reasoning input

Implement a structured reasoning input contract based on Phase 9.

The logical input should support:

```json
{
  "analysis_metadata": {},
  "business_context": {},
  "gtm_context": {},
  "lead_qualification_context": {},
  "opportunity_context": {},
  "pipeline_context": {},
  "execution_context": {},
  "outcome_context": {},
  "analytical_findings": {},
  "historical_intelligence": {},
  "data_maturity": {},
  "analytical_readiness": {},
  "data_readiness": {},
  "evidence_registry": {},
  "execution_constraints": {}
}
```

The following fields are mandatory additions in v2.1:

- `data_maturity`
- `analytical_readiness`

They must contain deterministic assessment results, not unsupported Gemini-generated classifications.

This represents a logical contract.

It is not a mandate to create a database table for every object.

Map the contract to the actual application schema and implement appropriate backend context assembly.

## 9.2 Evidence contract

Each evidence object should carry sufficient information to support traceability.

A logical evidence object should support:

```json
{
  "evidence_id": "",
  "source_engine": "",
  "source_record_type": "",
  "source_record_id": "",
  "source_version": "",
  "evidence_category": "",
  "observation_date": "",
  "description": "",
  "value": null,
  "reliability": "",
  "related_entities": [],
  "limitations": []
}
```

The implementation must preserve the relationship between generated intelligence and its underlying evidence.

Gemini must not invent evidence identifiers or source records.

## 9.3 Data maturity contract

The logical data maturity input should support:

```json
{
  "overall_maturity": {
    "level": "",
    "label": "",
    "assessment_timestamp": "",
    "assessment_version": ""
  },
  "domain_maturity": {
    "gtmos": {},
    "lead_qualification": {},
    "pipeline_assessment": {},
    "revenue_outcomes": {},
    "cross_engine_traceability": {}
  },
  "assessment_dimensions": [],
  "outcome_maturity": {},
  "evidence_quality": {},
  "historical_coverage": {},
  "representativeness": {},
  "identified_data_gaps": [],
  "recommended_data_improvements": []
}
```

The actual fields and types must be mapped to the implementation design.

## 9.4 Analytical readiness contract

The logical readiness input should support:

```json
{
  "requested_analysis_scope": "",
  "domain_readiness": [
    {
      "domain": "",
      "status": "",
      "available_evidence": [],
      "missing_evidence": [],
      "limitations": [],
      "execution_allowed": true
    }
  ],
  "overall_readiness": "",
  "analysis_constraints": []
}
```

Readiness must be calculated using deterministic rules.

The Gemini reasoning system may interpret and explain these results but must not override them.

## 9.5 Standard reasoning output

Use a structured output contract based on Phase 9.

```json
{
  "analysis_summary": {},
  "findings": [],
  "hypotheses": [],
  "insights": [],
  "recommendations": [],
  "data_gaps": [],
  "maturity_interpretation": {},
  "validation": {},
  "metadata": {}
}
```

The following addition is required in v2.1:

`maturity_interpretation`

It should explain how the available data maturity and analytical readiness affect the scope and limitations of the analysis.

All output must be machine-readable and validated before persistence.

Use structured schemas and explicit required fields.

Do not rely on free-form prose as the primary backend output format.

---

# PART 10 — REASONING ORCHESTRATION

## 10.1 Analysis execution

Implement a backend orchestration process that:

1. Receives an authorized analysis request.
2. Determines the requested analysis scope.
3. Checks entitlement and usage permissions.
4. Retrieves relevant source information.
5. Calculates deterministic metrics.
6. Builds the evidence registry.
7. Executes Data Maturity Assessment.
8. Executes Analytical Readiness Assessment.
9. Identifies missing and contradictory information.
10. Determines which reasoning modules can execute.
11. Constructs the reasoning context.
12. Selects the relevant reasoning modules.
13. Assembles the required prompts.
14. Executes Gemini reasoning.
15. Parses structured outputs.
16. Validates evidence references and logical consistency.
17. Validates maturity and readiness interpretation.
18. Persists validated results.
19. Returns the appropriate status and results to the frontend.

## 10.2 Analysis execution modes

Support the analysis modes defined in the approved specifications.

At minimum, the orchestration design should accommodate:

- Single-domain analysis.
- Multi-domain analysis.
- Full Revenue Intelligence analysis.
- Follow-up analysis.

Select only the modules necessary for the requested analysis.

Avoid unnecessary execution of every module for every request.

## 10.3 Module selection and readiness gating

Module selection must take analytical readiness into account.

For example:

| Analytical Domain | Potentially Sufficient Evidence | When Evidence Is Limited |
|---|---|---|
| GTM Strategy Effectiveness | Strategy, execution, and performance information | Limit conclusions to strategy completeness and available evidence |
| Lead Qualification Effectiveness | MQL/SQL records, qualification evidence, and conversion information | Provide preliminary qualification observations |
| Pipeline Effectiveness | Opportunity records, assessments, evidence, and progression | Analyze available opportunity quality and risk |
| Revenue Outcomes | Completed Closed Won and Closed Lost records | Limit analysis to available outcome evidence or withhold unsupported comparisons |
| Cross-Engine Intelligence | Traceable relationships across multiple engines and lifecycle stages | Analyze available relationships and explicitly qualify conclusions |

A module may be:

- Executed normally.
- Executed with limitations.
- Partially executed.
- Withheld because evidence is insufficient.

The system must explain why a module was limited or withheld.

Do not withhold all Revenue Intelligence merely because one analytical domain lacks data.

## 10.4 Cross-engine consolidation

When multiple domain modules are used:

1. Consolidate their findings.
2. Identify duplicate findings.
3. Preserve differences between domains.
4. Identify contradictory evidence.
5. Identify cross-domain relationships.
6. Evaluate the maturity and readiness of the connected evidence.
7. Run cross-engine reasoning where appropriate.
8. Generate integrated insights.
9. Generate recommendations.
10. Validate the consolidated output.

Do not lose source evidence during consolidation.

Do not merge different findings merely because they use similar wording.

## 10.5 Partial analytical readiness

If some data is missing:

- Execute the modules supported by available data.
- Identify unavailable analytical domains.
- Communicate limitations.
- Avoid fabricating information.
- Preserve valid partial results where appropriate.
- Explain what additional data would strengthen the analysis.

A partial analysis must not be represented as a complete analysis.

## 10.6 Analysis freshness and reassessment

The orchestration layer must identify when the data used in an earlier analysis has materially changed.

For example:

- New opportunities have been created.
- Existing opportunities have progressed.
- New assessment snapshots are available.
- Execution actions have been completed.
- Opportunities have reached Closed Won or Closed Lost.
- New qualification information has become available.

The system should support reassessment when material new evidence is available.

Do not automatically regenerate every intelligence result whenever any source record changes.

Use appropriate triggers, refresh controls, or scheduled processes based on the existing application architecture.

Every analysis must retain its source-data context and execution timestamp.

---

# PART 11 — BACKEND IMPLEMENTATION AND GEMINI INTEGRATION

## 11.1 Backend responsibilities

Use Supabase Edge Functions for protected Revenue Intelligence operations.

The backend should manage:

- Authentication validation.
- User and organization authorization.
- Entitlement validation.
- Usage validation.
- Data retrieval.
- Deterministic metric calculation.
- Evidence construction.
- Data maturity assessment.
- Analytical readiness assessment.
- Reasoning context assembly.
- Prompt selection and assembly.
- Gemini API execution.
- Structured output parsing.
- Output validation.
- Result persistence.
- Error handling.
- Analysis execution status.

The frontend must not contain the Gemini API key.

## 11.2 Gemini execution

Implement the prompt architecture defined in Phase 9.

Maintain logical separation between:

- Master System Prompt.
- Shared reasoning instructions.
- Context interpretation.
- Data maturity interpretation.
- Specialized analytical modules.
- Supporting reasoning modules.
- Output contracts.
- Validation instructions.

Use a consistent execution and response-handling pattern.

Handle:

- Invalid JSON.
- Incomplete responses.
- Model errors.
- Timeouts.
- Rate limits.
- Token limits.
- Failed validation.
- Partial execution failures.

Do not silently persist malformed or unvalidated AI output.

## 11.3 Prompt version management

Prompt versioning is mandatory.

Maintain version identification for:

- Reasoning Strategy.
- Master System Prompt.
- Shared reasoning instructions.
- Context interpretation.
- Data maturity interpretation instructions.
- Each specialized analytical module.
- Root-cause hypothesis module.
- Insight generation module.
- Recommendation module.
- Follow-up investigation module.
- Validation module.
- Output contract.

Every analysis run should retain sufficient metadata to identify:

- Prompt versions used.
- Model configuration.
- Execution timestamp.
- Analysis scope.
- Source context or snapshot references.
- Data maturity assessment version.
- Analytical readiness assessment version.
- Validation status.

This enables reproducibility, regression testing, comparison, and rollback.

Do not overwrite historical prompt versions in a way that destroys the ability to identify which prompt produced a previous result.

---

# PART 12 — DATABASE AND SECURITY IMPLEMENTATION

## 12.1 Database implementation

After completing the actual schema audit, implement the required Revenue Intelligence data structures.

Follow the approved Phase 5 logical model and Phase 6 technical design.

Use additive migrations wherever possible.

Preserve existing engine data and relationships.

Do not create duplicate source records.

Do not rename or restructure existing tables without a demonstrated requirement and explicit approval.

The physical database implementation must be documented separately from the logical architecture.

## 12.2 Data maturity persistence

Implement the persistence mechanism required for:

- Maturity assessment results.
- Domain-specific maturity results.
- Analytical readiness results.
- Assessment timestamps.
- Assessment versions.
- Source-data context or relevant snapshot references.
- Identified data gaps.
- Historical maturity comparisons, where supported.

Do not assume that each logical object requires a separate physical table.

Map these requirements to the actual database architecture.

Historical assessment records should remain identifiable so that changes in maturity can be analyzed over time.

## 12.3 User and organization isolation

Revenue Intelligence must support the existing RevOS user and organization model.

All data access must respect:

- User ownership.
- Organization ownership.
- Tenant isolation.
- Role-based permissions.
- Existing sharing rules.
- Existing RLS policies.

A user must never be able to retrieve another organization's Revenue Intelligence data without explicit authorization.

## 12.4 Entitlement control

Revenue Intelligence is a premium capability reserved for Super Paid and higher eligible access levels, as defined by the existing RevOS entitlement architecture.

Implement entitlement validation on the backend.

Do not rely exclusively on frontend visibility or disabled buttons.

Users without entitlement must not be able to invoke protected Revenue Intelligence functions directly.

Operational data capture in the three existing engines must remain independent of Revenue Intelligence entitlement.

Do not block users from creating or maintaining normal engine records simply because they cannot access Revenue Intelligence analysis.

## 12.5 Usage and cost control

Respect existing usage, licensing, or credit mechanisms.

Where appropriate, track:

- Analysis requests.
- Analysis scope.
- Model usage.
- Token consumption.
- Execution status.
- Failed executions.
- Usage attribution.

Do not introduce a separate billing or credit mechanism without approval.

---

# PART 13 — IMPLEMENTATION SEQUENCE

Implement the capability in controlled stages.

Do not attempt to implement the entire system in one unstructured code-generation operation.

## Stage 1 — Specification Review and Repository Audit

Deliver:

- Review of all nine reference documents.
- Existing application audit.
- Database mapping.
- Backend mapping.
- AI integration mapping.
- UI implementation mapping.
- Data maturity information availability assessment.
- Gap and dependency report.

## Stage 2 — Data and Backend Foundation

Implement:

- Required database migrations.
- Required indexes and relationships.
- RLS policies.
- Revenue Intelligence backend foundations.
- Source-data retrieval.
- Evidence registry construction.
- Data Maturity Assessment.
- Analytical Readiness Assessment.
- Analysis metadata and persistence.
- Entitlement and authorization checks.

## Stage 3 — Application Navigation and UI Foundation

Implement:

- Revenue Intelligence navigation entry.
- Revenue Intelligence application routes.
- Shared page components.
- Screen-level layout foundations.
- Loading and empty states.
- Access-restricted states.
- Responsive behavior.

Use Phase 6 as the controlling design reference.

## Stage 4 — Screen-by-Screen UI Implementation

Implement every approved Revenue Intelligence screen.

For each screen:

1. Build the approved layout.
2. Connect its data dependencies.
3. Implement its interactions.
4. Implement its visualizations.
5. Implement its loading, empty, error, and restricted states.
6. Implement the data maturity and readiness presentation where specified.
7. Validate desktop and mobile behavior.
8. Confirm that the screen follows the Phase 6 specification.

Do not move forward by marking a screen complete merely because its visual layout exists.

Its required functionality must also work.

## Stage 5 — Reasoning Infrastructure

Implement:

- Master System Prompt.
- Shared reasoning instructions.
- Context interpretation.
- Data maturity and readiness interpretation.
- Evidence and output contracts.
- Prompt version management.
- Gemini execution service.
- Structured output parsing.
- Validation infrastructure.

## Stage 6 — Specialized Analytical Modules

Implement the five specialized analytical modules:

1. GTM Strategy Effectiveness.
2. Lead Qualification Effectiveness.
3. Pipeline and Opportunity Effectiveness.
4. Revenue Outcomes and Win/Loss Intelligence.
5. Cross-Engine Revenue System Intelligence.

Implement the supporting reasoning modules:

- Root-Cause Hypothesis Generation.
- Intelligence Insight Generation.
- Recommendation Generation.
- Follow-Up Investigation.
- Validation.

## Stage 7 — Orchestration and Consolidation

Implement:

- Analysis execution modes.
- Module selection.
- Context assembly.
- Domain analysis.
- Cross-engine consolidation.
- Insight generation.
- Recommendation generation.
- Validation.
- Persistence.
- Follow-up analysis.
- Readiness-based module gating.

## Stage 8 — Full Product Integration

Connect:

- Frontend screens.
- Backend services.
- Supabase database.
- Existing engines.
- Gemini reasoning.
- Data maturity assessment.
- Analytical readiness assessment.
- Entitlement and usage controls.

Verify that the complete Revenue Intelligence workflow operates end to end.

## Stage 9 — Testing and Release Readiness

Complete:

- Functional testing.
- UI testing.
- Data integrity testing.
- Security testing.
- RLS testing.
- Entitlement testing.
- AI reasoning testing.
- Prompt regression testing.
- Data maturity testing.
- Analytical readiness testing.
- Error handling testing.
- Performance testing.
- Existing-engine regression testing.

Only declare implementation complete after the acceptance criteria have been met.

---

# PART 14 — REASONING TESTING AND QUALITY ASSURANCE

Use the ten baseline reasoning scenarios defined in Phase 8.

Do not replace them with a smaller set.

In addition, test:

1. Missing source evidence.
2. Contradictory evidence.
3. Duplicate evidence.
4. Invalid evidence references.
5. Directly created opportunities.
6. Qualification-originated opportunities.
7. Historical source changes.
8. Incomplete Closed Won / Closed Lost information.
9. Insufficient sample sizes.
10. Unsupported causal conclusions.
11. Malformed JSON responses.
12. Empty analytical domains.
13. Partial module execution failures.
14. Incomplete historical context.
15. Recommendations unsupported by findings.
16. Conflicting domain-level conclusions.

## 14.1 Data maturity test scenarios

Test at least the following situations.

### Scenario A — Initial maturity

A new user has:

- Very few GTM strategies.
- Limited or no campaign execution records.
- Few qualified leads.
- Few opportunities.
- No meaningful Closed Won or Closed Lost history.

Expected behavior:

- Assign an appropriate Initial maturity level.
- Identify available analytical opportunities.
- Provide preliminary observations where supported.
- Explain limitations.
- Avoid unsupported effectiveness or win/loss conclusions.
- Recommend practical data improvements.

### Scenario B — Developing maturity

A user has:

- Multiple GTM strategies.
- Some campaign and execution records.
- A growing volume of MQLs and SQLs.
- Some opportunities progressing through Pipeline Assessment.
- Limited completed outcomes.

Expected behavior:

- Identify early operational patterns.
- Analyze available qualification and pipeline evidence.
- Provide outcome analysis only where supported.
- Qualify findings based on sample limitations.
- Identify missing lifecycle evidence.

### Scenario C — Established maturity

A user has:

- Developed GTM strategies and execution records.
- A meaningful volume of qualified leads.
- Multiple opportunities with assessment histories.
- A meaningful number of Closed Won and Closed Lost records.
- Some cross-engine relationships.

Expected behavior:

- Conduct substantial domain-level analysis.
- Evaluate available conversion and outcome patterns.
- Identify recurring issues.
- Perform cross-engine analysis where traceability permits.
- Explain any remaining limitations.

### Scenario D — Mature maturity

A user has:

- A developed historical record across all three engines.
- Diverse operational and opportunity data.
- Meaningful Closed Won and Closed Lost history.
- Complete or sufficiently traceable relationships.
- Reliable historical information.
- Documented execution and outcomes.

Expected behavior:

- Conduct comprehensive cross-engine analysis.
- Identify recurring patterns across revenue stages.
- Compare relevant segments and historical periods.
- Reassess earlier hypotheses.
- Generate evidence-supported improvement recommendations.
- Avoid claiming statistical or predictive certainty without appropriate validation.

## 14.2 Uneven maturity scenarios

Test situations where:

- GTMOS is mature but Lead Qualification is Initial.
- Lead Qualification is mature but Pipeline Assessment has few completed outcomes.
- Pipeline Assessment is mature but GTMOS campaign execution information is incomplete.
- Outcome maturity is high but cross-engine traceability is weak.
- The overall data volume is high but concentrated in one industry or segment.
- Many opportunities are open but few have final outcomes.

Expected behavior:

- Calculate domain-specific maturity correctly.
- Avoid allowing one mature domain to mask weaknesses elsewhere.
- Apply analytical readiness separately for each requested analysis.
- Restrict unsupported cross-engine conclusions.
- Explain the actual reason for limitations.

## 14.3 Reasoning quality requirements

The reasoning system must:

- Reference actual evidence.
- Avoid fabricated information.
- Distinguish facts from hypotheses.
- Explain uncertainty.
- Recognize contradictory evidence.
- Avoid unsupported causal claims.
- Avoid overgeneralizing from small samples.
- Avoid treating qualitative scores as statistical probabilities.
- Generate recommendations connected to actual findings.
- Preserve historical context.
- Consider data maturity and readiness.
- Produce structured and valid output.

## 14.4 UI acceptance requirements

Every approved screen must be evaluated against the Phase 6 specification.

At minimum, confirm:

- Correct navigation.
- Correct screen hierarchy.
- Correct information architecture.
- Correct components.
- Correct visualizations.
- Correct interactions.
- Correct data connections.
- Correct loading states.
- Correct empty states.
- Correct error states.
- Correct entitlement states.
- Correct maturity presentation.
- Correct responsive behavior.

A visually similar screen that does not implement its required interactions is not complete.

## 14.5 Technical acceptance requirements

Confirm:

- Existing engines continue to function.
- Existing authentication remains intact.
- Existing database records are preserved.
- Revenue Intelligence data is tenant-isolated.
- RLS policies are correctly applied.
- Backend authorization is enforced.
- Entitlement is checked server-side.
- Gemini secrets remain protected.
- Prompt versions are traceable.
- AI outputs are validated.
- Historical analyses remain identifiable.
- Partial failures are handled correctly.
- Maturity assessments are deterministic and reproducible.
- Analytical readiness is correctly evaluated.
- No production functionality relies on hardcoded mock data.

---

# PART 15 — STRICT IMPLEMENTATION RULES

The following rules are mandatory.

**Rule 1 — Do not redesign approved requirements.**

Do not independently redesign the product, screens, data model, analytical framework, or reasoning methodology.

**Rule 2 — Do not invent physical database structures.**

Audit the actual database before creating migrations.

**Rule 3 — Do not treat logical models as existing database tables.**

Map logical entities to the actual physical schema.

**Rule 4 — Do not break existing engines.**

Revenue Intelligence must integrate with GTMOS, Lead Qualification, and Pipeline Assessment without disrupting their existing functionality.

**Rule 5 — Do not build a generic dashboard.**

Implement the actual approved screens and interactions from Phase 6.

**Rule 6 — Do not use mock data as production data.**

Use mock data only in explicitly isolated development or testing environments.

**Rule 7 — Do not use Gemini for deterministic calculations.**

Calculate metrics, maturity, and readiness through application logic.

**Rule 8 — Do not fabricate evidence or business relationships.**

Every source relationship must be supported by actual records.

**Rule 9 — Do not claim causality without evidence.**

Distinguish correlation, association, hypothesis, and confirmed causation.

**Rule 10 — Do not expose protected credentials.**

Gemini API keys and privileged Supabase credentials must remain server-side.

**Rule 11 — Do not bypass authorization or entitlement.**

All protected operations must validate the current user's permissions.

**Rule 12 — Do not silently omit requirements.**

If a requirement cannot be implemented, document the reason and its implications.

**Rule 13 — Do not declare completion prematurely.**

A screen is not complete simply because it renders.

A reasoning module is not complete simply because Gemini returns text.

A database migration is not complete simply because it executes successfully.

The full functionality must be validated.

**Rule 14 — Do not equate record volume with data maturity.**

Maturity must consider completeness, quality, relevance, representativeness, historical coverage, and outcome evidence.

**Rule 15 — Do not equate maturity with analytical certainty.**

Even mature datasets may contain bias, missing information, contradictory evidence, and limitations.

**Rule 16 — Do not make Revenue Intelligence dependent exclusively on closed opportunities.**

Provide useful preliminary intelligence at earlier stages while appropriately limiting outcome-based conclusions.

**Rule 17 — Do not present unsupported statistical or predictive claims.**

Do not claim that more records automatically produce statistically reliable predictions or guaranteed improvements.

---

# PART 16 — REQUIRED IMPLEMENTATION DELIVERABLES

At the end of implementation, provide a structured report containing the following.

## 16.1 Product and UI deliverables

- List of implemented screens.
- Screen-by-screen completion status.
- UI components created or reused.
- Visualizations implemented.
- Interactions implemented.
- Loading, empty, error, and restricted states.
- Data maturity presentation.
- User-facing disclaimer implementation.
- Responsive behavior.
- Any deviations from Phase 6.

## 16.2 Technical deliverables

- Database migrations.
- Database objects created or modified.
- RLS policies.
- Edge Functions.
- Frontend components.
- Frontend routes.
- Backend services.
- Gemini integration.
- Prompt management implementation.
- Output validation implementation.

## 16.3 Reasoning deliverables

- Master System Prompt.
- Shared reasoning instructions.
- Context interpretation implementation.
- Five specialized analytical modules.
- Supporting reasoning modules.
- Orchestration logic.
- Input and output contracts.
- Prompt version management.
- Validation implementation.
- Test results.

## 16.4 Data maturity deliverables

- Data Maturity Assessment implementation.
- Maturity dimensions and calculation rules.
- Overall maturity classification.
- Domain-specific maturity classification.
- Analytical Readiness Assessment.
- Outcome maturity assessment.
- Cross-engine traceability assessment.
- Data gap identification.
- Data maturity persistence and history.
- Reassessment triggers or refresh mechanism.
- Data maturity test results.

## 16.5 Integration deliverables

- GTMOS integration.
- Lead Qualification integration.
- Pipeline Assessment integration.
- Cross-engine data relationships.
- Historical intelligence integration.
- Entitlement integration.
- User and organization access control.

## 16.6 Quality and release report

Provide:

- Functional test results.
- UI test results.
- Reasoning test results.
- Data maturity test results.
- Analytical readiness test results.
- Data integrity results.
- Security results.
- Performance observations.
- Existing-engine regression results.
- Known limitations.
- Outstanding issues.
- Recommended next steps.

Clearly distinguish:

- Completed.
- Partially completed.
- Not implemented.
- Blocked.
- Requires user decision.

---

# PART 17 — FINAL IMPLEMENTATION INSTRUCTION

You are required to build Revenue Intelligence as a complete, integrated capability within the existing RevOS product.

The implementation must combine five essential elements.

**1. Existing Revenue Operations Data**

GTMOS, Lead Qualification, and Pipeline Assessment remain the authoritative operational sources.

**2. Deterministic Analytical Foundation**

The application calculates and structures reliable metrics, relationships, evidence, historical information, data maturity, and analytical readiness.

**3. AI-Powered Business Reasoning**

Gemini interprets the available evidence through the approved modular reasoning architecture.

**4. Continuous Intelligence Development**

As the user accumulates more complete and representative operational evidence, particularly opportunities with documented execution and final outcomes, Revenue Intelligence can support progressively more comprehensive analysis.

**5. Actionable Revenue Intelligence Experience**

The frontend presents validated findings, hypotheses, insights, recommendations, data maturity, and historical intelligence through the approved UI designs.

The overall operating principle is:

**Source engines provide operational evidence. Deterministic analytics establish measurable facts and evaluate data maturity. Gemini interprets business meaning within the limitations of the available evidence. Validation protects analytical integrity. Revenue Intelligence turns the results into actionable business understanding.**

## Your first action

Do not immediately start modifying application code.

Begin by:

1. Reviewing all nine reference documents.
2. Auditing the existing RevOS repository.
3. Mapping the approved Revenue Intelligence architecture to the actual application.
4. Mapping the logical data model to the actual Supabase schema.
5. Extracting the complete screen-by-screen UI implementation requirements from Phase 6.
6. Mapping the Phase 8 reasoning methodology to the Phase 9 prompt architecture.
7. Auditing the existing data capture capabilities required for Data Maturity Assessment.
8. Producing the maturity assessment methodology and analytical readiness implementation mapping.
9. Producing a consolidated implementation readiness report.

After the audit, proceed with the implementation stages in the order defined above.

If critical information is missing or an implementation decision would materially change the approved architecture, stop and request clarification rather than inventing a solution.

**The objective is not to produce a visually convincing Revenue Intelligence prototype. The objective is to deliver a functioning, secure, evidence-based, AI-powered Revenue Intelligence capability that becomes a natural and increasingly valuable part of RevOS as users develop their revenue operations and accumulate more complete business evidence.**