# RevOS Feature Usage Intelligence & Monitoring (FUIM)
# Stage 5 – Database Architecture & Schema Reconciliation Specification v1.0

| Document Attribute | Description |
|---|---|
| Product | RevOS |
| Module | Feature Usage Intelligence & Monitoring (FUIM) |
| Stage | Stage 5 – Database Architecture & Schema Reconciliation |
| Version | 1.0 |
| Status | Proposed Architecture – Requires Codebase and Database Verification |
| Database Platform | Supabase / PostgreSQL |
| Backend Platform | Supabase Edge Functions |
| Authentication | Supabase Auth |
| Related Systems | UOAMS, EFME, PMS |
| Related Design Documents | FUIM Stage 1–4 |

---

# 1. Purpose and Objectives

## 1.1 Purpose

This document defines the database architecture and schema reconciliation requirements for RevOS Feature Usage Intelligence & Monitoring (FUIM).

The purpose is to establish a reliable data foundation that supports:

1. Recording actual RevOS feature usage.
2. Preserving historical usage records.
3. Tracking individual feature usage events.
4. Tracking logical feature execution operations.
5. Measuring usage at feature, organization, and user levels.
6. Measuring feature adoption and engagement.
7. Supporting historical and period-based analytics.
8. Supporting the seven FUIM dashboard pages.
9. Maintaining consistency with existing RevOS authentication, organization, entitlement, and pricing systems.

The database architecture must support the complete FUIM measurement and reporting requirements without unnecessarily duplicating existing RevOS infrastructure.

## 1.2 Design Objectives

| Objective | Requirement |
|---|---|
| Historical preservation | Usage records must be permanently retained according to the platform's data-retention policy. FUIM records must not reset monthly. |
| Measurement accuracy | Distinguish individual events from logical execution operations. |
| Feature attribution | Attribute activity to the correct registered RevOS feature. |
| Organization attribution | Preserve the organization context associated with each usage event. |
| User attribution | Preserve the user responsible for the activity. |
| Entitlement awareness | Determine whether a user or organization was eligible to use a feature. |
| Historical integrity | Preserve event-time account and organization context. |
| Analytics performance | Support daily, monthly, and other required aggregations. |
| Security | Enforce authorization through backend controls and applicable RLS policies. |
| Infrastructure reuse | Reuse UOAMS, EFME, PMS, Supabase Auth, and existing RevOS structures wherever possible. |
| Extensibility | Allow additional features and event types without redesigning the database. |

## 1.3 Relationship with Other RevOS Systems

FUIM is an independent feature-usage measurement and analytics module.

It should integrate with existing RevOS systems as follows:

| Existing System | Responsibility | FUIM Usage |
|---|---|---|
| Supabase Auth | Authentication and user identity | Identifies the user associated with an event. |
| UOAMS | User and organization access management | Supplies organization identity, hierarchy, and visibility authorization. |
| EFME | Feature entitlement and enforcement | Supplies feature identifiers, entitlement status, and eligibility context. |
| PMS | Pricing and account management | Supplies account type and subscription context. |
| FUIM | Feature usage measurement | Records and analyzes actual feature activity. |

FUIM should not independently recreate authentication, organization management, pricing, or entitlement management.

## 1.4 Important Separation: Feature Usage vs. Consumable Entitlement Consumption

FUIM must remain separate from RevOS Consumption & Usage Intelligence.

| Measurement Area | FUIM | Consumption & Usage Intelligence |
|---|---|---|
| Primary measurement | Feature usage activity | Consumption of allocated resources |
| Examples | Feature viewed, created, executed, completed | AI credits, token consumption |
| Primary unit | Events and logical operations | Credits and other consumable units |
| Historical records | Permanently preserved | Permanently preserved |
| Monthly reset | No | Monthly usage counter resets according to entitlement rules |
| Primary purpose | Product usage and adoption intelligence | Consumption monitoring and entitlement enforcement |

The two systems may share user, organization, feature, and account dimensions, but their measurement and accounting logic must not be conflated.

---

# 2. Database Architecture Approach

## 2.1 Architecture Principle

The proposed architecture uses three principal data structures:

1. Feature Usage Events.
2. Feature Usage Operations.
3. Feature Usage Measurement Configurations.

It also uses analytical views or equivalent aggregation mechanisms.

The logical architecture is:

```text
                    REVOS PLATFORM
                          |
        +-----------------+-----------------+
        |                 |                 |
   Supabase Auth        UOAMS              PMS
        |                 |                 |
        +-----------------+-----------------+
                          |
                         EFME
                          |
                   Feature Registry
                          |
                          v
               FUIM Measurement Layer
                          |
          +---------------+---------------+
          |               |               |
          v               v               v
      Usage Events    Operations     Measurement
                                      Configurations
          |               |               |
          +---------------+---------------+
                          |
                          v
                  Analytics Layer
                          |
          +---------------+---------------+
          |               |               |
          v               v               v
      Daily Views    Monthly Views    Other Aggregates
          |               |               |
          +---------------+---------------+
                          |
                          v
                   FUIM Backend APIs
                          |
                          v
                  Seven Dashboard Pages
```

This is a logical architecture. The physical implementation may reuse existing tables, views, RPC functions, or Edge Functions where suitable.

## 2.2 Proposed Core Data Structures

| Logical Structure | Purpose | Status |
|---|---|---|
| Feature Usage Events | Append-only record of individual usage events. | Proposed |
| Feature Usage Operations | Tracks the lifecycle and outcome of logical operations. | Proposed |
| Feature Usage Measurement Configurations | Defines how feature usage is measured. | Proposed |
| Daily Usage Aggregation | Supports daily analytics and heatmap. | Proposed |
| Monthly Usage Aggregation | Supports long-term historical analytics. | Proposed |

The final physical table and view names must be determined after Gemini's database audit.

The names used throughout this document are logical reference names, not confirmation that corresponding tables already exist or must be created with exactly these names.

---

# 3. Mandatory Existing Architecture Audit

## 3.1 Audit Before Schema Modification

Before making any database changes, Gemini must inspect the existing RevOS codebase and Supabase database.

This is mandatory.

The objective is to determine whether RevOS already contains structures that can support some or all of FUIM.

Gemini must not assume that a proposed FUIM table needs to be created merely because it appears in this specification.

## 3.2 Audit Scope

The audit must cover the following areas.

### A. Supabase Database

Inspect:

- Existing tables.
- Table columns and data types.
- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Indexes.
- Database views.
- Materialized views.
- Triggers.
- Database functions.
- Existing migrations.

Identify structures related to:

- Users.
- Organizations.
- Organization hierarchy.
- Account types.
- Subscription plans.
- Feature registry.
- Feature entitlements.
- Feature access.
- Usage tracking.
- Activity tracking.
- Audit logging.
- AI consumption.
- Operation execution.
- Historical records.

### B. Supabase Auth

Verify:

- How authenticated users are represented.
- How user IDs relate to application profile records.
- Whether user profile tables already exist.
- Whether user deletion or deactivation affects historical records.
- How backend functions obtain authenticated user identity.

### C. UOAMS

Verify:

- Existing organization tables.
- Organization identifiers.
- Personal organization handling.
- Enterprise organization handling.
- Parent-child organization relationships.
- User-to-organization relationships.
- Organization visibility rules.
- Administrative permissions.
- Historical organization membership handling, if available.
- Existing authorization helper functions.

### D. EFME

Verify:

- Feature registry.
- Feature identifiers.
- Feature hierarchy.
- Parent and child feature relationships.
- Feature entitlement tables.
- Entitlement evaluation logic.
- Feature access enforcement.
- Account-type-specific feature availability.
- Enterprise-specific entitlement configuration.

### E. PMS

Verify:

- Account type identifiers.
- Subscription and plan structures.
- Subscription status.
- Subscription effective dates.
- Account type transitions.
- Enterprise account and seat relationships.
- Existing historical subscription or account snapshots.

### F. Existing Event and Activity Tracking

This is particularly important.

Inspect whether RevOS already records:

- Feature access.
- Feature views.
- Feature creation.
- Feature execution.
- Feature completion.
- Feature failures.
- Feature updates.
- Exports.
- AI operations.
- Business-object activities.

Determine whether existing records are:

1. Actual business usage records.
2. Technical application logs.
3. Security audit records.
4. AI consumption records.
5. Execution lifecycle records.

These categories must not be treated as interchangeable.

For example, a technical API request log is not automatically a qualifying feature usage event.

## 3.3 Audit Restrictions

During the initial audit, Gemini must:

- Not create tables.
- Not alter existing tables.
- Not delete database objects.
- Not modify existing RLS policies.
- Not create migrations.
- Not deploy Edge Functions.
- Not change existing frontend code.
- Not introduce new event tracking.
- Not change entitlement logic.

The audit is strictly read-only.

## 3.4 Required Audit Deliverable

Gemini must produce an Architecture and Database Reconciliation Report containing:

| Section | Required Output |
|---|---|
| Database Inventory | Existing tables, views, functions, triggers, and indexes relevant to FUIM. |
| User Identity Mapping | Exact relationship between Supabase Auth and application user records. |
| Organization Mapping | Exact organization structures and hierarchy relationships. |
| Feature Registry Mapping | Existing feature identifiers and feature hierarchy. |
| Entitlement Mapping | Existing entitlement and eligibility structures. |
| Account Type Mapping | Exact PMS account type codes and relationships. |
| Event Tracking Inventory | Existing usage, activity, and audit records. |
| RLS Inventory | Existing RLS policies and authorization helper functions. |
| Backend Inventory | Relevant Edge Functions, RPCs, and service-layer logic. |
| Reusable Components | Structures that FUIM can reuse without modification. |
| Missing Capabilities | Structures or capabilities not currently available. |
| Conflict Analysis | Any conflicts between the proposed architecture and existing implementation. |
| Recommended Architecture | Final proposed database architecture after reconciliation. |

For every relevant existing object, Gemini must provide its actual name and relevant columns.

Do not accept statements such as "an organization table exists" without identifying the actual table and its structure.

---

# 4. Core Data Structure A – Feature Usage Events

## 4.1 Purpose

Feature Usage Events represents the historical record of individual qualifying feature usage events.

It is the primary event ledger for FUIM.

Every qualifying usage event should produce a record that can be used for:

- Usage overview.
- Feature analytics.
- Organization analytics.
- User analytics.
- Adoption analytics.
- Historical analysis.
- Event investigation.

## 4.2 Proposed Logical Table

Reference name:

`feature_usage_events`

The final physical table may reuse an existing structure or use another name after reconciliation.

## 4.3 Proposed Fields

| Field | Proposed Data Type | Required | Description |
|---|---|---|---|
| id | UUID | Yes | Primary key. |
| event_id | UUID | Yes | Unique event identifier. |
| idempotency_key | TEXT | Conditional | Prevents duplicate event recording. |
| operation_id | UUID | No | Associated logical operation. |
| feature_id | TEXT or existing registry type | Yes | Registered feature identifier. |
| parent_feature_id | TEXT or existing registry type | No | Parent feature identifier where applicable. |
| event_type | TEXT or ENUM | Yes | Type of usage event. |
| event_result | TEXT or ENUM | No | Event-level result. |
| user_id | UUID or existing user ID type | Conditional | User responsible for the event. |
| organization_id | Existing organization ID type | Conditional | Event-time organization context. |
| account_type | Existing PMS account type representation | Conditional | Event-time account type. |
| entitlement_status | TEXT or ENUM | Yes | Entitlement status when event occurred. |
| business_object_type | TEXT | No | Related RevOS business object type. |
| business_object_id | TEXT | No | Related business object identifier. |
| source_module | TEXT | Yes | RevOS module generating the event. |
| event_metadata | JSONB | No | Additional non-sensitive event metadata. |
| measurement_version | INTEGER or TEXT | Yes | Measurement configuration version. |
| event_timestamp | TIMESTAMPTZ | Yes | Actual event occurrence time. |
| recorded_timestamp | TIMESTAMPTZ | Yes | Backend recording time. |

The exact data types and foreign keys must be reconciled with the actual RevOS schema.

## 4.4 Event Type Classification

Proposed event types:

| Event Type | Description |
|---|---|
| ACCESS | User accesses a feature. |
| VIEW | User views a feature or relevant feature interface. |
| CREATE | User creates a business object through a feature. |
| EXECUTE | User initiates or performs a feature execution. |
| COMPLETE | Feature execution reaches completion. |
| UPDATE | User updates a relevant business object through a feature. |
| EXPORT | User exports relevant feature output. |

This classification must be reconciled with Stage 2's Feature Usage Classification & Measurement Specification.

Only qualifying event types should contribute to the relevant usage metrics.

## 4.5 Event Result Classification

Proposed values:

| Event Result | Description |
|---|---|
| SUCCESS | Event completed successfully, where an outcome is applicable. |
| FAILED | Event failed. |
| CANCELLED | Event was cancelled. |
| ABANDONED | Operation or activity was abandoned. |
| NOT_APPLICABLE | No result classification applies. |

Event result and operation status must remain separate concepts.

For example, an EXECUTE event may have no final result yet, while its associated operation may eventually be marked SUCCESS or FAILED.

## 4.6 Entitlement Status

Proposed values:

| Status | Meaning |
|---|---|
| ENTITLED | User or organization was entitled to use the feature. |
| NOT_ENTITLED | User or organization was not entitled. |
| UNKNOWN | Entitlement context could not be established. |

Entitlement status should be determined by the backend using EFME.

It must not be supplied as an authoritative value by the frontend.

Events with UNKNOWN entitlement status should be retained, but they must be treated carefully in adoption calculations and data-quality reporting.

## 4.7 Event Recording Rules

1. Event records should be created by trusted backend logic.
2. Frontend-provided user and organization identifiers must not be blindly trusted.
3. Event timestamps should use UTC.
4. Event-time account type must be preserved.
5. Event-time organization context must be preserved.
6. Feature identifiers must be validated against the feature registry.
7. Duplicate event submission should be prevented through idempotency controls where applicable.
8. Measurement version must be recorded.
9. Sensitive business data must not be unnecessarily copied into event metadata.
10. Event records must be historically preserved.

## 4.8 Append-Only Requirement

The event ledger should be append-only.

Normal application operations must not update or delete historical event records.

If a correction is necessary, the system should use a traceable correction mechanism rather than silently changing the original event.

Potential implementation approaches include:

- Restricting UPDATE and DELETE permissions.
- Using controlled backend database functions.
- Adding database-level protections where appropriate.
- Recording correction or invalidation events with references to the original record.

The final implementation must account for Supabase service-role behavior and other privileged database access paths. Merely enabling RLS does not guarantee that a table is immutable.

---

# 5. Core Data Structure B – Feature Usage Operations

## 5.1 Purpose

A logical operation represents one meaningful execution of a RevOS feature.

One operation may generate several individual usage events.

For example:

```text
User executes Pipeline Assessment
             |
             v
      Operation Created
             |
             v
       EXECUTE Event
             |
             v
      AI Processing
             |
             v
      COMPLETE Event
             |
             v
       Operation SUCCESS
```

The operation table provides a way to measure actual executions without counting every lifecycle event as a separate execution.

## 5.2 Proposed Logical Table

Reference name:

`feature_usage_operations`

## 5.3 Proposed Fields

| Field | Proposed Data Type | Required | Description |
|---|---|---|---|
| id | UUID | Yes | Primary key. |
| operation_id | UUID | Yes | Unique logical operation identifier. |
| feature_id | TEXT or existing registry type | Yes | Feature responsible for the operation. |
| parent_feature_id | TEXT or existing registry type | No | Parent feature identifier. |
| operation_type | TEXT | Yes | Type of logical operation. |
| operation_status | TEXT or ENUM | Yes | Current or final operation status. |
| user_id | UUID or existing user ID type | Conditional | User responsible for the operation. |
| organization_id | Existing organization ID type | Conditional | Event-time organization context. |
| account_type | Existing PMS account type representation | Conditional | Event-time account type. |
| entitlement_status | TEXT or ENUM | Yes | Entitlement status at operation initiation. |
| source_module | TEXT | Yes | RevOS module initiating the operation. |
| measurement_version | INTEGER or TEXT | Yes | Measurement configuration version. |
| started_at | TIMESTAMPTZ | Yes | Operation start time. |
| completed_at | TIMESTAMPTZ | No | Operation completion time. |
| duration_ms | BIGINT | No | Calculated operation duration. |
| failure_code | TEXT | No | Non-sensitive failure classification. |
| failure_metadata | JSONB | No | Restricted, non-sensitive failure context. |
| created_at | TIMESTAMPTZ | Yes | Record creation time. |
| updated_at | TIMESTAMPTZ | Yes | Last lifecycle update time. |

## 5.4 Operation Status

Proposed statuses:

| Status | Description |
|---|---|
| INITIATED | Operation has started. |
| SUCCESS | Operation completed successfully. |
| FAILED | Operation failed. |
| CANCELLED | Operation was cancelled. |
| ABANDONED | Operation did not reach a valid final state. |

The implementation should validate permitted status transitions.

Example:

```text
INITIATED
    |
    +----> SUCCESS
    |
    +----> FAILED
    |
    +----> CANCELLED
    |
    +----> ABANDONED
```

A completed operation should not silently return to INITIATED.

Any exceptional correction must be traceable.

## 5.5 Operation Measurement Rules

- Count one logical execution per qualifying operation.
- Do not count EXECUTE and COMPLETE as two executions.
- Do not create a new operation for every technical API request.
- Do not create a new operation for every AI model call within one logical feature execution unless the measurement specification explicitly requires it.
- Calculate duration using trusted backend timestamps.
- Distinguish incomplete operations from failed operations.
- Define how long-running operations are handled before classifying them as abandoned.

## 5.6 Relationship Between Events and Operations

The intended relationship is:

```text
feature_usage_operations
           |
           | 1 : Many
           |
           v
feature_usage_events
```

One operation may have multiple events.

However, not every event must necessarily belong to an operation.

For example, a qualifying feature view may not initiate an execution operation.

The physical relationship and foreign key should be determined after the schema audit.

---

# 6. Core Data Structure C – Feature Usage Measurement Configurations

## 6.1 Purpose

This structure defines how each RevOS feature is measured.

Measurement logic should not be permanently hardcoded into dashboard components or scattered throughout frontend code.

The configuration structure allows RevOS to maintain consistent feature measurement rules and introduce changes in a controlled manner.

## 6.2 Proposed Logical Table

Reference name:

`feature_usage_measurement_configs`

## 6.3 Proposed Fields

| Field | Proposed Data Type | Required | Description |
|---|---|---|---|
| id | UUID | Yes | Primary key. |
| feature_id | TEXT or existing registry type | Yes | Associated feature. |
| measurement_version | INTEGER | Yes | Version identifier. |
| supported_event_types | JSONB or normalized relationship | Yes | Event types supported by the feature. |
| primary_usage_event | TEXT | Yes | Primary event used for the relevant usage metric. |
| execution_event_type | TEXT | No | Event representing execution initiation. |
| completion_event_type | TEXT | No | Event representing completion. |
| counting_method | TEXT | Yes | Measurement method. |
| measurement_scope | TEXT | Yes | CUSTOMER or INTERNAL. |
| effective_from | TIMESTAMPTZ | Yes | Start of configuration validity. |
| effective_to | TIMESTAMPTZ | No | End of configuration validity. |
| configuration | JSONB | No | Additional measurement settings. |
| is_active | BOOLEAN | Yes | Indicates current configuration status. |
| created_at | TIMESTAMPTZ | Yes | Creation timestamp. |
| updated_at | TIMESTAMPTZ | Yes | Last update timestamp. |

The physical representation may use a normalized child table rather than JSONB for event-type configuration if that better matches the existing architecture.

## 6.4 Measurement Configuration Rules

1. Each feature must have a defined measurement configuration.
2. Measurement configurations must be versioned.
3. A change to measurement logic must not silently alter historical event interpretation.
4. Events must retain the measurement version applicable when recorded.
5. Effective periods must not overlap for the same feature and configuration scope unless explicitly supported.
6. Historical configurations should remain available for interpreting historical records.
7. The active configuration must be determined by backend logic.

## 6.5 Example Configuration

Illustrative example only:

```json
{
  "feature_id": "PIPELINE_ASSESSMENT",
  "measurement_version": 1,
  "measurement_scope": "CUSTOMER",
  "supported_event_types": [
    "VIEW",
    "EXECUTE",
    "COMPLETE"
  ],
  "primary_usage_event": "EXECUTE",
  "execution_event_type": "EXECUTE",
  "completion_event_type": "COMPLETE",
  "counting_method": "UNIQUE_OPERATION",
  "is_active": true
}
```

The feature identifier and event definitions above are examples, not confirmation of the actual RevOS feature registry or Stage 2 measurement configuration.

---

# 7. Feature Attribution and Parent-Child Relationships

## 7.1 Purpose

RevOS features may have parent-child relationships.

FUIM must support both direct feature usage and consolidated usage across a feature hierarchy.

## 7.2 Attribution Rule

Each usage event should be attributed to the feature directly responsible for generating that event.

For example:

```text
Revenue Intelligence
       |
       +---- GTMOS
       |
       +---- Lead Qualification
       |
       +---- Pipeline Assessment
```

If an event is generated by Pipeline Assessment, its direct feature attribution should be Pipeline Assessment.

## 7.3 Parent-Level Aggregation

Parent feature reporting may include usage from its child features.

However, the system must distinguish:

- Direct parent feature usage.
- Child feature usage.
- Consolidated parent usage.

Do not add child activity to parent totals and then add the same activity again when calculating platform-wide totals.

## 7.4 Implementation Requirement

The final implementation should use the existing EFME feature hierarchy if available.

If EFME does not contain the necessary hierarchy, Gemini should identify the gap and propose the smallest suitable extension.

FUIM must not independently create a competing feature hierarchy.

---

# 8. Historical Organization and Account Context

## 8.1 Historical Organization Context

Each usage event must retain the organization context applicable when the event occurred.

This is necessary because:

- Users may change organizations.
- Organizations may be reorganized.
- Enterprise structures may change.
- Users may move between organizations.
- Organization visibility rules may evolve.

Historical usage must not silently move to a different organization because the current organization hierarchy has changed.

## 8.2 Historical Account Type

Each event should preserve the account type applicable at the time of the event.

For example:

```text
January:
User Account Type = Paid

March:
User Upgraded to Super Paid

May:
User Account Type = Super Paid
```

Historical usage from January should remain associated with the January Paid account context.

## 8.3 Historical Snapshot Strategy

The audit must determine whether PMS and UOAMS already provide effective-dated historical records.

If suitable historical records exist, reuse them.

If not, the proposed FUIM event record should preserve the relevant event-time context.

At minimum, evaluate preserving:

- Organization ID.
- Account type.
- Entitlement status.
- Feature ID.
- Measurement version.

Additional snapshot fields should be introduced only when necessary.

Do not copy unnecessary user or organization profile information into the event ledger.

---

# 9. Daily and Monthly Analytics Architecture

## 9.1 Purpose

The FUIM dashboards must support efficient analytical queries without repeatedly scanning the complete event ledger for every chart and KPI.

Daily and monthly aggregations are proposed.

These can be implemented as database views, materialized views, summary tables, or backend aggregation functions.

The final choice should depend on actual data volume and existing RevOS architecture.

## 9.2 Daily Aggregation

Proposed logical view:

`v_feature_usage_daily`

It should support:

- Daily usage event count.
- Unique active users.
- Unique active organizations.
- Unique execution operations.
- Distinct features used.
- Usage by feature.
- Usage by account type.
- Usage by organization.
- Usage by event type.
- Usage by event result.

This is the principal data source for the Page 1 heatmap.

## 9.3 Monthly Aggregation

Proposed logical view:

`v_feature_usage_monthly`

It should support:

- Monthly usage event count.
- Monthly active users.
- Monthly active organizations.
- Monthly execution operations.
- Monthly feature usage.
- Monthly usage by account type.
- Monthly organization usage.
- Monthly historical comparisons.

## 9.4 Aggregation Dimensions

The analytics architecture should support the following dimensions where applicable:

| Dimension | Description |
|---|---|
| Date | Daily or monthly reporting period. |
| Feature | Feature identifier. |
| Parent Feature | Parent feature identifier. |
| User | User identifier. |
| Organization | Event-time organization identifier. |
| Account Type | Event-time account type. |
| Event Type | Usage event classification. |
| Event Result | Event-level outcome. |
| Operation Status | Logical operation outcome. |
| Measurement Version | Measurement rules applicable to the record. |

## 9.5 Timezone Rules

- Store timestamps as TIMESTAMPTZ.
- Use UTC as the canonical storage reference.
- Apply one explicitly defined reporting timezone for daily aggregation.
- Do not combine different timezone definitions in the same daily reporting series.
- Preserve the original event timestamp.

The initial V1 implementation should use a consistent reporting timezone rather than introducing complex per-user timezone aggregation unless the existing RevOS architecture already supports it.

## 9.6 Aggregation Refresh

The implementation should define:

- How new events enter daily analytics.
- How late-arriving events are handled.
- How corrected or invalidated records affect aggregations.
- How historical aggregation is rebuilt when measurement corrections are necessary.
- How the dashboard knows the latest successful aggregation time.

Historical event records remain the source of truth.

Aggregations must be reproducible from the underlying records and applicable measurement rules.

## 9.7 Performance Approach

V1 should begin with the simplest suitable architecture.

Recommended order:

1. Start with appropriately indexed event and operation tables.
2. Use regular database views or efficient backend aggregation queries where performance is sufficient.
3. Introduce materialized views or summary tables only when justified by actual query performance.
4. Avoid premature partitioning or complex streaming infrastructure.

---

# 10. Indexing and Query Performance

The following indexes are proposed candidates.

They must be reconciled against existing indexes and actual query patterns before implementation.

## 10.1 Event Table Indexes

| Proposed Index | Purpose |
|---|---|
| event_timestamp | Date-range filtering. |
| organization_id + event_timestamp | Organization analytics. |
| feature_id + event_timestamp | Feature analytics. |
| account_type + event_timestamp | Account type analysis. |
| user_id + event_timestamp | User analytics. |
| event_type + event_timestamp | Event type filtering. |
| operation_id | Operation lifecycle lookup. |
| idempotency_key | Duplicate event prevention, where applicable. |

Unique constraints should be used where required to enforce event ID and idempotency rules.

## 10.2 Operation Table Indexes

| Proposed Index | Purpose |
|---|---|
| feature_id + started_at | Feature execution analytics. |
| organization_id + started_at | Organization execution analytics. |
| user_id + started_at | User execution analytics. |
| operation_status + started_at | Operation status analysis. |
| operation_id | Unique operation lookup. |

## 10.3 Indexing Principles

- Do not create duplicate indexes.
- Check existing indexes first.
- Use indexes that support actual dashboard queries.
- Consider partial indexes only where they offer clear benefits.
- Monitor query plans and database performance.
- Avoid excessive indexing on JSONB metadata fields.

---

# 11. Security and Row-Level Security

## 11.1 Security Principle

FUIM contains usage information about RevOS users and customer organizations.

All access must be controlled by backend authorization.

Frontend visibility controls are not sufficient.

## 11.2 Proposed Access Model

For V1, FUIM should be an internal administrative analytics capability.

Ordinary customer users should not receive unrestricted direct access to the underlying FUIM event ledger.

Authorized administrators should retrieve data through appropriately secured backend endpoints.

## 11.3 RLS Requirements

Gemini must inspect existing UOAMS authorization and RLS implementation before defining new policies.

The final design should ensure:

- Appropriate RLS protection on FUIM tables.
- No unrestricted anonymous access.
- No unrestricted customer access to internal usage records.
- Correct authorization of administrative users.
- Correct organization visibility enforcement.
- No frontend-only authorization.
- No exposure of privileged service-role credentials.

If Edge Functions use the Supabase service role, they must explicitly validate the caller's authorization and data scope before executing privileged queries.

## 11.4 RLS and Backend Authorization Responsibilities

| Layer | Responsibility |
|---|---|
| Frontend | Display permitted pages and interactions. |
| Supabase Auth | Establish authenticated identity. |
| UOAMS | Determine organizational visibility and administrative access. |
| Backend Edge Functions | Validate authorization and execute approved analytics queries. |
| Database RLS | Enforce applicable row-level access restrictions. |

## 11.5 Event Immutability

The implementation should protect historical event records from ordinary UPDATE and DELETE operations.

This must account for privileged backend access paths.

RLS alone should not be treated as a complete immutability mechanism.

---

# 12. Data Quality and Integrity Controls

The following controls should be considered mandatory.

| ID | Control | Requirement |
|---|---|---|
| DQ-01 | Event ID uniqueness | Prevent duplicate event identifiers. |
| DQ-02 | Operation ID uniqueness | Ensure each logical operation has one unique identifier. |
| DQ-03 | Idempotency | Prevent duplicate recording when an event is retried. |
| DQ-04 | Feature validation | Ensure event feature IDs are valid. |
| DQ-05 | Timestamp validation | Ensure event timestamps are valid and consistently stored. |
| DQ-06 | Context integrity | Validate event-time user and organization context. |
| DQ-07 | Entitlement integrity | Determine entitlement status through trusted backend logic. |
| DQ-08 | Measurement version | Ensure every qualifying record references its measurement version. |
| DQ-09 | Operation lifecycle | Prevent invalid operation status transitions. |
| DQ-10 | Historical preservation | Prevent ordinary deletion or modification of historical events. |
| DQ-11 | Aggregation consistency | Ensure aggregated metrics reconcile with source records. |
| DQ-12 | Data quality visibility | Identify missing or unknown measurement context. |

---

# 13. Adoption Analytics Data Requirements

Page 5 requires more than usage event records.

It must also identify the population eligible to use each feature.

## 13.1 Eligibility Data

The system must determine:

- Which users were eligible to use a feature.
- Which organizations were eligible to use a feature.
- Which account types or plans included the feature.
- Whether enterprise-specific entitlement overrides applied.
- When the entitlement became effective.
- When the entitlement expired or was removed.

EFME should remain the authoritative source of entitlement logic.

## 13.2 Adoption Calculation

User adoption:

Adopting eligible users / Total eligible users × 100

Organization adoption:

Adopting eligible organizations / Total eligible organizations × 100

The eligibility population must be evaluated for the selected reporting period.

## 13.3 Historical Eligibility

If entitlement changes over time, historical adoption calculations must use the entitlement applicable to the reporting period.

The implementation must not calculate historical adoption using only current entitlements.

## 13.4 Required Audit Outcome

Gemini must establish whether existing EFME and PMS structures provide sufficient historical entitlement information.

If they do, reuse them.

If they do not, propose the smallest additional historical entitlement snapshot or effective-dated structure necessary for accurate adoption analytics.

Do not duplicate the complete EFME entitlement engine inside FUIM.

---

# 14. Internal and Customer Usage Scope

The database design should distinguish customer feature usage from internal RevOS administrative activity.

Proposed measurement scopes:

| Scope | Description |
|---|---|
| CUSTOMER | Feature usage attributable to customer accounts. |
| INTERNAL | Activity generated by authorized internal RevOS users. |

Internal administrative activity should not automatically be included in customer usage KPIs.

The implementation should determine how internal users and organizations are represented by the existing UOAMS architecture.

Do not introduce additional account types solely to represent internal measurement scope if a separate scope classification is more appropriate.

---

# 15. Migration and Implementation Sequence

Database modifications should occur only after the read-only audit has been reviewed.

The proposed implementation sequence is:

## Step 1 – Complete Read-Only Audit

Gemini inspects the existing codebase and Supabase database.

Deliverable:

Architecture and Database Reconciliation Report.

No database changes.

## Step 2 – Review and Approve Final Architecture

Compare the audit results with this specification.

Classify each logical requirement as:

- Existing and reusable.
- Existing but requiring extension.
- Missing and requiring implementation.
- Not required.
- Requires further confirmation.

Finalize the physical database architecture.

## Step 3 – Prepare Database Migration Design

Define:

- Final tables.
- Final columns.
- Data types.
- Foreign keys.
- Constraints.
- Indexes.
- Triggers.
- Views or aggregation structures.
- RLS policies.
- Required database functions.

The migration must be compatible with existing RevOS structures.

## Step 4 – Implement Database Structures

Create or modify only the approved structures.

Preserve existing application behavior.

## Step 5 – Implement Security Controls

Implement and test:

- RLS.
- Backend authorization.
- Event immutability.
- Operation lifecycle validation.
- Entitlement validation.
- Administrative visibility.

## Step 6 – Implement Analytics Structures

Implement the agreed daily and monthly analytics mechanisms.

Verify aggregation accuracy.

## Step 7 – Validate Data Integrity

Test:

- Event insertion.
- Duplicate event prevention.
- Operation lifecycle.
- Feature attribution.
- Organization attribution.
- Account type snapshots.
- Historical entitlement context.
- Aggregation accuracy.
- Authorization.

## Step 8 – Produce Final Database Documentation

Document:

- Final schema.
- Relationships.
- Indexes.
- Constraints.
- RLS policies.
- Views.
- Database functions.
- Migration history.
- Backend dependencies.

---

# 16. Testing and Acceptance Criteria

| ID | Acceptance Criterion |
|---|---|
| DB-01 | Existing Supabase schema has been inspected before database modifications. |
| DB-02 | Existing UOAMS structures have been identified and reconciled. |
| DB-03 | Existing EFME feature registry and entitlement structures have been identified and reconciled. |
| DB-04 | Existing PMS account type and subscription structures have been identified and reconciled. |
| DB-05 | Existing event, audit, and activity tracking structures have been inspected. |
| DB-06 | The final architecture avoids unnecessary duplicate structures. |
| DB-07 | Individual usage events can be recorded reliably. |
| DB-08 | Logical operations can be distinguished from individual events. |
| DB-09 | Duplicate event recording is prevented where idempotency applies. |
| DB-10 | Feature attribution is accurate. |
| DB-11 | Event-time organization context is preserved. |
| DB-12 | Event-time account type is preserved. |
| DB-13 | Entitlement status is determined by trusted backend logic. |
| DB-14 | Measurement configuration is versioned. |
| DB-15 | Historical event records are protected from ordinary modification and deletion. |
| DB-16 | Daily analytics can support the Page 1 heatmap. |
| DB-17 | Monthly analytics can support Page 6 historical analysis. |
| DB-18 | Adoption calculations use eligible populations. |
| DB-19 | RLS and backend authorization are implemented and tested. |
| DB-20 | Aggregated results reconcile with source event and operation records. |
| DB-21 | Database migrations do not break existing RevOS functionality. |
| DB-22 | Final schema and migration documentation are available. |

---

# 17. Final Architecture Decision Principles

The following principles govern the final Stage 5 implementation.

1. Existing RevOS infrastructure takes precedence over creating duplicate FUIM structures.
2. The actual Supabase schema must be inspected before any migration.
3. The event ledger is the historical source of truth.
4. Individual events and logical operations must remain distinguishable.
5. Historical usage must never be reset monthly.
6. Event-time organization and account context must be preserved.
7. EFME remains authoritative for feature entitlements.
8. PMS remains authoritative for pricing and account management.
9. UOAMS remains authoritative for organizational access and visibility.
10. FUIM analytics must be protected by backend authorization.
11. Measurement configuration changes must be versioned.
12. Aggregations must be reproducible from underlying records.
13. V1 should use the simplest architecture that meets reliability and performance requirements.
14. New database structures should be introduced only where the audit demonstrates a genuine need.

---

# 18. Stage 5 Deliverables

Stage 5 is considered complete when the following deliverables have been produced and reviewed:

| Deliverable | Description |
|---|---|
| 5.1 Architecture and Database Audit Report | Read-only inventory of existing RevOS infrastructure. |
| 5.2 Schema Reconciliation Matrix | Mapping of existing structures to FUIM requirements. |
| 5.3 Final Database Architecture | Agreed logical and physical architecture. |
| 5.4 Final Database Schema Specification | Final tables, columns, keys, constraints, and relationships. |
| 5.5 Security and RLS Specification | Final database and backend authorization design. |
| 5.6 Analytics Data Structure Specification | Final views, aggregations, and indexing strategy. |
| 5.7 Migration Plan | Ordered and controlled database implementation plan. |
| 5.8 Database Validation Plan | Tests and acceptance criteria. |

**Important:** Deliverables 5.3–5.8 should be finalized after reviewing Deliverables 5.1 and 5.2. The proposed structures in this document must not be treated as an approved SQL migration.

---

# 19. Completion Definition

Stage 5 is complete when RevOS has a verified and agreed database architecture capable of supporting the seven FUIM dashboard pages.

The most important outcome is not the creation of three new tables. It is the establishment of a reliable, historically accurate, secure, and maintainable feature usage data foundation that integrates properly with the existing RevOS platform.