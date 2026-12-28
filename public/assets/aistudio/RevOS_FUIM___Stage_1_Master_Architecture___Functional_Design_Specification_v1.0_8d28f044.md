RevOS Feature Usage Intelligence & Monitoring (FUIM)
Master Architecture & Functional Design Specification v1.0
Document Classification: Product Architecture & Functional Design
Product: RevOS – Revenue Operating System
System: Feature Usage Intelligence & Monitoring (FUIM)
Version: 1.0
Status: Baseline Specification
Development Stage: Stage 1 – Master Architecture & Functional Design
PART 1. SYSTEM INTRODUCTION
1.1 Background
RevOS provides different account types with different feature entitlements. These include:
- Free
- Paid
- Super Paid
- Enterprise
Each account type has access to a defined collection of features and functionalities according to the authoritative RevOS Feature Matrix and Backend Feature Entitlements configuration.

While the existing Entitlement Management System determines which features an account is entitled to access, it is equally important to understand how those features are actually being utilized.

The Feature Usage Intelligence & Monitoring (FUIM) system is designed to provide this capability.

FUIM will systematically capture, record, monitor, aggregate, and analyze feature usage activities across the entire RevOS platform.

It will maintain a comprehensive historical record of feature utilization at both individual user and organizational levels.

The resulting information will support:
1. Platform-wide product usage monitoring.
2. Organization-level feature utilization analysis.
3. Individual user activity monitoring.
4. Subscription and account-type utilization analysis.
5. Historical feature adoption analysis.
6. Product management and feature optimization.
7. Future customer engagement and retention intelligence.
1.2 Primary Objectives
FUIM has six primary objectives.

Objective 1 – Comprehensive Feature Activity Recording

Capture meaningful usage activities associated with all features defined in the RevOS Feature Matrix.

Objective 2 – Historical Usage Preservation

Maintain permanent historical records of qualifying feature usage events, independently of subscription renewal, account upgrades, downgrades, or monthly entitlement resets.

Objective 3 – Organization-Level Monitoring

Enable feature usage monitoring across individual organizations, including Enterprise organizational hierarchies.

Objective 4 – Feature Utilization Intelligence

Transform individual usage events into meaningful feature adoption and utilization metrics.

Objective 5 – Administrative Visibility

Provide RevOS administrators with centralized visibility into feature usage across all account types, organizations, users, and features.

Objective 6 – Product Intelligence

Establish a reliable foundation for understanding feature adoption, customer engagement, and the commercial value of RevOS functionalities.
1.3 Scope
FUIM V1 covers:
Category	Scope
Feature activity tracking	Included
Feature execution tracking	Included
Successful/failed execution tracking	Included
Historical event recording	Included
Individual user monitoring	Included
Organization monitoring	Included
Enterprise hierarchy monitoring	Included
Account-type classification	Included
Historical analytics	Included
Daily/monthly/yearly aggregation	Included
Feature utilization dashboard	Included
Activity heatmap	Included
Historical event inspection	Included
CSV data export	Included
Predictive adoption analytics	Future
AI-generated customer adoption recommendations	Future
Automated subscription upgrade recommendations	Future
PART 2. RELATIONSHIP WITH REVOS ENTITLEMENT MANAGEMENT
2.1 Overall Architecture
FUIM shall operate as an independent monitoring and analytics component within the broader RevOS Entitlement Management architecture.

The overall structure shall be:
              REVOS PLATFORM
                    |
                    |
       REVOS ENTITLEMENT MANAGEMENT
                    |
          +---------+---------+
          |                   |
          v                   v
   Feature Entitlement   Consumable Entitlement
     Management             Management
          |                   |
          v                   v
   Feature Usage          Consumable Usage
   Monitoring             Monitoring
          |                   |
          v                   v
   FUIM Event Ledger      Consumable Usage Ledger
          |                   |
          v                   v
   Feature Usage          Consumption & Usage
   Aggregation            Intelligence
          |                   |
          v                   v
   Feature Usage          Consumable Usage
   Intelligence            Intelligence
          |                   |
          +---------+---------+
                    |
                    v
           REVOS ADMINISTRATION
              INTELLIGENCE

The two monitoring systems shall share common identity and entitlement information but maintain independent event records, measurement methodologies, and analytics.
2.2 Separation from Consumable Entitlement Monitoring
This separation is mandatory.
Dimension	Consumable Monitoring	FUIM
Main purpose	Resource consumption	Feature utilization
Primary measurement	Quantity consumed	Number of usage events
Examples	AI credits, AI requests	GTMOS, Pipeline Assessment
Historical records	Consumption ledger	Feature usage ledger
Monthly reset	Monthly consumption counters reset	No historical reset
Organization tracking	Yes	Yes
User tracking	Yes	Yes
Account-type relationship	Consumable quotas	Feature entitlements
Main dashboard	Consumption & Usage Intelligence	Feature Usage Intelligence
Example
A user executes Pipeline Assessment.

The activity generates two independent monitoring records.

FUIM records:
- Feature: Pipeline Assessment
- Event: Execute
- Status: Successful
- Organization: Organization A
- User: User 01
- Event count: 1
Consumable Monitoring records:
- Resource: AI credits
- Consumption: Actual credits consumed
- Organization: Organization A
- User: User 01
Neither system should depend on the other to establish its primary historical record.

Where the two records are related to the same operation, they may share a correlation identifier.
PART 3. FEATURE REGISTRY AND ENTITLEMENT INTEGRATION
3.1 Authoritative Feature Registry
FUIM shall use the existing RevOS Feature Registry and authoritative 30-feature matrix as its source of feature definitions.

The existing feature registry shall remain the single source of truth.

FUIM must not create another independent feature definition or entitlement registry.

Each feature shall have a unique, stable Feature ID.

Recommended feature metadata:
Field	Description
feature_id	Unique feature identifier
feature_code	Stable technical identifier
feature_name	Display name
feature_category	Functional category
feature_description	Feature description
entitlement_key	Corresponding entitlement identifier
monitoring_enabled	Whether event monitoring is enabled
status	Active/inactive
Feature IDs must remain stable even when display names or descriptions change.
3.2 Entitlement Relationship
FUIM must distinguish between three conditions:
1. A feature is available in the RevOS Feature Registry.
2. A feature is entitled to an account or organization.
3. A feature is actually utilized.
These conditions must not be confused.

For example:
Feature	Registry	Entitled	Utilized
GTMOS	Yes	Yes	Yes
Pipeline Assessment	Yes	Yes	Yes
Revenue Intelligence	Yes	Yes	No
Enterprise Administration	Yes	No	No
This distinction allows RevOS to identify the gap between subscription benefits and actual utilization.
3.3 Account-Type Classification
Every feature usage event shall be associated with the account type applicable to the usage context at the time of the event.

Supported account types:
- Free
- Paid
- Super Paid
- Enterprise
The system must preserve the historical account type recorded when the event occurred.

For example:

A user initially subscribed to Paid and subsequently upgraded to Super Paid.

Historical usage records must retain the original Paid classification.

The system must not retroactively reclassify earlier events.
3.4 Enterprise Organizational Structure
FUIM shall integrate with the existing UOAMS organizational identity and hierarchy architecture.

Each event must be associated with:
- Organization ID.
- User ID.
- Relevant organizational hierarchy context, where applicable.
The system must respect the existing organizational visibility and hierarchy access controls.

For Enterprise accounts, FUIM should support:
1. Enterprise-wide usage.
2. Parent organization usage.
3. Subsidiary or child organization usage.
4. Individual organizational unit usage.
5. Individual user usage.
Organizational reporting must follow the existing UOAMS hierarchy and visibility rules.

FUIM must not independently redefine organizational access permissions.
PART 4. FEATURE USAGE MEASUREMENT METHODOLOGY
This is one of the most important parts of FUIM.

Different RevOS features perform different business functions. Therefore, the system needs a standardized event classification methodology while allowing individual features to define their own meaningful usage activities.
4.1 Definition of a Feature Usage Event
A Feature Usage Event is a recorded occurrence of a user performing a qualifying activity associated with a specific RevOS feature.

Examples include:
- Accessing a feature.
- Creating an object within a feature.
- Executing a feature's primary functionality.
- Completing an operation.
- Updating an existing object.
- Exporting feature-related information.
Every qualifying event must have a unique Event ID and timestamp.
4.2 Standard Event Classification
FUIM V1 shall support the following event classifications.
Event Type	Description	Example
ACCESS	Entering or accessing a feature	Opening GTMOS
VIEW	Viewing existing information	Reviewing a GTMOS assessment
CREATE	Creating a new business object	Creating a campaign
EXECUTE	Initiating a primary feature operation	Running Pipeline Assessment
COMPLETE	Successfully completing an operation	Completing an assessment
UPDATE	Modifying existing information	Updating an opportunity
EXPORT	Exporting feature-related information	Exporting a business case
These event types shall be standardized across RevOS.

However, not every feature must implement every event type.

For example, a feature that does not support data export does not need an EXPORT event.
4.3 Two Primary Usage Measurement Categories
FUIM shall distinguish between Feature Activity and Feature Execution.
A. Feature Activity
Feature Activity measures qualifying user interactions with a feature.

It includes:
- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT
This measurement provides an understanding of the overall activity associated with a feature.
B. Feature Execution
Feature Execution measures meaningful utilization of a feature's primary business functionality.

For V1, EXECUTE and COMPLETE shall be recorded as separate events, but the system must not automatically count both as two executions.

Instead:
- EXECUTE measures an initiated operation.
- COMPLETE measures a successfully completed operation.
The system should provide separate metrics for:
1. Execution attempts.
2. Successful executions.
3. Failed executions.
4. Completion rate.
This avoids inflating execution counts.
Important counting rule
One business operation may generate several different events.

For example:
Pipeline Assessment
       |
       v
    ACCESS
       |
       v
     VIEW
       |
       v
    EXECUTE
       |
       v
    COMPLETE

This represents four qualifying activity events but only one execution attempt and one successful completion.

The analytics engine must preserve this distinction.
4.4 Meaningful Activity and Noise Reduction
Not every frontend interaction should become a usage event.

The following should generally not be recorded as feature usage events:
- Mouse movements.
- Scrolling.
- Repeated component rendering.
- Automatic background refreshes.
- Internal frontend navigation without meaningful feature interaction.
- Duplicate requests generated by network retries.
- System-generated background processing that does not represent user activity.
ACCESS events should be generated only when a genuine user-initiated feature access occurs.

The system should also prevent excessive event generation through debouncing or appropriate event deduplication rules.
PART 5. FEATURE-SPECIFIC EVENT MAPPING
5.1 General Requirements
The 30 features in the authoritative Feature Matrix must be reviewed and mapped to the standardized event classification.

Each feature shall have a corresponding Feature Usage Measurement Definition.

This definition should specify:
Field	Description
feature_id	Feature identifier
supported_event_types	Applicable event classifications
primary_execution_event	Main execution event
completion_event	Successful completion event
counting_rule	How the event is counted
deduplication_rule	Duplicate prevention logic
event_source	Backend operation generating the event
monitoring_enabled	Monitoring status
5.2 Examples of Feature-Specific Measurement
The following examples illustrate the methodology. They are not intended to replace the authoritative 30-feature matrix.
RevOS Feature	Primary Usage Event	Additional Events
GTMOS	Assessment execution	Access, view, update, completion
Lead Qualification	Lead qualification execution	Access, create, update, completion
Pipeline Assessment	Pipeline assessment execution	Access, view, update, completion
Value Engineering	Value engineering execution	Access, create, update, completion
Revenue Intelligence	Intelligence analysis execution	Access, view, completion
Campaign Management	Campaign creation or execution	Access, update, completion
Lead Management	Lead creation or qualification	Access, view, update
Opportunity Management	Opportunity assessment	Access, create, update, completion
For certain features, CREATE may represent meaningful utilization.

For others, EXECUTE will be the more meaningful measure.

The final event mapping for all 30 features shall be completed in Stage 2.
5.3 Successful and Failed Events
The system must distinguish between:
- SUCCESS
- FAILED
- CANCELLED
- ABANDONED, where meaningful and reliably detectable
An execution that fails should still be recorded as an execution attempt.

However, it must not be counted as a successful execution.

For example:
Event	Status	Execution Attempts	Successful Executions
EVT001	SUCCESS	1	1
EVT002	FAILED	1	0
EVT003	SUCCESS	1	1
EVT004	CANCELLED	1	0
This enables accurate utilization and reliability analysis.
PART 6. FEATURE USAGE EVENT RECORDING ARCHITECTURE
6.1 Event Recording Principle
All qualifying feature usage events must be recorded through trusted backend-controlled mechanisms.

The frontend may initiate an activity, but it must not be the authoritative source of historical usage records.

The backend should validate:
1. Authenticated user identity.
2. Organization context.
3. Feature identity.
4. Event classification.
5. Event status.
6. Applicable entitlement context.
7. Event uniqueness.
Only validated events should be accepted into the authoritative historical ledger.
6.2 Recommended Event Recording Flow
        USER PERFORMS ACTIVITY
                  |
                  v
          REVOS FRONTEND
                  |
                  v
        BACKEND FEATURE OPERATION
                  |
                  v
        AUTHENTICATION VALIDATION
                  |
                  v
        ORGANIZATION VALIDATION
                  |
                  v
        FEATURE VALIDATION
                  |
                  v
        ENTITLEMENT VALIDATION
                  |
                  v
        EVENT CLASSIFICATION
                  |
                  v
        DUPLICATE PREVENTION
                  |
                  v
        FEATURE USAGE EVENT LEDGER
                  |
                  v
        DAILY/MONTHLY AGGREGATION
                  |
                  v
        FUIM ANALYTICS ENGINE
                  |
                  v
        ADMINISTRATIVE DASHBOARD

Important exception
If a user is denied access because the required entitlement is unavailable, the system may record an entitlement-denied event for security and product analytics.

However, this event must be classified separately and must not be counted as successful feature utilization.
6.3 Event Correlation
Where one business operation generates multiple event records, those records should share a common correlation identifier.

Example:
Operation ID: OP-001

EVT-001: ACCESS
EVT-002: EXECUTE
EVT-003: COMPLETE

This enables FUIM to understand the relationship between individual events without confusing event counts with operation counts.
PART 7. HISTORICAL FEATURE USAGE LEDGER
7.1 Core Requirement
The Feature Usage Event Ledger shall be the authoritative historical record of feature utilization.

All qualifying events must be preserved.

Unlike monthly consumable entitlement counters, the feature usage ledger shall never be reset at the end of a billing or subscription period.
7.2 Historical Preservation
The system must preserve historical events across:
- Monthly subscription renewal.
- Annual subscription renewal.
- Account upgrades.
- Account downgrades.
- Subscription expiration.
- Organization changes.
- User role changes.
- Account deactivation.
Historical records must retain their original event context.
7.3 Recommended Historical Event Fields
The following fields define the initial logical data model.
Field	Description
event_id	Unique event identifier
idempotency_key	Duplicate prevention identifier
correlation_id	Related business operation identifier
feature_id	Feature registry identifier
feature_code	Feature technical code
event_type	Standardized event classification
event_status	SUCCESS / FAILED / CANCELLED
user_id	User who initiated the activity
organization_id	Organization associated with the activity
account_type	Account type at event time
entitlement_snapshot	Relevant entitlement context
business_object_id	Related project, lead, opportunity, etc.
event_timestamp	Actual event occurrence timestamp
recorded_timestamp	Time recorded in the ledger
metadata	Additional non-sensitive event information
The entitlement snapshot should be limited to information necessary to establish the historical context. It should not duplicate the entire entitlement system.
7.4 Historical Data Immutability
The ledger should be append-only under normal application operations.

Regular application functions must not:
- Delete historical events.
- Modify historical event classifications.
- Change historical organization associations.
- Change historical account-type classifications.
- Rewrite event timestamps.
If an event needs correction, the system should use an auditable correction or reversal mechanism rather than silently modifying the original record.

Data retention, backup, and legal deletion requirements must be handled through a separate governance process.

The requirement for permanent historical preservation does not override applicable legal obligations.
PART 8. HISTORICAL AGGREGATION AND ANALYTICS
8.1 Purpose
The historical event ledger provides the raw data.

However, generating every dashboard metric directly from millions of individual records could become inefficient.

FUIM should therefore introduce a derived aggregation layer.
8.2 Aggregation Dimensions
The analytics engine shall support:
Dimension	Supported Granularity
Time	Daily, monthly, quarterly, yearly, lifetime
Organization	Individual and consolidated
User	Individual
Account Type	Free, Paid, Super Paid, Enterprise
Feature	Individual feature and all features
Event Type	ACCESS, VIEW, CREATE, etc.
Event Status	SUCCESS, FAILED, etc.
8.3 Recommended Aggregation Tables
I recommend three primary aggregation datasets.

A. Daily Aggregation

feature_usage_daily_aggregates

Purpose:

Store daily feature usage summaries.

Suggested dimensions:
- usage_date
- organization_id
- user_id
- account_type
- feature_id
- event_type
- event_status
Metrics:
- event_count
- unique_user_count
- execution_attempt_count
- successful_execution_count
- failed_execution_count
B. Monthly Aggregation

feature_usage_monthly_aggregates

Purpose:

Support monthly and longer-term analytical reporting.

Metrics:
- Total events.
- Total executions.
- Successful executions.
- Failed executions.
- Unique active users.
- Unique active organizations.
C. Organization-Level Aggregation

feature_usage_organization_aggregates

Purpose:

Support organization-level utilization reporting and administrative drill-down.

Metrics:
- Total organization events.
- Feature-specific events.
- Active users.
- Monthly feature utilization.
- Historical utilization.
These tables are derived datasets, not independent historical ledgers.

They must be rebuildable from the authoritative event records.
8.4 Historical Reporting Periods
FUIM must support:
- Current day.
- Current month.
- Previous month.
- Current quarter.
- Previous quarter.
- Current year.
- Previous year.
- Custom date range.
- Lifetime.
The system must use consistent date boundaries and a defined reporting timezone.

For platform-wide reporting, UTC should be the canonical storage timezone, with the administrative interface displaying the configured reporting timezone.
PART 9. FEATURE UTILIZATION METRICS
FUIM must provide several different types of metrics.
9.1 Total Feature Activity
The total number of qualifying feature usage events during a selected period.

Formula:

Total Feature Activity = Count of Qualifying Feature Usage Events

This includes all supported event classifications.
9.2 Total Feature Executions
Total Execution Attempts = Count of EXECUTE Events
9.3 Successful Executions
Successful Executions = Count of Successfully Completed Operations

This must be based on the operation-level counting methodology established in Stage 2, not simply the number of COMPLETE events.
9.4 Execution Success Rate
Execution Success Rate = Successful Executions / Completed or Finalized Execution Attempts × 100

Cancelled or abandoned operations should be reported separately rather than automatically classified as technical failures.
9.5 Active Users
The number of distinct users who generated at least one qualifying feature usage event during the selected period.
9.6 Active Organizations
The number of distinct organizations with at least one qualifying feature usage event during the selected period.
9.7 Feature Adoption Rate
The percentage of entitled organizations or users that actually utilized a particular feature.

For organization-level analysis:

Feature Adoption Rate = Organizations Using Feature / Organizations Entitled to Feature × 100

The denominator must include only organizations eligible to use that feature during the selected period.

This is important because entitlement can change over time.
9.8 Feature Utilization Rate
The percentage of available features actually used by an organization.

Feature Utilization Rate = Distinct Entitled Features Used / Distinct Entitled Features × 100

This metric should be reported separately from feature adoption rate.

An organization might use only a small portion of its available features even if those individual features have high execution volumes.
PART 10. FEATURE USAGE ACTIVITY HEATMAP
This section incorporates the additional visualization requirement confirmed during our discussion.
10.1 Functional Objective
FUIM shall provide an interactive Feature Usage Activity Heatmap on Page 1 of the Feature Usage Monitoring Dashboard.

The visualization shall follow the GitHub Contributions Activity Heatmap concept.

Its purpose is to visualize the distribution and intensity of feature usage events across calendar days.

It should enable administrators to identify:
- High-activity periods.
- Low-activity periods.
- Inactive periods.
- Seasonal activity patterns.
- Changes in platform engagement.
- Organizational activity patterns.
10.2 Visualization Layout
The default presentation shall be an annual calendar-style heatmap.

Each cell represents one calendar day.

The horizontal axis represents calendar weeks.

The vertical axis represents days of the week.

Example conceptual layout:
             JAN       FEB       MAR       APR
         -----------------------------------------
Mon      ░ ░ ▓ ▒ ░ ░ ░ ▒ ░ ▓ ░ ░ ▒ ░ ░ ░ ▓
Tue      ░ ▒ ▓ ░ ░ ▒ ░ ░ ▓ ▒ ░ ░ ░ ▒ ▓ ░ ░
Wed      ▒ ▓ ░ ░ ░ ▓ ▒ ░ ░ ▓ ░ ▒ ░ ░ ▓ ▒ ░
Thu      ░ ░ ▒ ▓ ░ ░ ▒ ▓ ░ ░ ▓ ░ ░ ▒ ▓ ░ ░
Fri      ▓ ░ ░ ▒ ░ ▓ ░ ░ ▒ ▓ ░ ░ ▒ ░ ░ ▓ ░
Sat      ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░
Sun      ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░ ░

         ░ No activity
         ▒ Low activity
         ▓ Medium activity
         █ High activity

The illustration is conceptual; the actual interface shall use a polished calendar-grid design.
10.3 Color Intensity
The heatmap shall use five intensity levels.
Level	Activity	Color Intensity
0	No events	Background
1	Very low	Lightest accent
2	Low	Light accent
3	Medium	Medium accent
4	High	Darkest/strongest accent
Theme integration
Light theme:

Use graduated shades based on the RevOS accent color #00A3E0.

Dark theme:

Use a graduated blue palette with sufficient contrast against the dark background.

The heatmap should respect the existing RevOS design system.
Dynamic thresholds
I recommend using configurable dynamic thresholds.

For example, quantile-based thresholds can be calculated from the filtered dataset.

This avoids a situation where Enterprise usage volumes make Free and Paid activity appear permanently insignificant.

The system should also support a fixed threshold configuration if administrators need consistent comparisons across different reporting periods.

The selected intensity methodology should be visible in the heatmap's information tooltip or legend.
10.4 Heatmap Filters
The heatmap shall support the following filters.
Filter	Available Options
Year	All available years / Specific year
Month	All months / Specific month
Account Type	All / Free / Paid / Super Paid / Enterprise
Organization	All organizations / Specific organization
Feature	All features / Specific feature
Event Classification	All / ACCESS / VIEW / CREATE / EXECUTE / COMPLETE / UPDATE / EXPORT
Event Status	All / SUCCESS / FAILED / CANCELLED
All filters shall support cumulative application.

Example:
Year: 2026
Month: December
Account Type: Enterprise
Organization: Organization A
Feature: Pipeline Assessment
Event Type: EXECUTE
Status: SUCCESS

The resulting heatmap shall show the daily distribution of successful Pipeline Assessment execution events for Organization A during December 2026.
10.5 Viewing Modes
Two visualization modes are required.

Annual View
- Displays all 12 months.
- Uses the GitHub-style annual calendar.
- Default viewing mode.
- Supports year selection.
Monthly View
- Displays the selected month's calendar.
- Uses a larger calendar grid.
- Supports detailed daily activity inspection.
When the month filter is set to All Months, the system displays Annual View.

When an individual month is selected, the system displays Monthly View.
10.6 Measurement Modes
Two measurement modes shall be supported.

Mode A – Total Activity

Counts all qualifying event records.

This is the default mode.

Mode B – Feature Execution

Counts only qualifying feature execution attempts.

This provides a more focused view of actual functional utilization.

The measurement mode should be presented as a clear selector above the heatmap.
10.7 Tooltip
Hovering over a heatmap cell shall display the corresponding date and usage statistics.

Example:

December 25, 2026
Metric	Count
Total Feature Events	128
Feature Executions	76
Access Events	25
Creation Events	18
Other Events	9
The metrics must reflect the current filter selection.
10.8 Drill-Down Interaction
Clicking a heatmap cell should open a detailed activity panel.

The panel shall display:
- Event date.
- Total event count.
- Event classification breakdown.
- Feature breakdown.
- Organization breakdown, where applicable.
- User breakdown, where applicable.
- Successful and failed execution counts.
A link or action should allow administrators to access the underlying historical event records.
10.9 Empty and Incomplete Data Handling
The heatmap must distinguish between:
- Zero activity.
- Missing data.
- Data collection not yet enabled.
These conditions should not be visually confused.

This is particularly important during the initial FUIM rollout, when historical event data will not exist for periods preceding deployment.

The system must not generate artificial historical usage data.
PART 11. ADMINISTRATIVE DASHBOARD FUNCTIONAL DESIGN
FUIM shall provide four main administrative pages.
11.1 Page 1 – Platform-wide Feature Usage Overview
Purpose: Provide an executive-level overview of feature utilization across RevOS.
Section A – KPI Cards
Recommended cards:
KPI	Description
Total Feature Events	All qualifying feature events
Total Feature Executions	Execution attempts
Active Organizations	Organizations using RevOS features
Active Users	Users utilizing RevOS features
Features Utilized	Distinct features with recorded activity
Overall Feature Adoption	Adoption across eligible organizations and features
All KPI cards should respond to the selected reporting period and filters.
Section B – Historical Feature Usage Trend
A monthly line chart displaying total feature activity over time.

Recommended metrics:
- Total events.
- Execution attempts.
- Successful executions.
The default chart should display total feature events.

Administrators may switch the displayed metric.
Section C – Feature Utilization Distribution
A horizontal bar chart comparing the usage volume of all monitored features.

It should support:
- Total activity.
- Execution attempts.
- Successful executions.
Section D – Feature Usage by Account Type
A comparative chart showing usage across:
- Free
- Paid
- Super Paid
- Enterprise
The administrator should be able to switch between total activity and execution metrics.
Section E – Top 10 Most Utilized Features
A ranked chart showing the ten most utilized features during the selected reporting period.
Section F – Feature Usage Activity Heatmap
The GitHub-style calendar heatmap described in Part 10.

This section is a mandatory V1 requirement.
Global Dashboard Filters
Page 1 should also provide global filters:
- Reporting period.
- Account type.
- Organization.
- Feature.
These filters should apply consistently across all applicable charts and KPI cards.

The heatmap may provide additional event classification and status filters.
11.2 Page 2 – Feature Usage Analysis
Purpose: Provide detailed analytics for an individual RevOS feature.
Feature Selection
Administrators can select any feature from the authoritative Feature Registry.
KPI Cards
- Total Events.
- Execution Attempts.
- Successful Executions.
- Failed Executions.
- Active Organizations.
- Active Users.
- Adoption Rate.
Analytical Components
1. Historical usage trend.
2. Usage distribution by account type.
3. Organization utilization ranking.
4. User utilization ranking.
5. Event classification distribution.
6. Execution success rate.
7. Historical event records.
All components should support date-range filtering.
11.3 Page 3 – Organization Feature Usage
Purpose: Understand how individual organizations utilize RevOS.
Organization Selection
Administrators can select:
- Any individual organization.
- An Enterprise parent organization.
- A child organization.
- An organizational unit, where supported by UOAMS.
KPI Cards
- Total Feature Events.
- Total Executions.
- Active Users.
- Features Entitled.
- Features Utilized.
- Feature Utilization Rate.
Organization Feature Utilization Table
Feature	Entitled	Lifetime Events	Current Month	Previous Month
GTMOS	Yes	55	25	18
Lead Qualification	Yes	128	51	42
Pipeline Assessment	Yes	43	20	15
Value Engineering	Yes	26	14	9
Revenue Intelligence	Yes	7	5	2
The figures are illustrative.

The table should clearly distinguish between features that are entitled and features that have actually been utilized.
Additional Analytics
- Monthly usage trends.
- Feature utilization heatmap.
- Most active users.
- Feature adoption rate.
- Event classification distribution.
- Historical usage records.
11.4 Page 4 – Feature Usage Historical Records
Purpose: Provide direct access to historical usage events.

The page should provide a searchable and filterable event ledger.
Recommended Columns
Column	Description
Event ID	Unique event identifier
Date & Time	Event timestamp
Organization	Organization name
User	User identifier/display name
Account Type	Account classification
Feature	Feature name
Event Type	Activity classification
Event Status	SUCCESS / FAILED / CANCELLED
Operation ID	Related business operation
Details	Additional event metadata
Filters
- Date range.
- Organization.
- User.
- Account type.
- Feature.
- Event classification.
- Event status.
Actions
- View event details.
- Export filtered records.
- Navigate to related organization.
- Navigate to related feature.
Export permissions must follow administrative access policies.

Sensitive metadata should not be included in exported reports.
PART 12. USER INTERFACE AND DESIGN REQUIREMENTS
12.1 RevOS Design System Integration
FUIM shall follow the established RevOS interface design system.

Light Theme
- Background: #FFFFFF or existing light-theme background.
- Primary text: Existing RevOS dark text.
- Accent: #00A3E0.
- Supporting colors: Existing RevOS light-theme palette.
Dark Theme
- Background: #121416.
- Secondary background: #1E2124.
- Accent: #ED8936.
- Supporting colors: Existing RevOS dark-theme palette.
The heatmap should use an appropriately graduated blue palette, with sufficient contrast in both themes.
12.2 Responsive Layout
The dashboard should support:
- Desktop.
- Tablet.
- Mobile.
Desktop is the primary administrative experience.

The heatmap should remain readable on smaller screens through horizontal scrolling or an appropriately adapted calendar layout.
12.3 Interactive Experience
All dashboard components should support appropriate interactions.

Examples:
- Clicking a feature in the utilization chart opens Page 2.
- Clicking an organization opens Page 3.
- Clicking a heatmap cell opens its daily event records.
- Clicking an event opens its detailed record.
Navigation should preserve relevant filters where practical.
PART 13. BACKEND TECHNICAL ARCHITECTURE
This section defines the technical boundaries for subsequent development.

The detailed SQL schema, RLS policies, Edge Functions, and API specifications will be developed in Stage 3.
13.1 Existing Technology Stack
FUIM should reuse the existing RevOS infrastructure:
Layer	Technology
Frontend	React
Programming Language	TypeScript
Database	Supabase PostgreSQL
Authentication	Supabase Auth
Backend Logic	Supabase Edge Functions
Database Security	PostgreSQL RLS
AI Services	Gemini through existing backend infrastructure
Deployment	Existing RevOS deployment pipeline
No additional infrastructure should be introduced unless technically justified.
13.2 Logical Database Structure
The following tables are recommended.
Table	Responsibility
feature_usage_events	Authoritative historical event ledger
feature_usage_daily_aggregates	Daily summarized usage
feature_usage_monthly_aggregates	Monthly summarized usage
feature_usage_organization_aggregates	Organization-level summaries
feature_usage_event_types	Standardized event classifications
feature_usage_metrics	Configurable measurement definitions
Existing tables should be reused for:
- Users.
- Organizations.
- Account types.
- Feature registry.
- Feature entitlements.
- Organizational hierarchy.
The final table design must be checked against the existing Supabase schema before implementation to prevent duplication.
13.3 Backend Event Recording
Feature usage event recording should be implemented through trusted backend functions.

Potential logical functions include:
- record_feature_usage_event
- validate_feature_usage_context
- get_feature_usage_summary
- get_feature_usage_history
- get_feature_usage_analytics
- get_feature_usage_heatmap
- rebuild_feature_usage_aggregates
These are proposed logical function names, not mandatory final database object names.
13.4 Aggregation Processing
Daily aggregation should be performed using reliable backend processing.

Recommended approach:
1. Record each qualifying event.
2. Update or process the corresponding daily aggregation.
3. Refresh monthly aggregation as necessary.
4. Provide aggregated information to dashboard APIs.
5. Periodically reconcile aggregate records against the historical ledger.
For V1, incremental aggregation is preferable to repeatedly scanning the entire event ledger.

The system should support rebuilding derived aggregates when necessary.
13.5 Dashboard Data Access
The dashboard should obtain its information through backend-controlled analytics APIs.

It should not directly query unrestricted historical event tables.

All queries must respect:
- Administrative permissions.
- Organization access permissions.
- Hierarchy visibility.
- Data isolation.
- Applicable RLS policies.
PART 14. SECURITY, ACCESS CONTROL AND DATA GOVERNANCE
14.1 Administrative Access
FUIM is primarily an administrative monitoring system.

Access to platform-wide information should be restricted to authorized RevOS administrative users.
14.2 Organization Data Isolation
Enterprise organizational hierarchy rules must be enforced through existing UOAMS backend-controlled permissions.

An administrator with access to one organization must not automatically gain access to all organizations.
14.3 Historical Record Protection
The event ledger must be protected against unauthorized modification.

Normal administrative dashboard users should have read-only access to historical records.
14.4 Privacy
FUIM should collect only information necessary for usage measurement and analytics.

It should not record:
- Passwords.
- Authentication tokens.
- AI prompts and complete conversation contents.
- Sensitive customer business information.
- Unnecessary personal information.
Business object IDs may be stored to establish operational relationships, but detailed business content should remain within its original application modules.
14.5 Auditability
Administrative access to sensitive historical usage data and data exports should be auditable.
PART 15. PERFORMANCE AND SCALABILITY
FUIM should be designed to support the growth of RevOS without introducing unnecessary complexity.
15.1 Event Ledger
The historical ledger should support:
- Efficient date-range queries.
- Organization-based filtering.
- Feature-based filtering.
- User-based filtering.
- Event classification filtering.
Appropriate indexing should be introduced.
15.2 Aggregation
Dashboard queries should primarily use aggregated datasets rather than repeatedly scanning all historical events.
15.3 Heatmap Performance
The heatmap should retrieve daily aggregated event counts rather than individual event records.

Individual event records should only be retrieved when an administrator opens the drill-down panel.
15.4 Pagination
Historical event records should support server-side pagination.
15.5 Future Scalability
The architecture should permit future:
- Partitioning of historical event tables.
- Additional aggregation dimensions.
- Advanced analytics.
- Organization-level adoption scoring.
These should not be implemented prematurely in V1.
PART 16. DATA ACCURACY AND SYSTEM RELIABILITY
This section establishes several mandatory controls.
16.1 Duplicate Prevention
Every event must have a unique idempotency key or equivalent deduplication mechanism.

Retrying the same backend operation must not generate duplicate usage records.
16.2 Event Status Accuracy
The system must distinguish between:
- An initiated operation.
- A successful operation.
- A failed operation.
- A cancelled operation.
An event must not be marked successful merely because the frontend received an execution request.
16.3 Historical Consistency
Aggregated data must reconcile with the authoritative event ledger.
16.4 Missing Data
The system must distinguish between:
- No usage events.
- Missing historical data.
- Monitoring not enabled.
- Processing delays.
16.5 Monitoring Failure
Feature execution should not normally fail simply because the analytics dashboard or aggregation process is temporarily unavailable.

The architecture should prioritize durable event recording and asynchronous aggregation.

Where event recording is integrated into the primary business operation, transactional consistency should be used where practical.

For operations involving asynchronous workflows, the system should use reliable event delivery mechanisms rather than relying solely on frontend notifications.
PART 17. V1 FUNCTIONAL REQUIREMENTS SUMMARY
The following requirements establish the V1 functional baseline.
ID	Requirement	Priority
FUIM-FR-001	Feature Usage Event Recording	Mandatory
FUIM-FR-002	Integration with Feature Registry	Mandatory
FUIM-FR-003	Account-Type Classification	Mandatory
FUIM-FR-004	Organization and User Association	Mandatory
FUIM-FR-005	Standard Event Classification	Mandatory
FUIM-FR-006	Feature-Specific Event Mapping	Mandatory
FUIM-FR-007	Execution and Completion Tracking	Mandatory
FUIM-FR-008	Success and Failure Tracking	Mandatory
FUIM-FR-009	Duplicate Event Prevention	Mandatory
FUIM-FR-010	Historical Event Ledger	Mandatory
FUIM-FR-011	Historical Data Preservation	Mandatory
FUIM-FR-012	Daily Aggregation	Mandatory
FUIM-FR-013	Monthly Aggregation	Mandatory
FUIM-FR-014	Organization-Level Analytics	Mandatory
FUIM-FR-015	User-Level Analytics	Mandatory
FUIM-FR-016	Account-Type Analytics	Mandatory
FUIM-FR-017	Feature-Level Analytics	Mandatory
FUIM-FR-018	Historical Usage Trend	Mandatory
FUIM-FR-019	Feature Utilization Distribution	Mandatory
FUIM-FR-020	Usage by Account Type	Mandatory
FUIM-FR-021	Top 10 Feature Ranking	Mandatory
FUIM-FR-022	Feature Usage Activity Heatmap	Mandatory
FUIM-FR-023	Annual Heatmap View	Mandatory
FUIM-FR-024	Monthly Heatmap View	Mandatory
FUIM-FR-025	Heatmap Filtering	Mandatory
FUIM-FR-026	Heatmap Interactive Tooltip	Mandatory
FUIM-FR-027	Heatmap Daily Drill-down	Mandatory
FUIM-FR-028	Feature Usage Analysis Page	Mandatory
FUIM-FR-029	Organization Usage Analysis Page	Mandatory
FUIM-FR-030	Historical Event Records Page	Mandatory
FUIM-FR-031	Historical Data Export	Mandatory
FUIM-FR-032	Enterprise Hierarchy Integration	Mandatory
FUIM-FR-033	Administrative Access Control	Mandatory
FUIM-FR-034	Data Reconciliation	Mandatory
FUIM-FR-035	Monitoring Reliability	Mandatory