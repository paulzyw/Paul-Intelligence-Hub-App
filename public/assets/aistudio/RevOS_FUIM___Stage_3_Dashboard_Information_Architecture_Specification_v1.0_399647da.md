RevOS Feature Usage Intelligence & Monitoring (FUIM)
Stage 3 – Dashboard Information Architecture Specification v1.0
1. Document Information
Attribute	Description
Product	RevOS
Module	Feature Usage Intelligence & Monitoring (FUIM)
Document	Dashboard Information Architecture Specification
Version	v1.0
Stage	Stage 3
Development Phase	Phase 1 – Functional Design
Scope	V1
Status	Proposed Design
Dependencies	Stage 1 – Master Architecture; Stage 2 – Feature Usage Classification & Measurement
Target Environment	React, TypeScript, Supabase
AI Services	Gemini, where applicable to future analytical enhancements
1.1 Document Purpose
This document defines the overall information architecture of the RevOS Feature Usage Intelligence & Monitoring dashboard.

It establishes:
1. The dashboard's overall structure and navigation.
2. The functional purpose of each dashboard page.
3. The analytical dimensions and KPIs presented on each page.
4. The global and page-specific filtering mechanisms.
5. The relationships between dashboard pages.
6. The user interaction and drill-down principles.
7. The reporting and visualization requirements.
8. The access control and data visibility principles.
The objective is to provide a complete functional blueprint for the subsequent detailed UI/UX design specifications and technical implementation.
1.2 Design Philosophy
FUIM should provide a centralized intelligence environment that enables authorized RevOS administrators to understand how customers and organizations use the RevOS platform.

The dashboard should answer five fundamental questions:
Question	Analytical Objective
How much is RevOS being used?	Measure overall feature activity and usage volume.
Which features are being used?	Understand feature-level utilization and adoption.
Who is using RevOS?	Understand individual user activity and engagement.
Which organizations are using RevOS?	Understand organizational utilization and engagement.
How is usage changing over time?	Identify historical trends, growth, and declining activity.
FUIM is intended to provide operational and product intelligence rather than merely display technical event logs.
2. FUIM Dashboard Architecture Overview
2.1 Overall Dashboard Structure
FUIM V1 will consist of seven primary dashboard pages.
Page ID	Page Name	Primary Function
FUIM-P01	Usage Overview	Centralized overview of overall RevOS feature usage and historical activity.
FUIM-P02	Feature Usage Analytics	Detailed analysis of feature utilization and usage performance.
FUIM-P03	Organization Usage Analytics	Analysis of usage across customer organizations.
FUIM-P04	User Usage Analytics	Analysis of individual user activity and engagement.
FUIM-P05	Feature Adoption & Engagement	Analysis of feature adoption, penetration, frequency, and engagement.
FUIM-P06	Usage Trends & Historical Analysis	Long-term usage trends, historical comparisons, and growth analysis.
FUIM-P07	Usage Event Explorer	Detailed investigation of individual feature usage events and execution records.
2.2 Dashboard Navigation Structure
The recommended navigation structure is:
RevOS Administration
│
└── Feature Usage Intelligence & Monitoring
    │
    ├── 01. Usage Overview
    │
    ├── 02. Feature Usage Analytics
    │
    ├── 03. Organization Usage Analytics
    │
    ├── 04. User Usage Analytics
    │
    ├── 05. Feature Adoption & Engagement
    │
    ├── 06. Usage Trends & Historical Analysis
    │
    └── 07. Usage Event Explorer

Navigation Principles
- All seven pages belong to one centralized FUIM module.
- Page navigation should remain consistent across the module.
- The currently selected page should be visually highlighted.
- Global filters should remain available throughout the dashboard.
- Selecting an analytical element should allow navigation to the corresponding detailed page.
- Drill-down navigation should preserve applicable filter conditions.
- Users should be able to return to the overview without losing their current analytical context.
2.3 Recommended Dashboard Layout
The dashboard should use a consistent layout across all seven pages.
+------------------------------------------------------------+
| RevOS                                                      |
|------------------------------------------------------------|
| Administration                                             |
|                                                            |
| Feature Usage Intelligence & Monitoring                   |
|------------------------------------------------------------|
| Dashboard Navigation                                       |
|                                                            |
| Usage Overview | Features | Organizations | Users | ...   |
|------------------------------------------------------------|
| Global Filter Bar                                          |
|                                                            |
| Date Range | Account Type | Organization | Feature         |
|------------------------------------------------------------|
|                                                            |
| Page Title                                                 |
| Page Description                                           |
|                                                            |
|------------------------------------------------------------|
|                                                            |
| Page-Specific KPI Cards                                    |
|                                                            |
|------------------------------------------------------------|
|                                                            |
| Page-Specific Analytics and Visualizations                 |
|                                                            |
|------------------------------------------------------------|
|                                                            |
| Detailed Tables / Drill-Down Information                   |
|                                                            |
+------------------------------------------------------------+

This is a conceptual layout rather than a final visual design.

The detailed UI/UX specifications in Stage 4 will define the actual component arrangement, dimensions, typography, colors, chart types, and interactions.
3. Global Analytical Dimensions and Filtering Architecture
3.1 Global Filters
The following filters should be available across the FUIM dashboard.
Filter	Description	Required
Date Range	Select the historical reporting period.	Yes
Year	Select a calendar year.	Yes
Month	Select a calendar month.	Yes
Account Type	Filter by Free, Paid, Super Paid, or Enterprise.	Yes
Organization	Select an organization or organizational scope.	Yes
Feature	Select one or multiple RevOS features.	Yes
Event Type	Filter by feature activity type.	Optional
Event Result	Filter by successful, failed, cancelled, or other applicable outcomes.	Optional
Date Filter Behavior
The date filter should support:
- Today.
- Yesterday.
- Last 7 days.
- Last 30 days.
- Last 90 days.
- Current month.
- Previous month.
- Current year.
- Previous year.
- Custom date range.
Year and month filters should also support historical navigation.

For example, an administrator should be able to select January 2026 and examine the feature usage activity during that month.
Account Type Filter
The account type filter should use the actual account classifications maintained by PMS.

The expected customer account types are:
Account Type	Description
Free	Free account
Paid	Paid individual account
Super Paid	Super Paid individual account
Enterprise	Enterprise account
The actual database values and account-type codes must be verified by Gemini.

Administrative and internal system accounts should not automatically be included in customer account-type reporting.
Organization Filter
The organization filter should support:
- All organizations.
- Individual organizations.
- Enterprise organizations.
- Organizations within an authorized organizational hierarchy.
The available organization scope must be determined by UOAMS.

The dashboard must not expose organizations or organizational data outside the authorized administrator's visibility scope.
Feature Filter
The feature filter should use the existing RevOS feature registry and EFME feature identifiers.

The initial feature list should cover all 30 features in the existing RevOS feature matrix.

The feature names and identifiers must be retrieved from the actual source of truth rather than manually recreated in FUIM.
3.2 Filter Interaction Principles
All global filters should operate consistently across the seven pages.

For example:

If an administrator selects:
- Account Type: Enterprise
- Organization: Organization A
- Year: 2026
- Feature: Pipeline Assessment
The dashboard should apply these conditions to all relevant pages.

When navigating from Page 1 to Page 2, the selected filters should remain active.

Page-specific filters may further narrow the results without changing the global filter selections.
3.3 Reporting Timezone
FUIM should use a consistent reporting timezone for date-based analytics.

Recommended V1 approach:
- Store event timestamps in UTC.
- Perform reporting aggregation using an explicitly defined reporting timezone.
- Display the reporting timezone in the dashboard where it affects date interpretation.
- Ensure heatmap dates and daily reports use the same timezone.
This avoids discrepancies when users operate in different geographical regions.
4. Page 1 – Usage Overview
Page ID: FUIM-P01
4.1 Purpose
Usage Overview is the primary landing page of FUIM.

It provides administrators with a consolidated view of RevOS feature usage across all authorized organizations, users, account types, and features.

Its purpose is to answer:
- What is the overall usage level of RevOS?
- How many feature activities have occurred?
- How many feature executions have been completed?
- Which features are most frequently used?
- How has usage developed over time?
- Which organizations contribute most to platform usage?
4.2 Key Performance Indicators
The page should present the following KPI cards.
KPI	Description	Calculation Concept
Total Usage Events	Total qualifying feature activity events.	Count of qualifying events within the selected period.
Total Feature Executions	Number of distinct feature execution operations.	Count of unique operation IDs.
Successful Executions	Number of successfully completed operations.	Count of successful distinct operations.
Failed Executions	Number of failed operations.	Count of failed distinct operations.
Active Users	Number of distinct users who generated qualifying activity.	Count of distinct user IDs.
Active Organizations	Number of distinct organizations generating qualifying activity.	Count of distinct organization IDs.
Features Utilized	Number of distinct features used during the selected period.	Count of distinct feature IDs.
KPI Calculation Rules
The following distinctions are mandatory:
1. Usage events must not be confused with execution operations.
2. An execution operation may generate multiple technical events.
3. A successful operation should be counted once, not once for every lifecycle event.
4. Failed executions should remain visible in historical reporting.
5. Cancelled and abandoned operations should be distinguished from successful and failed operations.
The precise counting rules must follow the approved Stage 2 measurement specification.
4.3 GitHub-Style Feature Activity Heatmap
This is one of the most important visual components of Page 1.

The heatmap should provide a calendar-based representation of feature activity.
4.3.1 Visual Concept
The heatmap should adopt the general visual principle of the GitHub contribution activity calendar.

Each cell represents one calendar date.

The intensity of the cell represents the volume of qualifying feature activity recorded on that date.

Example conceptual layout:
Feature Usage Activity

2026

       Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec

Mon     ░   ▒   ▓   ░   ░   ▒   ▓   ░   ░   ▒   ░   ░
Tue     ▒   ░   ▓   ▒   ░   ▓   ░   ▒   ░   ░   ▓   ░
Wed     ░   ▒   ░   ▓   ▒   ░   ▒   ▓   ░   ▒   ░   ▓
Thu     ▓   ░   ▒   ░   ▓   ▒   ░   ░   ▓   ░   ▒   ░
Fri     ▒   ▓   ░   ▒   ░   ▓   ▒   ░   ▒   ▓   ░   ▒
Sat     ░   ░   ░   ▒   ░   ░   ░   ░   ░   ░   ░   ░
Sun     ░   ░   ░   ░   ░   ░   ░   ░   ░   ░   ░   ░

Legend:
░ Low activity
▒ Moderate activity
▓ High activity

This is an illustrative representation, not a prescribed color palette.

The actual interface should use multiple shades of the RevOS dashboard color system.
4.3.2 Heatmap Intensity
Recommended initial intensity bands:
Activity Level	Daily Event Count
No Activity	0
Level 1	1–5
Level 2	6–20
Level 3	21–50
Level 4	51+
These thresholds are proposed starting values.

They should be configurable so that the heatmap remains meaningful when reporting across different organizations, account types, and time periods.
4.3.3 Heatmap Filters
The heatmap should support:
- Year.
- Month.
- Account Type.
- Organization.
- Feature.
- Event Type.
The selected filters should dynamically update the activity calendar.
4.3.4 Heatmap Interaction
When hovering over a cell, display a tooltip containing:
- Date.
- Total qualifying activity events.
- Number of unique active users.
- Number of distinct features used.
- Number of execution operations.
When clicking a cell, navigate to Page 7 – Usage Event Explorer, filtered to the selected date and inherited global filters.
4.3.5 Important Measurement Rule
The heatmap should count meaningful feature activity, not every technical event.

For example:

A single Pipeline Assessment operation may generate:
- EXECUTE event.
- COMPLETE event.
- Additional internal processing events.
These should not automatically produce three units of user activity.

Stage 2 measurement rules must determine which events qualify for heatmap counting.
4.4 Overall Usage Trend
A time-series chart should display feature usage over the selected reporting period.

Recommended measures:
- Total qualifying usage events.
- Total execution operations.
- Successful executions.
- Failed executions.
The chart should support daily, weekly, and monthly aggregation, depending on the selected reporting period.
4.5 Feature Usage Ranking
A ranking visualization should identify the most frequently utilized RevOS features.

Suggested columns:
Feature	Usage Events	Executions	Active Users	Success Rate
GTMOS	—	—	—	—
Lead Qualification	—	—	—	—
Pipeline Assessment	—	—	—	—
Value Engineering	—	—	—	—
Revenue Intelligence	—	—	—	—
The table should contain all relevant features, with sorting by usage volume, executions, and active users.

Selecting a feature should navigate to Page 2 with that feature selected.
4.6 Account-Type Usage Distribution
A chart should compare feature usage across the four customer account types.

Suggested measures:
- Usage events.
- Executions.
- Active users.
- Features utilized.
This will help RevOS administrators understand how different customer segments use the platform.
4.7 Organization Usage Ranking
A table should show the organizations contributing the highest usage volume.

Suggested columns:
- Organization Name.
- Account Type.
- Active Users.
- Usage Events.
- Executions.
- Most Utilized Feature.
- Last Activity Date.
Selecting an organization should navigate to Page 3.
4.8 Page 1 Layout Summary
Section	Component
Header	Page title and description
Filter Bar	Global filters
KPI Section	Seven KPI cards
Activity Section	GitHub-style heatmap
Trend Section	Overall usage trend chart
Feature Section	Feature usage ranking
Account Section	Account-type distribution
Organization Section	Organization usage ranking
5. Page 2 – Feature Usage Analytics
Page ID: FUIM-P02
5.1 Purpose
This page provides detailed analytical insights into the usage of individual RevOS features.

It should enable administrators to compare feature utilization and identify which capabilities are frequently used, rarely used, or experiencing declining usage.
5.2 Key Performance Indicators
KPI	Description
Total Feature Usage	Total qualifying usage events across selected features.
Total Executions	Total distinct execution operations.
Active Features	Number of features with qualifying activity.
Average Usage per Feature	Average qualifying usage events per utilized feature.
Average Active Users per Feature	Average distinct active users per utilized feature.
Feature Success Rate	Percentage of successful execution operations.
5.3 Main Analytical Components
A. Feature Usage Ranking
A comprehensive ranking of all RevOS features.

Recommended columns:
Column	Description
Feature Name	Registered feature name.
Feature Category	Functional category from the feature registry, where available.
Total Events	Qualifying event count.
Executions	Distinct execution operations.
Active Users	Distinct users.
Active Organizations	Distinct organizations.
Success Rate	Successful executions divided by completed terminal outcomes, using the approved calculation rule.
Last Activity	Most recent qualifying activity.
B. Feature Usage Comparison
A comparative chart showing usage across multiple selected features.

Support:
- Event volume.
- Execution volume.
- Active users.
- Success rates.
C. Feature Usage Trend
A time-series comparison of selected features.

Administrators should be able to compare up to several features simultaneously.
D. Feature Event Distribution
A chart showing the distribution of activity types.

Example:
- VIEW.
- CREATE.
- EXECUTE.
- COMPLETE.
- UPDATE.
- EXPORT.
Only event types applicable to the selected feature should be displayed.
E. Feature Detail Panel
Selecting a feature should reveal:
- Feature description.
- Feature category.
- Measurement method.
- Total historical usage.
- Current-period usage.
- Active users.
- Active organizations.
- Usage trend.
- Execution success rate.
- Last recorded activity.
5.4 Navigation
Selecting a feature should allow navigation to:
- Page 5 for adoption and engagement analysis.
- Page 6 for historical usage analysis.
- Page 7 for detailed event investigation.
6. Page 3 – Organization Usage Analytics
Page ID: FUIM-P03
6.1 Purpose
This page provides organization-level feature usage intelligence.

It enables authorized RevOS administrators to understand how individual organizations and enterprise customers utilize RevOS.
6.2 Key Performance Indicators
KPI	Description
Total Organizations	Number of organizations in the selected reporting scope.
Active Organizations	Organizations generating qualifying feature activity.
Total Usage Events	Total qualifying events across selected organizations.
Total Executions	Distinct execution operations.
Active Users	Distinct users across selected organizations.
Average Usage per Organization	Average qualifying activity per organization.
6.3 Organization Ranking Table
Recommended columns:
Column	Description
Organization	Organization name.
Account Type	Current or event-time account classification, depending on the metric.
Active Users	Number of distinct active users.
Usage Events	Qualifying event count.
Executions	Distinct execution operations.
Features Utilized	Number of distinct features used.
Success Rate	Execution success rate.
Last Activity	Latest qualifying activity timestamp.
6.4 Organization Usage Comparison
Provide a comparative chart for selected organizations.

Possible measures:
- Total usage.
- Executions.
- Active users.
- Feature utilization.
6.5 Organization Feature Utilization Matrix
A matrix should compare organizations against RevOS features.

Illustrative structure:
Organization	GTMOS	Lead Qualification	Pipeline Assessment	Value Engineering
Organization A	120	85	65	40
Organization B	90	70	30	25
Organization C	60	45	50	15
Values are illustrative only.

The matrix should support:
- Usage event count.
- Execution count.
- Active user count.
Color intensity may indicate relative utilization.
6.6 Organization Detail View
Selecting an organization should open a detailed organization usage view.

It should include:
1. Organization overview.
2. Total usage history.
3. Feature usage distribution.
4. Active user distribution.
5. Usage trends.
6. Feature adoption.
7. Recent activity.
8. Usage event records.
Organizational Hierarchy Consideration
Where UOAMS supports organizational hierarchy, the dashboard should distinguish:
- Direct organization activity.
- Activity generated by subordinate organizations.
- Consolidated activity across an authorized hierarchy.
These figures must be clearly labeled to prevent double counting.

Historical organization attribution should reflect the organization context recorded when the event occurred.
7. Page 4 – User Usage Analytics
Page ID: FUIM-P04
7.1 Purpose
This page provides individual user-level usage intelligence.

It enables authorized administrators to understand how users interact with RevOS and which features they utilize.
7.2 Key Performance Indicators
KPI	Description
Total Registered Users	Users within the selected reporting scope.
Active Users	Users generating qualifying feature activity.
Inactive Users	Users without qualifying activity during the selected period.
Average Usage per User	Average qualifying activity per active user.
Average Features Used per User	Average number of distinct features utilized.
Average Executions per User	Average number of distinct execution operations.
7.3 User Activity Ranking
Recommended columns:
Column	Description
User	User identifier or authorized display name.
Organization	Associated organization.
Account Type	Applicable account classification.
Usage Events	Qualifying activity count.
Executions	Distinct execution operations.
Features Used	Number of distinct features utilized.
Last Activity	Most recent qualifying activity.
7.4 User Activity Trend
Display the historical activity of individual users.

Support:
- Daily activity.
- Weekly activity.
- Monthly activity.
7.5 User Feature Utilization
A comparative visualization showing which features are used by individual users.

For example:
User	GTMOS	Lead Qualification	Pipeline Assessment	Value Engineering
User A	20	15	10	5
User B	12	8	15	7
User C	25	10	5	2
7.6 User Detail View
Selecting a user should display:
- User account information permitted by the administrator's access scope.
- Organization affiliation.
- Account type.
- Total historical usage.
- Feature usage distribution.
- Activity timeline.
- Execution success and failure statistics.
- Recent activity records.
Privacy and Access Control
User-level analytics must be restricted to authorized administrative roles.

FUIM should not expose personal information beyond what is necessary for usage monitoring.

The implementation must reuse the existing UOAMS authorization architecture.
8. Page 5 – Feature Adoption & Engagement
Page ID: FUIM-P05
8.1 Purpose
This page focuses on feature adoption and actual customer engagement.

There is an important distinction between feature usage volume and feature adoption.

A feature may generate a high volume of events because a small number of users use it frequently.

Conversely, a feature may have broad adoption but relatively low usage frequency.

This page should help distinguish these situations.
8.2 Key Performance Indicators
KPI	Description
Available Features	Features included in the applicable feature registry and reporting scope.
Adopted Features	Features with qualifying usage during the selected period.
Feature Adoption Rate	Adopted features divided by applicable available features.
Active User Adoption Rate	Active users divided by eligible users.
Average Feature Penetration	Average proportion of eligible users using each feature.
Average Usage Frequency	Average qualifying activity per active user.
Important Calculation Consideration
Feature adoption should be calculated against the relevant eligible population.

For example, if a feature is not included in the Free account entitlement, Free users should not be included in that feature's eligible population.

The denominator must therefore reflect the applicable EFME entitlement rules.

A user should not be classified as having failed to adopt a feature that the user's account is not entitled to access.
8.3 Feature Adoption Ranking
Suggested columns:
Feature	Eligible Organizations	Adopting Organizations	Adoption Rate	Eligible Users	Active Users	User Adoption Rate
8.4 Feature Engagement Analysis
Measure:
- Usage frequency.
- Repeat usage.
- Active usage days.
- Unique active users.
- Usage consistency.
- Feature utilization trend.
8.5 Adoption Matrix
A feature adoption matrix should compare features across account types.

Illustrative structure:
Feature	Free	Paid	Super Paid	Enterprise
GTMOS	—	—	—	—
Lead Qualification	—	—	—	—
Pipeline Assessment	—	—	—	—
Value Engineering	—	—	—	—
The matrix should show adoption rates, not simply raw usage counts.

Only eligible users and organizations should be included in each denominator.
8.6 Engagement Classification
For V1, I recommend a simple rule-based classification.
Classification	Meaning
Highly Engaged	Consistent and relatively frequent feature activity.
Moderately Engaged	Regular but less frequent activity.
Low Engagement	Limited activity during the selected period.
Not Adopted	No qualifying activity despite applicable eligibility.
Not Eligible	Feature not included in the applicable entitlement.
The thresholds should be configurable and clearly documented.

Avoid implementing predictive or AI-based engagement scoring in V1.
9. Page 6 – Usage Trends & Historical Analysis
Page ID: FUIM-P06
9.1 Purpose
This page provides long-term historical analysis of RevOS feature usage.

It should allow administrators to identify growth patterns, seasonal variations, changes in utilization, and historical performance.
9.2 Key Performance Indicators
KPI	Description
Historical Usage	Total accumulated qualifying activity.
Current Period Usage	Activity during the selected reporting period.
Previous Period Usage	Activity during the comparison period.
Usage Growth Rate	Percentage change between periods.
Historical Active Users	Distinct users active during the selected period.
Historical Active Organizations	Distinct organizations active during the selected period.
9.3 Historical Usage Trend
A time-series chart should support:
- Daily.
- Weekly.
- Monthly.
- Quarterly.
- Yearly aggregation.
Metrics should include:
- Qualifying usage events.
- Execution operations.
- Active users.
- Active organizations.
9.4 Period-over-Period Comparison
Administrators should be able to compare:
- Current month versus previous month.
- Current quarter versus previous quarter.
- Current year versus previous year.
- Custom period versus comparison period.
9.5 Cumulative Historical Usage
A cumulative trend chart should show the total accumulated qualifying usage over time.

Unlike monthly consumption counters, cumulative feature usage must never reset.

Example:
Month	Monthly Usage	Cumulative Usage
January	1,000	1,000
February	1,500	2,500
March	1,200	3,700
April	1,800	5,500
These are illustrative figures.
9.6 Feature Growth Comparison
Compare the historical development of selected features.

This will help identify:
- Rapidly growing features.
- Stable features.
- Declining features.
- Newly adopted features.
- Features with limited utilization.
9.7 Historical Data Integrity
All historical reports must use the original recorded event data.

Changes in:
- Account type.
- Organization membership.
- Feature entitlement.
- Organization hierarchy.
Must not silently rewrite the historical context of previous events.

Where historical reporting needs to distinguish event-time account classification from current account classification, both dimensions should be explicitly identified.
10. Page 7 – Usage Event Explorer
Page ID: FUIM-P07
10.1 Purpose
Usage Event Explorer is the detailed investigation interface for FUIM.

It allows administrators to inspect individual feature usage records and investigate execution outcomes.

This page serves as the operational data exploration layer of FUIM.
10.2 Key Performance Indicators
KPI	Description
Total Events	Total matching event records.
Successful Events	Matching successful events.
Failed Events	Matching failed events.
Cancelled Events	Matching cancelled events.
Distinct Operations	Number of unique execution operations.
These are event-level statistics and should not be confused with the operation-level KPIs on other pages.
10.3 Event Search and Filtering
The page should support:
- Date range.
- User.
- Organization.
- Account type.
- Feature.
- Event type.
- Event result.
- Operation ID.
- Business object type.
- Business object ID.
Additional filters can be introduced where the actual event schema supports them.
10.4 Event Records Table
Recommended columns:
Column	Description
Event Timestamp	Time the activity occurred.
Event ID	Unique event identifier.
Feature	RevOS feature responsible for the event.
Event Type	VIEW, CREATE, EXECUTE, COMPLETE, etc.
Event Result	SUCCESS, FAILED, CANCELLED, etc.
User	User responsible for the activity.
Organization	Organization context.
Account Type	Account classification at event time.
Operation ID	Related logical execution operation.
10.5 Event Detail View
Selecting an event should display:
- Event identifier.
- Event timestamp.
- Recorded timestamp.
- Feature identifier.
- Event type.
- Event result.
- User identifier.
- Organization identifier.
- Account type snapshot.
- Entitlement status.
- Related operation identifier.
- Business object reference.
- Source module.
- Relevant event metadata.
Sensitive information should not be exposed through event metadata.
10.6 Operation Lifecycle Investigation
Where an operation has multiple associated events, administrators should be able to inspect the operation's lifecycle.

For example:
Pipeline Assessment Operation

Operation Initiated
       |
       v
Execution Started
       |
       v
Processing
       |
       v
Execution Completed
       |
       v
Operation Successful

Failed, cancelled, and abandoned operations should also be represented.

This is particularly useful when investigating failed feature executions.
10.7 Data Export
For authorized administrators, the page may provide filtered data export.

Recommended V1 export format:
- CSV.
Export operations must respect the same authorization and organizational visibility rules as dashboard queries.

Export activity itself should be recorded where appropriate.
11. Cross-Page Navigation and Analytical Relationships
The seven pages should function as one interconnected analytical environment.

The following navigation relationships are recommended.
Source Page	User Action	Destination Page
Page 1	Select a feature	Page 2
Page 1	Select an organization	Page 3
Page 1	Select a user	Page 4
Page 1	Select a heatmap date	Page 7
Page 2	Select a feature adoption metric	Page 5
Page 2	Select historical usage	Page 6
Page 2	Inspect feature events	Page 7
Page 3	Select organization	Organization detail view within Page 3
Page 3	Select an organization's feature	Page 2 with organization filter
Page 3	Select an organization's user	Page 4 with organization filter
Page 4	Select a user	User detail view within Page 4
Page 4	Inspect user activity	Page 7 with user filter
Page 5	Select a feature	Page 2
Page 5	Select historical adoption	Page 6
Page 6	Select a historical period	Page 7 with date filter
Navigation Rules
1. Preserve applicable global filters during navigation.
2. Preserve page-specific filters when returning to the originating page.
3. Provide a clear method to reset filters.
4. Display active filters so users understand the current reporting context.
5. Avoid opening multiple disconnected analytical contexts for the same selected entity.
12. Shared Dashboard Components
To maintain consistency and reduce implementation complexity, FUIM should use reusable shared components.
Component ID	Component Name	Purpose
FUIM-C01	Dashboard Header	Module title and navigation context.
FUIM-C02	Navigation Menu	Navigation across seven pages.
FUIM-C03	Global Filter Bar	Shared reporting filters.
FUIM-C04	KPI Card	Display individual analytical indicators.
FUIM-C05	Activity Heatmap	Calendar-based feature activity visualization.
FUIM-C06	Time-Series Chart	Historical usage visualization.
FUIM-C07	Ranking Table	Ranked feature, organization, or user information.
FUIM-C08	Distribution Chart	Distribution across features or account types.
FUIM-C09	Detail Drawer	Detailed information about a selected entity.
FUIM-C10	Event Table	Detailed feature usage event records.
FUIM-C11	Filter Chips	Display currently active filters.
FUIM-C12	Export Control	Export authorized reporting data.
FUIM-C13	Empty State	Display when no matching activity exists.
FUIM-C14	Loading State	Display during data retrieval.
FUIM-C15	Error State	Display when analytics data cannot be retrieved.
The actual implementation should reuse existing RevOS UI components and chart libraries wherever practical.
13. Account Type, Organization, and Feature Analytical Dimensions
13.1 Account-Type Analytics
FUIM must support account-type analysis across:
- Free.
- Paid.
- Super Paid.
- Enterprise.
The reporting system should distinguish between:
1. Account type at the time the event occurred.
2. Current account type, if a current-state comparison is required.
Historical event attribution should use the event-time account type.
13.2 Organization Analytics
Organization reporting must distinguish between:
- Personal account activity.
- Enterprise organization activity.
- Direct organizational activity.
- Consolidated hierarchical activity.
The exact implementation must follow the existing UOAMS data model.
13.3 Feature Analytics
Feature analytics must use the existing EFME feature registry.

FUIM should not establish an independent feature entitlement registry.

Each feature should have a unique, stable identifier corresponding to the existing RevOS source of truth.
13.4 Eligibility and Entitlement Context
Feature usage and feature adoption should be interpreted in the context of entitlement.

For example:

If a user is not entitled to use a feature, the absence of activity must not be interpreted as a lack of adoption.

FUIM should use EFME entitlement information to establish eligibility where adoption calculations require it.

However, FUIM must not become responsible for granting or revoking feature access.
14. Historical Reporting and Data Preservation
Historical preservation is a fundamental requirement of FUIM.
14.1 Permanent Event History
All valid feature usage records should be retained historically.

FUIM should not:
- Reset historical usage monthly.
- Delete old usage records simply because a reporting period ends.
- Rewrite historical events when account types change.
- Rewrite event attribution when organization membership changes.
- Replace historical event records with aggregated totals.
14.2 Aggregated Analytics
Daily, monthly, and yearly analytical summaries may be generated for performance reasons.

However, these summaries must remain traceable to the original event records.

The original event records remain the authoritative historical source.
14.3 Historical Reporting Dimensions
At minimum, historical analytics should preserve:
- Event date and timestamp.
- User identifier.
- Organization identifier.
- Account type at event time.
- Feature identifier.
- Event type.
- Event result.
- Related operation identifier, where applicable.
14.4 Historical Organization Hierarchy
For V1, event records should preserve the direct organization identifier applicable when the event occurred.

Historical consolidated hierarchy reporting must not silently use today's organization structure as though it represented the historical structure.

If historical hierarchy reporting is required, the implementation design must establish an effective-dated hierarchy or an equivalent historical attribution mechanism.
15. Access Control and Administrative Visibility
FUIM is an administrative intelligence module.

It should not automatically be accessible to every RevOS user.
15.1 Access Principles
User Category	Access Principle
RevOS Platform Administrator	Access according to authorized platform-wide administrative privileges.
RevOS Internal Operations Administrator	Access according to assigned administrative scope.
Enterprise Administrator	No automatic access to global FUIM. Any future enterprise-specific reporting must be separately authorized.
Regular Free User	No access to FUIM administration.
Regular Paid User	No access to FUIM administration.
Regular Super Paid User	No access to FUIM administration.
15.2 Authorization Architecture
All authorization must be enforced on the backend.

The implementation must:
- Reuse UOAMS authorization mechanisms.
- Verify administrative permissions through trusted backend logic.
- Respect organizational visibility restrictions.
- Apply RLS where appropriate.
- Prevent unauthorized direct access to underlying event records.
- Avoid relying on frontend-only role checks.
The precise access policies must be reconciled with the actual RevOS authorization architecture.
16. Reporting Performance and Visualization Requirements
16.1 Dashboard Performance
FUIM should be designed to support efficient analytical queries.

Recommended approach:
- Use appropriate database indexes.
- Use daily and monthly aggregations where useful.
- Avoid loading all historical event records into the frontend.
- Apply pagination to detailed event tables.
- Use server-side filtering and aggregation.
- Retrieve only the data required by each visualization.
16.2 Visualization Principles
All charts should:
- Display meaningful labels.
- Support tooltips.
- Respect global filters.
- Use consistent date and number formatting.
- Clearly distinguish event counts from execution counts.
- Display empty states when no matching data exists.
- Avoid misleading comparisons between different measurement populations.
16.3 Data Export and Reporting
V1 should support CSV export for appropriate detailed tables.

Advanced scheduled reports, automated email reporting, and predictive analytics are outside the initial V1 scope.
17. V1 Functional Scope and Exclusions
To keep the initial implementation practical, the following scope is recommended.
17.1 Included in V1
Capability	V1
Overall usage overview	Yes
Feature usage analytics	Yes
Organization usage analytics	Yes
User usage analytics	Yes
Feature adoption analysis	Yes
Historical usage trends	Yes
Usage event explorer	Yes
GitHub-style activity heatmap	Yes
Global filters	Yes
Cross-page drill-down	Yes
Historical event preservation	Yes
Daily and monthly aggregation	Yes
CSV export	Yes
Backend authorization	Yes
Integration with UOAMS	Yes
Integration with EFME	Yes
Integration with PMS	Yes
17.2 Excluded from V1
Capability	Reason
Predictive usage analytics	Advanced capability; unnecessary for initial monitoring.
AI-generated adoption recommendations	Can be developed after sufficient historical data is collected.
Automated customer engagement campaigns	Outside FUIM's core monitoring responsibility.
Customer-facing usage dashboards	Initial scope is internal administration.
Automated usage alerts	Can be introduced in a later version.
Advanced cohort analysis	Can be added after basic historical analytics is operational.
Scheduled executive reports	Not essential for initial implementation.
Advanced anomaly detection	Requires more mature historical data and measurement baselines.
18. Integration Requirements with Existing RevOS Modules
FUIM should operate as an integrated component of the existing RevOS platform.
Existing Module	Integration Purpose	FUIM Responsibility
Supabase Auth	User identity	Attribute feature usage to authenticated users.
UOAMS	User, organization, hierarchy, and authorization	Determine organization attribution and authorized visibility.
EFME	Feature registry and feature entitlements	Identify features and determine entitlement eligibility.
PMS	Account types and pricing plans	Classify usage by applicable customer account type.
RevOS Feature Modules	Actual feature operations	Receive usage events generated by feature activities.
Consumption & Usage Intelligence	Consumable entitlement monitoring	Maintain separate but complementary analytical responsibilities.
18.1 Integration Boundary
FUIM must not duplicate the responsibilities of existing modules.

Specifically:
- FUIM does not authenticate users.
- FUIM does not manage organizations.
- FUIM does not grant feature entitlements.
- FUIM does not manage pricing.
- FUIM does not calculate or enforce AI credit consumption.
- FUIM does not control feature execution.
Its responsibility is to record, measure, analyze, and present feature usage intelligence.
19. Data Availability and Empty-State Requirements
FUIM should handle different data availability situations correctly.
Situation	Expected Dashboard Behavior
No usage events recorded	Display zero activity and a clear empty-state message.
Feature not yet instrumented	Display measurement status as unavailable, not zero usage.
Feature not entitled to account type	Exclude it from adoption denominators.
Organization has no activity	Display zero usage for the selected period.
Historical records unavailable	Clearly identify the available reporting start date.
Event processing delayed	Display data freshness information where available.
Analytics query fails	Display an error state without presenting misleading zero values.
One important distinction:

Zero usage does not necessarily mean zero actual usage.

It may mean that event tracking has not yet been implemented or that historical data is unavailable.

FUIM should distinguish these situations.
20. Future Enhancement Roadmap
The following capabilities can be considered after V1.
Capability	Potential Function
AI Adoption Intelligence	Identify opportunities to improve feature adoption.
Usage Anomaly Detection	Detect unusual increases or decreases in usage.
Customer Engagement Scoring	Assess organizational engagement.
Feature Recommendation Intelligence	Recommend features based on usage patterns and eligibility.
Automated Usage Alerts	Notify administrators about significant changes.
Advanced Cohort Analytics	Compare groups of users or organizations over time.
Enterprise Usage Reporting	Provide separately authorized organization-level analytics.
Predictive Usage Forecasting	Estimate future feature utilization.
These capabilities should not complicate the V1 architecture.
21. Stage 3 Acceptance Criteria
Stage 3 will be considered complete when the following requirements are satisfied.
No.	Acceptance Criterion
1	Seven primary dashboard pages are defined.
2	Overall dashboard navigation is established.
3	Global analytical filters are defined.
4	Each page has a clearly defined functional purpose.
5	Key KPIs are identified for every page.
6	The Page 1 GitHub-style activity heatmap is specified.
7	Cross-page navigation and drill-down relationships are defined.
8	Feature-level analytics are defined.
9	Organization-level analytics are defined.
10	User-level analytics are defined.
11	Feature adoption and engagement calculations are conceptually defined.
12	Historical reporting requirements are established.
13	Event-level investigation functionality is defined.
14	UOAMS, EFME, and PMS integration boundaries are established.
15	Access control and administrative visibility principles are defined.
16	V1 scope and future enhancements are distinguished.
22. Stage 3 Design Decisions and Items Requiring Later Verification
The following table distinguishes the decisions established by this specification from items that require technical confirmation.
Item	Current Design Position	Later Action
Number of dashboard pages	Seven	Confirm during Stage 4.
Global filters	Defined in Section 3	Validate against actual data structures.
Feature registry	Reuse EFME	Gemini verifies actual implementation.
Account types	Free, Paid, Super Paid, Enterprise	Gemini verifies PMS codes.
Organization hierarchy	Reuse UOAMS	Gemini verifies hierarchy implementation.
Event counting	Follow Stage 2 measurement rules	Reconcile with actual instrumentation.
Heatmap intensity	Five proposed levels	Validate and make configurable.
Historical preservation	Permanent event history	Enforce through database/backend design.
Reporting timezone	UTC storage with explicit reporting timezone	Finalize during technical design.
Dashboard authorization	Backend-controlled	Verify actual UOAMS policies.
Aggregation	Daily and monthly	Finalize in Stage 7.
CSV export	Included in V1	Define authorization and export implementation in Stage 8.
23. Conclusion and Next Development Stage
Stage 3 establishes the functional information architecture of RevOS FUIM.

The seven pages collectively provide:
- Overall platform usage visibility.
- Feature utilization intelligence.
- Organization-level usage analysis.
- Individual user activity analysis.
- Feature adoption and engagement measurement.
- Historical usage analysis.
- Detailed event investigation.
The dashboard is designed to provide a complete view of RevOS feature utilization while maintaining clear boundaries with UOAMS, EFME, PMS, and Consumption & Usage Intelligence.

The design also establishes an important architectural principle: FUIM is an event-based historical intelligence system, not a consumable entitlement counter.

All valid feature usage records must be preserved so that RevOS can build a reliable historical understanding of how its platform is being utilized.