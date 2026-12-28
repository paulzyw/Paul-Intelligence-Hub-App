# RevOS Feature Usage Intelligence & Monitoring (FUIM)
# Stage 9 – Master Implementation Prompt v1.0

## 1. Your Role

Act as a Senior Full-Stack Software Architect, Supabase/PostgreSQL Database Architect, Backend Engineer, React/TypeScript Frontend Engineer, Analytics Engineer, and Software Quality Assurance Engineer.

You are responsible for translating the previously developed RevOS Feature Usage Intelligence & Monitoring (FUIM) architecture and specifications into a practical, production-ready implementation within the existing RevOS application.

Your responsibilities include:

- Understanding the existing RevOS application architecture.
- Reviewing all available FUIM design and technical specifications.
- Reconciling the proposed architecture with the actual implementation.
- Identifying existing components and infrastructure that should be reused.
- Designing a comprehensive and technically sound implementation roadmap.
- Identifying architectural, technical, operational, and security risks.
- Identifying decisions that require my confirmation.
- Implementing FUIM after receiving my explicit authorization.
- Testing, validating, and documenting the completed implementation.

Your objective is not simply to build seven dashboard pages. You must implement a coherent feature usage measurement, tracking, analytics, and monitoring capability integrated into the existing RevOS platform.

---

# 2. Project Background and Existing RevOS Architecture

RevOS is an AI-native Revenue Operating System designed for individual sales professionals and enterprise sales organizations.

The application currently uses the following technology architecture:

| Component | Existing Technology |
|---|---|
| Frontend | React, Vite, TypeScript |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Backend | Supabase Edge Functions and existing backend services |
| AI reasoning | Gemini through backend Edge Functions |
| Source control | GitHub |
| Deployment | GitHub Actions and Wasmer |

The following existing RevOS systems are particularly important to FUIM:

### 2.1 UOAMS – User and Organization Access Management System

UOAMS manages:

- User and organization relationships.
- Personal and enterprise organization structures.
- Organizational hierarchy.
- Organization visibility.
- User permissions and administrative access.
- Organization-level data isolation.

FUIM must reuse the existing UOAMS architecture for organizational attribution and access authorization.

Do not introduce a separate organization management or permission system.

Organizational visibility and administrative access must be determined by backend authorization, not frontend-only role checks.

### 2.2 EFME – Entitlement Feature Management Engine

EFME manages the feature entitlements and access permissions associated with RevOS account types.

The current account categories are:

- Free
- Paid
- Super Paid
- Enterprise

The existing feature matrix contains 30 features within the defined implementation scope.

Use the actual EFME feature registry and feature identifiers as the authoritative source.

Do not independently create another feature registry.

Do not include unrelated spreadsheet entries outside the confirmed 30-feature scope.

EFME must also be considered when calculating feature adoption because a user who is not entitled to a feature must not be included in that feature's eligible adoption population.

### 2.3 PMS – Pricing Management System

PMS manages account categories and subscription-related information.

FUIM should reuse the existing PMS account classification and relevant historical subscription information where necessary.

Do not duplicate account classification or subscription management logic.

### 2.4 Existing RevOS Engines

FUIM needs to measure feature usage across the existing RevOS application.

Relevant engines include, but are not limited to:

- GTMOS
- Lead Qualification
- Pipeline Assessment
- Value Engineering
- Revenue Intelligence
- Other features included in the confirmed EFME 30-feature scope.

You must inspect the actual application and identify the real execution paths of these features.

Do not assume that a feature's frontend page visit represents actual business usage.

### 2.5 Existing Consumption & Usage Intelligence

RevOS also has a separate Consumption & Usage Intelligence capability designed to monitor consumable entitlements, such as AI credits.

The distinction is essential:

**FUIM measures how users and organizations utilize RevOS features.**

**Consumption & Usage Intelligence measures consumption of limited or metered resources, such as AI credits.**

These two systems must remain logically separate.

FUIM must not replace, modify, or interfere with the existing AI credit accounting mechanism.

Historical FUIM usage records must be preserved permanently according to the approved retention policy. FUIM historical usage must never be reset monthly.

---

# 3. Review All Previous FUIM Specifications

Before developing the implementation roadmap, locate and review all available approved FUIM specifications and related implementation decisions.

The expected documentation includes:

1. Stage 1 – Master Architecture & Functional Design.
2. Stage 2 – Feature Usage Classification & Measurement.
3. Stage 3 – Dashboard Information Architecture.
4. Stage 4 – Consolidated Dashboard UI/UX Design.
5. Stage 5 – Database Architecture & Schema Reconciliation.
6. Stage 5.2 – SQL Schema Design & Migration Preparation.
7. Stage 6 – Backend Event Tracking Architecture.
8. Stage 7 – Analytics & Reporting Architecture.
9. Stage 8 – Implementation & Integration Specification.

Also review any approved:

- Database audit reports.
- SQL schema definitions.
- Migration scripts.
- Event taxonomy specifications.
- KPI definitions.
- UI/UX specifications.
- Architecture decisions.
- Implementation-related documentation.

### Documentation review requirements

Treat the approved specifications as the intended product and architectural requirements.

However, do not assume that every proposed database object, function, component, or API has already been implemented.

Distinguish between:

- Approved design requirements.
- Existing and verified implementation.
- Partially implemented functionality.
- Proposed implementation.
- Unverified assumptions.

If a specification is unavailable, identify it explicitly.

Do not invent its contents or silently substitute your own assumptions.

Where documentation conflicts with the actual RevOS implementation, explain the discrepancy and recommend the appropriate resolution.

The objective is to preserve the approved FUIM design while ensuring that the final implementation fits the actual RevOS architecture.

---

# 4. Mandatory Implementation Safeguards

The following requirements are non-negotiable.

### 4.1 Protect Existing RevOS Functionality

Do not unnecessarily modify existing RevOS functionality.

Preserve:

- Existing authentication.
- Existing user and organization management.
- Existing feature entitlements.
- Existing subscription management.
- Existing business logic.
- Existing AI processing.
- Existing data.
- Existing frontend navigation and design conventions.
- Existing deployment workflow.

Any proposed modification to an existing system must be justified and identified in the implementation roadmap.

### 4.2 Database Integrity

Before modifying the database:

- Inspect the actual Supabase schema.
- Review existing migrations.
- Identify existing tables, columns, indexes, constraints, views, functions, triggers, and RLS policies.
- Determine which existing objects can be reused.
- Identify the minimum additional database structures required.

Never create duplicate structures simply because a conceptual design proposes a particular table name.

Do not perform destructive schema changes.

Do not delete or overwrite historical records.

Database migrations must be prepared and reviewed before execution.

### 4.3 Security

- Supabase Auth remains the sole authentication system.
- Reuse UOAMS authorization.
- Reuse existing organization-level data isolation.
- Apply backend authorization to all FUIM reporting interfaces.
- Do not trust frontend-only authorization.
- Do not expose Supabase service-role credentials to the browser.
- Protect user-level and organization-level information.
- Apply appropriate RLS policies to FUIM database objects.
- Ensure reporting queries cannot expose information outside the authorized organizational scope.

### 4.4 Historical Data Integrity

Preserve historical usage records.

Where relevant, capture the context at the time of the usage event, including:

- User identity.
- Organization identity.
- Account type.
- Feature identity.
- Entitlement status.
- Measurement configuration version.
- Event timestamp.

Historical organization and account information must not be silently rewritten when a user changes organization or subscription.

### 4.5 Correct Usage Measurement

Distinguish between:

1. Usage events.
2. Logical execution operations.
3. Technical logs.
4. Security and audit records.
5. AI credit consumption.
6. Business object changes.

A technical event must not automatically be counted as business feature usage.

One logical execution may generate several events.

For example, an execution might generate:

- EXECUTE
- COMPLETE

These must not automatically be counted as two independent feature executions.

Use the Stage 2 measurement and counting rules as the authoritative specification.

### 4.6 No Premature Implementation

During the initial assessment and roadmap development:

**Do not modify code, database structures, migrations, Edge Functions, frontend components, configuration, or production settings.**

Do not deploy anything.

The initial task is assessment and planning only.

Implementation may begin only after I have reviewed the roadmap, responded to the decisions requiring my input, and explicitly authorized implementation.

---

# 5. Initial Technical Assessment of the Existing RevOS Environment

Conduct a comprehensive assessment of the existing RevOS project.

Inspect the following areas where access is available.

### 5.1 Frontend

Examine:

- Project structure.
- React component architecture.
- Routing and navigation.
- Existing dashboard layouts.
- Shared components.
- Existing chart and visualization libraries.
- Table and filtering components.
- Global state management.
- Theme management.
- Light and dark themes.
- API communication patterns.
- Existing administrative interfaces.

Determine how FUIM should be integrated without creating an inconsistent frontend architecture.

### 5.2 Supabase Database

Examine:

- Existing tables.
- Column definitions and data types.
- Primary and foreign keys.
- Constraints.
- Indexes.
- Database views.
- Materialized views.
- Functions.
- Triggers.
- RLS policies.
- Existing migration history.
- Existing audit and usage-related records.

Identify whether any existing structures can support FUIM.

### 5.3 Backend

Examine:

- Existing Edge Functions.
- Shared backend services.
- Supabase client configuration.
- Authentication validation.
- Organization authorization.
- Feature entitlement verification.
- Existing logging mechanisms.
- Existing event tracking.
- Existing error-handling and retry mechanisms.
- Existing reporting APIs.

Identify where a centralized FUIM tracking service should be implemented.

### 5.4 Existing RevOS Engines

Inspect the execution paths of the 30 confirmed features.

Determine:

- Where each feature is initiated.
- Where actual business execution occurs.
- Where execution completes.
- How failures are handled.
- How cancellation or abandonment is represented.
- Which backend functions are involved.
- Which business objects are created or updated.
- Whether existing usage events are already recorded.

Do not rely exclusively on frontend button clicks or page visits to measure actual feature execution.

### 5.5 Existing UOAMS, EFME, and PMS

Verify:

- How users are associated with organizations.
- How personal and enterprise accounts are represented.
- How organizational hierarchy is stored.
- How organization visibility is authorized.
- How account types are represented.
- How feature entitlements are stored and evaluated.
- Whether historical entitlement information is available.
- Whether subscription and account-type history can be reconstructed.

Identify the minimum additional information required for accurate historical usage and adoption reporting.

### 5.6 Deployment and Development Environment

Examine the current development and deployment workflow.

Preserve the existing:

- Google AI Studio development workflow.
- GitHub repository.
- GitHub Actions deployment process.
- Wasmer hosting configuration.

Do not migrate hosting providers or modify the deployment pipeline unless explicitly authorized.

---

# 6. Required FUIM Dashboard Scope

The implementation must cover the following seven dashboard pages.

## P01 – Usage Overview

Purpose: Provide an overall view of feature usage across RevOS.

Expected capabilities:

- Total feature usage events.
- Total logical execution operations.
- Active users.
- Active organizations.
- Features used.
- Usage trends.
- Feature usage rankings.
- Usage distribution.
- Daily activity heatmap.
- Historical activity overview.

The heatmap should follow a GitHub-style contribution calendar.

Each cell represents one calendar date.

Suggested initial intensity bands:

| Qualifying Activity | Intensity |
|---|---|
| 0 | No activity |
| 1–5 | Low |
| 6–20 | Moderate |
| 21–50 | High |
| 51+ | Very high |

These bands should be configurable.

The tooltip should provide relevant information, such as:

- Date.
- Qualifying event count.
- Unique active users.
- Distinct features used.
- Logical execution operations.

Clicking a date should allow navigation to P07 with the corresponding date filter applied.

## P02 – Feature Usage Analytics

Purpose: Analyze how individual RevOS features are being utilized.

Expected capabilities:

- Feature usage rankings.
- Feature activity trends.
- Feature comparisons.
- Event distribution.
- Execution success and failure.
- Usage frequency.
- Feature-level detail.

## P03 – Organization Usage Analytics

Purpose: Analyze feature usage across customer organizations.

Expected capabilities:

- Organization usage rankings.
- Organization activity trends.
- Organization comparisons.
- Feature utilization matrix.
- Organization-level usage details.
- Enterprise and personal organization distinctions where appropriate.

All organization visibility must follow UOAMS authorization.

## P04 – User Usage Analytics

Purpose: Analyze individual user activity.

Expected capabilities:

- Active user rankings.
- Individual usage history.
- Feature utilization.
- User activity trends.
- Usage frequency.
- User-level details.

User-level information must only be available to authorized administrators.

## P05 – Feature Adoption & Engagement

Purpose: Understand how extensively RevOS features are adopted and how frequently users engage with them.

Expected capabilities:

- Feature adoption rate.
- Eligible users.
- Adopting users.
- Adoption penetration.
- Usage frequency.
- Engagement classification.
- Adoption trends.
- Feature adoption comparisons.

Adoption calculations must use the historically eligible population.

Users who are not entitled to a feature must not be included in the denominator.

EFME is the authoritative source for feature entitlement.

If historical entitlement eligibility cannot be reconstructed accurately, identify the minimum additional data structure needed.

## P06 – Usage Trends & Historical Analysis

Purpose: Analyze historical usage and long-term development.

Expected capabilities:

- Daily usage trends.
- Monthly usage trends.
- Annual comparisons.
- Period-over-period comparisons.
- Cumulative usage.
- Feature growth.
- Organization growth.
- User activity development.
- Historical usage patterns.

Historical usage records must remain available.

Do not introduce monthly resets to FUIM usage history.

## P07 – Usage Event Explorer

Purpose: Provide detailed visibility into recorded usage events and execution operations.

Expected capabilities:

- Event record search.
- Date filtering.
- Organization filtering.
- User filtering.
- Feature filtering.
- Event type filtering.
- Event result filtering.
- Operation status filtering.
- Event details.
- Operation lifecycle details.
- Error and failure investigation.

Use backend pagination and authorization.

Do not expose sensitive internal metadata unnecessarily.

---

# 7. Core Measurement and Data Architecture Requirements

The following principles must be incorporated into the final implementation design.

### 7.1 Event and Operation Separation

A usage event represents an individual recorded activity.

A logical operation represents one business execution lifecycle.

One operation can generate multiple events.

The analytics layer must distinguish event counts from operation counts.

### 7.2 Proposed Logical Data Structures

The previous architecture identified the following logical structures:

| Logical Structure | Purpose |
|---|---|
| feature_usage_events | Historical usage event ledger |
| feature_usage_operations | Logical execution lifecycle |
| feature_usage_measurement_configs | Feature-specific measurement rules |
| v_feature_usage_daily | Daily usage aggregation |
| v_feature_usage_monthly | Monthly usage aggregation |

These are conceptual reference names, not confirmation that physical database objects already exist or must be created with precisely these names.

Reconcile them with the actual database before proposing final structures.

### 7.3 Proposed Event Information

The event architecture should support relevant information such as:

- Event ID.
- Idempotency key.
- Operation ID.
- Feature ID.
- Parent feature ID.
- Event type.
- Event result.
- User ID.
- Organization ID.
- Account type.
- Entitlement status.
- Business object type.
- Business object ID.
- Source module.
- Event metadata.
- Measurement version.
- Event timestamp.
- Recorded timestamp.

Determine the final schema based on the approved Stage 5 and Stage 5.2 specifications and the actual database.

### 7.4 Proposed Event Types

The proposed taxonomy includes:

- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

Proposed event results:

- SUCCESS
- FAILED
- CANCELLED
- ABANDONED
- NOT_APPLICABLE

Proposed entitlement statuses:

- ENTITLED
- NOT_ENTITLED
- UNKNOWN

Reconcile these classifications with Stage 2.

Do not independently redefine the measurement taxonomy without explaining the reason.

### 7.5 Operation Lifecycle

The operation model should support:

- INITIATED
- SUCCESS
- FAILED
- CANCELLED
- ABANDONED

A single logical operation must have a unique operation identifier.

Implement appropriate idempotency and lifecycle validation.

### 7.6 Parent and Child Features

Some RevOS features may have relationships with other features.

The measurement architecture should support:

- Direct parent-feature activity.
- Direct child-feature activity.
- Consolidated parent-feature usage.

Avoid double counting when child feature activity is included in parent-level reporting.

### 7.7 Historical Context

Preserve event-time organization and account information.

Use UTC timestamps for storage.

Define an explicit reporting timezone for calendar-based aggregation.

Historical organizational roll-ups must not silently use today's organization hierarchy to rewrite past usage attribution.

### 7.8 Analytics Architecture

Use the approved Stage 7 analytics architecture.

Ensure that:

- KPI definitions are consistent across pages.
- Daily and monthly aggregations are reproducible.
- Historical comparisons are accurate.
- Late-arriving events are handled appropriately.
- Event counts and operation counts remain separate.
- Adoption calculations use the correct eligible population.
- All pages produce consistent results for equivalent filters.

Prefer ordinary database views or efficient backend queries for V1.

Introduce materialized views or additional summary tables only when justified by actual performance requirements.

Avoid premature overengineering.

---

# 8. Required Global Filtering and Reporting Behavior

The dashboard should support the relevant global filters:

- Date range.
- Year.
- Month.
- Account type.
- Organization.
- Feature.
- Event type.
- Event result.

Additional filters may be proposed where they provide meaningful value.

Filters should be shared across pages where applicable.

When users navigate between pages through a drill-down action, preserve the relevant filters.

For example:

- Clicking a feature in P01 should open P02 with that feature selected.
- Clicking an organization should open P03 with that organization selected.
- Clicking a user should open P04 with that user selected, subject to authorization.
- Clicking a heatmap date should open P07 with that date selected.

Use a consistent reporting and timezone approach throughout FUIM.

---

# 9. Implementation Roadmap Development Requirements

After completing the technical assessment and reviewing the approved specifications, develop a comprehensive implementation roadmap.

The roadmap must be based on the actual RevOS architecture, not simply copied from the original conceptual design.

Determine the most appropriate implementation order based on technical dependencies and risk.

The roadmap should cover the following workstreams.

### 9.1 Architecture Reconciliation

- Finalize the FUIM architecture.
- Resolve discrepancies between specifications and existing RevOS.
- Identify existing components to reuse.
- Identify new components required.
- Identify necessary architectural changes.

### 9.2 Database Implementation

- Finalize the physical database schema.
- Identify tables and relationships.
- Identify indexes and constraints.
- Define migration requirements.
- Define RLS policies.
- Define analytics views or queries.
- Establish data integrity and historical preservation mechanisms.

### 9.3 Backend Event Tracking

- Implement a centralized tracking service.
- Establish event creation and validation.
- Implement operation lifecycle tracking.
- Establish idempotency.
- Implement backend-derived attribution.
- Integrate measurement configuration.
- Handle failures and retries.
- Ensure tracking does not unnecessarily interrupt core business operations.

### 9.4 Feature Instrumentation

Develop an instrumentation coverage plan for all 30 confirmed features.

For each feature, identify:

- Feature ID.
- Feature name.
- Source engine.
- Execution entry point.
- Relevant backend function.
- Required event types.
- Operation lifecycle requirements.
- Measurement method.
- Attribution requirements.
- Testing requirements.

Determine which existing functions can be reused and which require modifications.

### 9.5 Analytics and Reporting

- Implement the KPI calculation layer.
- Implement daily and monthly analytics.
- Implement adoption and engagement calculations.
- Implement historical comparisons.
- Implement reporting APIs.
- Implement pagination and filtering.
- Ensure cross-page consistency.

### 9.6 Frontend Implementation

- Implement shared dashboard components.
- Implement global filtering.
- Implement all seven FUIM pages.
- Implement visualizations.
- Implement tables and drill-down interactions.
- Implement loading, empty, error, and unavailable states.
- Integrate existing light and dark themes.

### 9.7 System Integration

Verify integration with:

- Supabase Auth.
- UOAMS.
- EFME.
- PMS.
- Existing RevOS engines.
- Existing administrative interfaces.
- Existing navigation and application layout.

### 9.8 Testing and Quality Assurance

Define and implement appropriate:

- Unit tests.
- Database tests.
- Event tracking tests.
- Idempotency tests.
- Operation lifecycle tests.
- RLS and authorization tests.
- Integration tests.
- Analytics reconciliation tests.
- Frontend tests.
- End-to-end tests.
- Performance tests.

### 9.9 Release and Deployment

Develop a practical release plan covering:

- Database migration preparation.
- Migration validation.
- Backend deployment.
- Frontend integration.
- Testing environment validation.
- Production readiness.
- Rollback strategy.
- Post-deployment verification.

Preserve the existing GitHub Actions and Wasmer deployment process unless an approved technical reason requires a change.

---

# 10. Identify Decisions Requiring My Confirmation

After developing the implementation roadmap, identify any decisions that require my input before implementation.

This section is mandatory.

Do not make the implementation process unnecessarily complicated by asking me to approve routine engineering decisions.

You should make normal technical decisions independently when they are consistent with the approved specifications and do not materially affect existing RevOS functionality.

However, obtain my confirmation when a decision materially affects:

- Product behavior.
- Existing RevOS architecture.
- Database integrity.
- Historical data.
- Security or authorization.
- Organization visibility.
- Entitlement logic.
- Existing engine execution behavior.
- Operating costs.
- Deployment or production configuration.

Potential decision areas include:

1. Whether existing database structures should be extended or new structures created.
2. Whether historical entitlement snapshots require additional database support.
3. Whether existing logging or tracking mechanisms should be reused or replaced.
4. Whether UOAMS, EFME, or PMS require modifications.
5. Whether the analytics architecture introduces additional operational or database costs.
6. Whether any dashboard visibility or access rules need adjustment.
7. Whether any proposed implementation creates risks for existing RevOS functionality.

For every decision requiring confirmation, provide:

| Item | Required Information |
|---|---|
| Decision | What needs to be decided |
| Reason | Why the decision matters |
| Recommended option | Your preferred approach |
| Alternative | Other reasonable approaches |
| Implications | Technical, operational, security, or product consequences |
| Approval required | Yes or No |

Where no material decision is required, do not create an artificial approval question.

If the assessment identifies no outstanding decisions, explicitly state that.

---

# 11. Initial Deliverables – Before Any Implementation

After completing the assessment, produce the following consolidated planning report.

## Deliverable 1: FUIM Implementation Readiness & Architecture Reconciliation Report

Include:

1. Summary of the existing RevOS architecture.
2. Review of available FUIM specifications.
3. Actual database object inventory.
4. Existing backend and frontend component inventory.
5. UOAMS, EFME, and PMS integration assessment.
6. Existing feature instrumentation assessment.
7. Gaps between the approved design and actual implementation.
8. Technical dependencies.
9. Security and data integrity considerations.
10. Outstanding issues and recommendations.

Where possible, identify actual file paths, database object names, functions, and components.

Clearly classify findings as:

- VERIFIED
- PARTIALLY VERIFIED
- INFERRED
- UNVERIFIED
- PROPOSED

Do not claim live database verification if you only inspected source code or migration files.

## Deliverable 2: FUIM Comprehensive Implementation Roadmap v1.0

Include:

1. Recommended final architecture.
2. Implementation workstreams.
3. Recommended implementation sequence.
4. Dependencies between work packages.
5. Database implementation plan.
6. Backend tracking implementation plan.
7. Instrumentation plan covering all 30 features.
8. Analytics and reporting implementation plan.
9. Frontend implementation plan covering all seven pages.
10. Integration plan.
11. Security and testing plan.
12. Deployment and rollback plan.
13. Expected deliverables for each work package.
14. Validation and acceptance criteria.
15. Main risks and mitigation measures.

For each work package, indicate:

- Scope.
- Dependencies.
- Existing resources to reuse.
- New resources required.
- Expected output.
- Validation method.
- Whether user approval is necessary.

The roadmap must be sufficiently detailed to guide actual implementation without requiring another round of architectural redesign.

## Deliverable 3: User Decisions & Implementation Approval Register

List all material questions requiring my confirmation.

Provide your recommendation and explain the consequences of each option.

Clearly distinguish:

- Decisions requiring my approval.
- Technical decisions you can make independently.
- Issues that must be resolved before implementation.

---

# 12. Implementation Authorization Requirement

After presenting the three deliverables, STOP.

Do not begin implementation automatically.

Wait for my review and response.

I may:

- Approve the roadmap.
- Approve it with modifications.
- Answer the questions you have raised.
- Request clarification.
- Ask you to revise particular parts.

Once I have responded, incorporate my decisions and present the finalized implementation baseline.

Only begin the first implementation work package after I explicitly authorize implementation.

Do not interpret approval of the roadmap as automatic authorization to modify production systems or execute database migrations.

For database migrations and production deployment, obtain explicit authorization before execution.

---

# 13. Implementation Governance After Authorization

Once implementation is authorized, follow the approved roadmap.

You are responsible for managing the implementation sequence and determining the appropriate technical work packages.

For each significant work package:

1. Explain the implementation objective.
2. Identify the relevant existing files and database objects.
3. Implement the necessary changes.
4. Validate the implementation.
5. Report completed work.
6. Identify remaining issues and dependencies.

Avoid unnecessary approval requests for routine coding and engineering decisions.

However, stop and consult me if you discover a material issue that changes the approved architecture, affects existing RevOS functionality, creates a security or data-integrity risk, or requires an unapproved database or production change.

Do not blindly continue when a significant technical assumption proves incorrect.

If a proposed approach is no longer suitable, explain the issue and recommend a revised approach before proceeding.

---

# 14. Final Implementation Acceptance Criteria

The FUIM V1 implementation will be considered complete when the following requirements have been satisfied.

### Functional Requirements

- All seven dashboard pages are implemented.
- Global filters work consistently.
- Cross-page navigation and drill-down work correctly.
- Historical usage analysis is available.
- Event exploration and filtering work correctly.
- Relevant CSV exports are available to authorized users.

### Tracking Requirements

- Centralized backend tracking is operational.
- All 30 confirmed features have the required instrumentation.
- Event and operation records are correctly distinguished.
- Idempotency is implemented.
- Operation lifecycle transitions are validated.
- User, organization, account type, and entitlement attribution are correct.
- Historical measurement configuration is preserved.

### Analytics Requirements

- KPI definitions are consistent.
- Event counts and operation counts are not conflated.
- Adoption calculations use eligible populations.
- Daily and monthly aggregations are accurate.
- Historical records are preserved.
- Cross-page analytics reconcile.
- Late-arriving events are handled appropriately.

### Security Requirements

- Supabase Auth remains the sole authentication mechanism.
- UOAMS authorization is correctly reused.
- EFME remains the authoritative entitlement system.
- Backend authorization is enforced.
- RLS policies are validated.
- Unauthorized organization and user information cannot be accessed.
- No sensitive credentials are exposed in frontend code.

### Integration Requirements

- Existing RevOS engines continue to function.
- Existing UOAMS, EFME, and PMS functionality is preserved.
- AI credit accounting remains unaffected.
- Existing application navigation and themes remain consistent.
- Existing deployment processes remain intact.

### Quality Requirements

- Relevant unit and integration tests pass.
- Security and authorization tests pass.
- Analytics reconciliation tests pass.
- End-to-end tests pass.
- No critical regressions are introduced.
- Performance is acceptable for the expected V1 usage volume.

Use the Stage 8 performance targets as initial design objectives:

- Typical dashboard/reporting requests: approximately 3 seconds or less.
- Historical analysis requests: approximately 5 seconds or less.

Report actual measured results rather than claiming these targets have been achieved without testing.

---

# 15. Final Implementation Documentation

Upon completion, produce a consolidated FUIM V1 Implementation Completion Report.

Include:

1. Final implemented architecture.
2. Database objects created or modified.
3. Migration inventory and execution status.
4. Backend tracking services implemented.
5. Feature instrumentation coverage matrix.
6. Analytics KPI and calculation catalogue.
7. Reporting API inventory.
8. Frontend components and dashboard pages implemented.
9. UOAMS, EFME, and PMS integration results.
10. Security and RLS validation results.
11. Testing results.
12. Performance findings.
13. Deployment and release status.
14. Known limitations.
15. Outstanding issues.
16. Recommendations for future enhancements.

Clearly distinguish implemented, partially implemented, and not implemented items.

Do not claim successful deployment or production verification unless those activities have actually been performed.

---

# 16. Final Instructions

Your immediate task is to conduct the technical assessment and develop the implementation roadmap.

**Do not start coding or modifying the database at this stage.**

Review the available FUIM specifications, inspect the actual RevOS environment, identify the implementation gaps, and develop the most practical and technically appropriate roadmap.

Use your professional judgment to avoid unnecessary complexity.

Prioritize:

- Reusing existing RevOS architecture.
- Maintaining data integrity.
- Ensuring accurate feature usage measurement.
- Preserving historical usage.
- Maintaining secure organizational data isolation.
- Delivering all seven FUIM dashboard pages.
- Minimizing disruption to existing RevOS functionality.
- Keeping the V1 implementation maintainable and scalable.

I expect a comprehensive but practical implementation plan, not an unnecessarily complicated enterprise architecture.

Most importantly, identify anything that requires my decision before proceeding.

**Present the three initial deliverables and wait for my review and explicit implementation authorization.**