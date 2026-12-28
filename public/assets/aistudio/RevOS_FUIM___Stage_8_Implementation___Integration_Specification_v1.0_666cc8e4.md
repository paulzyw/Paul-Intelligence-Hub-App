# RevOS Feature Usage Intelligence & Monitoring (FUIM)
# Stage 8 – Implementation & Integration Specification v1.0

**Version:** 1.0  
**Status:** Implementation Blueprint  
**Technology Environment:** React, Vite, TypeScript, Supabase PostgreSQL, Supabase Auth, Supabase Edge Functions, Gemini AI  
**Target Implementation Environment:** Existing RevOS project in Google AI Studio

---

# 1. PURPOSE AND SCOPE

## 1.1 Purpose

This document defines the consolidated implementation and integration requirements for the RevOS Feature Usage Intelligence & Monitoring (FUIM) module.

The purpose is to translate the architecture and functional requirements established in Stages 1–7 into a practical implementation blueprint.

The specification covers:

- Database implementation.
- Backend event tracking.
- Execution operation lifecycle management.
- Analytics calculation.
- Reporting APIs.
- Dashboard frontend development.
- Integration with existing RevOS systems.
- Security and authorization.
- Testing and validation.
- Deployment and implementation acceptance.

The objective is to enable Gemini AI Studio to implement FUIM within the existing RevOS application without disrupting existing RevOS functionality.

## 1.2 Implementation Scope

The FUIM module consists of seven dashboard pages:

| Page ID | Dashboard Page | Primary Function |
|---|---|---|
| FUIM-P01 | Usage Overview | Consolidated platform usage overview |
| FUIM-P02 | Feature Usage Analytics | Feature-level utilization and performance |
| FUIM-P03 | Organization Usage Analytics | Organization-level usage analysis |
| FUIM-P04 | User Usage Analytics | Individual user activity analysis |
| FUIM-P05 | Feature Adoption & Engagement | Adoption and engagement measurement |
| FUIM-P06 | Usage Trends & Historical Analysis | Historical usage trends and comparisons |
| FUIM-P07 | Usage Event Explorer | Detailed event investigation |

The implementation must also include the shared backend services and database structures required to support these pages.

## 1.3 V1 Implementation Philosophy

FUIM V1 should prioritize:

1. Accurate usage measurement.
2. Reliable historical records.
3. Correct user and organization attribution.
4. Consistent analytics.
5. Secure administrative access.
6. Maintainable implementation.
7. Integration with existing RevOS architecture.

Avoid unnecessary complexity.

Do not introduce a separate analytics platform, event streaming infrastructure, data warehouse, or complex background processing architecture unless the actual project requirements justify it.

---

# 2. IMPLEMENTATION GOVERNANCE AND SOURCE OF TRUTH

## 2.1 Architecture and Specification Hierarchy

The following specifications establish the functional and technical requirements for implementation.

| Reference | Specification | Responsibility |
|---|---|---|
| Stage 1 | Master Architecture & Functional Design | Overall FUIM architecture |
| Stage 2 | Feature Usage Classification & Measurement | Authoritative measurement rules |
| Stage 3 | Dashboard Information Architecture | Seven-page functional structure |
| Stage 4 | Dashboard UI/UX Design | Visual and interaction requirements |
| Stage 5 | Database Architecture & Schema Reconciliation | Existing database assessment |
| Stage 5.2 | SQL Schema Design & Migration Preparation | Physical database design |
| Stage 6 | Backend Event Tracking Architecture | Event and operation tracking |
| Stage 7 | Analytics & Reporting Architecture | KPI and reporting calculations |
| Stage 8 | Implementation & Integration Specification | Implementation requirements |
| Stage 9 | Master Implementation Prompt | Consolidated implementation instructions |

## 2.2 Mandatory Architecture Reconciliation

Before implementing FUIM, Gemini must inspect the actual RevOS project.

The following must be identified:

- Existing application structure.
- Existing frontend routing.
- Existing navigation and administration interface.
- Existing theme and design system.
- Existing component library.
- Existing Supabase integration.
- Existing Edge Functions.
- Existing database schema.
- Existing database migration files.
- Existing RLS policies.
- Existing UOAMS implementation.
- Existing EFME implementation.
- Existing PMS implementation.
- Existing feature registry.
- Existing functional engine execution paths.

Gemini must not assume that conceptual table names, function names, API names, or file paths in previous specifications already exist.

## 2.3 Priority of Evidence

Use the following evidence hierarchy:

1. Verified production database structures, where accessible.
2. Actual source code and deployed backend implementation.
3. Existing database migration definitions.
4. Previously approved Stage 5 and Stage 5.2 audit and schema documents.
5. FUIM conceptual architecture specifications.

If a conflict exists, identify it and explain the proposed resolution before modifying existing functionality.

## 2.4 Required Stage 5 and Stage 5.2 Inputs

Before database implementation, the following must be reviewed:

- Stage 5 Architecture and Database Reconciliation Report.
- Stage 5.2 SQL Schema Design & Migration Preparation Report.
- Approved SQL migration scripts.
- Security and RLS design.
- Database validation results.

If these documents are unavailable, incomplete, or not approved, do not invent the physical database architecture.

The implementation must identify unresolved dependencies and request their resolution.

---

# 3. TARGET IMPLEMENTATION ARCHITECTURE

## 3.1 Overall Architecture

FUIM must operate as an integrated module within RevOS.

The target logical architecture is:

```text
                    RevOS Application
                           |
              ---------------------------
              |                         |
        Existing Engines          FUIM Dashboard
              |                         |
              v                         v
       Trusted Backend           Reporting Interface
              |                         |
              v                         |
       FUIM Tracking Service             |
              |                         |
              v                         |
       Event / Operation Records        |
              |                         |
              v                         |
       Analytics Calculation Layer <----
              |
              v
       Supabase PostgreSQL
```

The implementation should reuse the existing Supabase infrastructure.

## 3.2 Five Implementation Layers

### Layer 1 – Database

Responsibilities:

- Preserve usage events.
- Preserve logical execution operations.
- Maintain measurement configuration references.
- Provide analytics source data.
- Support reporting queries.
- Enforce appropriate database security.

### Layer 2 – Backend Tracking

Responsibilities:

- Receive tracking requests.
- Validate authenticated identity.
- Resolve organization context.
- Resolve account type.
- Validate feature entitlement.
- Resolve measurement configuration.
- Manage operation lifecycle.
- Record usage events.
- Handle idempotency and retries.

### Layer 3 – Analytics and Reporting

Responsibilities:

- Calculate standardized KPIs.
- Aggregate daily and monthly usage.
- Calculate adoption and engagement.
- Generate historical trends.
- Provide reporting data contracts.
- Enforce authorization.

### Layer 4 – Frontend Dashboard

Responsibilities:

- Display seven dashboard pages.
- Present KPI cards and charts.
- Provide shared filters.
- Support drill-down.
- Provide detailed event exploration.
- Display data completeness and error states.

### Layer 5 – Integration

Responsibilities:

- Integrate with UOAMS.
- Integrate with EFME.
- Integrate with PMS.
- Integrate with Supabase Auth.
- Integrate with RevOS functional engines.
- Preserve existing application behavior.

---

# 4. DATABASE IMPLEMENTATION REQUIREMENTS

## 4.1 General Requirements

The database implementation must follow the approved Stage 5.2 SQL schema.

Do not independently create an alternative database architecture during implementation.

The actual physical object names, data types, relationships, and constraints must follow the approved schema.

## 4.2 Required Data Capabilities

The database must support the following logical data categories:

| Data Category | Purpose |
|---|---|
| Feature Usage Events | Historical feature usage records |
| Feature Execution Operations | Logical execution lifecycle records |
| Measurement Configuration | Versioned feature measurement rules |
| Daily Analytics | Daily usage aggregation |
| Monthly Analytics | Monthly usage aggregation |
| Historical Attribution | Event-time user, organization, and account context |
| Entitlement Context | Historical feature eligibility |
| Feature Metadata | Feature registry information |

Some of these may be implemented through existing structures, SQL views, or backend queries rather than separate physical tables.

## 4.3 Historical Preservation

All historical usage event records must be preserved.

Monthly usage must not be reset.

FUIM must not share the reset mechanism used by monthly consumable entitlements, such as AI credits.

The following historical context must remain identifiable:

- User.
- Organization.
- Account type.
- Feature.
- Entitlement status.
- Measurement version.
- Event timestamp.

## 4.4 Database Migration

Database changes must be delivered through version-controlled Supabase migration files.

Migration requirements:

- Follow existing migration naming conventions.
- Avoid modifying unrelated database structures.
- Avoid destructive changes.
- Preserve existing records.
- Include necessary constraints and indexes.
- Include RLS changes where approved.
- Include validation queries.
- Document rollback limitations.

Gemini must not apply database migrations automatically unless a separate implementation task explicitly authorizes that action.

## 4.5 Database Acceptance

Database implementation is accepted when:

1. Approved structures exist.
2. Foreign-key relationships are valid.
3. Indexes support the expected queries.
4. RLS matches the approved security model.
5. Historical records are preserved.
6. Event and operation records are distinguishable.
7. Idempotency constraints operate correctly.
8. Analytics can be reconciled against source records.

---

# 5. BACKEND EVENT TRACKING IMPLEMENTATION

## 5.1 Centralized Tracking Service

Implement one reusable backend tracking mechanism.

Its actual location and naming must follow the existing RevOS backend architecture.

The service must provide reusable capabilities for:

- Recording meaningful feature usage events.
- Starting execution operations.
- Completing execution operations.
- Recording failures.
- Recording cancellations.
- Resolving measurement rules.
- Validating feature attribution.
- Resolving user and organization context.
- Applying idempotency.

Avoid separate tracking implementations inside individual feature engines.

## 5.2 Backend Context Resolution

For each authoritative tracking request, the backend must establish:

| Context | Authoritative Source |
|---|---|
| User identity | Supabase Auth |
| Organization | UOAMS |
| Account type | PMS |
| Feature identity | EFME |
| Feature entitlement | EFME |
| Measurement configuration | Approved FUIM measurement configuration |
| Usage scope | Approved RevOS internal/customer context |

The frontend must not supply authoritative values for these fields.

## 5.3 Event Classification

Use the event types and counting rules established in Stage 2.

The tracking service must distinguish:

- Qualifying feature usage.
- Non-qualifying technical activity.
- Execution events.
- Completion events.
- Failure events.
- Other measurement events.

Do not count every technical event as meaningful usage.

## 5.4 Operation Lifecycle

Implement the operation lifecycle according to Stage 6:

```text
INITIATED
    |
    +------> SUCCESS
    |
    +------> FAILED
    |
    +------> CANCELLED
    |
    +------> ABANDONED
```

Enforce valid transitions.

Prevent duplicate operation completion.

Record appropriate timestamps.

Where applicable, calculate execution duration.

## 5.5 Idempotency

Implement a reliable idempotency mechanism.

The same logical event or operation request must not generate duplicate usage records due to:

- Network retries.
- Backend retries.
- Repeated client requests.
- Function timeouts.
- Duplicate completion requests.

Use the approved database constraints and backend logic.

## 5.6 Error Handling

Tracking errors must not silently corrupt business operation results.

The implementation must distinguish:

- Business execution failure.
- Usage tracking failure.
- Database persistence failure.
- Authorization failure.
- Invalid measurement configuration.
- Duplicate event submission.

Tracking failures must be observable through existing RevOS technical logging.

Where recovery is required, use the simplest reliable mechanism supported by the actual architecture.

## 5.7 Integration with Functional Engines

The tracking service must be integrated into the relevant backend execution paths.

The initial integration scope includes:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Value Engineering.
- Revenue Intelligence.
- Other features included in the approved 30-feature EFME scope.

Gemini must discover actual feature execution functions and determine appropriate tracking points.

Do not assume every feature has an identical execution pattern.

## 5.8 Feature Attribution

Record activity against the actual feature responsible for the operation.

Parent and child feature relationships must be preserved where relevant.

Do not create duplicate events simply to make parent-level analytics easier.

Parent-level aggregation belongs to the analytics layer.

---

# 6. ANALYTICS AND REPORTING IMPLEMENTATION

## 6.1 Centralized Calculation Architecture

Implement a shared analytics calculation layer.

All seven dashboard pages must use consistent calculation rules.

Do not implement KPI calculations independently in each React component.

## 6.2 Required Core KPIs

The analytics layer must support:

| KPI | Measurement |
|---|---|
| Total Usage Events | Qualifying event count |
| Total Feature Executions | Qualifying distinct logical operations |
| Active Users | Distinct qualifying users |
| Active Organizations | Distinct qualifying customer organizations |
| Active Features | Distinct features with qualifying activity |
| Successful Operations | Operations with SUCCESS status |
| Failed Operations | Operations with FAILED status |
| Operation Success Rate | Successful / eligible terminal operations |
| Average Operation Duration | Average eligible operation duration |
| Feature Usage per Active User | Qualifying feature usage / active users |
| Feature Adoption Rate | Adopting eligible users / eligible users |
| Usage Growth | Comparable period growth |
| Cumulative Usage | Historical qualifying usage to selected date |

The precise formulas and exclusions must follow Stage 2 and Stage 7.

## 6.3 Event and Operation Separation

Every reporting function must preserve the distinction between:

- Event count.
- Operation count.
- Successful operation count.
- Failed operation count.
- Active user count.

Do not use event count as a substitute for execution count.

## 6.4 Daily and Monthly Analytics

Implement the reporting structures required for:

- Daily usage.
- Monthly usage.
- Daily active users.
- Monthly active users.
- Feature usage trends.
- Organization usage trends.
- User usage trends.
- Historical cumulative usage.

For V1, prefer ordinary SQL views or backend queries where performance permits.

Materialized views or persistent aggregation tables should only be introduced when justified.

## 6.5 Adoption and Engagement

The adoption calculation must use the historically eligible population.

Conceptual formula:

```text
Feature Adoption Rate =
Eligible Users Who Used the Feature
/
Total Eligible Users
× 100
```

Users without entitlement must not be counted as non-adopters.

Engagement classifications must use configurable rules.

Feature-specific usage frequency must be considered where appropriate.

## 6.6 Historical Reporting

Historical analytics must use event-time context.

Changes to current:

- Account type.
- Organization hierarchy.
- Feature configuration.
- Entitlement.

Must not silently rewrite historical usage reports.

## 6.7 Data Completeness

The reporting layer must distinguish:

- Zero usage.
- Missing instrumentation.
- Partial data.
- Unavailable source data.
- Pending aggregation.

Do not present missing data as zero activity.

---

# 7. REPORTING API AND BACKEND INTERFACES

## 7.1 General Requirements

The frontend must retrieve analytics through secure backend reporting interfaces.

The implementation should follow existing RevOS API and Edge Function conventions.

The following are logical reporting capabilities, not prescribed function names.

## 7.2 Required Reporting Interfaces

| Interface | Dashboard |
|---|---|
| Usage Overview Analytics | P01 |
| Feature Usage Analytics | P02 |
| Organization Usage Analytics | P03 |
| User Usage Analytics | P04 |
| Feature Adoption Analytics | P05 |
| Historical Usage Analytics | P06 |
| Usage Event Search | P07 |
| Usage Filter Metadata | Shared |

## 7.3 Request Parameters

The reporting interfaces should support the relevant subset of:

- Start date.
- End date.
- Year.
- Month.
- Account type.
- Organization.
- Feature.
- Event type.
- Event result.
- Usage scope.
- Reporting timezone.
- Pagination.
- Sorting.

The backend must validate all parameters.

## 7.4 Response Requirements

Reporting responses should provide:

- Requested data.
- Applied filters.
- Reporting timezone.
- Generation timestamp.
- Data completeness status.
- Pagination metadata, where applicable.
- Structured error information.

Use existing RevOS response conventions where available.

## 7.5 Pagination

All potentially large datasets must use backend pagination.

In particular:

- Event Explorer.
- Organization rankings.
- User rankings.
- Feature detail records.

Do not retrieve the complete historical event ledger into the browser.

## 7.6 Authorization

All reporting interfaces must validate administrative access through UOAMS.

Do not rely on frontend role checks.

Do not trust user-supplied organization identifiers without authorization validation.

---

# 8. FRONTEND IMPLEMENTATION REQUIREMENTS

## 8.1 General Principles

Implement FUIM as an integrated RevOS dashboard module.

Reuse existing:

- Routing.
- Navigation.
- Page layouts.
- Theme tokens.
- Typography.
- Buttons.
- Cards.
- Tables.
- Charting libraries.
- Filter components.
- Modal and drawer components.
- Notification patterns.
- Loading indicators.

Do not introduce a separate visual design system.

## 8.2 Theme Integration

Use the existing RevOS theme system.

Previously established RevOS brand colors include:

**Light theme**

- Primary dark: #051c2c
- Secondary dark: #1b2f3e
- Accent: #00a3e0

**Dark theme**

- Primary background: #121416
- Secondary background: #1E2124
- Accent: #ED8936

These values are reference tokens.

If the actual project contains updated design tokens, reuse the existing implementation rather than hardcoding alternative colors.

All seven pages must work in the existing light and dark themes.

## 8.3 Navigation Integration

Add FUIM to the appropriate RevOS administrative navigation structure.

The navigation must:

- Follow existing menu conventions.
- Respect UOAMS authorization.
- Display only to authorized users.
- Support navigation across all seven pages.

Do not introduce a new administrative permission system.

## 8.4 Shared Page Layout

All seven pages should use a consistent structure:

1. Page title.
2. Page description.
3. Global filters.
4. KPI section, where applicable.
5. Main analytics visualization.
6. Detailed charts and tables.
7. Drill-down or detail interaction.

Follow the approved Stage 4 UI/UX design when available.

## 8.5 Global Filter Component

Implement a reusable global filter component.

It should support:

- Date range.
- Year.
- Month.
- Account type.
- Organization.
- Feature.
- Event type.
- Event result.
- Usage scope, where authorized.

The filter component must support page-specific visibility.

Filter state should be preserved when navigating between dashboard pages where appropriate.

## 8.6 Shared Components

Implement reusable components where appropriate:

- FUIMPageHeader.
- FUIMGlobalFilters.
- FUIMKPICard.
- FUIMTrendChart.
- FUIMBarChart.
- FUIMDonutChart.
- FUIMHeatmap.
- FUIMDataTable.
- FUIMRankingList.
- FUIMFeatureSelector.
- FUIMOrganizationSelector.
- FUIMUserSelector.
- FUIMEventDetail.
- FUIMOperationDetail.
- FUIMEmptyState.
- FUIMLoadingState.
- FUIMErrorState.
- FUIMDataCompletenessIndicator.

These are conceptual component names.

Use existing shared components if equivalent functionality already exists.

## 8.7 Charting

Use the existing charting library if the project already has one.

Do not introduce a second charting library without a clear reason.

Charts must support:

- Consistent units.
- Appropriate labels.
- Tooltips.
- Responsive layout.
- Empty states.
- Loading states.
- Dark and light themes.
- Accessible information presentation.

## 8.8 Data Loading

The frontend must:

- Request only the data required by the current page.
- Use backend pagination.
- Avoid unnecessary repeated requests.
- Display loading states.
- Handle errors.
- Distinguish zero usage from unavailable data.
- Preserve filters where appropriate.

Avoid fetching all seven pages' analytics simultaneously when only one page is displayed.

---

# 9. IMPLEMENTATION REQUIREMENTS FOR THE SEVEN DASHBOARD PAGES

## 9.1 FUIM-P01 – Usage Overview

Implement:

- Consolidated KPI cards.
- Daily usage heatmap.
- Usage trend chart.
- Feature ranking.
- Account-type distribution.
- Organization activity overview.

Interactions:

- Global filters.
- Heatmap tooltip.
- Heatmap date drill-down to P07.
- Feature selection to P02.
- Organization selection to P03.

## 9.2 FUIM-P02 – Feature Usage Analytics

Implement:

- Feature-level KPI cards.
- Feature usage ranking.
- Usage distribution.
- Feature usage trend.
- Event distribution.
- Execution performance.
- Feature detail.

Interactions:

- Feature selection.
- Period comparison.
- Event Explorer drill-down.

## 9.3 FUIM-P03 – Organization Usage Analytics

Implement:

- Organization KPI cards.
- Organization rankings.
- Organization comparisons.
- Feature utilization matrix.
- Organization usage trends.
- Organization detail.

Interactions:

- Organization selection.
- Feature drill-down.
- User-level drill-down where authorized.

## 9.4 FUIM-P04 – User Usage Analytics

Implement:

- User activity KPIs.
- User ranking.
- User usage trends.
- Feature utilization.
- User detail.

Interactions:

- User selection.
- Organization context.
- Feature drill-down.
- Event Explorer drill-down.

## 9.5 FUIM-P05 – Feature Adoption & Engagement

Implement:

- Adoption rate.
- Eligible population.
- Adopting users.
- Adoption classification.
- Engagement classification.
- Feature adoption matrix.
- Adoption trends.

Important:

If historical entitlement eligibility cannot be established reliably, display a data availability warning rather than a misleading adoption percentage.

## 9.6 FUIM-P06 – Usage Trends & Historical Analysis

Implement:

- Daily, monthly, and yearly usage trends.
- Cumulative usage.
- Month-over-month comparison.
- Year-over-year comparison.
- Feature growth analysis.
- Account-type historical analysis.

Cumulative usage must not reset monthly.

## 9.7 FUIM-P07 – Usage Event Explorer

Implement:

- Searchable event table.
- Date filters.
- User filters.
- Organization filters.
- Account-type filters.
- Feature filters.
- Event-type filters.
- Event-result filters.
- Operation ID search.
- Event detail view.
- Operation lifecycle detail.
- Authorized CSV export.

Use server-side pagination.

---

# 10. UOAMS, EFME, PMS AND AUTHENTICATION INTEGRATION

## 10.1 Supabase Auth

Supabase Auth remains the sole authentication mechanism.

FUIM must use the authenticated user context established by the existing application.

Do not introduce a separate login or authentication system.

## 10.2 UOAMS

UOAMS remains the authoritative source for:

- User-to-organization relationships.
- Organization hierarchy.
- Administrative visibility.
- Organization-level access.
- Backend authorization.

FUIM must reuse the existing backend-controlled authorization model.

Do not implement organization visibility through frontend-only logic.

## 10.3 EFME

EFME remains the authoritative source for:

- Feature registry.
- Feature identifiers.
- Feature definitions.
- Feature entitlement.
- Feature eligibility.

The FUIM implementation must cover the existing 30-feature scope.

Do not create a duplicate feature registry.

Do not assume additional spreadsheet entries outside the established 30-feature scope are included.

## 10.4 PMS

PMS remains the authoritative source for:

- Account types.
- Subscription plans.
- Commercial account status.

The supported categories are:

- Free.
- Paid.
- Super Paid.
- Enterprise.

Use actual database codes and relationships discovered during Stage 5.

Historical usage must retain event-time account context.

## 10.5 Integration Boundaries

FUIM is an observational intelligence system.

It must not:

- Modify subscription pricing.
- Change account types.
- Grant or revoke feature entitlements.
- Change user permissions.
- Modify organization hierarchy.
- Reset consumable entitlements.
- Change RevOS business execution logic.

Its purpose is to measure and report usage, not to control the commercial or operational behavior of RevOS.

---

# 11. CONSUMPTION & USAGE INTELLIGENCE SEPARATION

FUIM must remain distinct from the existing Consumption & Usage Intelligence functionality.

These two systems measure different things.

| Dimension | FUIM | Consumption & Usage Intelligence |
|---|---|---|
| Primary Purpose | Feature usage intelligence | Consumable entitlement monitoring |
| Measurement | Feature usage events and operations | Consumption units and quotas |
| Example | Pipeline Assessment executions | AI credits consumed |
| Historical Data | Permanently preserved usage records | Historical consumption records |
| Monthly Reset | No | Monthly quota counter resets |
| Primary Users | Authorized RevOS administrators | Users and administrators according to entitlement permissions |
| Main Output | Adoption, engagement, utilization, trends | Consumption, quota usage, remaining balance |

The systems may share user, organization, feature, and account-type dimensions.

However, their measurement logic and accounting records must remain separate.

Do not use FUIM usage event counts as a substitute for AI credit consumption.

---

# 12. SECURITY AND DATA GOVERNANCE

## 12.1 Administrative Access

FUIM is initially an internal administrative analytics module.

Access must be restricted to authorized administrators through UOAMS.

Do not expose the seven dashboards to ordinary customer users unless a separate product requirement is approved.

## 12.2 Backend Authorization

All analytics requests must validate the requester's authorization.

The implementation must not rely on:

- Hidden navigation items.
- Frontend role checks.
- Client-side organization filtering.
- User-supplied authorization claims without backend validation.

## 12.3 Database Security

Follow the approved Stage 5.2 security architecture.

All applicable tables must have the required RLS configuration.

Security-definer functions and service-role operations must be carefully reviewed.

## 12.4 Historical Record Protection

Usage events must be protected against accidental modification or deletion.

Operation lifecycle records may be updated only through approved backend transitions.

## 12.5 Personal and Business Data

FUIM should store and display only information required for usage intelligence.

Do not expose:

- Authentication credentials.
- API keys.
- Full AI prompts.
- Unnecessary customer documents.
- Sensitive business content.
- Unnecessary personal information.

---

# 13. FRONTEND AND BACKEND ERROR STATES

The implementation must provide consistent handling of the following situations:

| Situation | Expected UI Behavior |
|---|---|
| Loading analytics | Display loading indicator |
| No qualifying usage | Display zero-usage state |
| Feature not instrumented | Display instrumentation status |
| Missing historical data | Display data availability warning |
| Unauthorized access | Display access-denied state |
| Backend failure | Display controlled error message |
| Invalid filters | Display validation message |
| Partial data | Display partial-data indicator |
| No eligible population | Display N/A for adoption |
| Empty Event Explorer result | Display no matching events |

Do not use empty charts to conceal technical errors.

---

# 14. TESTING AND QUALITY ASSURANCE

## 14.1 Database Tests

Verify:

- Table and column definitions.
- Foreign-key relationships.
- Constraints.
- Indexes.
- RLS policies.
- Historical record preservation.
- Idempotency.
- Event-operation relationships.

## 14.2 Backend Tests

Verify:

- User authentication.
- Organization attribution.
- Account-type attribution.
- Entitlement validation.
- Feature identification.
- Measurement configuration.
- Event recording.
- Operation lifecycle.
- Duplicate protection.
- Retry behavior.
- Error handling.

## 14.3 Analytics Tests

Verify:

- Total usage.
- Execution counts.
- Active users.
- Active organizations.
- Active features.
- Success rates.
- Failure rates.
- Adoption rates.
- Engagement classifications.
- Cumulative usage.
- Period comparisons.

## 14.4 Frontend Tests

Verify:

- All seven pages render correctly.
- Global filters work.
- Cross-page navigation works.
- Charts render accurately.
- Tables support pagination.
- Event details display correctly.
- Operation details display correctly.
- Light and dark themes work.
- Responsive layouts work.
- Loading and error states work.

## 14.5 Integration Tests

Verify the complete flow:

```text
User Action
    |
    v
RevOS Functional Engine
    |
    v
Backend Execution
    |
    v
FUIM Event Tracking
    |
    v
Supabase Database
    |
    v
Analytics Calculation
    |
    v
Reporting Interface
    |
    v
FUIM Dashboard
```

At least one representative end-to-end test should be completed for each relevant functional engine.

## 14.6 Cross-Page Reconciliation

Verify that:

- P01 usage totals reconcile with P02 feature-level analytics.
- P03 organization totals reconcile with event attribution.
- P04 user totals reconcile with user attribution.
- P05 adoption calculations reconcile with historical eligibility.
- P06 cumulative totals reconcile with historical source records.
- P07 event details reconcile with the underlying event ledger.

All comparisons must use equivalent filters, measurement rules, and reporting timezones.

---

# 15. PERFORMANCE AND SCALABILITY

## 15.1 Initial Performance Targets

Use the following proposed V1 targets:

| Operation | Target |
|---|---:|
| Usage Overview retrieval | Within 3 seconds |
| Standard analytics page retrieval | Within 3 seconds |
| Feature analytics retrieval | Within 3 seconds |
| Organization analytics retrieval | Within 3 seconds |
| User analytics retrieval | Within 3 seconds |
| Event Explorer first page | Within 3 seconds |
| Historical analysis | Within 5 seconds |

These are targets for typical reporting requests, not guarantees.

## 15.2 Optimization Priorities

Prioritize:

1. Efficient database queries.
2. Appropriate indexes.
3. Server-side pagination.
4. Reusable analytics functions.
5. Avoidance of redundant calculations.
6. Limited response payloads.
7. Controlled caching.

Do not prematurely introduce complex infrastructure.

## 15.3 Future Scalability

If usage volume increases substantially, evaluate:

- Materialized views.
- Daily summary tables.
- Monthly summary tables.
- Background aggregation.
- Database partitioning.

These are future optimization options, not mandatory V1 requirements.

---

# 16. IMPLEMENTATION SEQUENCE

Implement FUIM in the following sequence.

## Phase 1 – Project Audit and Preparation

Tasks:

1. Inspect the existing RevOS source code.
2. Inspect frontend routing and navigation.
3. Inspect existing design components.
4. Inspect Supabase integration.
5. Inspect UOAMS.
6. Inspect EFME.
7. Inspect PMS.
8. Inspect feature execution paths.
9. Review the approved Stage 5 audit report.
10. Review the approved Stage 5.2 SQL schema.

Deliverable:

**FUIM Implementation Readiness and Reconciliation Report.**

No code modifications should occur during this phase.

## Phase 2 – Database Implementation

Tasks:

1. Finalize approved SQL migrations.
2. Create required structures.
3. Create approved indexes.
4. Configure RLS.
5. Implement approved functions and triggers.
6. Validate database relationships.
7. Test historical preservation.

Deliverable:

**FUIM Database Implementation and Validation Report.**

## Phase 3 – Backend Tracking Implementation

Tasks:

1. Implement the centralized tracking service.
2. Implement context resolution.
3. Implement event recording.
4. Implement operation lifecycle.
5. Implement idempotency.
6. Implement error handling.
7. Integrate representative functional engines.
8. Validate event and operation recording.

Deliverable:

**FUIM Backend Event Tracking Implementation Report.**

## Phase 4 – Analytics Implementation

Tasks:

1. Implement standardized KPI calculations.
2. Implement daily and monthly analytics.
3. Implement feature analytics.
4. Implement organization analytics.
5. Implement user analytics.
6. Implement adoption calculations.
7. Implement historical analytics.
8. Implement Event Explorer reporting.
9. Validate reporting calculations.

Deliverable:

**FUIM Analytics and Reporting Implementation Report.**

## Phase 5 – Frontend Dashboard Implementation

Tasks:

1. Integrate FUIM navigation.
2. Implement shared layout.
3. Implement global filters.
4. Implement shared components.
5. Implement P01.
6. Implement P02.
7. Implement P03.
8. Implement P04.
9. Implement P05.
10. Implement P06.
11. Implement P07.
12. Implement cross-page navigation.
13. Implement loading, empty, and error states.

Deliverable:

**FUIM Frontend Implementation Report.**

## Phase 6 – Integration and Testing

Tasks:

1. Integrate all seven dashboard pages.
2. Validate backend reporting.
3. Validate UOAMS authorization.
4. Validate EFME feature integration.
5. Validate PMS account-type integration.
6. Perform end-to-end tests.
7. Perform cross-page reconciliation.
8. Perform security tests.
9. Perform performance tests.

Deliverable:

**FUIM Integration and Testing Report.**

## Phase 7 – Final Release Preparation

Tasks:

1. Resolve identified defects.
2. Validate database migration status.
3. Confirm production environment configuration.
4. Confirm RLS and authorization.
5. Validate frontend routing.
6. Validate all dashboard pages.
7. Confirm historical analytics.
8. Produce final implementation documentation.

Deliverable:

**RevOS FUIM V1 Implementation Completion Report.**

---

# 17. CHANGE CONTROL AND EXISTING REVOS PROTECTION

FUIM must be implemented as an additive module wherever practical.

Do not unnecessarily refactor existing RevOS engines.

Do not modify existing business logic merely to simplify analytics implementation.

Any required change to an existing engine must be:

1. Identified.
2. Explained.
3. Justified.
4. Reviewed for regression risk.
5. Tested.

The implementation must preserve existing:

- Authentication.
- User management.
- Organization management.
- Feature entitlements.
- Subscription management.
- AI credit accounting.
- Business engine execution.
- Existing customer data.

Database migrations must not delete or overwrite existing records.

Existing deployment and GitHub Actions workflows should remain unchanged unless a documented technical dependency requires a modification.

---

# 18. IMPLEMENTATION COMPLETION CRITERIA

FUIM V1 is considered complete when the following conditions are satisfied.

## Database

- Approved schema implemented.
- Required indexes implemented.
- RLS validated.
- Historical records preserved.
- Event and operation relationships validated.

## Backend

- Centralized tracking service operational.
- Correct attribution implemented.
- Feature entitlement context validated.
- Measurement configuration applied.
- Operation lifecycle operational.
- Idempotency operational.
- Tracking failures observable.

## Analytics

- Standard KPI calculations operational.
- Daily and monthly analytics operational.
- Adoption and engagement calculations validated.
- Historical analysis operational.
- Data completeness supported.
- All reporting calculations reproducible.

## Frontend

- Seven dashboard pages implemented.
- Global filters operational.
- Shared components reused.
- Charts and tables functional.
- Drill-down operational.
- Event Explorer operational.
- CSV export operational where authorized.
- Light and dark themes supported.

## Integration and Security

- Supabase Auth integration validated.
- UOAMS integration validated.
- EFME integration validated.
- PMS integration validated.
- Backend authorization validated.
- No unauthorized data exposure.
- Existing RevOS functionality unaffected.

## Testing

- Database tests passed.
- Backend tests passed.
- Analytics tests passed.
- Frontend tests passed.
- Integration tests passed.
- Cross-page reconciliation passed.
- Security tests passed.

---

# 19. REQUIRED IMPLEMENTATION DOCUMENTATION

The implementation must produce the following technical documentation:

1. FUIM Architecture and Integration Summary.
2. Database Migration Inventory.
3. Database Validation Report.
4. Backend Event Tracking Service Documentation.
5. Functional Engine Instrumentation Inventory.
6. Analytics KPI and Calculation Catalogue.
7. Reporting API Documentation.
8. Frontend Component Inventory.
9. Dashboard Page Implementation Inventory.
10. Security and RLS Validation Report.
11. Testing and Reconciliation Report.
12. Deployment and Configuration Notes.
13. Outstanding Issues and Future Enhancements.

The documentation must reflect the actual implementation rather than simply repeat the conceptual specifications.

---

# 20. FINAL IMPLEMENTATION DIRECTIVE

RevOS FUIM must be implemented as a secure, centralized, and maintainable feature usage intelligence module integrated into the existing RevOS platform.

The implementation must preserve the architectural boundaries of UOAMS, EFME, PMS, Supabase Auth, and the existing functional engines.

The seven dashboard pages must share one consistent analytics calculation layer.

All historical usage records must be preserved.

Event counts must remain distinct from logical execution counts.

Adoption must be calculated against the historically eligible population.

Administrative reporting must be protected by backend authorization.

The implementation must remain practical and proportionate to the V1 requirements.

**The fundamental implementation objective is to build one reliable usage intelligence infrastructure that captures meaningful activity across RevOS, preserves its historical context, and makes that information available through seven integrated analytical dashboard pages.**