RevOS Feature Usage Intelligence & Monitoring (FUIM)
Stage 4 – Consolidated UI/UX Design Specification v1.0
Document Attribute	Description
Product	RevOS
Module	Feature Usage Intelligence & Monitoring (FUIM)
Stage	Stage 4 – Consolidated Dashboard UI/UX Design
Version	1.0
Status	Proposed Design Specification
Scope	Seven dashboard pages
Primary Users	RevOS administrators and authorized internal management users
Design Approach	One unified dashboard experience with reusable components
Implementation Platform	React, TypeScript, Supabase
Design Principle	V1 simplicity, consistency, analytical clarity, and extensibility
1. Purpose and Design Objectives
1.1 Purpose
This document defines the consolidated UI/UX design for the seven pages of the RevOS Feature Usage Intelligence & Monitoring module.

FUIM is intended to provide RevOS management with a centralized view of how users and customer organizations actually use the platform's features.

The dashboard should help management understand:
- Which RevOS features are being used.
- How frequently individual features are used.
- Which customer organizations are actively using RevOS.
- Which users are the most active.
- How feature adoption develops over time.
- Whether usage is growing, declining, or remaining stable.
- Which features have strong or weak adoption.
- What individual usage events have occurred when investigating specific activity.
The design must distinguish between feature usage, feature adoption, and consumable entitlement consumption.

FUIM measures actual feature activity. It is not intended to replace the separate Consumption & Usage Intelligence Dashboard, which monitors consumable entitlements such as AI credits.
1.2 Design Objectives
The dashboard should achieve six objectives.
Objective	UI/UX Requirement
Management visibility	Provide a clear overview of overall RevOS feature usage.
Feature intelligence	Enable comparison of feature usage and adoption.
Customer intelligence	Show usage patterns across customer organizations.
User intelligence	Identify active users and understand individual usage patterns.
Historical analysis	Preserve and visualize historical usage trends.
Operational investigation	Allow administrators to inspect individual usage records.
1.3 Seven-Page Dashboard Structure
The dashboard will contain seven pages.
Page ID	Page Name	Primary Purpose
FUIM-P01	Usage Overview	Overall feature usage and activity overview.
FUIM-P02	Feature Usage Analytics	Detailed analysis of feature-level usage.
FUIM-P03	Organization Usage Analytics	Analysis of usage across customer organizations.
FUIM-P04	User Usage Analytics	Analysis of individual user activity.
FUIM-P05	Feature Adoption & Engagement	Analysis of feature adoption and engagement levels.
FUIM-P06	Usage Trends & Historical Analysis	Historical usage patterns and period comparisons.
FUIM-P07	Usage Event Explorer	Investigation of individual usage events and operations.
The seven pages should share one consistent navigation structure, filtering mechanism, visual language, and interaction model.
2. Overall Dashboard Architecture
2.1 Navigation Structure
FUIM should be implemented as one dedicated dashboard section within the RevOS administration environment.

Recommended navigation:
Feature Usage Intelligence & Monitoring
│
├── 1. Usage Overview
│
├── 2. Feature Usage Analytics
│
├── 3. Organization Usage Analytics
│
├── 4. User Usage Analytics
│
├── 5. Feature Adoption & Engagement
│
├── 6. Usage Trends & Historical Analysis
│
└── 7. Usage Event Explorer

The navigation should remain visible when moving between FUIM pages.
Recommended navigation behavior
- Display the seven pages in a left-side navigation panel.
- Highlight the currently selected page.
- Keep the dashboard title visible.
- Provide a consistent breadcrumb or page title area.
- Preserve global filter selections when navigating between pages.
- Support navigation from charts and tables to related pages.
For desktop screens, use a persistent left navigation panel.

For smaller screens, the navigation panel may collapse into a menu.
2.2 Standard Page Layout
All seven pages should follow a common structure.
┌──────────────────────────────────────────────────────────┐
│ RevOS Administration                                     │
│ Feature Usage Intelligence & Monitoring                 │
├──────────────────────────────────────────────────────────┤
│ Dashboard Navigation                                     │
├──────────────────────────────────────────────────────────┤
│ Page Title                           Last Updated        │
│ Page Description                                         │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ KPI Summary Cards                                        │
├──────────────────────────────────────────────────────────┤
│ Main Analytical Visualization                            │
├──────────────────────────────────────────────────────────┤
│ Secondary Charts / Tables                                │
├──────────────────────────────────────────────────────────┤
│ Detailed Data / Drill-down                               │
└──────────────────────────────────────────────────────────┘

Not every page needs to use every section. The layout should adapt to the analytical purpose of each page.
2.3 Common Page Header
Each page should contain:
Element	Description
Page title	Name of the selected dashboard page.
Page description	One short sentence explaining its purpose.
Last updated	Timestamp of the latest successful data refresh.
Refresh button	Allows authorized users to request a data refresh.
Export button	Allows authorized users to export the current page's available data.
The refresh action should not imply that historical records are recalculated or overwritten. It should refresh the displayed analytics using the latest available records.
3. Shared Design System
3.1 Design Principles
The FUIM interface should follow these principles:
1. Management-oriented: Present the most important information first.
2. Data-driven: Use measurable metrics rather than decorative indicators.
3. Consistent: Reuse the same KPI cards, charts, tables, filters, and interaction patterns.
4. Progressive disclosure: Show summary information first, with details available through drill-down.
5. Historical integrity: Clearly distinguish historical data from current account or organization status.
6. Operational simplicity: Avoid unnecessary configuration and complex navigation in V1.
3.2 Visual Theme
FUIM should inherit the existing RevOS design system rather than introduce a separate visual identity.

The existing RevOS theme includes the following established palette references:
Theme Element	Light Theme Reference	Dark Theme Reference
Primary background	#051c2c	#121416
Secondary background	#1b2f3e	#1E2124
Accent	#00a3e0	#ED8936
These are reference tokens from the existing RevOS design direction. Gemini should inspect the current application theme and reuse its actual design tokens rather than hardcoding colors into FUIM components.
3.3 Shared KPI Cards
KPI cards should be used consistently throughout the seven pages.

A standard KPI card should contain:
┌──────────────────────────────┐
│ Active Users                 │
│                              │
│  1,248                       │
│                              │
│ ↑ 12.5% vs Previous Period   │
└──────────────────────────────┘

Each card should support:
- KPI title.
- Main numerical value.
- Optional comparison against a previous period.
- Optional contextual description.
- Optional information tooltip.
- Optional click-through to a detailed view.
KPI presentation rules
Condition	Display
Positive change	Upward indicator
Negative change	Downward indicator
No change	Neutral indicator
No comparison data	N/A
No available data	Data unavailable
Actual zero usage	0
Importantly, a zero value must not be used to represent missing instrumentation or unavailable data.
3.4 Shared Chart Components
Use reusable chart components wherever possible.
Chart Type	Recommended Use
Line chart	Historical usage trends.
Bar chart	Feature and organization rankings.
Horizontal bar chart	Ranked lists with long labels.
Stacked bar chart	Usage distribution by category.
Heatmap	Daily activity visualization.
Donut chart	Proportional distribution across a small number of categories.
Table	Detailed records and rankings.
Matrix / heatmap table	Feature usage across organizations.
Avoid using pie or donut charts where many categories would make the visualization difficult to interpret.
3.5 Shared Table Components
All tables should support, where relevant:
- Column sorting.
- Pagination.
- Search.
- Column labels and tooltips.
- Row-level drill-down.
- Empty states.
- Loading states.
- CSV export.
- Responsive presentation.
The default page size should be configurable, with 10, 25, and 50 rows as reasonable initial options.
3.6 Shared Filters
The seven pages should share one global filtering mechanism.

The filters should be displayed below the page header.
Global filter definitions
Filter	Type	Purpose
Date Range	Date range selector	Select the reporting period.
Year	Dropdown	Select a calendar year.
Month	Dropdown	Select a calendar month.
Account Type	Multi-select	Free, Paid, Super Paid, Enterprise.
Organization	Searchable selector	Select one or more organizations.
Feature	Searchable selector	Select one or more RevOS features.
Event Type	Multi-select	Filter by qualifying event types.
Event Result	Multi-select	Filter by success, failure, cancellation, etc.
The account type labels and underlying codes must be reconciled with PMS during implementation.
Filter behavior
1. Global filters apply to the currently selected page.
2. Changing a filter refreshes the page's displayed analytics.
3. Filters should remain selected when navigating between FUIM pages.
4. A Clear All action should reset filters to their default values.
5. Each page may have additional local filters when needed.
6. Drill-down navigation should preserve relevant filters.
Default filter settings
Recommended defaults:
Filter	Default
Date Range	Last 30 days
Account Type	All
Organization	All authorized organizations
Feature	All
Event Type	All qualifying event types
Event Result	All
The date range should be configurable and should not limit the availability of older historical records.
Important filtering consideration
The dashboard must distinguish between:
- The account type associated with an event when it occurred.
- The user's current account type.
Historical reporting should use the event-time account context, not silently reinterpret historical usage according to the user's current subscription.
4. Page 1 – Usage Overview
Page ID: FUIM-P01
4.1 Purpose
Usage Overview provides a consolidated view of RevOS feature usage across the platform.

It should be the default landing page when an authorized administrator opens FUIM.

The page should answer:
- How actively is RevOS being used?
- How many users and organizations are active?
- How many features are being used?
- Is usage increasing or decreasing?
- Which features generate the most activity?
- How has activity developed over time?
4.2 Page Layout
┌──────────────────────────────────────────────────────────┐
│ Usage Overview                                           │
│ Overall RevOS feature usage and activity                 │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ Total Usage Events │ Active Users │ Active Organizations │
│ Active Features    │ Executions   │ Success Rate         │
├──────────────────────────────────────────────────────────┤
│                                                          │
│              Daily Activity Heatmap                      │
│                                                          │
├──────────────────────────────────────────────────────────┤
│ Usage Trend                     Usage by Feature          │
│ [Line Chart]                    [Bar Chart]               │
├──────────────────────────────────────────────────────────┤
│ Top Organizations               Top Features              │
│ [Ranking Table]                 [Ranking Table]           │
└──────────────────────────────────────────────────────────┘

4.3 KPI Cards
Display six KPI cards.
KPI	Definition
Total Usage Events	Number of qualifying usage events during the selected period.
Active Users	Number of distinct users with qualifying usage activity.
Active Organizations	Number of distinct customer organizations with qualifying activity.
Active Features	Number of distinct features used during the selected period.
Total Executions	Number of distinct qualifying logical operations.
Execution Success Rate	Successful operations divided by operations with a final success/failure outcome.
The denominator and qualifying event rules must follow Stage 2's measurement specification.

In particular, an execution event and its corresponding completion event must not automatically be counted as two separate executions.
4.4 Daily Activity Heatmap
This is the most distinctive visualization on Page 1.

The design should be inspired by the GitHub contribution heatmap.
Layout
Daily Activity

       Jan        Feb        Mar        Apr        May
Mon    ░░░        ░░░        ▓▓▓        ░░░        ▓▓▓
Tue    ▓▓▓        ░░░        ███        ▓▓▓        ░░░
Wed    ░░░        ▓▓▓        ▓▓▓        ███        ░░░
Thu    ░░░        ░░░        ░░░        ▓▓▓        ███
Fri    ▓▓▓        ███        ░░░        ░░░        ▓▓▓
Sat    ░░░        ░░░        ▓▓▓        ░░░        ░░░
Sun    ░░░        ▓▓▓        ░░░        ░░░        ░░░

Less Activity  ░ ▒ ▓ █  More Activity

The actual display should use a calendar grid with one cell per date.
Heatmap measurement
The heatmap should display qualifying daily usage activity.

Suggested initial intensity bands:
Daily Qualifying Activity	Intensity
0	No activity
1–5	Low
6–20	Moderate
21–50	High
51+	Very high
These are proposed initial thresholds. They should be configurable rather than permanently hardcoded.
Tooltip
When a user moves the pointer over a date, display:
Date: 15 December 2026

Qualifying Usage Events: 128
Active Users: 36
Features Used: 8
Execution Operations: 52

The values should reflect the current global filters.
Interaction
Clicking a date cell should:
1. Navigate to Usage Event Explorer.
2. Set the selected date as the event date filter.
3. Preserve other relevant global filters.
4. Display the corresponding event records.
Important counting rule
The heatmap should not simply count every technical event generated by the application.

It should use the qualifying activity definition established in Stage 2.

This prevents execution initiation, completion, and internal technical events from artificially inflating activity.
4.5 Usage Trend Chart
Display a line chart showing qualifying usage activity over time.

Recommended selectable metrics:
- Usage events.
- Execution operations.
- Active users.
- Active organizations.
Recommended time intervals:
- Daily.
- Weekly.
- Monthly.
The chart should automatically select an appropriate interval based on the selected date range.
4.6 Usage by Feature
Display a horizontal bar chart ranking features by qualifying usage.

Example:
Pipeline Assessment       ███████████████  1,250
Lead Qualification        ███████████       920
GTMOS                     █████████         740
Value Engineering         ███████           580
Revenue Intelligence      █████             420

Clicking a feature should navigate to Page 2 with that feature selected.
4.7 Top Organizations
Display a table containing:
Organization	Account Type	Usage Events	Active Users	Features Used
Organization A	Enterprise	1,250	32	12
Organization B	Super Paid	890	8	9
Organization C	Enterprise	760	21	11
Clicking an organization opens Page 3 with the organization selected.
4.8 Top Features
Display a compact feature ranking table containing:
- Feature name.
- Usage events.
- Unique execution operations.
- Active users.
- Usage trend.
Clicking a feature opens Page 2.
5. Page 2 – Feature Usage Analytics
Page ID: FUIM-P02
5.1 Purpose
This page provides detailed analytical information about individual RevOS features.

It should help management understand which features are frequently used, which are less frequently used, and how feature usage differs across account types and organizations.
5.2 Page Layout
┌──────────────────────────────────────────────────────────┐
│ Feature Usage Analytics                                  │
│ Detailed analysis of individual RevOS features           │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ Total Features Used │ Usage Events │ Executions │ Users  │
├──────────────────────────────────────────────────────────┤
│                                                          │
│ Feature Usage Ranking                                    │
│ [Horizontal Bar Chart]                                   │
│                                                          │
├──────────────────────────────────────────────────────────┤
│ Feature Usage Trend                                      │
│ [Multi-series Line Chart]                                │
├──────────────────────────────────────────────────────────┤
│ Usage by Account Type            Event Distribution     │
│ [Stacked Bar Chart]               [Donut Chart]           │
├──────────────────────────────────────────────────────────┤
│ Feature Details Table                                    │
└──────────────────────────────────────────────────────────┘

5.3 KPI Cards
KPI	Definition
Features Used	Number of distinct features with qualifying activity.
Total Usage Events	Number of qualifying usage events.
Total Executions	Number of distinct qualifying operations.
Active Users	Number of distinct users who used at least one feature.
5.4 Feature Usage Ranking
Display a ranked horizontal bar chart.

Default ranking metric:

Qualifying Usage Events

Allow the administrator to change the ranking metric to:
- Unique executions.
- Active users.
- Active organizations.
This makes it possible to distinguish frequently accessed features from features used by many different customers.
5.5 Feature Usage Trend
Display a historical line chart.

The administrator should be able to:
- Select one or multiple features.
- Compare feature usage over time.
- Change the time interval.
- Compare different account types.
Avoid displaying too many lines simultaneously. The initial V1 interface should allow a manageable number of selected features.
5.6 Usage by Account Type
Use a stacked bar chart to compare usage across:
- Free.
- Paid.
- Super Paid.
- Enterprise.
The chart should use event-time account type.

This visualization helps management understand how feature usage is distributed across customer account categories.
5.7 Event Distribution
Display a chart showing the distribution of qualifying event types.

Possible categories include:
- View.
- Create.
- Execute.
- Complete.
- Update.
- Export.
Only event types included in the applicable measurement configuration should contribute to the chart.
5.8 Feature Details Table
Recommended columns:
Column	Description
Feature	Feature name.
Feature ID	Registered feature identifier.
Usage Events	Qualifying event count.
Executions	Unique qualifying operations.
Active Users	Distinct users.
Active Organizations	Distinct organizations.
Success Rate	Successful operations divided by eligible final outcomes.
Previous Period	Comparison with previous period.
Trend	Direction of change.
Clicking a feature opens a feature detail view.
Feature Detail View
The feature detail view should be a drill-down panel or dedicated detail route, not a separate eighth dashboard page.

It should contain:
1. Feature information.
2. Usage KPIs.
3. Historical usage trend.
4. Account type distribution.
5. Organization distribution.
6. User distribution.
7. Recent qualifying usage events.
The detail view should provide a link to Page 7 for deeper event investigation.
6. Page 3 – Organization Usage Analytics
Page ID: FUIM-P03
6.1 Purpose
This page provides usage analytics at the customer organization level.

It should help RevOS management understand:
- Which organizations actively use RevOS.
- Which organizations generate the highest usage.
- How usage differs between organizations.
- Which features each organization uses.
- How organizational usage develops over time.
6.2 Page Layout
┌──────────────────────────────────────────────────────────┐
│ Organization Usage Analytics                             │
│ Usage patterns across customer organizations            │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ Active Organizations │ Usage Events │ Active Users       │
│ Avg Usage / Org      │ Executions   │ Features Used      │
├──────────────────────────────────────────────────────────┤
│                                                          │
│ Organization Usage Ranking                               │
│ [Horizontal Bar Chart]                                   │
│                                                          │
├──────────────────────────────────────────────────────────┤
│ Organization Usage Trend                                 │
│ [Line Chart]                                             │
├──────────────────────────────────────────────────────────┤
│ Feature Usage by Organization                            │
│ [Matrix / Heatmap Table]                                 │
├──────────────────────────────────────────────────────────┤
│ Organization Details Table                               │
└──────────────────────────────────────────────────────────┘

6.3 KPI Cards
KPI	Definition
Active Organizations	Distinct customer organizations with qualifying activity.
Usage Events	Total qualifying usage events.
Active Users	Distinct users across the selected organizations.
Average Usage per Organization	Qualifying usage events divided by active organizations.
Executions	Number of distinct qualifying operations.
Features Used	Number of distinct features used.
Average usage per organization should not imply that all organizations have the same size or entitlement level.
6.4 Organization Usage Ranking
Display a horizontal bar chart ranking organizations.

Default metric:

Qualifying Usage Events

Alternative metrics:
- Unique executions.
- Active users.
- Features used.
Clicking an organization should open its detail view.
6.5 Organization Usage Trend
Display historical usage trends.

The administrator should be able to:
- Select individual organizations.
- Compare a limited number of organizations.
- Select usage events or executions.
- Change daily, weekly, or monthly intervals.
6.6 Feature Usage by Organization
This is an important visualization.

Use a matrix or heatmap table.

Example:
Organization	GTMOS	Lead Qualification	Pipeline Assessment	Value Engineering
Organization A	High	High	High	Medium
Organization B	Medium	High	Low	None
Organization C	High	Medium	High	High
The intensity should represent usage volume or another clearly defined metric.

The administrator should be able to change the displayed metric.

Clicking a cell should navigate to Page 2 or Page 7 with the corresponding organization and feature filters applied.

Important: A cell showing no activity must not automatically mean that the organization is entitled to use the feature but has not adopted it. Entitlement status must be considered separately.
6.7 Organization Details Table
Recommended columns:
Column	Description
Organization	Organization name.
Account Type	Event-time account type or selected reporting classification.
Usage Events	Qualifying usage events.
Executions	Unique qualifying operations.
Active Users	Distinct users.
Features Used	Distinct features.
Last Activity	Latest qualifying activity timestamp.
Trend	Historical direction.
6.8 Organization Detail View
This view should open when an administrator selects an organization.

It should contain:

A. Organization Profile
- Organization name.
- Organization ID.
- Current account type, if authorized and available.
- Current organization status, if available.
B. Usage KPIs
- Usage events.
- Executions.
- Active users.
- Features used.
- Last activity.
C. Usage Trend
- Daily, weekly, or monthly usage.
D. Feature Utilization
- Feature ranking.
- Feature usage distribution.
- Feature usage over time.
E. Active Users
- List of users associated with the organization who generated qualifying usage.
F. Recent Activity
- Recent qualifying usage events.
The detail view must respect the historical organization context associated with each event.

If an organization changes its structure or users move between organizations, historical activity should not silently be reassigned to the new organization.
7. Page 4 – User Usage Analytics
Page ID: FUIM-P04
7.1 Purpose
This page provides analytics about individual user activity.

It should help authorized RevOS administrators understand:
- How many users actively use RevOS.
- Which users are most active.
- How frequently users use the platform.
- Which features individual users use.
- How user activity changes over time.
Access to user-level analytics must be controlled by backend authorization.
7.2 Page Layout
┌──────────────────────────────────────────────────────────┐
│ User Usage Analytics                                     │
│ Individual user activity and usage patterns              │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ Active Users │ Total Events │ Executions │ Avg Usage/User│
├──────────────────────────────────────────────────────────┤
│                                                          │
│ User Activity Ranking                                    │
│ [Horizontal Bar Chart]                                   │
│                                                          │
├──────────────────────────────────────────────────────────┤
│ User Activity Trend                                      │
│ [Line Chart]                                             │
├──────────────────────────────────────────────────────────┤
│ User Feature Utilization                                 │
│ [Bar Chart]                                              │
├──────────────────────────────────────────────────────────┤
│ User Details Table                                       │
└──────────────────────────────────────────────────────────┘

7.3 KPI Cards
KPI	Definition
Active Users	Distinct users with qualifying activity.
Usage Events	Total qualifying usage events.
Executions	Distinct qualifying operations.
Average Usage per User	Qualifying events divided by active users.
7.4 User Activity Ranking
Display users ranked by qualifying usage events.

Alternative ranking metrics:
- Unique executions.
- Distinct features used.
- Active days.
Recommended columns in the ranking table:
User	Organization	Account Type	Usage Events	Executions	Features Used
Where available and authorized, the user name or display name should be shown instead of exposing internal identifiers.
7.5 User Activity Trend
Display historical activity.

The administrator should be able to select:
- One user.
- A limited number of users for comparison.
- Daily, weekly, or monthly intervals.
- Usage events or executions.
7.6 User Feature Utilization
Display the feature usage distribution of selected users.

Example:
Selected User: User A

Pipeline Assessment       ███████████  120
Lead Qualification        ███████       80
GTMOS                     █████         55
Value Engineering         ███           30

This helps identify the features most frequently used by individual users.
7.7 User Details Table
Recommended columns:
Column	Description
User	Authorized user display name.
Organization	Organization associated with the event.
Account Type	Event-time account type.
Usage Events	Qualifying event count.
Executions	Unique qualifying operations.
Features Used	Number of distinct features used.
Active Days	Number of distinct dates with qualifying activity.
Last Activity	Latest qualifying event timestamp.
7.8 User Detail View
Clicking a user opens a detail panel or dedicated detail route.

It should display:
1. User profile information permitted by the access policy.
2. Associated organization context.
3. Usage KPIs.
4. Historical usage trend.
5. Feature usage distribution.
6. Recent qualifying activity.
The user detail view should include a link to Page 7 to investigate the user's event records.
Privacy and access considerations
- Do not expose personal information that is unnecessary for usage analysis.
- Do not expose authentication credentials or sensitive account information.
- Apply backend authorization to every user-level query.
- Do not rely solely on frontend role checks.
- Restrict exports of user-level data to authorized administrators.
8. Page 5 – Feature Adoption & Engagement
Page ID: FUIM-P05
8.1 Purpose
This page focuses on feature adoption and engagement rather than raw usage volume.

A feature may generate a large number of usage events from a small number of users. Conversely, another feature may have broad adoption but relatively low usage frequency.

This page should help management distinguish between these situations.
8.2 Page Layout
┌──────────────────────────────────────────────────────────┐
│ Feature Adoption & Engagement                            │
│ Adoption, penetration and engagement across features     │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ Eligible Users │ Adopting Users │ Adoption Rate          │
│ Eligible Orgs  │ Adopting Orgs  │ Org Adoption Rate      │
├──────────────────────────────────────────────────────────┤
│                                                          │
│ Feature Adoption Ranking                                 │
│ [Horizontal Bar Chart]                                   │
│                                                          │
├──────────────────────────────────────────────────────────┤
│ Adoption vs Usage Frequency                              │
│ [Scatter Plot]                                           │
├──────────────────────────────────────────────────────────┤
│ Feature Engagement Distribution                          │
│ [Stacked Bar Chart]                                      │
├──────────────────────────────────────────────────────────┤
│ Feature Adoption Details                                 │
└──────────────────────────────────────────────────────────┘

8.3 KPI Cards
KPI	Definition
Eligible Users	Number of users eligible to use the selected features.
Adopting Users	Number of eligible users with qualifying usage.
User Adoption Rate	Adopting users divided by eligible users.
Eligible Organizations	Organizations with the relevant feature entitlement.
Adopting Organizations	Eligible organizations with qualifying usage.
Organization Adoption Rate	Adopting organizations divided by eligible organizations.
Adoption formula
User adoption rate:
User Adoption Rate =
Adopting Eligible Users / Total Eligible Users × 100

Organization adoption rate:
Organization Adoption Rate =
Adopting Eligible Organizations / Total Eligible Organizations × 100

Critical requirement: Users and organizations that are not entitled to use a feature must not be included in the adoption denominator.

For example, if a feature is only available to Super Paid and Enterprise users, Free and Paid users must not be counted as non-adopters.

Eligibility must be determined using the applicable entitlement rules and historical context for the reporting period.
8.4 Feature Adoption Ranking
Display features ranked by adoption rate.

Example:
Feature	Eligible Users	Adopting Users	Adoption Rate
GTMOS	1,000	720	72%
Lead Qualification	800	520	65%
Pipeline Assessment	600	330	55%
Value Engineering	400	160	40%
The actual figures will be calculated from the entitlement and usage records.
8.5 Adoption vs Usage Frequency
Use a scatter plot.

Each point represents one feature.

Suggested axes:
- X-axis: Adoption rate.
- Y-axis: Average qualifying usage frequency among adopting users.
This creates four analytical areas:
Area	Interpretation
High Adoption / High Frequency	Broadly adopted and frequently used.
High Adoption / Low Frequency	Widely adopted but used occasionally.
Low Adoption / High Frequency	Limited adoption but intensive use among adopters.
Low Adoption / Low Frequency	Limited adoption and limited engagement.
The chart should help management identify which features may need further investigation.

It should not automatically label a feature as unsuccessful based on a single reporting period.
8.6 Feature Engagement Distribution
Display the distribution of users by engagement classification.

Proposed V1 classifications:
Classification	Suggested Definition
Highly Engaged	Qualifying activity on 10 or more distinct days during the selected period.
Moderately Engaged	Qualifying activity on 4–9 distinct days.
Lightly Engaged	Qualifying activity on 1–3 distinct days.
Not Adopted	No qualifying activity during the selected period.
These thresholds are proposed initial defaults.

They should be configurable and documented.

For shorter reporting periods, the thresholds may need adjustment. The implementation should avoid comparing classifications across periods of materially different lengths without explaining the difference.
8.7 Feature Adoption Details Table
Recommended columns:
Column	Description
Feature	Feature name.
Eligible Users	Eligible user population.
Adopting Users	Users with qualifying activity.
User Adoption Rate	Percentage of eligible users adopting the feature.
Eligible Organizations	Eligible organizations.
Adopting Organizations	Organizations with qualifying activity.
Organization Adoption Rate	Percentage of eligible organizations adopting the feature.
Average Frequency	Average usage frequency among adopters.
Engagement Distribution	Distribution across engagement categories.
Clicking a feature should open its detailed adoption view.
9. Page 6 – Usage Trends & Historical Analysis
Page ID: FUIM-P06
9.1 Purpose
This page provides historical analysis of RevOS feature usage.

It should enable management to understand:
- How usage has developed over time.
- Whether usage is increasing or declining.
- Which features are growing fastest.
- How account types differ in usage trends.
- Whether usage patterns show seasonal or periodic changes.
9.2 Page Layout
┌──────────────────────────────────────────────────────────┐
│ Usage Trends & Historical Analysis                       │
│ Long-term usage patterns and period comparisons          │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ Total Historical Events │ Active Users │ Active Orgs     │
│ Total Executions        │ Usage Growth │ Features Used   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│ Historical Usage Trend                                   │
│ [Line Chart]                                             │
│                                                          │
├──────────────────────────────────────────────────────────┤
│ Period Comparison                                        │
│ [Grouped Bar Chart]                                      │
├──────────────────────────────────────────────────────────┤
│ Feature Growth Ranking                                   │
│ [Horizontal Bar Chart]                                   │
├──────────────────────────────────────────────────────────┤
│ Historical Usage Table                                   │
└──────────────────────────────────────────────────────────┘

9.3 KPI Cards
KPI	Definition
Total Historical Events	Qualifying events during the selected period.
Active Users	Distinct users with qualifying activity.
Active Organizations	Distinct organizations with qualifying activity.
Total Executions	Distinct qualifying operations.
Usage Growth	Change in qualifying usage compared with the previous equivalent period.
Features Used	Distinct features with qualifying activity.
9.4 Historical Usage Trend
Display a line chart with selectable metrics:
- Usage events.
- Executions.
- Active users.
- Active organizations.
- Active features.
Support the following intervals:
- Daily.
- Weekly.
- Monthly.
- Quarterly.
The default interval should depend on the selected reporting period.

For example:
Reporting Period	Suggested Default Interval
Up to 30 days	Daily
31–180 days	Weekly
181–730 days	Monthly
More than 730 days	Monthly or Quarterly
9.5 Period Comparison
Allow comparison between two reporting periods.

Examples:
- Current month vs previous month.
- Current quarter vs previous quarter.
- Current year vs previous year.
- Custom period vs custom period.
The visualization should display:
- Usage events.
- Executions.
- Active users.
- Active organizations.
Percentage change should be calculated only when the comparison period has a valid non-zero denominator.

If the previous period has zero usage, display an appropriate label such as "No previous activity" rather than an infinite growth percentage.
9.6 Feature Growth Ranking
Display features ranked by their change in usage.

Example:
Feature	Previous Period	Current Period	Change
Pipeline Assessment	500	750	+50%
Value Engineering	300	420	+40%
GTMOS	600	660	+10%
Lead Qualification	700	650	-7.1%
The administrator should be able to switch between:
- Absolute change.
- Percentage change.
- Change in active users.
- Change in active organizations.
9.7 Historical Usage Table
Recommended columns:
Period	Usage Events	Executions	Active Users	Active Organizations	Features Used
Clicking a period should navigate to Page 7 with the corresponding date range applied.
9.8 Historical Data Integrity
Historical usage must be preserved permanently.

The following rules apply:
1. Historical usage records must not be reset monthly.
2. Historical account type should reflect the event-time account type.
3. Historical organization context should reflect the event-time organization.
4. Changes in current organization hierarchy must not silently rewrite past activity.
5. Changes to measurement configurations must preserve the measurement version associated with each event.
6. Any historical correction must be traceable.
The dashboard must clearly indicate when historical data is incomplete or when instrumentation was not yet active.
10. Page 7 – Usage Event Explorer
Page ID: FUIM-P07
10.1 Purpose
Usage Event Explorer provides access to detailed feature usage records.

It is the operational investigation page of FUIM.

It should help authorized administrators investigate:
- What usage activity occurred.
- Which feature generated the activity.
- Which user initiated the activity.
- Which organization was associated with it.
- When it occurred.
- Whether the corresponding operation succeeded or failed.
- Which events belong to the same logical operation.
10.2 Page Layout
┌──────────────────────────────────────────────────────────┐
│ Usage Event Explorer                                    │
│ Search and investigate individual usage records         │
├──────────────────────────────────────────────────────────┤
│ Global Filters                                           │
├──────────────────────────────────────────────────────────┤
│ Search Event ID / Operation ID / User / Organization     │
├──────────────────────────────────────────────────────────┤
│ Total Events │ Successful │ Failed │ Unique Operations  │
├──────────────────────────────────────────────────────────┤
│                                                          │
│ Usage Event Records                                      │
│                                                          │
│ Event ID | Timestamp | Feature | User | Org | Result     │
│                                                          │
│                                                          │
├──────────────────────────────────────────────────────────┤
│ Event Detail Panel (on row selection)                    │
└──────────────────────────────────────────────────────────┘

10.3 KPI Cards
KPI	Definition
Total Events	Number of event records matching the filters.
Successful Events	Number of qualifying event records with successful outcomes, where applicable.
Failed Events	Number of qualifying event records with failed outcomes, where applicable.
Unique Operations	Number of distinct logical operations represented in the filtered records.
Event outcomes and operation outcomes must remain distinct. An event record's result must not automatically be treated as the final outcome of its associated operation.
10.4 Search Functionality
Provide one search box supporting:
- Event ID.
- Operation ID.
- Feature name or ID.
- User identifier or authorized display name.
- Organization name or identifier.
The search should support exact identifiers and reasonable partial text searches where applicable.
10.5 Event Records Table
Recommended columns:
Column	Description
Event ID	Unique event identifier.
Timestamp	Event timestamp.
Feature	Feature associated with the event.
Event Type	Type of usage event.
User	User associated with the event.
Organization	Event-time organization context.
Account Type	Event-time account type.
Operation ID	Logical operation identifier, if applicable.
Event Result	Event-level result.
Source Module	RevOS module that generated the event.
The table should support:
- Sorting by timestamp.
- Sorting by feature.
- Filtering by event type.
- Filtering by result.
- Search by identifiers.
- Pagination.
- CSV export.
10.6 Event Detail Panel
When an administrator selects an event, open a detail panel.

Recommended structure:

A. Event Information
Field	Description
Event ID	Unique event identifier.
Event Timestamp	Time the event occurred.
Recorded Timestamp	Time the event was recorded by the backend.
Event Type	Event classification.
Event Result	Event-level outcome.
B. Feature Information
- Feature ID.
- Feature name.
- Parent feature ID, if applicable.
- Measurement configuration version.
C. User and Organization Context
- User ID.
- Authorized user display name.
- Organization ID.
- Organization name, where available.
- Event-time account type.
- Entitlement status.
D. Operation Information
- Operation ID.
- Operation type.
- Operation status.
- Start timestamp.
- Completion timestamp.
- Duration.
E. Additional Information
- Source module.
- Related business object, if available.
- Event metadata, subject to security and privacy controls.
10.7 Operation Lifecycle View
When an event has an associated operation ID, provide an option to inspect the operation lifecycle.

Example:
Operation: OP-123456

1. INITIATED
   10:30:01

2. EXECUTION
   10:30:02

3. COMPLETE
   10:30:08

Final Status: SUCCESS
Duration: 7 seconds

This is a conceptual display.

The actual lifecycle steps must be derived from the event and operation data model. The interface must not invent lifecycle events that were not recorded.

The operation view should help administrators distinguish one logical execution from the multiple event records that may describe its lifecycle.
10.8 Event Explorer Data Access
The Event Explorer should be accessible only to authorized administrative users.

The frontend should not directly expose unrestricted access to the underlying event ledger.

Queries should be performed through appropriately authorized backend endpoints or Edge Functions.
11. Cross-Page Navigation and Drill-Down Design
A key objective of FUIM is to make the seven pages work together as one analytical environment.

Users should be able to move from a high-level KPI to the underlying usage records without manually rebuilding filters.
11.1 Recommended Drill-Down Relationships
Starting Page	User Action	Destination	Filter Applied
P01 Usage Overview	Click heatmap date	P07 Event Explorer	Selected date
P01 Usage Overview	Click feature	P02 Feature Analytics	Selected feature
P01 Usage Overview	Click organization	P03 Organization Analytics	Selected organization
P02 Feature Analytics	Click feature	Feature Detail View	Selected feature
P02 Feature Analytics	Click usage count	P07 Event Explorer	Selected feature and period
P03 Organization Analytics	Click organization	Organization Detail View	Selected organization
P03 Organization Analytics	Click feature matrix cell	P07 Event Explorer	Organization and feature
P04 User Analytics	Click user	User Detail View	Selected user
P04 User Analytics	Click usage count	P07 Event Explorer	Selected user and period
P05 Adoption	Click feature	Feature Adoption Detail View	Selected feature
P06 Historical Analysis	Click period	P07 Event Explorer	Selected period
11.2 Filter Preservation
When navigating between pages:
- Preserve date range.
- Preserve account type.
- Preserve organization selection.
- Preserve feature selection.
- Preserve relevant event filters.
If a drill-down action introduces a new filter, add it without discarding existing compatible filters.

Provide a visible filter summary so administrators can understand the context of the displayed data.
11.3 Navigation Back
Users should be able to return to the previous analytical view without losing their filter selections.

The implementation should use a consistent route and query-state mechanism rather than relying solely on transient component state.
12. Shared Interaction and Data States
All seven pages must handle the same basic interface states consistently.
12.1 Loading State
While data is loading:
- Display skeleton KPI cards.
- Display chart placeholders.
- Keep page navigation responsive.
- Avoid displaying misleading temporary zero values.
12.2 Empty State
If no qualifying activity exists for the selected filters, display:
No Usage Activity Found

There is no qualifying feature usage activity
for the selected reporting period and filters.

Provide a Clear Filters action.
12.3 Data Unavailable State
If the underlying data is unavailable, display a different message:
Usage Data Currently Unavailable

The dashboard could not retrieve the required usage data.
Please try again later.

This must not be confused with zero usage.
12.4 Instrumentation Not Available State
If a feature was not instrumented during a particular period, display:
Measurement Data Not Available

Usage measurement was not available for this feature
during the selected period.

This is important when introducing FUIM to an application with existing historical activity but no historical event instrumentation.

The dashboard must not present unmeasured historical activity as zero usage.
12.5 Error State
If a request fails:
- Display a clear error message.
- Provide a retry action.
- Preserve current filter selections.
- Avoid exposing backend errors, SQL statements, or sensitive implementation details.
12.6 Data Freshness
Every page should display the latest successful data refresh timestamp.

If data is aggregated asynchronously, the dashboard should distinguish the latest event timestamp from the latest aggregation refresh timestamp where this information is available.
13. Date, Time, and Reporting Rules
Date and time handling is particularly important for historical analytics.

The following rules should guide the UI.
13.1 Timestamp Display
Store and process event timestamps using UTC as the canonical time reference.

The UI should display timestamps using the configured reporting timezone.

The timezone should be clearly identifiable in the interface or tooltip.
13.2 Daily Aggregation
Daily heatmap cells and daily charts must use one explicitly defined reporting timezone.

Do not mix UTC daily aggregation with organization-local daily aggregation without a clear rule.
13.3 Date Range Selection
The date range selector should support:
- Today.
- Yesterday.
- Last 7 days.
- Last 30 days.
- Last 90 days.
- This month.
- Previous month.
- This quarter.
- This year.
- All available history.
- Custom date range.
The selected period should be displayed clearly.
13.4 Historical Comparison
For period comparisons, use equivalent reporting intervals.

For example, a comparison between two months should account for the difference in the number of calendar days where appropriate.
14. Export and Reporting
14.1 CSV Export
V1 should support CSV export for:
- Feature ranking.
- Organization ranking.
- User ranking.
- Adoption details.
- Historical usage summaries.
- Event records.
Exported data must reflect the currently selected filters and the user's authorized data scope.
14.2 Export Controls
The export action should:
1. Use the same backend authorization as the dashboard.
2. Respect pagination-independent export limits.
3. Avoid exporting unauthorized user or organization data.
4. Include relevant date and filter context.
5. Use clear column names.
For large event datasets, exports should be limited or generated asynchronously rather than allowing unrestricted full-table downloads.
14.3 V1 Reporting Scope
V1 does not need a separate report builder or scheduled report engine.

The priority is to provide reliable interactive analytics and straightforward CSV export.
15. Responsive Design
FUIM is primarily an administrative analytics dashboard. Desktop screens should receive priority, but the interface should remain usable on tablets and mobile devices.
15.1 Desktop
Recommended layout:
- Persistent left navigation.
- Horizontal global filter bar.
- KPI cards arranged in a row.
- Charts arranged in two-column layouts where appropriate.
- Full-width tables.
15.2 Tablet
Recommended layout:
- Collapsible left navigation.
- Filters arranged across multiple rows.
- KPI cards displayed in two columns.
- Charts displayed in one or two columns depending on available width.
- Tables with horizontal scrolling where necessary.
15.3 Mobile
Recommended layout:
- Collapsible navigation menu.
- Filters in a compact expandable panel.
- KPI cards displayed vertically or in a two-column grid.
- Charts displayed one per row.
- Tables replaced by compact cards where a full table would be difficult to use.
Mobile presentation should prioritize readability rather than attempting to reproduce the desktop layout at a smaller size.
16. Accessibility and Usability
The following requirements should be applied consistently:
1. Use clear page titles and descriptive labels.
2. Avoid relying exclusively on colors to communicate meaning.
3. Provide tooltips or labels for chart values.
4. Support keyboard navigation for interactive elements.
5. Use readable font sizes and sufficient contrast.
6. Ensure chart information is also available through accessible labels or tables.
7. Clearly distinguish positive, negative, and neutral indicators.
8. Use consistent date, time, and number formatting.
9. Provide clear descriptions for empty and error states.
10. Ensure interactive table rows and chart elements have appropriate accessible names.
17. Data and Backend Dependencies
The UI design depends on the availability of reliable underlying data.

The following table maps the dashboard pages to their principal data requirements.
Page	Primary Data Requirements
P01 Usage Overview	Qualifying usage events, operations, users, organizations, features, daily aggregations.
P02 Feature Usage Analytics	Feature registry, event records, operation records, feature-level aggregations.
P03 Organization Usage Analytics	Organization identity, historical organization context, event records, organization-level aggregations.
P04 User Usage Analytics	User identity, event records, authorized user display information, user-level aggregations.
P05 Feature Adoption & Engagement	Feature entitlements, eligible user and organization populations, qualifying usage records, measurement rules.
P06 Usage Trends & Historical Analysis	Historical event records, historical aggregations, measurement versions, reporting timezone.
P07 Usage Event Explorer	Event ledger, operation records, feature registry, user and organization references, authorization controls.
17.1 Reuse Existing RevOS Infrastructure
The implementation should reuse existing infrastructure wherever possible.
Existing RevOS System	FUIM Dependency
Supabase Auth	User identity.
UOAMS	Organization identity, hierarchy, visibility, administrative access.
EFME	Feature registry, feature entitlements, eligibility.
PMS	Account types and plan-related context.
Supabase Database	Persistent usage records and analytics data.
Supabase Edge Functions	Authorized backend queries and analytics endpoints.
Existing RevOS UI Framework	Shared design system, navigation, components.
These dependencies are architectural requirements, not confirmation that the required tables, APIs, or components already exist in the current implementation.
17.2 Database Verification Requirement
The UI should be designed against the logical data requirements in this document.

However, Gemini must inspect the actual RevOS codebase and Supabase schema before implementing the data layer.

Gemini must verify:
- Existing feature registry and feature IDs.
- Existing user and organization structures.
- Existing organization hierarchy and visibility logic.
- Existing account type and entitlement structures.
- Existing usage, audit, or event tracking mechanisms.
- Existing database views and aggregation mechanisms.
- Existing RLS policies and authorization helper functions.
- Existing Edge Functions and frontend API conventions.
The implementation should reuse existing structures wherever appropriate and avoid creating duplicate tables or conflicting logic.
18. V1 Scope and Out-of-Scope Items
18.1 V1 Included Scope
The initial FUIM release should include:
Capability	V1
Seven dashboard pages	Included
Global filtering	Included
Usage KPI cards	Included
Daily activity heatmap	Included
Feature usage ranking	Included
Organization usage analytics	Included
User usage analytics	Included, subject to authorization
Feature adoption analytics	Included, subject to entitlement data
Historical trend analysis	Included
Period comparisons	Included
Usage Event Explorer	Included
Event and operation drill-down	Included
CSV export	Included
Historical usage preservation	Included
Backend authorization	Included
UOAMS integration	Included
EFME integration	Included
PMS integration	Included
18.2 Out of Scope for V1
The following capabilities should be deferred:
- Predictive usage analytics.
- AI-generated usage recommendations.
- Automated customer engagement campaigns.
- Automated adoption intervention workflows.
- Anomaly detection.
- Advanced cohort analysis.
- Scheduled executive reports.
- Customer-facing usage dashboards.
- Complex report builders.
- Advanced behavioral segmentation.
These capabilities may be considered in future versions after the initial usage measurement and reporting infrastructure is proven reliable.
19. UI Component Architecture
To avoid unnecessary complexity, FUIM should be developed using a limited set of reusable components.

Recommended component structure:
FUIM
│
├── FUIMLayout
│   ├── FUIMSidebar
│   ├── FUIMHeader
│   └── FUIMPageContainer
│
├── Shared Components
│   ├── GlobalFilterBar
│   ├── KPIGrid
│   ├── KPICard
│   ├── ChartCard
│   ├── DataTable
│   ├── DateRangeSelector
│   ├── FilterSummary
│   ├── ExportButton
│   ├── LoadingState
│   ├── EmptyState
│   └── ErrorState
│
├── Usage Overview
│   ├── ActivityHeatmap
│   ├── UsageTrendChart
│   └── UsageRanking
│
├── Feature Analytics
│   ├── FeatureRankingChart
│   ├── FeatureTrendChart
│   └── FeatureDetails
│
├── Organization Analytics
│   ├── OrganizationRanking
│   ├── OrganizationTrend
│   └── FeatureOrganizationMatrix
│
├── User Analytics
│   ├── UserRanking
│   ├── UserTrend
│   └── UserFeatureUtilization
│
├── Adoption Analytics
│   ├── AdoptionRanking
│   ├── AdoptionScatterPlot
│   └── EngagementDistribution
│
├── Historical Analytics
│   ├── HistoricalTrend
│   ├── PeriodComparison
│   └── FeatureGrowthRanking
│
└── Usage Event Explorer
    ├── EventSearch
    ├── EventTable
    ├── EventDetailPanel
    └── OperationLifecycleView

This is a logical component organization, not a requirement to create every component as a separate file.

Gemini should follow the existing RevOS frontend conventions and avoid unnecessary component fragmentation.
20. UI/UX Acceptance Criteria
The Stage 4 design will be considered successfully implemented when the following conditions are satisfied.
ID	Acceptance Criterion
UI-01	All seven FUIM pages are accessible through one consistent navigation structure.
UI-02	All pages use a consistent RevOS visual theme.
UI-03	Global filters are available and behave consistently across pages.
UI-04	Filter selections are preserved during cross-page navigation.
UI-05	KPI cards distinguish zero values from unavailable data.
UI-06	Page 1 displays a daily activity heatmap.
UI-07	Clicking a heatmap cell opens Page 7 with the selected date.
UI-08	Page 2 provides feature-level usage analysis.
UI-09	Page 3 provides organization-level usage analysis.
UI-10	Page 4 provides user-level usage analysis subject to backend authorization.
UI-11	Page 5 calculates adoption using eligible populations.
UI-12	Page 6 supports historical trends and period comparisons.
UI-13	Page 7 supports event search and detailed event inspection.
UI-14	Logical operations are distinguishable from individual event records.
UI-15	Organization and account type context is historically accurate.
UI-16	All charts and tables respond to applicable filters.
UI-17	Loading, empty, unavailable, and error states are handled consistently.
UI-18	CSV exports respect current filters and authorization.
UI-19	Desktop, tablet, and mobile layouts remain usable.
UI-20	The implementation reuses existing RevOS infrastructure wherever possible.
21. Implementation Guidance for Gemini AI Studio
This section establishes the implementation expectations that should be followed when the design is translated into the actual RevOS application.

It is not the final implementation master prompt; that will be prepared after the remaining FUIM technical stages.
21.1 General Implementation Principles
Gemini should:
1. Inspect the existing RevOS frontend before creating new pages.
2. Reuse existing layout, navigation, styling, and component conventions.
3. Avoid creating a separate design system for FUIM.
4. Use reusable chart, table, filter, and KPI components.
5. Avoid hardcoding feature names, account types, or organization structures.
6. Retrieve feature information from the existing feature registry.
7. Use backend-provided data for dashboard analytics.
8. Avoid implementing business logic solely in the frontend.
9. Preserve global filters when navigating between pages.
10. Apply backend authorization to every analytics query.
21.2 No Premature Database Changes
The UI implementation must not assume that the proposed FUIM database schema has already been deployed.

Before implementing database-dependent functionality, Gemini must inspect the existing schema and complete the database reconciliation process described in the Stage 5 specification.

The UI can be designed and developed against agreed API contracts or temporary mock data while backend architecture is being verified.

However, mock data must be clearly separated from production data.
21.3 Avoid Overengineering
For V1:
- Use a single FUIM dashboard module.
- Use seven primary dashboard pages.
- Use shared components.
- Use a simple global filter mechanism.
- Use existing RevOS authorization.
- Use straightforward charts and tables.
- Avoid building a general-purpose analytics framework.
- Avoid introducing additional state-management libraries unless the existing application requires them.
- Avoid duplicating functionality already available in RevOS.
The objective is a reliable and maintainable analytics dashboard, not a new analytics platform within RevOS.