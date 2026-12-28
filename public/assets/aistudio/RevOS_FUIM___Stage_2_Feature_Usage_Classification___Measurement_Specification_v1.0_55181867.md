# RevOS Feature Usage Intelligence & Monitoring (FUIM)
Feature Usage Classification & Measurement Specification v1.0
Document ID: FUIM-S2-FUMS-001
Version: 1.0
Status: Baseline Specification
Development Stage: Stage 2
Parent Document: FUIM Master Architecture & Functional Design Specification v1.0
Authoritative Feature Source: Entitlement and Features Matrix Table.xlsx

# PART 1. PURPOSE AND SCOPE

## 1.1 Purpose

This document establishes the standardized methodology for identifying, recording, classifying, measuring, and reporting feature usage activities across the RevOS platform.

It translates the existing RevOS Feature Registry into a practical Feature Usage Measurement Framework.

The specification defines:

1. Standard feature usage event classifications.
2. Feature-specific usage measurement rules.
3. Primary execution events.
4. Execution completion and status rules.
5. Event counting and deduplication methodology.
6. Organization and account-type attribution.
7. Historical usage measurement.
8. Feature adoption and utilization metrics.
9. Heatmap measurement requirements.
10. Backend event-recording requirements.

The ultimate objective is to ensure that every monitored feature has an unambiguous and consistent usage measurement methodology.

## 1.2 Authoritative Feature Catalogue

The existing RevOS Feature Matrix contains 30 registered features.

These features shall remain unchanged.

| Category | Number of Features |
|---|---:|
| Functional Engine | 3 |
| Advanced Engine | 2 |
| Advanced Feature | 23 |
| Platform Admin | 2 |
| Total | 30 |

For customer-facing product utilization analytics, the system shall monitor the first 28 features.

The two Platform Admin features shall be monitored separately as internal administrative functionality.

## 1.3 Scope of Monitoring

FUIM shall monitor meaningful user activities associated with the existing features.

It shall not independently monitor or redefine:

- Subscription entitlements.
- AI credit consumption.
- Monthly AI request quotas.
- Campaign quantity quotas.
- Lead quantity quotas.
- Opportunity quantity quotas.
- Value Engineering business-case quotas.
- User seat quotas.

These remain governed by the existing Entitlement Management and Consumable Usage Monitoring architecture.

FUIM records feature activities independently.

# PART 2. STANDARDIZED EVENT CLASSIFICATION

## 2.1 Event Types

FUIM shall implement seven standardized event types.

| Event Code | Event Name | Definition |
|---|---|---|
| ACCESS | Feature Access | User enters or opens a feature |
| VIEW | Feature View | User views existing feature-related information |
| CREATE | Object Creation | User creates a new business object |
| EXECUTE | Feature Execution | User initiates a meaningful feature operation |
| COMPLETE | Execution Completion | An execution operation reaches successful completion |
| UPDATE | Object Update | User modifies an existing business object |
| EXPORT | Data Export | User exports feature-related information |

These classifications apply across the existing feature catalogue.

However, not every feature needs to implement every event type.

## 2.2 Event Classification Principles

### ACCESS

Record when a user genuinely enters a feature.

Do not generate ACCESS events for every frontend component rendering or automatic navigation refresh.

### VIEW

Record when a user opens or retrieves meaningful existing feature-related information.

Repeated background refreshes should not generate additional VIEW events.

### CREATE

Record when a new business object is successfully created.

Examples:

- Creating a GTMOS campaign.
- Creating a lead record.
- Creating an opportunity assessment.
- Creating a Value Engineering project.

A failed creation request should not be counted as a successful CREATE event.

### EXECUTE

Record when a user initiates a meaningful functional operation.

Examples:

- Running an AI analysis.
- Generating a GTMOS strategy.
- Executing Pipeline Assessment.
- Generating a Value Engineering business case.

An execution attempt should be recorded even if the operation subsequently fails.

### COMPLETE

Record when the corresponding operation successfully reaches its defined completion state.

COMPLETE is an outcome event, not an additional execution.

### UPDATE

Record when a user successfully saves a meaningful modification to an existing business object.

Autosave operations should not generate excessive events. Appropriate deduplication and update grouping rules must apply.

### EXPORT

Record when a user successfully generates or downloads an export.

An export request that fails before producing an exportable result should not be counted as a successful EXPORT event.

## 2.3 Event Classification Hierarchy

Each event shall belong to one of two primary measurement categories.

**A. Feature Activity**

Includes:

- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

**B. Feature Execution**

Includes execution-related measurements:

- Execution attempts.
- Successful executions.
- Failed executions.
- Cancelled executions.
- Completion rate.

The system must distinguish between event volume and operation volume.

Example:

One Pipeline Assessment operation may generate:

ACCESS → VIEW → EXECUTE → COMPLETE.

This represents four activity events but only one execution attempt and one successful execution.

# PART 3. AUTHORITATIVE FEATURE CATALOGUE AND MEASUREMENT MAPPING

## 3.1 Functional Engines

### Feature 1: GTMOS Engine

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-000 |
| Feature Name | GTMOS Engine |
| Category | Functional Engine |
| Account Availability | All customer account types |
| Primary Usage Measurement | GTMOS engine activity and core GTMOS operations |

Supported events:

- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

Measurement rules:

1. Record ACCESS when a user enters the GTMOS Engine.
2. Record CREATE when a user successfully creates a new GTMOS campaign or other applicable primary GTMOS object.
3. Record EXECUTE when a user initiates a core GTMOS engine operation.
4. Record COMPLETE when the corresponding operation successfully completes.
5. Record UPDATE when an existing GTMOS object is modified and saved.
6. Record EXPORT when a GTMOS report or other supported output is exported.

Important:

Where an operation is specifically associated with one of the GTMOS advanced features, attribute the event to that specific feature rather than duplicating it against GTMOS-000.

GTMOS-000 should capture core engine utilization, not duplicate the utilization of every child feature.

### Feature 2: Lead Qualification Engine

| Attribute | Definition |
|---|---|
| Feature ID | LEAD-000 |
| Feature Name | Lead Qualification Engine |
| Category | Functional Engine |
| Account Availability | All customer account types |
| Primary Usage Measurement | Lead qualification operations |

Supported events:

- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

Measurement rules:

1. Record ACCESS when a user enters Lead Qualification.
2. Record CREATE when a new lead or qualification object is created.
3. Record EXECUTE when a qualification assessment is initiated.
4. Record COMPLETE when the qualification assessment successfully completes.
5. Record UPDATE when qualification information is modified.
6. Record EXPORT when a supported qualification report is exported.

MQL, SQL, and OQ qualification activities should be identifiable through event metadata.

They should not be registered as new features.

### Feature 3: Pipeline Assessment Engine

| Attribute | Definition |
|---|---|
| Feature ID | PIPE-000 |
| Feature Name | Pipeline Assessment Engine |
| Category | Functional Engine |
| Account Availability | All customer account types |
| Primary Usage Measurement | Opportunity assessment operations |

Supported events:

- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

Measurement rules:

1. Record ACCESS when a user enters Pipeline Assessment.
2. Record CREATE when a new opportunity assessment is created.
3. Record EXECUTE when a user initiates a Pipeline Assessment operation.
4. Record COMPLETE when the assessment successfully completes.
5. Record UPDATE when assessment information is modified.
6. Record EXPORT when a supported assessment report is exported.

Opportunity assessment, SWOT analysis, TOWS, and Winning Strategy activities must be attributed to their corresponding feature IDs where applicable.

### Feature 4: Revenue Intelligence Engine

| Attribute | Definition |
|---|---|
| Feature ID | REV-000 |
| Feature Name | Revenue Intelligence Engine |
| Category | Advanced Engine |
| Account Availability | Super Paid, Enterprise, Strategic Partner and authorized administrators |
| Primary Usage Measurement | Revenue intelligence analysis operations |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- EXPORT

Measurement rules:

1. Record ACCESS when a user enters Revenue Intelligence.
2. Record VIEW when a user reviews existing intelligence results.
3. Record EXECUTE when a user initiates a new intelligence analysis.
4. Record COMPLETE when the analysis successfully finishes.
5. Record EXPORT when intelligence outputs are exported.

Opening the engine must not be interpreted as executing an intelligence analysis.

## 3.2 GTMOS Advanced Features

### Feature 5: AI Auto-Enrich Category

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-001 |
| Feature Name | AI Auto-Enrich Category |
| Category | Advanced Feature |
| Primary Usage Measurement | AI enrichment operations |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Measurement rules:

- EXECUTE: User initiates AI auto-enrichment.
- COMPLETE: Enrichment successfully finishes.

Record one execution attempt per actual enrichment operation.

### Feature 6: Generate Target Accounts

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-002 |
| Feature Name | Generate Target Accounts |
| Category | Advanced Feature |
| Primary Usage Measurement | Target-account generation |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Measurement rules:

- EXECUTE: User initiates target-account generation.
- COMPLETE: Target-account generation successfully finishes.

The number of accounts generated may be captured as supplementary metadata but must not be confused with the number of feature executions.

### Feature 7: Dynamically Regenerate ICP

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-003 |
| Feature Name | Dynamically Regenerate ICP |
| Category | Advanced Feature |
| Primary Usage Measurement | ICP regeneration |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

One regeneration operation counts as one execution, regardless of the number of generated ICP attributes.

### Feature 8: Dynamically Regenerate Persona

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-004 |
| Feature Name | Dynamically Regenerate Persona |
| Category | Advanced Feature |
| Primary Usage Measurement | Persona regeneration |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

One regeneration operation counts as one execution.

### Feature 9: Dynamically Regenerate Value Proposition

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-005 |
| Feature Name | Dynamically Regenerate Value Proposition |
| Category | Advanced Feature |
| Primary Usage Measurement | Value proposition regeneration |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Record successful regeneration operations independently.

### Feature 10: Dynamically Generate Messaging

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-006 |
| Feature Name | Dynamically Generate Messaging |
| Category | Advanced Feature |
| Primary Usage Measurement | Messaging generation |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Each user-initiated generation operation counts as one execution.

### Feature 11: Dynamically Generate Sales & Channel Strategy

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-007 |
| Feature Name | Dynamically Generate Sales & Channel Strategy |
| Category | Advanced Feature |
| Primary Usage Measurement | Sales and channel strategy generation |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Each strategy generation operation counts as one execution.

### Feature 12: Dynamically Generate Marketing Strategy

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-008 |
| Feature Name | Dynamically Generate Marketing Strategy |
| Category | Advanced Feature |
| Primary Usage Measurement | Marketing strategy generation |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Each marketing strategy generation operation counts as one execution.

### Feature 13: Dynamically Generate Enablement Plan

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-009 |
| Feature Name | Dynamically Generate Enablement Plan |
| Category | Advanced Feature |
| Primary Usage Measurement | Enablement plan generation |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Each enablement plan generation operation counts as one execution.

### Feature 14: Dynamically Generate Sales Pitch

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-010 |
| Feature Name | Dynamically Generate Sales Pitch |
| Category | Advanced Feature |
| Primary Usage Measurement | Sales pitch generation |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Each sales pitch generation operation counts as one execution.

### Feature 15: GTM Simulation

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-011 |
| Feature Name | GTM Simulation |
| Category | Advanced Feature |
| Primary Usage Measurement | GTM simulation operations |

Supported events:

- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE

Measurement rules:

- CREATE: Creation of a new simulation configuration, where supported.
- EXECUTE: Initiation of a simulation run.
- COMPLETE: Successful completion of the simulation.
- UPDATE: Modification of an existing simulation configuration.

Each simulation run counts as one execution.

### Feature 16: AI Advisor for Market Penetration

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-012 |
| Feature Name | AI Advisor for Market Penetration |
| Category | Advanced Feature |
| Primary Usage Measurement | Market penetration advisory operations |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

Each user-initiated advisory analysis counts as one execution.

### Feature 17: Executive Dashboard

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-013 |
| Feature Name | Executive Dashboard |
| Category | Advanced Feature |
| Primary Usage Measurement | Executive dashboard engagement |

Supported events:

- ACCESS
- VIEW
- EXPORT

Measurement rules:

- ACCESS: User enters the dashboard.
- VIEW: User opens or retrieves meaningful dashboard information.
- EXPORT: User successfully exports dashboard information.

Routine dashboard refreshes must not generate excessive VIEW events.

### Feature 18: GTM Report

| Attribute | Definition |
|---|---|
| Feature ID | GTMOS-014 |
| Feature Name | GTM Report |
| Category | Advanced Feature |
| Primary Usage Measurement | GTM report generation and utilization |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- EXPORT

Measurement rules:

- EXECUTE: User initiates report generation.
- COMPLETE: Report generation successfully finishes.
- VIEW: User reviews an existing report.
- EXPORT: User exports the report.

## 3.3 Lead Qualification Advanced Features

### Feature 19: MQL Detailed Question-Level AI Signal Audits

| Attribute | Definition |
|---|---|
| Feature ID | LEAD-001 |
| Feature Name | MQL Detailed Question-Level AI Signal Audits |
| Category | Advanced Feature |
| Primary Usage Measurement | MQL question-level AI signal audits |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

An execution is counted when the user initiates an MQL question-level signal audit.

The completion event is recorded when the audit successfully finishes.

### Feature 20: SQL Detailed Question-Level AI Signal Audits

| Attribute | Definition |
|---|---|
| Feature ID | LEAD-002 |
| Feature Name | SQL Detailed Question-Level AI Signal Audits |
| Category | Advanced Feature |
| Primary Usage Measurement | SQL question-level AI signal audits |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

One SQL audit operation counts as one execution.

### Feature 21: OQ Detailed Question-Level AI Signal Audits

| Attribute | Definition |
|---|---|
| Feature ID | LEAD-003 |
| Feature Name | OQ Detailed Question-Level AI Signal Audits |
| Category | Advanced Feature |
| Primary Usage Measurement | Opportunity Qualification question-level AI signal audits |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

One OQ audit operation counts as one execution.

### Feature 22: Qualification Intelligence - Executive Insights

| Attribute | Definition |
|---|---|
| Feature ID | LEAD-004 |
| Feature Name | Qualification Intelligence - Executive Insights |
| Category | Advanced Feature |
| Primary Usage Measurement | Executive qualification intelligence |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- EXPORT

EXECUTE records the initiation of an executive intelligence analysis.

COMPLETE records successful generation of the insights.

EXPORT records successful export of the results.

## 3.4 Pipeline Assessment Advanced Features

### Feature 23: SWOT Intelligence

| Attribute | Definition |
|---|---|
| Feature ID | PIPE-001 |
| Feature Name | SWOT Intelligence |
| Category | Advanced Feature |
| Primary Usage Measurement | SWOT analysis operations |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

EXECUTE records the initiation of SWOT analysis.

COMPLETE records successful completion.

UPDATE records modifications to relevant SWOT information.

### Feature 24: TOWS & Actions

| Attribute | Definition |
|---|---|
| Feature ID | PIPE-002 |
| Feature Name | TOWS & Actions |
| Category | Advanced Feature |
| Primary Usage Measurement | TOWS analysis and action development |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- CREATE
- UPDATE
- EXPORT

Measurement rules:

- EXECUTE: User initiates TOWS analysis or action development.
- COMPLETE: Analysis successfully completes.
- CREATE: User creates a new action.
- UPDATE: User modifies an existing action.
- EXPORT: User exports supported TOWS or action information.

The number of actions created may be captured as supplementary metadata.

It must not replace the number of TOWS feature executions.

### Feature 25: Winning Strategy

| Attribute | Definition |
|---|---|
| Feature ID | PIPE-003 |
| Feature Name | Winning Strategy |
| Category | Advanced Feature |
| Primary Usage Measurement | Winning Strategy generation |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

EXECUTE records the initiation of Winning Strategy development.

COMPLETE records successful generation.

UPDATE records user modifications to the resulting strategy.

### Feature 26: Detailed Question-Level AI Signal Audits

| Attribute | Definition |
|---|---|
| Feature ID | PIPE-004 |
| Feature Name | Detailed Question-Level AI Signal Audits |
| Category | Advanced Feature |
| Primary Usage Measurement | Pipeline question-level AI signal audits |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE

One assessment audit operation counts as one execution.

### Feature 27: Revenue Intelligence Insights

| Attribute | Definition |
|---|---|
| Feature ID | PIPE-005 |
| Feature Name | Revenue Intelligence Insights |
| Category | Advanced Feature |
| Primary Usage Measurement | Pipeline revenue intelligence analysis |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- EXPORT

EXECUTE records initiation of the pipeline revenue intelligence analysis.

COMPLETE records successful generation of the insights.

This feature must remain distinguishable from the standalone Revenue Intelligence Engine, REV-000.

## 3.5 Value Engineering

### Feature 28: Value Engineering

| Attribute | Definition |
|---|---|
| Feature ID | T-VE-000 |
| Feature Name | Value Engineering |
| Category | Advanced Engine |
| Primary Usage Measurement | Value Engineering project and workflow utilization |

Supported events:

- ACCESS
- VIEW
- CREATE
- EXECUTE
- COMPLETE
- UPDATE
- EXPORT

Measurement rules:

**CREATE**

Record when a user successfully creates a new Value Engineering project.

**EXECUTE**

Record when a user initiates a meaningful Value Engineering operation.

Examples include:

- AI-assisted discovery analysis.
- Business problem analysis.
- Value driver analysis.
- Value hypothesis development.
- Financial model generation.
- Business case generation.
- Executive value communication generation.
- Value realization planning operations.

**COMPLETE**

Record when the corresponding operation successfully completes.

**UPDATE**

Record meaningful modifications to existing project information, evidence, assumptions, or business-case information.

**EXPORT**

Record successful export of a Value Engineering output.

Important counting rule:

A Value Engineering project may contain multiple workshops, analyses, financial models, and business-case revisions.

These should be measured as individual operations where applicable.

Creating one project must not be interpreted as one execution of every Value Engineering capability.

Likewise, individual workflow steps should not be treated as separate features.

# PART 4. INTERNAL PLATFORM ADMINISTRATION FEATURES

These two features belong to the authoritative 30-feature catalogue but must be excluded from customer-facing product utilization statistics.

## 4.1 Feature 29: Admin Panel

| Attribute | Definition |
|---|---|
| Feature ID | PA-001 |
| Feature Name | Admin Panel |
| Category | Platform Admin |
| Authorized Accounts | RevOS Admin, Super Admin |
| Monitoring Scope | Internal administrative activity |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- CREATE
- UPDATE
- EXPORT

Examples:

- Opening the Admin Panel.
- Viewing account information.
- Executing an administrative operation.
- Creating or updating administrative records.
- Exporting administrative reports.

These records should be available through a separate internal administration monitoring view.

They must not contribute to customer feature adoption statistics.

## 4.2 Feature 30: RevOS Console

| Attribute | Definition |
|---|---|
| Feature ID | PA-002 |
| Feature Name | RevOS Console |
| Category | Platform Admin |
| Authorized Accounts | Super Admin |
| Monitoring Scope | Internal platform administration |

Supported events:

- ACCESS
- VIEW
- EXECUTE
- COMPLETE
- CREATE
- UPDATE
- EXPORT

Examples:

- Accessing RevOS Console.
- Viewing organizational configuration.
- Creating administrative accounts.
- Modifying platform configuration.
- Executing authorized administrative operations.

These records shall be retained independently of customer feature usage analytics.

# PART 5. EVENT COUNTING AND DEDUPLICATION RULES

## 5.1 Fundamental Counting Principle

One meaningful user-initiated activity generates one corresponding event.

One execution operation generates one execution attempt.

A successful completion generates a separate outcome event.

The system must never interpret multiple lifecycle events associated with one operation as multiple executions.

## 5.2 Event Counting Examples

| Scenario | Activity Events | Execution Attempts | Successful Executions |
|---|---:|---:|---:|
| Open a feature | 1 | 0 | 0 |
| Execute an AI operation successfully | 2 | 1 | 1 |
| Execute an AI operation unsuccessfully | 1 | 1 | 0 |
| Create a business object | 1 | 0 | 0 |
| Execute and complete an analysis | 2 | 1 | 1 |
| View an existing report | 1 | 0 | 0 |
| Export a report successfully | 1 | 0 | 0 |

The successful AI operation example includes EXECUTE and COMPLETE.

## 5.3 Idempotency

Each qualifying event shall have an idempotency key.

The backend must reject duplicate recording of the same event resulting from:

- Network retries.
- Repeated API submissions.
- Frontend resubmissions.
- Background retry mechanisms.

The same operation may legitimately generate multiple different event types.

For example, EXECUTE and COMPLETE are separate events but share the same operation correlation ID.

## 5.4 Operation Correlation

Every execution operation should have a unique operation identifier.

Example:

Operation ID: OP-001

| Event ID | Event Type | Status |
|---|---|---|
| EVT-001 | EXECUTE | SUCCESS |
| EVT-002 | COMPLETE | SUCCESS |

The operation identifier enables the analytics engine to associate lifecycle events correctly.

## 5.5 Failed and Cancelled Operations

Execution attempts must be preserved regardless of their outcome.

Recommended execution statuses:

- INITIATED
- SUCCESS
- FAILED
- CANCELLED
- ABANDONED

ABANDONED should only be used where the backend can reliably establish that an operation did not reach a terminal state.

An unsuccessful operation must never be counted as a successful completion.

# PART 6. ORGANIZATION AND ACCOUNT-TYPE ATTRIBUTION

## 6.1 User Attribution

Every event must identify the authenticated user responsible for the activity.

The backend must derive or verify the user identity from Supabase Auth.

Frontend-supplied user IDs must not be trusted independently.

## 6.2 Organization Attribution

Every customer-facing event must be associated with the correct RevOS organization.

The organization ID must be validated against UOAMS.

For Enterprise accounts, the system must preserve the organizational context in which the activity occurred.

## 6.3 Account-Type Attribution

Each event must preserve the account type applicable when the activity occurred.

Supported classifications:

- Free
- Paid
- Super Paid
- Enterprise
- Strategic Partner
- RevOS Admin
- Super Admin

Strategic Partner and administrative accounts must be maintained as separate classifications rather than merged into Enterprise.

## 6.4 Historical Account Changes

Example:

A user initially belongs to a Paid account and subsequently upgrades to Super Paid.

Historical records:

| Date | Feature | Account Type |
|---|---|---|
| January | GTMOS | Paid |
| February | Pipeline Assessment | Paid |
| March | GTMOS | Super Paid |
| April | Revenue Intelligence | Super Paid |

Previous events must retain their original account classification.

# PART 7. FEATURE ENTITLEMENT AND USAGE RELATIONSHIP

FUIM must use the existing Backend Feature Entitlements configuration.

It must not create another feature entitlement mechanism.

For every event, the backend should establish whether the user was authorized to perform the relevant operation.

The measurement system should distinguish:

1. Feature registered.
2. Feature entitled.
3. Feature accessed.
4. Feature utilized.
5. Feature successfully executed.

An entitlement-denied event may be recorded separately for operational analysis.

It must not be counted as successful feature utilization.

## 7.1 Historical Entitlement Context

Where historical adoption rates are calculated, the system must use the entitlement applicable during the selected reporting period.

It must not use only the organization's current entitlement configuration to calculate historical adoption.

For example, if Revenue Intelligence became available to an organization in March, January and February should not be included in the denominator when calculating that organization's historical adoption rate.

# PART 8. FEATURE USAGE METRICS

## 8.1 Total Feature Activity

Total Feature Activity represents the number of qualifying event records.

Formula:

Total Feature Activity = Count of Qualifying Events.

## 8.2 Total Execution Attempts

Total Execution Attempts = Count of Unique Execution Operation IDs.

This prevents duplicated EXECUTE records from inflating execution totals.

## 8.3 Successful Executions

Successful Executions = Count of Unique Execution Operations Reaching SUCCESS.

## 8.4 Failed Executions

Failed Executions = Count of Unique Execution Operations Reaching FAILED.

## 8.5 Execution Success Rate

Execution Success Rate = Successful Executions / Finalized Execution Attempts × 100.

Cancelled and abandoned operations should be reported separately.

## 8.6 Active Users

Number of distinct users generating at least one qualifying feature usage event within the selected period.

## 8.7 Active Organizations

Number of distinct organizations generating at least one qualifying feature usage event within the selected period.

## 8.8 Feature Adoption Rate

Organization-level:

Feature Adoption Rate = Organizations Using a Feature / Organizations Entitled to That Feature × 100.

The denominator must be based on eligible organizations during the selected period.

## 8.9 Organization Feature Utilization Rate

Organization Feature Utilization Rate = Distinct Entitled Features Utilized / Distinct Entitled Features × 100.

This measures the breadth of feature adoption rather than usage volume.

# PART 9. FEATURE USAGE ACTIVITY HEATMAP MEASUREMENT

## 9.1 Primary Measurement

The heatmap shall measure daily qualifying feature usage event counts.

Default measurement:

TOTAL_ACTIVITY.

Formula:

Daily Feature Activity = Count of Qualifying Events Recorded on the Selected Calendar Date.

## 9.2 Alternative Measurement

The heatmap shall also support:

EXECUTION_ACTIVITY.

Formula:

Daily Execution Activity = Count of Unique Execution Operation IDs Initiated on the Selected Calendar Date.

The heatmap must not count EXECUTE and COMPLETE as two executions.

## 9.3 Filter Dimensions

The heatmap must support:

- Year.
- Month.
- Account type.
- Organization.
- Feature.
- Event classification.
- Event status.

Filters must work cumulatively.

## 9.4 Color Intensity

Five intensity levels:

| Level | Meaning |
|---|---|
| 0 | No activity |
| 1 | Very low |
| 2 | Low |
| 3 | Medium |
| 4 | High |

Intensity thresholds should be configurable.

The selected threshold methodology must be consistent across the heatmap's displayed period.

For historical comparisons, administrators should be able to use a consistent threshold basis rather than having every selected month independently rescale its colors.

## 9.5 Daily Tooltip

The tooltip should display:

- Calendar date.
- Total feature events.
- Execution attempts.
- Successful executions.
- Failed executions.
- Event classification breakdown.

The information must respect the current filter selection.

## 9.6 Drill-Down

Clicking a heatmap cell should open the historical event records for that date.

The drill-down must preserve the selected filters.

# PART 10. FEATURE USAGE CONFIGURATION FRAMEWORK

## 10.1 Purpose

The system should use a centralized configuration-driven measurement framework.

This avoids hardcoding event classification and counting rules separately throughout the RevOS application.

## 10.2 Recommended Configuration Structure

Each feature shall have a measurement configuration.

Example:

```json
{
  "feature_id": "PIPE-003",
  "feature_name": "Winning Strategy",
  "monitoring_enabled": true,
  "analytics_scope": "customer",
  "measurement": {
    "supported_event_types": [
      "ACCESS",
      "VIEW",
      "EXECUTE",
      "COMPLETE",
      "UPDATE",
      "EXPORT"
    ],
    "primary_execution_event": "EXECUTE",
    "completion_event": "COMPLETE",
    "execution_counting_method": "UNIQUE_OPERATION_ID",
    "success_status": "SUCCESS"
  },
  "deduplication": {
    "enabled": true,
    "strategy": "IDEMPOTENCY_KEY"
  }
}
```

The configuration must reference the existing Feature Registry.

Feature names and categories must not be duplicated as independently maintained authoritative definitions.

The example above is a proposed measurement configuration, not an instruction to create a new feature record.

## 10.3 Configuration Management

The configuration should support:

- Monitoring enabled/disabled.
- Supported event classifications.
- Primary execution classification.
- Completion classification.
- Deduplication methodology.
- Analytics scope.
- Measurement version.

Changes to measurement rules should be versioned.

Historical records should preserve the measurement version applicable when they were generated.

# PART 11. EVENT RECORDING DATA REQUIREMENTS

## 11.1 Historical Event Ledger

The authoritative ledger shall be:

`feature_usage_events`

Recommended logical fields:

| Field | Description |
|---|---|
| event_id | Unique event identifier |
| idempotency_key | Duplicate prevention |
| correlation_id | Related operation identifier |
| feature_id | Existing feature identifier |
| parent_feature_id | Optional parent engine reference |
| event_type | Standard event classification |
| event_status | Event/operation status |
| user_id | Authenticated user |
| organization_id | RevOS organization |
| account_type | Account type at event time |
| entitlement_context | Relevant historical entitlement context |
| business_object_id | Related project, lead, opportunity, etc. |
| event_timestamp | Actual event occurrence time |
| recorded_timestamp | Ledger recording time |
| measurement_version | Applicable measurement rules |
| metadata | Additional structured information |

## 11.2 Parent and Child Feature Attribution

A critical requirement is avoiding duplicate feature utilization counts.

For example:

A user generates a Winning Strategy within Pipeline Assessment.

The event should be attributed to:

Feature ID: PIPE-003.

The event may also contain:

Parent Feature ID: PIPE-000.

However, the event should not be duplicated as another PIPE-000 execution.

This principle applies throughout the feature catalogue.

The parent reference provides navigation and hierarchical analytics without inflating event counts.

## 11.3 Metadata

Metadata may contain:

- Operation type.
- Related business object.
- Execution duration.
- Generated output count.
- Workflow stage.
- Source module.
- Correlation information.

Metadata must not contain AI prompts, complete AI responses, passwords, authentication tokens, or unnecessary customer-sensitive content.

# PART 12. ANALYTICAL REPORTING REQUIREMENTS

FUIM shall support the following reporting dimensions.

| Dimension | Required Analysis |
|---|---|
| Platform | Total activity across RevOS |
| Account Type | Feature utilization by account type |
| Organization | Individual organization usage |
| Enterprise Hierarchy | Parent and child organization usage |
| User | Individual user activity |
| Feature | Individual feature utilization |
| Category | Functional Engine, Advanced Engine, Advanced Feature |
| Event Type | ACCESS, VIEW, CREATE, etc. |
| Event Status | Successful, failed, cancelled |
| Time | Daily, monthly, quarterly, yearly, lifetime |

The system must allow the administrator to switch between:

- Activity volume.
- Execution volume.
- Successful execution volume.
- Active users.
- Active organizations.
- Feature adoption rate.

# PART 13. ACCEPTANCE CRITERIA

Stage 2 shall be considered complete when the following conditions are satisfied.

| No. | Acceptance Criterion |
|---|---|
| 1 | All 30 existing features have been mapped. |
| 2 | Customer-facing and internal administrative features are distinguished. |
| 3 | All seven event classifications are standardized. |
| 4 | Every feature has defined supported event types. |
| 5 | Every applicable feature has a defined primary execution event. |
| 6 | Execution and completion counting rules are established. |
| 7 | Successful and failed operations are distinguishable. |
| 8 | Parent and child feature attribution is defined. |
| 9 | Duplicate event prevention is defined. |
| 10 | User and organization attribution is defined. |
| 11 | Historical account-type classification is defined. |
| 12 | Entitlement-denied events are excluded from successful utilization. |
| 13 | Feature adoption and utilization metrics are defined. |
| 14 | Heatmap measurement rules are defined. |
| 15 | Configuration-driven measurement is established. |
| 16 | Historical measurement versioning is defined. |
| 17 | The feature usage ledger fields are established. |
| 18 | Consumable entitlement monitoring remains independent. |

# PART 14. DEVELOPMENT HANDOFF

This specification is the authoritative functional input for Stage 3.

The next development stage shall translate these definitions into the actual RevOS technical implementation.

The implementation must inspect and reuse the existing:

- Supabase schema.
- Feature Registry.
- Backend Feature Entitlements.
- UOAMS.
- Authentication.
- Existing Edge Functions.
- Existing administrative permissions.

The implementation must not introduce another account management, organization management, or feature entitlement system.

Stage 3 shall produce:

1. Final database schema.
2. Feature usage event ledger.
3. Event measurement configuration.
4. RLS policies.
5. Backend event-recording functions.
6. Idempotency and correlation mechanisms.
7. Organization and account-type attribution.
8. Integration with existing RevOS feature operations.
9. Security and validation tests.

---

**END OF SPECIFICATION**

**Document:** RevOS FUIM – Feature Usage Classification & Measurement Specification v1.0

**Version:** 1.0

**Status:** Baseline Functional Specification