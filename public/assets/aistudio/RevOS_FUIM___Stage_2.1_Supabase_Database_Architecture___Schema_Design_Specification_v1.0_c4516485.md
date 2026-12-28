RevOS Feature Usage Intelligence & Monitoring (FUIM)
Stage 2.1 – WP1: Supabase Database Architecture & Schema Design Specification v1.0
Document ID: REVOS-FUIM-S3-WP1-001
Version: 1.0
Status: Technical Design Specification
Parent Documents:
- FUIM Master Architecture & Functional Design Specification v1.0
- FUIM Feature Usage Classification & Measurement Specification v1.0
Technology Foundation:
- Supabase PostgreSQL
- Supabase Auth
- Supabase Row Level Security (RLS)
- Supabase Edge Functions
- Existing UOAMS
- Existing EFME
1. WP1 Objectives
1.1 Purpose
WP1 establishes the database architecture required to support RevOS Feature Usage Intelligence & Monitoring.

The objective is to create a centralized, reliable, historically preserved feature usage data infrastructure that enables RevOS administrators to monitor feature utilization across:
1. All registered RevOS features.
2. All account types.
3. All individual organizations.
4. Enterprise organizations and their organizational hierarchies.
5. All authenticated users.
6. All historical reporting periods.
The database must support both real-time usage monitoring and historical analytical reporting.
1.2 Core Design Principles
The database architecture shall follow eight principles.
Principle	Requirement
Single source of truth	One authoritative feature usage event ledger
Historical preservation	Usage records must never be automatically reset or deleted
Organization isolation	Reuse existing UOAMS and RLS
Feature consistency	Reference the existing 30-feature registry
Account-type history	Preserve the account type applicable when an event occurred
Event traceability	Maintain unique event and operation identifiers
Measurement consistency	Use version-controlled measurement configurations
Analytical scalability	Support efficient historical queries and aggregation
1.3 Scope
WP1 covers:
- Database entity architecture.
- Table definitions.
- Relationships.
- Primary and foreign keys.
- Data types.
- Indexes.
- Database constraints.
- Historical data preservation.
- RLS design principles.
- Analytical query architecture.
- Migration requirements.
WP1 does not yet implement frontend event tracking or integrate event generation into the individual RevOS engines.
2. Database Architecture Overview
2.1 Recommended Architecture
I recommend establishing a dedicated FUIM data domain within the existing RevOS Supabase database.

It should not be implemented as an independent database or separate application.

The proposed architecture consists of four logical layers.
                    REVOS PLATFORM
                          |
                          |
              EXISTING PLATFORM FOUNDATION
                          |
          +---------------+---------------+
          |               |               |
       Supabase         UOAMS            EFME
        Auth          Organization     Entitlement
                       Management       Management
          |               |               |
          +---------------+---------------+
                          |
                          |
                 FUIM DATA FOUNDATION
                          |
          +---------------+---------------+
          |               |               |
          |               |               |
      FEATURE USAGE   MEASUREMENT     ORGANIZATION &
       EVENT LEDGER   CONFIGURATION   ACCOUNT CONTEXT
          |               |               |
          +---------------+---------------+
                          |
                          |
                  ANALYTICS DATA LAYER
                          |
          +---------------+---------------+
          |               |               |
      DAILY USAGE     FEATURE USAGE    HISTORICAL
      AGGREGATION       ANALYTICS       REPORTING
          |               |               |
          +---------------+---------------+
                          |
                          |
                 FUIM ADMIN DASHBOARD
                          |
          +---------------+---------------+
          |               |               |
       OVERVIEW       ORGANIZATION     FEATURE-LEVEL
        ANALYTICS       ANALYTICS        ANALYTICS
          |
      ACTIVITY HEATMAP

The four logical layers are:

Layer 1 – Existing Platform Foundation

Provides authentication, organization identity, hierarchy, and entitlement information.

Layer 2 – FUIM Data Foundation

Stores feature usage events, execution operations, and measurement configurations.

Layer 3 – Analytics Data Layer

Transforms the historical event ledger into efficient analytical datasets.

Layer 4 – FUIM Dashboard

Presents historical and aggregated usage information to authorized administrators.
2.2 Recommended Database Tables
I recommend introducing three primary FUIM tables.
No.	Table	Purpose
1	feature_usage_events	Authoritative historical feature activity ledger
2	feature_usage_operations	Execution lifecycle and operation outcomes
3	feature_usage_measurement_configs	Feature-specific measurement configuration
Additionally, introduce two analytical database objects:
No.	Object	Purpose
4	v_feature_usage_daily	Daily usage aggregation view
5	v_feature_usage_monthly	Monthly usage aggregation view
The two analytical views should initially be implemented as ordinary PostgreSQL views.

Materialized views or dedicated summary tables can be introduced later if actual data volume and query performance justify them.

Important: The three primary tables are proposed new FUIM entities. The organization, user, account, and feature registry tables must be reused from the existing RevOS infrastructure.
3. Table 1 – feature_usage_events
3.1 Purpose
feature_usage_events is the central historical event ledger.

Every qualifying feature activity must generate an event record.

Examples:
- A user accesses GTMOS.
- A user creates a campaign.
- A user generates a target account list.
- A user executes a SWOT analysis.
- A user generates a Winning Strategy.
- A user executes a Value Engineering analysis.
- A user exports a business case.
This table is the authoritative source for all historical feature activity statistics.
3.2 Database Structure
Table name: feature_usage_events
Field	Data Type	Nullable	Description
id	UUID	No	Primary key
event_id	UUID	No	Unique externally referenceable event identifier
idempotency_key	TEXT	Yes	Prevents duplicate event recording
operation_id	UUID	Yes	Links to execution operation
feature_id	TEXT	No	Existing RevOS feature identifier
parent_feature_id	TEXT	Yes	Parent feature identifier
event_type	TEXT	No	ACCESS, VIEW, CREATE, EXECUTE, COMPLETE, UPDATE, EXPORT
event_result	TEXT	Yes	SUCCESS, FAILED, CANCELLED, ABANDONED, or NOT_APPLICABLE
user_id	UUID	No	Authenticated user
organization_id	UUID	Yes	RevOS organization
account_type	TEXT	No	Account type at event time
entitlement_status	TEXT	No	Entitlement status at event time
business_object_type	TEXT	Yes	Related object type
business_object_id	UUID	Yes	Related object identifier
source_module	TEXT	Yes	Source application module
event_metadata	JSONB	Yes	Additional event information
measurement_version	INTEGER	No	Applicable measurement configuration version
event_timestamp	TIMESTAMPTZ	No	Actual event occurrence time
recorded_timestamp	TIMESTAMPTZ	No	Time recorded in the database
Important design decisions
A. event_id

Provides a stable identifier for each event.

B. idempotency_key

Prevents duplicate records resulting from frontend retries or backend request retries.

C. operation_id

Links individual events to their associated execution operation.

For example:
Winning Strategy Generation

Operation ID: OP-001

Event 1: EXECUTE
Event 2: COMPLETE

Both records share the same operation ID.

D. account_type

Preserves the account type at the time of the event.

This is essential for historical comparisons.

E. entitlement_status

Preserves whether the feature was entitled when the event occurred.

Recommended values:
- ENTITLED
- NOT_ENTITLED
- UNKNOWN
An event generated by a denied attempt must not be interpreted as successful feature utilization.

F. event_timestamp

Must represent when the activity actually occurred, rather than when it was subsequently recorded.

This distinction is important for asynchronous operations and delayed event submissions.
3.3 Event Type Constraints
The database should validate event classifications.

Allowed values:
ACCESS
VIEW
CREATE
EXECUTE
COMPLETE
UPDATE
EXPORT

3.4 Event Result Constraints
Allowed values:
SUCCESS
FAILED
CANCELLED
ABANDONED
NOT_APPLICABLE

For example:
Event Type	Event Result
ACCESS	SUCCESS
VIEW	SUCCESS
CREATE	SUCCESS
EXECUTE	SUCCESS
EXECUTE	FAILED
COMPLETE	SUCCESS
UPDATE	SUCCESS
EXPORT	SUCCESS
An EXECUTE event with FAILED indicates that an execution attempt failed.

A COMPLETE event with SUCCESS indicates successful completion.

The operation lifecycle remains authoritative in Table 2.
3.5 Idempotency Constraint
Recommended:
CREATE UNIQUE INDEX
idx_feature_usage_events_idempotency
ON public.feature_usage_events (idempotency_key)
WHERE idempotency_key IS NOT NULL;

This prevents duplicate event insertion when the same idempotency key is reused.
4. Table 2 – feature_usage_operations
4.1 Purpose
This table records the lifecycle of meaningful feature execution operations.

It is separate from the event ledger because an execution operation and an event are not the same thing.

For example, one AI analysis operation may generate:
- One EXECUTE event.
- One COMPLETE event.
However, it represents only one execution.

By maintaining a separate operation record, FUIM can accurately calculate execution attempts, successful executions, failures, and execution duration.
4.2 Database Structure
Table name: feature_usage_operations
Field	Data Type	Nullable	Description
id	UUID	No	Primary key
operation_id	UUID	No	Unique operation identifier
idempotency_key	TEXT	Yes	Prevents duplicate operation creation
feature_id	TEXT	No	Feature being executed
parent_feature_id	TEXT	Yes	Parent feature
user_id	UUID	No	Executing user
organization_id	UUID	Yes	RevOS organization
account_type	TEXT	No	Account type at execution time
entitlement_status	TEXT	No	Entitlement status
operation_type	TEXT	No	Specific operation classification
operation_status	TEXT	No	Execution lifecycle status
business_object_type	TEXT	Yes	Related business object
business_object_id	UUID	Yes	Related object
started_at	TIMESTAMPTZ	No	Execution start
completed_at	TIMESTAMPTZ	Yes	Execution end
duration_ms	BIGINT	Yes	Execution duration
failure_code	TEXT	Yes	Failure classification
failure_metadata	JSONB	Yes	Non-sensitive diagnostic information
measurement_version	INTEGER	No	Measurement version
created_at	TIMESTAMPTZ	No	Record creation time
updated_at	TIMESTAMPTZ	No	Last status update
4.3 Operation Status
Recommended values:
Status	Meaning
INITIATED	Execution started
SUCCESS	Successfully completed
FAILED	Execution failed
CANCELLED	Execution cancelled
ABANDONED	Execution did not reach a terminal state
4.4 Execution Counting
The following example illustrates why this table is necessary.

Suppose a user performs five Winning Strategy operations.
Operation	Status	Duration
OP-001	SUCCESS	12 sec
OP-002	SUCCESS	15 sec
OP-003	FAILED	4 sec
OP-004	SUCCESS	18 sec
OP-005	CANCELLED	3 sec
FUIM should report:
Metric	Value
Total Execution Attempts	5
Successful Executions	3
Failed Executions	1
Cancelled Executions	1
Execution Success Rate	60%
Formula:

Execution Success Rate = Successful Executions / Finalized Execution Attempts × 100

In this example:

3 / 5 × 100 = 60%.
4.5 Relationship with Event Ledger
The relationship is:
feature_usage_operations
          |
          | operation_id
          |
          +----------------------+
          |                      |
          ▼                      ▼
 feature_usage_events     feature_usage_events
      EXECUTE                 COMPLETE

One operation can generate multiple event records.

The operation table provides the authoritative execution count.

The event table provides the authoritative activity count.
5. Table 3 – feature_usage_measurement_configs
5.1 Purpose
This table stores the measurement rules associated with each registered RevOS feature.

It is important that the system does not hardcode measurement rules separately across the 30 features.

The configuration table allows FUIM to manage:
- Supported event classifications.
- Primary execution event.
- Completion event.
- Execution counting methodology.
- Customer or internal monitoring scope.
- Measurement version.
- Activation status.
5.2 Database Structure
Table name: feature_usage_measurement_configs
Field	Data Type	Nullable	Description
id	UUID	No	Primary key
feature_id	TEXT	No	Existing feature identifier
measurement_version	INTEGER	No	Configuration version
feature_scope	TEXT	No	CUSTOMER or INTERNAL
supported_event_types	JSONB	No	Supported event classifications
primary_execution_event	TEXT	Yes	Primary execution event
completion_event	TEXT	Yes	Completion event
execution_counting_method	TEXT	No	Execution counting methodology
monitoring_enabled	BOOLEAN	No	Whether monitoring is enabled
effective_from	TIMESTAMPTZ	No	Configuration effective date
effective_until	TIMESTAMPTZ	Yes	Configuration expiration
configuration_metadata	JSONB	Yes	Additional configuration
created_at	TIMESTAMPTZ	No	Creation timestamp
updated_at	TIMESTAMPTZ	No	Update timestamp
5.3 Example Configuration
Example for Winning Strategy:
{
  "feature_id": "PIPE-003",
  "measurement_version": 1,
  "feature_scope": "CUSTOMER",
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
  "monitoring_enabled": true,
  "configuration_metadata": {
    "parent_feature_id": "PIPE-000",
    "count_child_activity_in_parent": true
  }
}

The configuration should be maintained centrally.

Individual feature implementations should retrieve their applicable measurement rules rather than define independent rules.
5.4 Configuration Versioning
A measurement configuration must never be overwritten in a way that changes the interpretation of historical records.

For example:
Feature	Version	Effective Period
PIPE-003	1	January–June
PIPE-003	2	July onward
Historical events retain their original measurement_version.

When a configuration changes, a new version is created.
6. Relationships Between FUIM Tables
The recommended logical relationship is:
             EXISTING REVOS FEATURE REGISTRY
                           |
                           |
                feature_id reference
                           |
              +------------+------------+
              |                         |
              ▼                         ▼
    feature_usage_events     feature_usage_operations
              |                         |
              |                         |
              +------------+------------+
                           |
                      operation_id
                           |
                           |
              feature_usage_measurement_configs
                           |
                      feature_id

The actual relational implementation must also connect to existing:
- Supabase Auth user identity.
- RevOS organization identity.
- UOAMS organization hierarchy.
- Existing feature registry.
Important implementation requirement
The precise foreign-key references must be established through an inspection of the current Supabase schema.

We should not create a new organization table, user table, or feature registry simply to satisfy FUIM.

In particular, feature_id should ultimately reference the existing authoritative feature registry if its structure and identifier types support it.
7. Historical Data Preservation Architecture
This is one of the most important parts of FUIM.

Unlike consumable entitlement monitoring, feature usage monitoring must never reset its historical records.
7.1 Permanent Event Ledger
feature_usage_events shall operate as an append-only historical ledger.

The system must not:
- Reset events monthly.
- Delete previous reporting periods.
- Overwrite historical event records.
- Recalculate historical account types using current account types.
- Remove events when an account is downgraded.
- Remove historical events when an organization is deactivated.
Corrections, if required, should be implemented through explicit administrative correction records rather than silently modifying the original history.
7.2 Historical Operation Records
feature_usage_operations should preserve completed, failed, and cancelled operations.

The current operation status may be updated during execution.

After reaching a terminal state, the operation should be treated as immutable except through a controlled correction process.
7.3 Historical Account Type
Consider the following example:

An organization upgrades from Paid to Super Paid in April.

Historical records:
Month	Account Type	Feature	Event Count
January	Paid	GTMOS	25
February	Paid	GTMOS	32
March	Paid	GTMOS	41
April	Super Paid	GTMOS	65
May	Super Paid	GTMOS	78
The historical account-type distribution must remain unchanged after the upgrade.
7.4 Historical Organization Hierarchy
Another important consideration concerns enterprise organizations.

Suppose an Enterprise organization has three subsidiaries.

The event ledger must preserve the organization ID that owned the activity when it occurred.

Historical reports should be able to distinguish:
- Parent organization activity.
- Subsidiary A activity.
- Subsidiary B activity.
- Subsidiary C activity.
- Consolidated enterprise activity.
The current hierarchy should not automatically rewrite historical organization attribution.

If historical organizational consolidation is required, the system should use effective-dated hierarchy information or a separate historical hierarchy snapshot.
8. Organization and Account-Type Data Architecture
8.1 Organization ID
Every customer event must carry the appropriate RevOS organization_id.

The backend must derive or verify it through UOAMS.

The frontend must never independently establish organization ownership.
8.2 User ID
Every event must identify the authenticated user.

The user identity must be derived from the validated Supabase Auth session.
8.3 Account Type
Recommended values:
FREE
PAID
SUPER_PAID
ENTERPRISE
STRATEGIC_PARTNER
REVOS_ADMIN
SUPER_ADMIN

These are event-time classifications.

They must be reconciled with the actual account-type codes used by the existing PMS/EFME implementation before migration.
8.4 Organization Aggregation
FUIM should support three analytical levels:

Level 1 – Individual Organization

Reports feature usage for one organization.

Level 2 – Enterprise Consolidated Organization

Combines activity across the enterprise organization hierarchy.

Level 3 – Platform-Wide

Combines activity across all customer organizations.

Administrative accounts should remain separately identifiable.
9. Database Indexing Strategy
Historical usage monitoring will eventually generate a substantial number of records.

Therefore, indexes must be designed around the actual reporting queries.
9.1 Event Ledger Indexes
Recommended indexes:
Index	Fields	Purpose
IDX-01	event_timestamp	Time-based reporting
IDX-02	organization_id, event_timestamp	Organization reporting
IDX-03	feature_id, event_timestamp	Feature reporting
IDX-04	account_type, event_timestamp	Account-type reporting
IDX-05	user_id, event_timestamp	User activity reporting
IDX-06	event_type, event_timestamp	Event classification reporting
IDX-07	operation_id	Operation correlation
IDX-08	business_object_id	Business object drill-down
Recommended SQL:
CREATE INDEX idx_fue_event_timestamp
ON public.feature_usage_events (event_timestamp DESC);

CREATE INDEX idx_fue_org_timestamp
ON public.feature_usage_events
(organization_id, event_timestamp DESC);

CREATE INDEX idx_fue_feature_timestamp
ON public.feature_usage_events
(feature_id, event_timestamp DESC);

CREATE INDEX idx_fue_account_timestamp
ON public.feature_usage_events
(account_type, event_timestamp DESC);

CREATE INDEX idx_fue_user_timestamp
ON public.feature_usage_events
(user_id, event_timestamp DESC);

CREATE INDEX idx_fue_event_type_timestamp
ON public.feature_usage_events
(event_type, event_timestamp DESC);

CREATE INDEX idx_fue_operation
ON public.feature_usage_events (operation_id);

9.2 Operation Table Indexes
CREATE INDEX idx_fuo_feature_started
ON public.feature_usage_operations
(feature_id, started_at DESC);

CREATE INDEX idx_fuo_org_started
ON public.feature_usage_operations
(organization_id, started_at DESC);

CREATE INDEX idx_fuo_user_started
ON public.feature_usage_operations
(user_id, started_at DESC);

CREATE INDEX idx_fuo_status_started
ON public.feature_usage_operations
(operation_status, started_at DESC);

9.3 Important Performance Consideration
Do not create excessive indexes.

Every additional index increases storage consumption and write overhead.

The above indexes should be treated as the initial design baseline and validated against actual query plans and data volume.

For a growing event ledger, PostgreSQL range partitioning by event timestamp can be introduced when justified.

I recommend not introducing partitioning in the first implementation unless the existing database scale requires it.
10. Analytical Views
The event ledger should remain the authoritative historical record.

Dashboard queries should use analytical views rather than repeatedly implementing different aggregation logic in individual frontend components.
10.1 View 1 – v_feature_usage_daily
Purpose: Daily feature usage aggregation.

Recommended output:
Field	Description
usage_date	Calendar date
feature_id	Feature identifier
organization_id	Organization
account_type	Historical account type
total_events	Total qualifying events
access_events	ACCESS count
view_events	VIEW count
create_events	CREATE count
execute_events	EXECUTE count
complete_events	COMPLETE count
update_events	UPDATE count
export_events	EXPORT count
unique_users	Distinct active users
unique_operations	Distinct execution operations
Example:
Date	Feature	Total Events	Executions	Users
Jan 1	GTMOS-000	45	12	8
Jan 1	PIPE-000	28	9	6
Jan 1	PIPE-003	15	7	5
Jan 2	GTMOS-000	53	15	10
This view will support the heatmap and daily usage reports.
10.2 View 2 – v_feature_usage_monthly
Purpose: Monthly feature utilization aggregation.

Recommended output:
Field	Description
usage_month	Reporting month
feature_id	Feature
organization_id	Organization
account_type	Account type
total_events	Total monthly activity
total_executions	Total execution attempts
successful_executions	Successful executions
failed_executions	Failed executions
unique_users	Monthly active users
unique_operations	Distinct operations
This view will support:
- Monthly feature usage comparisons.
- Annual feature adoption trends.
- Account-type comparisons.
- Organization comparisons.
- Long-term historical utilization.
10.3 Parent-Child Feature Aggregation
A critical reporting rule:

The event ledger should store each event only once, against its directly responsible feature.

For example:
PIPE-000 – Pipeline Assessment Engine
    |
    +-- PIPE-001 – SWOT Intelligence
    |
    +-- PIPE-002 – TOWS & Actions
    |
    +-- PIPE-003 – Winning Strategy
    |
    +-- PIPE-004 – Detailed Question-Level AI Signal Audits
    |
    +-- PIPE-005 – Revenue Intelligence Insights

The parent engine's consolidated usage may include child-feature events.

However, the system must distinguish:
- Direct parent activity.
- Child-feature activity.
- Consolidated parent activity.
This avoids double counting.
11. GitHub-Style Activity Heatmap Database Support
Since you specifically requested a GitHub-style feature activity heatmap on Page 1 of FUIM, its database requirements should be incorporated from the beginning.
11.1 Heatmap Data Source
The primary source shall be:

v_feature_usage_daily

The heatmap should not independently count raw database records in the frontend.
11.2 Heatmap Dimensions
The database architecture must support these filters:
Filter	Data Source
Year	event_timestamp
Month	event_timestamp
Account Type	account_type
Organization	organization_id
Feature	feature_id
Event Type	event_type
Event Result	event_result
All filters must support cumulative filtering.
11.3 Heatmap Query Concept
Example:
SELECT
    usage_date,
    SUM(total_events) AS activity_count
FROM public.v_feature_usage_daily
WHERE EXTRACT(YEAR FROM usage_date) = 2026
  AND account_type = 'ENTERPRISE'
GROUP BY usage_date
ORDER BY usage_date;

The actual implementation must also handle optional filters and authorized organization visibility.
11.4 Heatmap Intensity
Recommended five-level intensity:
Activity Count	Intensity
0	No activity
1–5	Level 1
6–20	Level 2
21–50	Level 3
51+	Level 4
These thresholds are initial illustrative defaults.

They should ultimately be configurable.

For cross-month and cross-year comparisons, the heatmap must use consistent thresholds within the selected reporting context.
11.5 Timezone
The database must preserve event timestamps in UTC using TIMESTAMPTZ.

For heatmap presentation, daily aggregation must use an explicitly selected reporting timezone.

I recommend:
- Platform-wide dashboard: UTC.
- Organization dashboard: organization-configured timezone.
- User-facing dashboard: user-selected timezone where applicable.
The timezone used for aggregation must be consistent throughout a reporting query.
12. Row Level Security (RLS) Architecture
FUIM contains sensitive operational information.

The security architecture must reuse the existing UOAMS and organization-level data isolation.
12.1 Administrative Access
The following accounts may access the complete platform-wide monitoring dataset, subject to existing administrative permissions:
- RevOS Admin.
- Super Admin.
Access should be granted through backend authorization, not merely by checking a frontend role.
12.2 Enterprise Access
Enterprise administrators may eventually require access to feature utilization information within their own organization hierarchy.

However, this is separate from the platform-wide FUIM administration dashboard.

The first FUIM implementation should focus on authorized RevOS administrators.
12.3 Customer User Access
Ordinary customer users should not have access to:
- Other organizations' usage records.
- Platform-wide utilization.
- Internal administrative activity.
- Other customers' historical usage data.
12.4 RLS Implementation Principle
Enable RLS on the three FUIM tables.

For the initial V1 implementation:
- Customer users: no direct access to FUIM ledger tables.
- RevOS administrators: access through authorized backend functions.
- Edge Functions: perform explicit authorization before privileged database operations.
Where service-role access is used, it must never be treated as a substitute for authorization checks.

The exact RLS policies must be reconciled with the existing UOAMS helper functions before migration.
13. Data Retention and Archiving
13.1 Retention Policy
Feature usage records should be retained historically without a monthly reset.

Unlike monthly AI credit consumption counters, feature activity represents permanent product utilization history.
13.2 Deletion Policy
The following records must not be deleted automatically:
- Successful feature usage events.
- Failed execution events.
- Cancelled execution events.
- Historical organization attribution.
- Historical account-type attribution.
13.3 Future Scalability
When the database grows substantially, the following optimizations may be considered:
1. Time-based partitioning.
2. Daily aggregated summary tables.
3. Monthly aggregated summary tables.
4. Historical archival storage.
5. Optimized materialized views.
These are future optimization options, not mandatory V1 implementation requirements.
14. Database Migration and Implementation Sequence
WP1 implementation should follow a controlled sequence.
14.1 Mandatory Existing Database Audit
Before creating any migration, the developer must inspect the current Supabase database and identify:
Area	Required Inspection
Authentication	Existing Supabase Auth identity
Organization	Existing organization table and primary key
Membership	User-organization membership
Hierarchy	Parent-child organization relationships
UOAMS	Existing authorization helper functions
RLS	Existing organization isolation policies
Feature Registry	Existing 30-feature registry
EFME	Existing feature entitlement structures
PMS	Existing account-type definitions
Audit	Existing audit/event mechanisms
AI Monitoring	Existing consumable usage tables
This audit is mandatory.

The developer must not assume that table names or database structures described in this document already exist.
14.2 Database Mapping Register
The developer must produce this register before migration.
FUIM Requirement	Existing Object	Implementation Decision
Authentication	To be inspected	Reuse
User identity	To be inspected	Reuse
Organization ownership	To be inspected	Reuse
Organization hierarchy	To be inspected	Reuse
Feature registry	To be inspected	Reuse
Account types	To be inspected	Reuse
Entitlement context	To be inspected	Reuse
AI credit monitoring	Existing architecture	Keep independent
Feature usage events	Not assumed to exist	Create if required
Feature usage operations	Not assumed to exist	Create if required
Measurement configuration	Not assumed to exist	Create if required
14.3 Migration Sequence
Recommended order:
Sequence	Implementation
1	Complete existing database audit
2	Confirm existing primary and foreign keys
3	Finalize database mapping register
4	Create measurement configuration table
5	Create feature usage operations table
6	Create feature usage events table
7	Establish constraints and indexes
8	Implement RLS
9	Create daily aggregation view
10	Create monthly aggregation view
11	Validate database integrity
12	Test historical query performance
No event tracking integration should begin until WP1 is validated.
15. Recommended Initial SQL Architecture
The following is a proposed SQL foundation for WP1.

Important implementation note: This is a migration template, not a verified migration against the live RevOS database. The actual organization and user foreign keys, feature registry foreign keys, and RLS helper functions must be reconciled with the database audit.
15.1 Measurement Configuration Table
CREATE TABLE IF NOT EXISTS public.feature_usage_measurement_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    feature_id TEXT NOT NULL,

    measurement_version INTEGER NOT NULL DEFAULT 1,

    feature_scope TEXT NOT NULL
        CHECK (feature_scope IN ('CUSTOMER', 'INTERNAL')),

    supported_event_types JSONB NOT NULL,

    primary_execution_event TEXT,

    completion_event TEXT,

    execution_counting_method TEXT NOT NULL
        DEFAULT 'UNIQUE_OPERATION_ID',

    monitoring_enabled BOOLEAN NOT NULL DEFAULT TRUE,

    effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    effective_until TIMESTAMPTZ,

    configuration_metadata JSONB DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (feature_id, measurement_version)
);

15.2 Feature Usage Operations Table
CREATE TABLE IF NOT EXISTS public.feature_usage_operations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    operation_id UUID NOT NULL UNIQUE
        DEFAULT gen_random_uuid(),

    idempotency_key TEXT UNIQUE,

    feature_id TEXT NOT NULL,

    parent_feature_id TEXT,

    user_id UUID NOT NULL,

    organization_id UUID,

    account_type TEXT NOT NULL,

    entitlement_status TEXT NOT NULL
        CHECK (
            entitlement_status IN (
                'ENTITLED',
                'NOT_ENTITLED',
                'UNKNOWN'
            )
        ),

    operation_type TEXT NOT NULL,

    operation_status TEXT NOT NULL DEFAULT 'INITIATED'
        CHECK (
            operation_status IN (
                'INITIATED',
                'SUCCESS',
                'FAILED',
                'CANCELLED',
                'ABANDONED'
            )
        ),

    business_object_type TEXT,

    business_object_id UUID,

    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    completed_at TIMESTAMPTZ,

    duration_ms BIGINT,

    failure_code TEXT,

    failure_metadata JSONB DEFAULT '{}'::JSONB,

    measurement_version INTEGER NOT NULL DEFAULT 1,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

15.3 Feature Usage Events Table
CREATE TABLE IF NOT EXISTS public.feature_usage_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    event_id UUID NOT NULL UNIQUE
        DEFAULT gen_random_uuid(),

    idempotency_key TEXT,

    operation_id UUID,

    feature_id TEXT NOT NULL,

    parent_feature_id TEXT,

    event_type TEXT NOT NULL
        CHECK (
            event_type IN (
                'ACCESS',
                'VIEW',
                'CREATE',
                'EXECUTE',
                'COMPLETE',
                'UPDATE',
                'EXPORT'
            )
        ),

    event_result TEXT NOT NULL DEFAULT 'NOT_APPLICABLE'
        CHECK (
            event_result IN (
                'SUCCESS',
                'FAILED',
                'CANCELLED',
                'ABANDONED',
                'NOT_APPLICABLE'
            )
        ),

    user_id UUID NOT NULL,

    organization_id UUID,

    account_type TEXT NOT NULL,

    entitlement_status TEXT NOT NULL
        CHECK (
            entitlement_status IN (
                'ENTITLED',
                'NOT_ENTITLED',
                'UNKNOWN'
            )
        ),

    business_object_type TEXT,

    business_object_id UUID,

    source_module TEXT,

    event_metadata JSONB DEFAULT '{}'::JSONB,

    measurement_version INTEGER NOT NULL DEFAULT 1,

    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    recorded_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_fue_operation
        FOREIGN KEY (operation_id)
        REFERENCES public.feature_usage_operations(operation_id)
        ON DELETE RESTRICT
);

15.4 Index Creation
CREATE UNIQUE INDEX IF NOT EXISTS
idx_fue_idempotency
ON public.feature_usage_events(idempotency_key)
WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS
idx_fue_timestamp
ON public.feature_usage_events(event_timestamp DESC);

CREATE INDEX IF NOT EXISTS
idx_fue_org_timestamp
ON public.feature_usage_events
(organization_id, event_timestamp DESC);

CREATE INDEX IF NOT EXISTS
idx_fue_feature_timestamp
ON public.feature_usage_events
(feature_id, event_timestamp DESC);

CREATE INDEX IF NOT EXISTS
idx_fue_account_timestamp
ON public.feature_usage_events
(account_type, event_timestamp DESC);

CREATE INDEX IF NOT EXISTS
idx_fue_user_timestamp
ON public.feature_usage_events
(user_id, event_timestamp DESC);

CREATE INDEX IF NOT EXISTS
idx_fuo_feature_started
ON public.feature_usage_operations
(feature_id, started_at DESC);

CREATE INDEX IF NOT EXISTS
idx_fuo_org_started
ON public.feature_usage_operations
(organization_id, started_at DESC);

The SQL above establishes the initial logical schema. Before production migration, additional constraints should validate operation lifecycle transitions, terminal-state immutability, and consistency between event and operation attribution.
16. WP1 Acceptance Criteria
WP1 shall be considered complete when the following conditions are satisfied.
No.	Acceptance Criterion	Status
1	Existing Supabase database audited	Pending
2	Existing organization structure identified	Pending
3	Existing user identity structure identified	Pending
4	Existing feature registry identified	Pending
5	Existing account-type definitions identified	Pending
6	Existing UOAMS authorization functions identified	Pending
7	FUIM database mapping register completed	Pending
8	Event ledger schema finalized	Pending
9	Execution operation schema finalized	Pending
10	Measurement configuration schema finalized	Pending
11	Foreign-key relationships reconciled	Pending
12	Indexes established	Pending
13	RLS policies established	Pending
14	Historical data preservation rules implemented	Pending
15	Daily aggregation view implemented	Pending
16	Monthly aggregation view implemented	Pending
17	Heatmap query validated	Pending
18	Database migration tested	Pending
17. Important Architecture Decisions
I recommend formally freezing the following decisions for FUIM V1.
No.	Architecture Decision	Decision
1	Database	Existing RevOS Supabase database
2	Historical event storage	Permanent event ledger
3	Event ledger	feature_usage_events
4	Execution tracking	feature_usage_operations
5	Measurement configuration	feature_usage_measurement_configs
6	Feature registry	Reuse existing 30-feature registry
7	Organization identity	Reuse UOAMS
8	User identity	Reuse Supabase Auth
9	Account classification	Reuse existing PMS/EFME definitions
10	Historical account type	Snapshot at event time
11	Organization attribution	Snapshot at event time
12	Event preservation	No monthly reset
13	Event counting	Unique event ID
14	Execution counting	Unique operation ID
15	Parent-child attribution	One event, one directly responsible feature
16	Daily analytics	PostgreSQL aggregation view
17	Monthly analytics	PostgreSQL aggregation view
18	Heatmap	Daily activity aggregation
19	Security	Existing UOAMS and RLS
20	Initial optimization	Standard indexes; no premature partitioning
18. WP1 Completion and Next Development Stage
After WP1, the FUIM database foundation will be ready for the next implementation work package.

The remaining Stage 3 work packages are:
Work Package	Description	Dependency
WP1	Database Architecture & Schema	Current
WP2	RLS, Backend Authorization & Organization Attribution	WP1
WP3	Event Recording Edge Functions, Idempotency & Correlation	WP1 + WP2
WP4	Integration with RevOS Feature Execution Workflows & Testing	WP1 + WP2 + WP3