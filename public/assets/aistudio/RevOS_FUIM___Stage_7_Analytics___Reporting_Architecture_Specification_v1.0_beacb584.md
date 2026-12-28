# RevOS Feature Usage Intelligence & Monitoring (FUIM)
# Stage 7 – Analytics & Reporting Architecture Specification v1.0

---

# 1. Document Purpose

## 1.1 Objective

This document defines the analytics, calculation, aggregation, reporting, and data retrieval architecture for the RevOS Feature Usage Intelligence & Monitoring (FUIM) module.

The purpose of Stage 7 is to transform the historical usage events and execution operations collected through Stage 6 into reliable, consistent, and actionable usage intelligence.

The analytics architecture must support the seven FUIM dashboard pages:

1. Usage Overview.
2. Feature Usage Analytics.
3. Organization Usage Analytics.
4. User Usage Analytics.
5. Feature Adoption & Engagement.
6. Usage Trends & Historical Analysis.
7. Usage Event Explorer.

The architecture must provide consistent measurement definitions, reliable historical reporting, appropriate aggregation methods, and secure access to usage information.

## 1.2 Core Objectives

The analytics architecture must enable RevOS administrators to understand:

- How frequently each RevOS feature is being used.
- Which features receive the highest and lowest usage.
- How feature usage changes over time.
- Which organizations use RevOS most actively.
- Which users are the most active.
- How usage differs across Free, Paid, Super Paid, and Enterprise accounts.
- Which features have achieved meaningful adoption.
- Which features show weak or declining engagement.
- How many feature executions succeed or fail.
- How RevOS usage patterns evolve over time.
- Whether recorded usage is consistent with the applicable feature measurement rules.

## 1.3 Relationship with Previous Stages

| Stage | Responsibility | Stage 7 Dependency |
|---|---|---|
| Stage 1 | Master Architecture & Functional Design | Overall FUIM requirements |
| Stage 2 | Feature Usage Classification & Measurement | Authoritative measurement definitions |
| Stage 3 | Dashboard Information Architecture | Reporting requirements |
| Stage 4 | Dashboard UI/UX Design | Presentation and interaction requirements |
| Stage 5 | Database Architecture & Schema Reconciliation | Verified source data structures |
| Stage 5.2 | SQL Schema Design & Migration Preparation | Approved physical database schema |
| Stage 6 | Backend Event Tracking Architecture | Reliable event and operation records |
| Stage 7 | Analytics & Reporting Architecture | Current deliverable |
| Stage 8 | Implementation & Integration Specification | Detailed implementation requirements |
| Stage 9 | Master Implementation Prompt | Consolidated Gemini implementation instructions |

Stage 7 must use the measurement rules from Stage 2 and the actual event and operation structures approved through Stages 5.2 and 6.

---

# 2. Analytics Architecture Principles

## 2.1 Single Source of Measurement Truth

All seven dashboard pages must use a consistent analytics calculation layer.

For example, the definition of feature usage displayed on the Usage Overview page must be identical to the definition used on the Feature Usage Analytics page.

The same applies to:

- Active users.
- Active organizations.
- Execution counts.
- Success rates.
- Failure rates.
- Adoption rates.
- Engagement classifications.

Do not implement independent calculations for the same KPI in different frontend components.

## 2.2 Event-Level and Operation-Level Analytics

The analytics architecture must maintain a strict distinction between usage events and logical execution operations.

### Event-level analytics

Measures individual recorded usage events.

Examples:

- Number of qualifying usage events.
- Number of feature access events.
- Number of qualifying creation events.
- Number of completion events.

### Operation-level analytics

Measures logical business operations.

Examples:

- Number of feature executions.
- Number of successful operations.
- Number of failed operations.
- Average execution duration.
- Operation success rate.

One logical operation may generate several events.

Therefore:

**Event count must never be treated as equivalent to execution count.**

For example:

| Recorded Activity | Event Count | Execution Count |
|---|---:|---:|
| One execution initiation | 1 | 0 until counted under the defined execution rule |
| One completion event | 1 | 1 completed operation |
| One execution with three lifecycle events | 3 | 1 operation |

The final counting rules must follow Stage 2 and the approved Stage 6 implementation.

## 2.3 Historical Accuracy

All historical reporting must use the context applicable when the usage occurred.

This includes:

- Event timestamp.
- User identity.
- Organization attribution.
- Account type.
- Feature identity.
- Entitlement context.
- Measurement version.
- Usage scope.

Historical reports must not silently change because a user changes subscription plan or organization.

## 2.4 Consistent Time Calculations

All timestamps should be stored in UTC.

Analytics must support an explicitly selected reporting timezone.

The reporting timezone must be applied consistently to:

- Daily aggregation.
- Monthly aggregation.
- Historical trends.
- Heatmap dates.
- Date-range filters.
- Event Explorer timestamps.

Where organization-specific timezones are available, the architecture may support organization-local reporting in a later extension.

For V1, use one clearly defined platform reporting timezone, unless the existing RevOS architecture already provides a different established convention.

## 2.5 Backend-Centered Calculations

All authoritative KPI calculations and reporting queries must be performed through trusted backend services, authorized SQL views, or other approved reporting mechanisms.

The frontend should primarily:

- Display returned analytics.
- Apply permitted filters.
- Present charts and tables.
- Support navigation and drill-down.
- Display loading, empty, and error states.

The frontend must not become the authoritative source of business measurement calculations.

## 2.6 Practical V1 Architecture

The preferred V1 approach is:

1. Preserve raw events and operations.
2. Use reusable SQL views or backend queries.
3. Introduce daily and monthly aggregation only where useful.
4. Avoid unnecessary data duplication.
5. Introduce materialized views only when performance justifies them.

Do not build a complex data warehouse or external analytics infrastructure for the initial version.

---

# 3. Overall Analytics Architecture

## 3.1 Logical Architecture

The analytics architecture consists of five layers.

### Layer 1 – Source Data

The source data is generated through Stage 6.

It includes:

- Feature usage events.
- Feature execution operations.
- Feature measurement configurations.
- User and organization attribution.
- Historical entitlement context.
- Feature registry information.
- Account-type information.

### Layer 2 – Data Validation and Normalization

This layer ensures that the source records are suitable for reporting.

Responsibilities include:

- Validating event classification.
- Excluding non-qualifying technical events.
- Applying measurement versions.
- Resolving event and operation relationships.
- Applying historical attribution.
- Handling late-arriving records.
- Identifying duplicate records.
- Applying internal/customer usage scope.

### Layer 3 – Analytics Calculation

This layer calculates:

- Event counts.
- Execution counts.
- Active users.
- Active organizations.
- Success and failure rates.
- Feature utilization.
- Adoption rates.
- Engagement classifications.
- Period-over-period changes.
- Historical cumulative usage.

### Layer 4 – Reporting Interface

This layer provides reusable reporting functions and queries for the seven dashboard pages.

### Layer 5 – FUIM Dashboard

The frontend displays the analytics through:

- KPI cards.
- Charts.
- Tables.
- Rankings.
- Heatmaps.
- Filters.
- Drill-down views.
- Detailed event records.

## 3.2 Logical Data Flow

```text
RevOS Functional Engines
          |
          v
FUIM Event Tracking Service
          |
          v
Feature Usage Events
Feature Execution Operations
          |
          v
Data Validation and Normalization
          |
          v
Analytics Calculation Layer
          |
          v
Authorized Reporting Interface
          |
          v
FUIM Dashboard
    |
    +---- P01 Usage Overview
    +---- P02 Feature Usage Analytics
    +---- P03 Organization Usage Analytics
    +---- P04 User Usage Analytics
    +---- P05 Feature Adoption & Engagement
    +---- P06 Historical Analysis
    +---- P07 Usage Event Explorer
```

## 3.3 Shared Analytics Calculation Layer

Create one reusable analytics calculation architecture.

It should centralize:

- Measurement rule application.
- Date-range interpretation.
- Event classification.
- Operation counting.
- Unique user calculations.
- Unique organization calculations.
- Account-type segmentation.
- Feature attribution.
- Adoption calculations.
- Historical comparison calculations.

The actual implementation may use SQL views, database functions, authorized Edge Functions, or a combination of these.

The exact approach must be determined from the approved database architecture.

---

# 4. Global Analytics Filters

All seven dashboard pages should use a consistent global filtering framework.

## 4.1 Standard Filters

| Filter | Description | Expected Behavior |
|---|---|---|
| Date Range | Select reporting period | Filters data by event or operation timestamp |
| Year | Select calendar year | Supports historical analysis |
| Month | Select calendar month | Supports monthly analysis |
| Account Type | Free, Paid, Super Paid, Enterprise | Filters historical account-type context |
| Organization | Select organization | Filters usage attributed to the selected organization |
| Feature | Select one or multiple features | Filters usage by feature |
| Event Type | Select event classification | Filters event-level reporting |
| Event Result | Select event outcome | Filters event-level outcomes |
| Usage Scope | Customer or Internal, where authorized | Separates customer activity from internal testing |

Not every filter must be displayed on every page.

The global filter component should support page-specific visibility.

## 4.2 Filter Interaction

When a user changes a global filter:

1. The filter state is updated.
2. The relevant analytics request is submitted.
3. The backend applies the filter.
4. The dashboard updates its KPI cards, charts, and tables.
5. Existing drill-down context is preserved where appropriate.

Filters must not be applied only to the frontend presentation of an already incomplete dataset.

## 4.3 Filter Dependencies

Some filters depend on others.

Examples:

- Organization selection may determine the available users.
- Feature selection may determine relevant event types.
- Account-type selection may affect the organization population.
- Date-range selection determines the applicable historical reporting periods.

The backend must validate filter combinations.

## 4.4 Filter Persistence

Where practical, filter selections should remain consistent when navigating between dashboard pages.

For example:

If an administrator selects:

- January 2026.
- Enterprise accounts.
- A particular organization.

And then navigates from Usage Overview to Feature Usage Analytics, those filters should remain applied.

## 4.5 Authorization-Aware Filtering

The backend must determine which organizations and users an administrator is authorized to inspect.

The frontend must not be allowed to retrieve unauthorized organization or user data simply by changing filter parameters.

Reuse UOAMS authorization rules.

---

# 5. Standard KPI Definitions and Calculation Framework

This section establishes the logical KPI definitions for FUIM.

Where Stage 2 has already defined a more specific measurement rule, Stage 2 takes precedence.

## 5.1 Total Usage Events

**Definition:**

The total number of qualifying feature usage events within the selected reporting period.

Conceptual calculation:

```text
Total Usage Events =
COUNT(Qualifying Usage Events)
```

Exclude:

- Non-qualifying technical events.
- Duplicate events.
- Events outside the selected reporting period.
- Internal events when the reporting scope is Customer.
- Events that do not qualify under the applicable measurement configuration.

Do not automatically count every recorded event as meaningful usage.

## 5.2 Total Feature Executions

**Definition:**

The total number of logical feature execution operations that qualify under the Stage 2 measurement rules.

Conceptual calculation:

```text
Total Feature Executions =
COUNT(DISTINCT Qualifying Operation IDs)
```

The exact treatment of initiated, completed, failed, and cancelled operations must follow the approved measurement definition.

Where useful, report initiated operations and terminal outcomes separately.

## 5.3 Active Users

**Definition:**

The number of distinct users who generated at least one qualifying usage event or operation within the reporting period.

Conceptual calculation:

```text
Active Users =
COUNT(DISTINCT User ID)
```

The qualification rule must be consistent across all pages.

A user who only generates technical background activity must not automatically be considered an active user.

## 5.4 Active Organizations

**Definition:**

The number of distinct customer organizations with at least one qualifying usage event or operation within the reporting period.

Conceptual calculation:

```text
Active Organizations =
COUNT(DISTINCT Organization ID)
```

Personal-account activity must be handled separately from enterprise organization activity.

Do not count a personal account as an enterprise organization merely because it has an organization-like internal identifier.

## 5.5 Active Features

**Definition:**

The number of distinct features with qualifying usage during the reporting period.

Conceptual calculation:

```text
Active Features =
COUNT(DISTINCT Feature ID)
```

A feature is active only if it meets its applicable usage qualification rule.

## 5.6 Successful Operations

**Definition:**

The number of logical operations reaching the SUCCESS state.

```text
Successful Operations =
COUNT(Operations WHERE Status = SUCCESS)
```

## 5.7 Failed Operations

**Definition:**

The number of logical operations reaching the FAILED state.

```text
Failed Operations =
COUNT(Operations WHERE Status = FAILED)
```

## 5.8 Operation Success Rate

Recommended calculation:

```text
Operation Success Rate =
Successful Operations
/
(Successful Operations + Failed Operations)
× 100
```

Cancelled and abandoned operations should be reported separately and excluded from this denominator in the default calculation.

However, if Stage 2 defines another success-rate methodology, that methodology takes precedence.

If there are no eligible terminal operations, display N/A rather than 0%.

## 5.9 Average Operation Duration

```text
Average Operation Duration =
SUM(Duration of Eligible Completed Operations)
/
COUNT(Eligible Completed Operations)
```

The default calculation should use successful operations unless the reporting metric explicitly includes failed operations.

Display the unit consistently, preferably seconds or minutes depending on the operation duration.

## 5.10 Feature Usage per Active User

```text
Feature Usage per Active User =
Qualifying Feature Usage Count
/
Distinct Active Users
```

This helps distinguish broad adoption from intensive use by a small number of users.

## 5.11 Usage Growth Rate

For a current period and a comparable previous period:

```text
Usage Growth Rate =
(Current Period Usage - Previous Period Usage)
/
Previous Period Usage
× 100
```

If the previous period has zero usage, do not display an artificial percentage.

Instead, display:

- New activity.
- No comparable baseline.
- N/A.

## 5.12 Cumulative Usage

```text
Cumulative Usage =
SUM(Qualifying Usage Events)
from the defined historical start date
through the selected reporting date
```

Cumulative usage must be calculated from preserved historical records.

It must not reset at the end of each month.

---

# 6. Page 1 – Usage Overview Analytics

## 6.1 Purpose

Provide a consolidated overview of RevOS feature usage and platform activity.

This is the primary entry point for administrators.

## 6.2 KPI Cards

Recommended KPI cards:

| KPI | Calculation |
|---|---|
| Total Usage Events | Qualifying event count |
| Total Feature Executions | Qualifying distinct operation count |
| Active Users | Distinct qualifying users |
| Active Organizations | Distinct qualifying customer organizations |
| Active Features | Distinct features with qualifying usage |
| Operation Success Rate | Successful operations / eligible terminal operations |

The final card set should follow the approved Stage 4 UI/UX design.

## 6.3 Usage Activity Heatmap

The heatmap should display daily usage activity.

Each cell represents one calendar date.

The default measure should be qualifying usage activity as defined by Stage 2.

Suggested intensity bands:

| Intensity | Qualifying Activity |
|---|---:|
| Level 0 | 0 |
| Level 1 | 1–5 |
| Level 2 | 6–20 |
| Level 3 | 21–50 |
| Level 4 | 51+ |

These are initial configurable values, not fixed business rules.

The heatmap should support:

- Year selection.
- Month selection where applicable.
- Account type.
- Organization.
- Feature.
- Event type.

### Tooltip Information

When hovering over a date, display:

- Date.
- Qualifying usage event count.
- Unique active users.
- Distinct active features.
- Qualifying execution operations.

The event count and operation count must remain separate.

### Drill-Down

Clicking a date should navigate to Page 7 with the selected date and existing filters applied.

## 6.4 Usage Trend Chart

Recommended measures:

- Daily usage events.
- Daily execution operations.
- Daily active users.

Support daily, weekly, and monthly display intervals where practical.

The chart must use consistent date grouping and timezone rules.

## 6.5 Feature Usage Ranking

Display the most frequently used features.

Recommended columns:

- Feature name.
- Usage count.
- Execution count.
- Active users.
- Usage share.

Allow navigation to Page 2.

## 6.6 Account Type Distribution

Display usage distribution across:

- Free.
- Paid.
- Super Paid.
- Enterprise.

The account type must reflect the event-time account context.

Do not use the user's current PMS account type to reclassify historical usage.

## 6.7 Organization Activity Overview

Display the organizations with the highest qualifying usage.

Allow navigation to Page 3.

---

# 7. Page 2 – Feature Usage Analytics

## 7.1 Purpose

Provide detailed usage analytics for each RevOS feature.

## 7.2 Feature-Level KPIs

For the selected feature:

- Total qualifying usage.
- Total execution operations.
- Active users.
- Active organizations.
- Successful operations.
- Failed operations.
- Success rate.
- Average execution duration, where applicable.

## 7.3 Feature Ranking

Rank features using configurable metrics:

- Usage event count.
- Execution count.
- Active users.
- Active organizations.
- Usage growth.

Do not combine these different measurements into one unexplained ranking score.

## 7.4 Feature Usage Distribution

Show the relative usage contribution of each feature.

```text
Feature Usage Share =
Feature Qualifying Usage
/
Total Qualifying Usage Across Selected Features
× 100
```

The numerator and denominator must use the same measurement definition.

## 7.5 Feature Activity Trend

Display the selected feature's usage over time.

Support comparison with:

- Previous period.
- Previous month.
- Previous year, where sufficient history exists.

## 7.6 Feature Event Distribution

Display the distribution of relevant event types.

For example:

- Access.
- View.
- Create.
- Execute.
- Complete.
- Update.
- Export.

Only event types applicable to the selected feature should be included.

## 7.7 Feature Performance

For features with measurable execution operations, display:

- Successful executions.
- Failed executions.
- Cancelled executions.
- Abandoned executions.
- Average duration.

Do not show operation-performance KPIs for features that do not have a meaningful execution lifecycle.

## 7.8 Feature Detail

Selecting a feature should display its detailed analytics and provide navigation to Page 7.

---

# 8. Page 3 – Organization Usage Analytics

## 8.1 Purpose

Analyze how customer organizations use RevOS.

## 8.2 Organization-Level KPIs

For the selected organization:

- Total qualifying usage.
- Total execution operations.
- Active users.
- Active features.
- Successful operations.
- Failed operations.
- Operation success rate.

## 8.3 Organization Ranking

Rank organizations using:

- Qualifying usage.
- Execution operations.
- Active users.
- Feature utilization.
- Usage growth.

Avoid using usage volume alone as an indication of customer value or subscription performance.

## 8.4 Organization Comparison

Support comparisons between selected organizations.

Recommended comparison dimensions:

- Total usage.
- Active users.
- Active features.
- Usage per active user.
- Feature adoption.
- Execution success rate.

## 8.5 Organization Feature Utilization Matrix

Provide a matrix:

| Organization | GTMOS | Lead Qualification | Pipeline Assessment | Value Engineering |
|---|---:|---:|---:|---:|
| Organization A | Usage | Usage | Usage | Usage |
| Organization B | Usage | Usage | Usage | Usage |

The actual feature list must come from EFME.

Each cell should display an appropriate usage measure.

Avoid treating a feature as unused if the organization was not entitled to use it.

## 8.6 Organization Detail

Selecting an organization should display:

- Organization usage trend.
- Active users.
- Feature utilization.
- Account-type context.
- Historical activity.
- Operation outcomes.

The organization relationship must follow the event-time attribution rules.

Current organizational hierarchy may be used for a current organizational view, but it must not silently rewrite historical attribution.

---

# 9. Page 4 – User Usage Analytics

## 9.1 Purpose

Analyze individual user activity across RevOS.

## 9.2 User-Level KPIs

For the selected user:

- Total qualifying usage.
- Total execution operations.
- Distinct features used.
- Active days.
- Successful operations.
- Failed operations.
- Last qualifying activity.

## 9.3 User Ranking

Support rankings based on:

- Qualifying usage.
- Execution operations.
- Distinct features used.
- Active days.

Clearly identify the selected ranking measure.

## 9.4 User Usage Trend

Display the user's activity over time.

Support:

- Daily usage.
- Weekly usage.
- Monthly usage.

## 9.5 User Feature Utilization

Display which RevOS features the user has used.

The feature list must be based on actual feature registry data.

## 9.6 User Detail

Provide:

- User identifier.
- Relevant organization context.
- Historical account-type context.
- Feature usage distribution.
- Activity trend.
- Operation outcomes.

Personal data must be limited to what is necessary for authorized administration.

Do not expose sensitive information through analytics.

---

# 10. Page 5 – Feature Adoption & Engagement Analytics

## 10.1 Purpose

Measure whether eligible users and organizations are actually adopting and regularly using RevOS features.

This page is particularly important because raw usage volume alone cannot establish adoption.

A feature with high execution volume may still have low adoption if only a small portion of eligible users use it.

## 10.2 Adoption Measurement

The adoption calculation must use an eligible population.

Conceptual formula:

```text
Feature Adoption Rate =
Distinct Eligible Users Who Used the Feature
/
Distinct Eligible Users
× 100
```

The denominator must include only users who were entitled and eligible to use the feature during the applicable measurement period.

Users without entitlement must not be classified as non-adopters.

### Historical Eligibility

The eligibility calculation must use historical entitlement context.

If historical entitlement records are unavailable, the dashboard must clearly identify the limitation rather than presenting an inaccurate adoption percentage.

## 10.3 Organization Adoption

An organization-level adoption metric may be calculated as:

```text
Organization Feature Adoption =
Eligible Organizations Using the Feature
/
Eligible Organizations
× 100
```

This metric must use an appropriately defined eligible organization population.

Do not assume every customer organization is entitled to every feature.

## 10.4 Adoption Classification

Recommended configurable adoption classifications:

| Classification | Adoption Rate |
|---|---:|
| High Adoption | 75% or higher |
| Moderate Adoption | 40% to below 75% |
| Low Adoption | Above 0% to below 40% |
| No Adoption | 0% |

These are proposed initial thresholds.

They should be configurable and should not be presented as universal product benchmarks.

## 10.5 Engagement Frequency

Measure how frequently users engage with a feature.

Possible metrics:

- Usage events per active user.
- Execution operations per active user.
- Active days per user.
- Average days between qualifying activities.

The applicable usage unit must follow Stage 2.

## 10.6 Engagement Classification

Recommended initial classifications:

| Classification | Proposed Rule |
|---|---|
| Highly Engaged | Qualifying activity on at least 8 distinct days per month |
| Moderately Engaged | Qualifying activity on 3–7 distinct days per month |
| Lightly Engaged | Qualifying activity on 1–2 distinct days per month |
| Not Engaged | No qualifying activity during the period |

These thresholds are proposed defaults.

They must be configurable and may need feature-specific adjustments.

For example, a feature designed for quarterly strategic assessments should not be evaluated using the same engagement frequency as a frequently used operational feature.

## 10.7 Feature Adoption Matrix

Display:

| Feature | Eligible Users | Adopting Users | Adoption Rate | Engagement Level |
|---|---:|---:|---:|---|
| Feature A | Count | Count | % | Classification |
| Feature B | Count | Count | % | Classification |

## 10.8 Adoption Trend

Display how adoption changes over time.

The system must distinguish:

- New adoption.
- Continued adoption.
- Reduced engagement.
- No adoption.

The exact cohort and eligibility methodology must be documented before implementing advanced adoption trends.

For V1, period-based adoption is sufficient.

---

# 11. Page 6 – Usage Trends & Historical Analysis

## 11.1 Purpose

Provide historical visibility into RevOS usage and its development over time.

## 11.2 Historical Usage Trend

Display:

- Daily usage.
- Monthly usage.
- Yearly usage.

Support historical comparison across selected periods.

## 11.3 Cumulative Usage

Display cumulative historical usage.

Example:

| Month | Monthly Usage | Cumulative Usage |
|---|---:|---:|
| January | 100 | 100 |
| February | 150 | 250 |
| March | 200 | 450 |
| April | 180 | 630 |

Cumulative usage must preserve historical activity.

It must never reset at the end of a month.

## 11.4 Month-over-Month Comparison

```text
MoM Growth =
(Current Month Usage - Previous Month Usage)
/
Previous Month Usage
× 100
```

If the previous month has zero usage, show N/A or a new-activity indicator.

## 11.5 Year-over-Year Comparison

```text
YoY Growth =
(Current Period Usage - Equivalent Previous Year Usage)
/
Equivalent Previous Year Usage
× 100
```

Comparisons must use equivalent reporting periods and timezone definitions.

## 11.6 Feature Growth Analysis

Show how usage changes for individual features.

Recommended dimensions:

- Current usage.
- Previous-period usage.
- Absolute change.
- Percentage change.
- Active user change.

## 11.7 Account Type Historical Analysis

Show historical usage trends by account type.

The classification must use event-time account-type snapshots.

If account types or plan definitions have changed historically, the reporting layer must preserve the original classification or use an explicitly documented normalization rule.

## 11.8 Data Completeness

The system must distinguish:

- No usage recorded.
- Feature not instrumented.
- Historical records unavailable.
- Data collection interrupted.
- Reporting data not yet updated.

A missing data period must not automatically be displayed as zero usage.

---

# 12. Page 7 – Usage Event Explorer

## 12.1 Purpose

Provide detailed access to recorded FUIM usage events for authorized investigation.

This page is the operational inspection interface for the event ledger.

## 12.2 Search and Filtering

Support filtering by:

- Date range.
- User.
- Organization.
- Account type.
- Feature.
- Event type.
- Event result.
- Operation ID.
- Usage scope.

All filters must be validated by the backend.

## 12.3 Event List

Recommended columns:

| Column | Description |
|---|---|
| Event Timestamp | Time the event occurred |
| Event ID | Unique event identifier |
| User | Attributed user |
| Organization | Attributed organization |
| Account Type | Historical account type |
| Feature | Registered feature |
| Event Type | Event classification |
| Event Result | Event outcome |
| Operation ID | Related logical operation |
| Usage Scope | Internal or customer |
| Source Module | Originating RevOS module |

## 12.4 Event Detail

Selecting an event should display:

- Event identifier.
- Event timestamp.
- Recording timestamp.
- User identifier.
- Organization identifier.
- Account type snapshot.
- Feature identifier.
- Event type.
- Event result.
- Operation reference.
- Measurement version.
- Entitlement context.
- Source module.
- Approved metadata.

## 12.5 Operation Detail

Where an event is associated with an operation, the interface should allow the administrator to inspect the operation lifecycle.

For example:

```text
Operation Initiated
        |
        v
Execution Event
        |
        v
Completion Event
        |
        v
Operation Status: SUCCESS
```

The interface must not imply that each lifecycle event represents an independent feature execution.

## 12.6 Pagination

The Event Explorer must use backend pagination.

Do not retrieve the complete historical event ledger into the browser.

Support:

- Page size.
- Next and previous pages.
- Sorting by timestamp.
- Filtered searches.
- Appropriate query limits.

## 12.7 Export

Where permitted by the existing authorization model, provide CSV export of filtered event records.

Export must:

- Respect the current filters.
- Respect UOAMS authorization.
- Exclude prohibited metadata.
- Avoid exposing unnecessary personal or sensitive information.

---

# 13. Daily and Monthly Aggregation Architecture

## 13.1 Objective

Provide efficient aggregation for dashboard queries without losing the underlying historical event records.

## 13.2 Daily Aggregation

The daily analytics layer should support:

- Daily qualifying usage event count.
- Daily execution operation count.
- Daily successful operation count.
- Daily failed operation count.
- Daily active users.
- Daily active organizations.
- Daily active features.

The aggregation must support the global filters where applicable.

## 13.3 Monthly Aggregation

The monthly analytics layer should support:

- Monthly qualifying usage.
- Monthly execution operations.
- Monthly active users.
- Monthly active organizations.
- Monthly active features.
- Monthly feature adoption.
- Monthly engagement classifications.

## 13.4 Aggregation Source

The preferred source is the approved event and operation ledger.

Aggregation must not become the only retained record of usage.

The original event and operation records must remain available for historical investigation and recalculation.

## 13.5 Aggregation Implementation Options

Evaluate the following options.

### Option A – Direct SQL Queries and Views

Use ordinary views or backend queries over the source event and operation records.

Advantages:

- Simple architecture.
- No duplicated historical data.
- Easy reconciliation.
- Suitable for V1 when volume permits.

Limitations:

- Large historical datasets may increase query time.

### Option B – Materialized Views

Use materialized views for frequently requested aggregate datasets.

Advantages:

- Faster reporting.
- Reduced repeated calculation.

Limitations:

- Requires refresh management.
- Results may temporarily lag behind source records.
- Filtering flexibility may be limited.

### Option C – Persistent Aggregation Tables

Use dedicated daily or monthly summary tables.

Advantages:

- Flexible reporting.
- Predictable query performance.
- Suitable for high-volume analytics.

Limitations:

- More complex maintenance.
- Requires correction and recalculation logic.
- Introduces consistency risks if not carefully managed.

### V1 Recommendation

Start with ordinary SQL views or backend queries.

Introduce materialized views or summary tables only when measured query performance demonstrates a need.

Do not create all three aggregation approaches simultaneously.

## 13.6 Late-Arriving Events

An event may be recorded after the actual operation occurred.

For example:

- A backend retry delays event persistence.
- A long-running operation completes later.
- A recovery process records a previously missing event.

The analytics layer must use the event timestamp for historical reporting rather than simply the recording timestamp.

Where aggregated data is used, late-arriving events must trigger appropriate recalculation or refresh.

## 13.7 Corrections

If an event or operation requires correction, the analytics layer must follow the approved correction mechanism.

Historical results must remain reproducible.

Do not silently alter aggregate data without preserving the correction or recalculation logic.

---

# 14. Historical and Dimensional Analytics

## 14.1 Feature Dimension

Use the EFME feature registry as the authoritative feature dimension.

The analytics layer should retrieve:

- Feature ID.
- Feature name.
- Feature category.
- Parent feature.
- Feature status.
- Other reporting attributes available in EFME.

Historical feature naming changes should not make historical reports unintelligible.

## 14.2 User Dimension

Use existing Supabase Auth and UOAMS identity structures.

Only retrieve user information required for authorized reporting.

## 14.3 Organization Dimension

Use UOAMS as the authoritative organization and hierarchy source.

Preserve event-time organization attribution.

Historical organizational roll-up must use effective-dated hierarchy or an approved snapshot mechanism where necessary.

## 14.4 Account Type Dimension

Use PMS as the authoritative source.

Historical reporting must retain the account type applicable at the time of the recorded usage.

## 14.5 Entitlement Dimension

Use EFME as the authoritative source.

Historical eligibility must be used for adoption calculations.

## 14.6 Measurement Dimension

Use the approved measurement configuration.

Every usage calculation must be traceable to the measurement version applied to the source records.

---

# 15. Analytics Data Retrieval Architecture

## 15.1 General Requirements

The seven dashboard pages should consume reusable reporting interfaces.

The frontend must not independently query raw tables and reconstruct complex analytics.

The backend should provide consistent data contracts for each reporting function.

## 15.2 Logical Reporting Interfaces

The following are conceptual interfaces, not prescribed Edge Function names.

| Logical Interface | Purpose |
|---|---|
| Usage Overview Analytics | Page 1 KPIs, heatmap, trends, rankings |
| Feature Usage Analytics | Page 2 feature-level metrics |
| Organization Usage Analytics | Page 3 organization metrics |
| User Usage Analytics | Page 4 user metrics |
| Feature Adoption Analytics | Page 5 adoption and engagement |
| Historical Usage Analytics | Page 6 historical trends |
| Usage Event Search | Page 7 event listing and detail |
| Usage Filter Metadata | Available features, account types, organizations, event types |

The final API and Edge Function naming conventions must follow the actual RevOS backend architecture.

## 15.3 Standard Request Structure

Conceptual request:

```typescript
interface FUIMAnalyticsRequest {
  startDate?: string;
  endDate?: string;

  year?: number;
  month?: number;

  accountTypes?: string[];
  organizationIds?: string[];
  featureIds?: string[];

  eventTypes?: string[];
  eventResults?: string[];

  usageScope?: "CUSTOMER" | "INTERNAL";

  reportingTimezone?: string;

  page?: number;
  pageSize?: number;
}
```

The actual API contract must follow existing RevOS conventions.

The backend must validate all supplied parameters.

## 15.4 Standard Response Structure

Conceptual response:

```typescript
interface FUIMAnalyticsResponse<T> {
  success: boolean;

  data: T;

  metadata: {
    startDate?: string;
    endDate?: string;

    reportingTimezone?: string;

    generatedAt: string;

    dataCompleteness:
      | "COMPLETE"
      | "PARTIAL"
      | "UNAVAILABLE";
  };

  error?: {
    code: string;
    message: string;
  };
}
```

The exact response contract should be consistent with existing RevOS API conventions.

## 15.5 Pagination

All potentially large datasets must use server-side pagination.

This particularly applies to:

- Event Explorer.
- User ranking.
- Organization ranking.
- Feature detail lists.

## 15.6 Caching

Caching may be used for:

- Feature registry metadata.
- Filter options.
- Historical summary datasets.
- Frequently requested overview KPIs.

However:

- Authorization must be validated before returning cached data.
- Cache keys must include relevant filter and authorization context.
- Newly recorded events must not create misleadingly stale results.
- Sensitive user-level data must not be shared across unauthorized users.

For V1, use simple caching only where existing RevOS infrastructure supports it.

---

# 16. Data Quality and Reconciliation

## 16.1 Purpose

The analytics layer must provide confidence that reported figures represent actual recorded usage.

## 16.2 Required Data Quality Checks

| Check | Purpose |
|---|---|
| Duplicate Event Check | Identify duplicate event records |
| Missing User Attribution | Identify records without valid user context |
| Missing Feature Attribution | Identify invalid or missing feature IDs |
| Missing Organization Context | Identify attribution gaps where organization context is required |
| Invalid Measurement Version | Identify missing or unsupported measurement configurations |
| Unmatched Operation | Identify events referencing nonexistent operations |
| Incomplete Operation | Identify operations without terminal outcomes |
| Invalid Lifecycle | Identify inconsistent operation status transitions |
| Late Event Detection | Identify delayed event recording |
| Aggregation Reconciliation | Compare analytics with source records |

## 16.3 Event-to-Operation Reconciliation

Where an event is expected to be associated with an operation, verify that the relationship is valid.

Do not assume that every event must have an operation ID.

Some events, such as qualifying feature views, may not belong to an execution operation.

## 16.4 Data Completeness Indicators

The analytics layer must distinguish:

- Complete data.
- Partial data.
- Missing instrumentation.
- Unavailable source data.
- Pending aggregation or refresh.

The frontend must not display an empty chart as proof of zero usage when the actual problem is missing data.

## 16.5 Reproducibility

Every important KPI must be reproducible from the underlying event and operation records using the documented measurement rules.

This is particularly important for:

- Total usage.
- Execution counts.
- Adoption rates.
- Success rates.
- Historical cumulative usage.

---

# 17. Performance and Scalability

## 17.1 V1 Performance Strategy

Use the simplest reporting architecture that meets acceptable response times.

Priorities:

1. Efficient indexed queries.
2. Reusable SQL views.
3. Backend pagination.
4. Appropriate date filtering.
5. Limited response payloads.
6. Avoidance of repeated frontend calculations.

## 17.2 Query Optimization

Review queries for:

- Large full-table scans.
- Unnecessary joins.
- Repeated distinct counts.
- Inefficient date conversions.
- Unbounded result sets.
- Redundant aggregation.
- Missing filter indexes.

Use the actual query patterns to guide indexing.

Do not create indexes simply because a column exists.

## 17.3 Large Historical Datasets

If event volume grows significantly, evaluate:

- Materialized views.
- Daily summary tables.
- Monthly summary tables.
- Table partitioning.
- Background aggregation.

These should be introduced only when justified by actual usage volume and performance measurements.

## 17.4 Performance Acceptance Targets

As proposed initial V1 targets:

| Operation | Suggested Target |
|---|---:|
| Overview KPI retrieval | Within 3 seconds |
| Standard analytics page retrieval | Within 3 seconds |
| Filtered feature analytics | Within 3 seconds |
| Event Explorer first page | Within 3 seconds |
| Historical chart retrieval | Within 5 seconds |
| CSV export | Depends on result size and should use controlled processing |

These are engineering targets, not guarantees.

Gemini should assess their feasibility against the actual Supabase environment and dataset.

---

# 18. Security and Authorization

## 18.1 UOAMS Integration

All FUIM analytics retrieval must follow the existing UOAMS administrative authorization model.

The backend must validate:

- Whether the requester is authorized to access FUIM.
- Which organizations the requester can inspect.
- Whether user-level details are permitted.
- Whether internal usage data is visible.

## 18.2 Backend Authorization

Do not rely on:

- Frontend navigation visibility.
- Hidden buttons.
- Client-side role checks.
- User-supplied organization identifiers.

All authorization must be enforced by trusted backend logic.

## 18.3 Data Minimization

Only retrieve information necessary for the requested dashboard.

For example:

A feature ranking query does not need to retrieve detailed user metadata for every event.

## 18.4 Event Explorer Restrictions

Raw event details should be available only to appropriately authorized administrators.

CSV exports must follow the same restrictions.

## 18.5 Analytics Views and RLS

All database views and reporting functions must follow the approved Stage 5.2 security architecture.

Review security-invoker and security-definer behavior where applicable.

Never assume that a view automatically enforces the intended user-level authorization model.

---

# 19. Analytics Testing and Acceptance Criteria

## 19.1 Calculation Tests

Verify:

- Total qualifying usage.
- Distinct execution operations.
- Active users.
- Active organizations.
- Active features.
- Success rate.
- Failure rate.
- Average execution duration.
- Usage growth.
- Cumulative usage.
- Adoption rate.
- Engagement classification.

## 19.2 Filter Tests

Verify that:

- Date filters work correctly.
- Account-type filters use historical context.
- Organization filters respect UOAMS.
- Feature filters use EFME identifiers.
- Event filters use Stage 2 event classifications.
- Reporting timezone is applied consistently.
- Multiple filters can be combined.

## 19.3 Historical Tests

Verify:

- Account-type changes do not rewrite history.
- Organization hierarchy changes do not rewrite history.
- Feature measurement changes preserve historical interpretation.
- Late-arriving events are reflected correctly.
- Monthly cumulative usage does not reset.

## 19.4 Adoption Tests

Verify:

- Users without entitlement are excluded from the denominator.
- Users with entitlement but no qualifying usage are non-adopters.
- Users with qualifying usage are adopters.
- Historical eligibility is used.
- Missing eligibility data is clearly identified.

## 19.5 Dashboard Tests

Verify that all seven pages retrieve consistent analytics.

For example:

The total feature usage shown in Page 1 must reconcile with the sum of applicable feature-level usage shown in Page 2, subject to the same filters and measurement scope.

Similarly:

- Page 3 organization totals must reconcile with organization-level source attribution.
- Page 4 user totals must reconcile with user-level attribution.
- Page 5 adoption must reconcile with entitlement eligibility and qualifying usage.
- Page 6 cumulative usage must reconcile with historical source records.
- Page 7 event details must reconcile with the underlying event ledger.

## 19.6 Performance Tests

Verify:

- Dashboard response time.
- Query execution time.
- Pagination.
- Concurrent administrator access.
- Historical reporting performance.
- CSV export behavior.

## 19.7 Security Tests

Verify:

- Unauthorized analytics access is denied.
- Unauthorized organizations cannot be queried.
- User-level analytics access is restricted.
- Event Explorer access is restricted.
- Export access follows UOAMS.
- Reporting functions do not bypass the approved database security model.

## 19.8 Stage 7 Completion Criteria

Stage 7 is complete when:

1. All KPI definitions are documented.
2. Event-level and operation-level metrics are separated.
3. The shared analytics calculation architecture is defined.
4. The seven dashboard pages have corresponding reporting requirements.
5. Daily and monthly aggregation rules are established.
6. Historical reporting is supported.
7. Adoption and engagement calculations use valid eligibility rules.
8. Data completeness is represented accurately.
9. Backend reporting interfaces are defined.
10. Authorization and data privacy requirements are established.
11. Performance requirements are documented.
12. All important calculations can be reconciled against source records.

---

# 20. Dependencies and Implementation Restrictions

Stage 7 depends on the following:

| Dependency | Required Status |
|---|---|
| Stage 2 Measurement Specification | Completed |
| Stage 3 Dashboard Information Architecture | Completed |
| Stage 4 Dashboard UI/UX Design | To be completed/confirmed |
| Stage 5 Database Audit | Audit report required |
| Stage 5.2 SQL Schema Design | Review and approval required |
| Stage 6 Backend Event Tracking | Architecture defined; implementation pending |

The following must be confirmed before final SQL queries and reporting functions are implemented:

- Physical event table and column names.
- Physical operation table and column names.
- Actual feature identifiers.
- Actual organization relationships.
- Historical entitlement data availability.
- Actual account-type history.
- Approved measurement configuration structure.
- Reporting timezone convention.
- UOAMS reporting authorization mechanism.
- Actual event and operation recording behavior.

Do not generate production SQL or Edge Function code based solely on conceptual names in this specification.

---

# 21. Stage 7 Deliverables

The completed Stage 7 work must produce:

1. FUIM Analytics Architecture.
2. Standard KPI Definition and Calculation Catalogue.
3. Daily and Monthly Aggregation Design.
4. Seven-Page Analytics Mapping.
5. Feature Usage Analytics Design.
6. Organization and User Analytics Design.
7. Feature Adoption and Engagement Calculation Design.
8. Historical Trend and Comparison Design.
9. Usage Event Explorer Reporting Design.
10. Reporting API and Data Contract Design.
11. Data Quality and Reconciliation Design.
12. Performance and Scalability Requirements.
13. Security and Authorization Requirements.
14. Analytics Testing and Acceptance Criteria.

These deliverables will become inputs to Stage 8.

---

# 22. Final Architectural Direction

RevOS FUIM should use a centralized analytics and reporting architecture that transforms verified backend usage records into consistent, reusable, and historically accurate management intelligence.

The architecture must ensure that:

- All dashboard pages use the same KPI definitions.
- Usage events are not confused with execution operations.
- Historical account, organization, and entitlement context is preserved.
- Adoption is measured against eligible populations.
- Historical usage remains available permanently.
- Analytics can be reconciled against the underlying source records.
- All reporting follows UOAMS authorization.
- The V1 implementation remains simple and maintainable.

The fundamental principle is:

**FUIM must measure what RevOS users actually do, distinguish meaningful feature usage from technical activity, and transform that evidence into accurate intelligence about feature utilization, adoption, engagement, and historical development.**