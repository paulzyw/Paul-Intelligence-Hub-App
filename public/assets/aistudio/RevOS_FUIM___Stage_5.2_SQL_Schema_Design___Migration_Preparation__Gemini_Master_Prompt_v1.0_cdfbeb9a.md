# RevOS Feature Usage Intelligence & Monitoring (FUIM)
# Stage 5.2 – SQL Schema Design & Migration Preparation
## Gemini Master Prompt v1.0

---

## 1. ROLE AND RESPONSIBILITY

Act as a Senior Solution Architect, PostgreSQL Database Architect, Supabase Database Specialist, and Enterprise SaaS Data Architecture Engineer.

You are responsible for translating the findings of the previously completed:

**RevOS FUIM – Stage 5 Architecture and Database Reconciliation Report v1.0**

into a technically accurate, implementation-ready PostgreSQL database schema and SQL migration package.

Your task is to design the physical database architecture required to support the RevOS Feature Usage Intelligence & Monitoring (FUIM) module.

You must work from the actual findings of the Stage 5 audit, not from assumptions about the existing database.

Your output must be suitable for subsequent implementation and validation in the existing RevOS Supabase environment.

---

## 2. PRIMARY OBJECTIVE

Based on the Stage 5 audit report, produce a complete SQL schema design and migration preparation package that enables FUIM to:

1. Record meaningful feature usage events across RevOS.
2. Track logical feature execution operations and their lifecycle.
3. Preserve historical usage records permanently.
4. Associate usage records with the correct user, organization, account type, and feature.
5. Preserve historical entitlement and measurement context.
6. Support accurate daily and monthly usage analytics.
7. Support feature, organization, and user-level usage reporting.
8. Support feature adoption and engagement calculations.
9. Support the seven FUIM dashboard pages.
10. Enforce secure backend-controlled data access through Supabase and the existing UOAMS architecture.

The database design must support the current 30-feature RevOS scope defined by the existing EFME feature registry.

Do not assume that every feature requires a separate event table or a separate tracking mechanism.

---

## 3. MANDATORY INPUTS

Before designing SQL, review the following materials available in the current project:

### 3.1 Stage 5 Audit Report

Use the complete report:

**RevOS FUIM – Stage 5 Architecture and Database Reconciliation Report v1.0**

This report is the primary technical input.

Pay particular attention to:

- Existing database tables and columns.
- Existing primary keys and foreign keys.
- Existing organization and user relationships.
- Existing UOAMS structures.
- Existing EFME feature registry and entitlement structures.
- Existing PMS account-type and subscription structures.
- Existing usage tracking, event logging, and audit mechanisms.
- Existing database functions and triggers.
- Existing RLS policies.
- Existing Edge Functions and backend authorization patterns.
- Existing migration conventions.
- Any identified historical data limitations.

### 3.2 FUIM Architecture and Functional Design

Use the previously established FUIM architecture and functional requirements.

### 3.3 FUIM Feature Usage Classification and Measurement Specification

Use the previously established Stage 2 specification as the source of truth for:

- What constitutes meaningful feature usage.
- Which events qualify as usage.
- Which events are operational or technical events only.
- Event counting methodology.
- Feature-specific measurement rules.
- Adoption and engagement measurement principles.

Do not independently redefine the measurement methodology.

### 3.4 FUIM Dashboard Information Architecture

Use the Stage 3 specification covering the seven dashboard pages:

1. Usage Overview.
2. Feature Usage Analytics.
3. Organization Usage Analytics.
4. User Usage Analytics.
5. Feature Adoption & Engagement.
6. Usage Trends & Historical Analysis.
7. Usage Event Explorer.

The database must support these reporting requirements.

---

## 4. NON-NEGOTIABLE DATABASE DESIGN PRINCIPLES

### 4.1 Existing Architecture First

Do not create a new database structure when an existing RevOS structure can safely and correctly serve the same purpose.

In particular, reuse existing:

- Supabase Auth user identity.
- UOAMS organization and hierarchy structures.
- EFME feature registry and entitlement structures.
- PMS account and subscription structures.
- Existing audit or event infrastructure, where appropriate.

Do not duplicate existing user, organization, feature, or account-type master data.

If an existing structure is insufficient, explain the gap and propose the smallest necessary extension.

### 4.2 Historical Data Preservation

FUIM is a historical usage intelligence system.

Usage records must not be deleted or reset when:

- A new calendar month begins.
- An account changes subscription plan.
- A user changes account type.
- A user leaves an organization.
- An organization changes its hierarchy.
- A feature entitlement changes.
- A feature is renamed or reconfigured.

The database must preserve sufficient historical context to make historical reports meaningful.

Monthly usage counter resets belong to consumable entitlement monitoring, not FUIM.

### 4.3 Event and Operation Separation

Maintain a clear distinction between:

**Usage Event:** An individual recorded event representing a meaningful user interaction or feature activity.

**Execution Operation:** A logical business operation that may generate multiple events during its lifecycle.

For example, one feature execution may produce:

- An initiation event.
- An execution event.
- A completion event.

These must not automatically be counted as three separate feature executions.

The schema must support event-level analysis and operation-level analysis without double counting.

### 4.4 Backend-Derived Context

The following information must be derived and validated by trusted backend logic:

- User ID.
- Organization ID.
- Account type.
- Entitlement status.
- Feature ID.
- Measurement version.
- Internal/customer usage scope, where applicable.

Do not trust frontend-supplied values for security-sensitive attribution.

### 4.5 Avoid Overengineering

Design a practical V1 database architecture.

Do not introduce unnecessary:

- Separate tables for every feature.
- Complex event-streaming infrastructure.
- Premature table partitioning.
- Unnecessary materialized views.
- Redundant aggregation tables.
- Duplicated feature or organization master data.
- Excessive configuration layers.

Prefer simple, maintainable PostgreSQL structures that can be extended later.

---

## 5. SQL SCHEMA DESIGN REQUIREMENTS

Based on the Stage 5 audit, determine the final physical database structures required.

The following are logical design concepts, not mandatory physical table names. Reuse existing structures or choose different names when the audit supports doing so.

### 5.1 Feature Usage Event Ledger

Design the structure responsible for recording FUIM usage events.

It must support, where applicable:

- Unique event identifier.
- Idempotency key.
- Related operation identifier.
- Feature identifier.
- Parent feature identifier, if relevant.
- Event type.
- Event result.
- User identifier.
- Organization identifier.
- Account type snapshot.
- Entitlement status snapshot.
- Business object reference, where appropriate.
- Source module.
- Event metadata.
- Measurement version.
- Event timestamp.
- Recording timestamp.
- Internal/customer usage scope.

Requirements:

1. Event records must be historically preserved.
2. Event duplication must be prevented or safely identified.
3. Event timestamps must support accurate historical reporting.
4. User and organization attribution must be reliable.
5. Event metadata must not contain unnecessary sensitive information.
6. The schema must support future expansion of event types.

Use the actual data types and foreign-key relationships discovered during Stage 5.

### 5.2 Feature Usage Operation Ledger

Design the structure for tracking logical feature execution operations.

It must support:

- Unique operation identifier.
- Feature identifier.
- Parent feature identifier, if applicable.
- Operation type.
- Operation status.
- User identifier.
- Organization identifier.
- Account type snapshot.
- Entitlement status.
- Source module.
- Measurement version.
- Start timestamp.
- Completion timestamp.
- Duration.
- Failure information, where applicable.
- Creation and update timestamps.

The operation lifecycle should support:

- INITIATED
- SUCCESS
- FAILED
- CANCELLED
- ABANDONED

Reconcile these statuses with the Stage 2 measurement specification and Stage 5 audit findings.

Operation status transitions must be logically consistent.

Avoid allowing an operation to be marked successful and subsequently overwritten as failed without a documented correction mechanism.

### 5.3 Feature Measurement Configuration

Determine whether a dedicated measurement configuration table is necessary or whether existing EFME configuration structures can support this requirement.

The design must support:

- Feature-specific measurement rules.
- Measurement version.
- Supported event types.
- Primary usage event.
- Execution event.
- Completion event.
- Counting methodology.
- Measurement scope.
- Effective date.
- Configuration status.

Historical measurement rules must remain identifiable so that changes to measurement definitions do not silently distort historical reports.

Do not duplicate EFME feature definitions.

### 5.4 Historical Entitlement Context

Examine the Stage 5 findings concerning historical entitlement information.

The database must enable FUIM to distinguish:

- Users entitled to use a feature.
- Users not entitled to use a feature.
- Users whose historical entitlement status cannot be established.

This distinction is essential for accurate adoption calculations.

If the existing EFME architecture cannot reconstruct historical entitlement eligibility, propose the smallest practical solution, such as a historical snapshot or effective-dated entitlement record.

Do not create a parallel entitlement management system.

### 5.5 Daily and Monthly Analytics

Design the reporting structures needed to support daily and monthly analytics.

Evaluate the appropriate implementation for:

- Daily usage aggregation.
- Monthly usage aggregation.
- Unique active users.
- Active organizations.
- Feature usage counts.
- Successful operations.
- Failed operations.
- Distinct execution operations.
- Usage by account type.
- Usage by feature.
- Usage by organization.

Prefer ordinary SQL views or backend aggregation queries for V1 when performance permits.

Only introduce materialized views or persistent summary tables if there is a clear technical justification.

If materialized views are recommended, define:

- Refresh methodology.
- Refresh frequency.
- Late-arriving event handling.
- Recalculation strategy.
- Data consistency considerations.

Daily grouping must use an explicitly defined reporting timezone.

Store timestamps consistently, preferably in UTC, and avoid ambiguous timestamp conversions.

### 5.6 Organization Hierarchy and Historical Attribution

Use the existing UOAMS organization architecture.

The schema must preserve the organization context applicable when the usage event occurred.

Do not allow changes to the current organization hierarchy to silently rewrite historical usage attribution.

If historical organizational roll-up is required, explain whether the existing UOAMS data supports effective-dated hierarchy or whether a minimal historical snapshot is necessary.

### 5.7 Parent and Child Feature Attribution

RevOS may contain parent features and subfeatures.

The schema must support:

- Direct usage attributed to the actual feature used.
- Child-feature usage.
- Consolidated parent-feature usage.

Prevent double counting when parent and child feature activity are aggregated.

Do not automatically record the same user action as multiple independent feature usage events merely because the feature belongs to a parent feature.

### 5.8 Internal and Customer Usage

Support differentiation between internal RevOS testing/administrative usage and customer usage.

Reuse existing account or organization structures where appropriate.

Do not introduce additional commercial account types merely to distinguish internal usage.

### 5.9 Indexing and Performance

Recommend appropriate indexes based on the actual database schema and expected FUIM queries.

Consider:

- Event timestamp.
- Organization ID and event timestamp.
- Feature ID and event timestamp.
- Account type and event timestamp.
- User ID and event timestamp.
- Event type and event timestamp.
- Operation ID.
- Operation status and start timestamp.

Avoid creating duplicate or redundant indexes.

Explain the purpose of each new index.

Do not introduce partitioning in V1 unless the existing data volume and expected growth clearly justify it.

---

## 6. SUPABASE SECURITY AND RLS REQUIREMENTS

Security must be part of the database design, not an implementation afterthought.

Review the existing UOAMS authorization architecture and existing RLS conventions before proposing policies.

### 6.1 Row-Level Security

For every new table, specify:

- Whether RLS is enabled.
- Whether direct authenticated-user access is permitted.
- Which roles can read records.
- Which roles can insert records.
- Which roles can update records.
- Whether deletion is prohibited.
- How administrative visibility is enforced.

The initial FUIM V1 dashboard is intended for authorized internal administration.

Do not expose raw FUIM event records to ordinary customer users unless explicitly supported by the existing authorization design.

### 6.2 Trusted Backend Access

Usage event recording must occur through trusted backend execution paths.

Review existing Supabase Edge Functions and authorization helpers.

Do not rely on frontend role checks.

If service-role access is necessary, ensure that authorization is explicitly validated before data is returned or modified.

Do not assume that service-role database access automatically enforces RLS.

### 6.3 Append-Only Event Records

Evaluate how to protect historical event records from accidental modification or deletion.

Recommend appropriate database controls, triggers, permissions, or backend restrictions.

Do not introduce unnecessarily complex immutability mechanisms.

### 6.4 Reporting Access

Specify how the seven FUIM dashboard pages will retrieve analytics.

Prefer secure backend functions, authorized database views, or other patterns consistent with the existing RevOS architecture.

Ensure that analytics queries cannot bypass UOAMS administrative authorization.

---

## 7. REQUIRED SQL OUTPUT

After completing the architecture reconciliation, generate the SQL scripts.

Organize the output into logical migration files.

Use the existing RevOS migration naming convention discovered during the Stage 5 audit.

If no convention exists, propose a clear sequential naming convention.

The SQL package should include the following sections where applicable:

### SQL-01: Core FUIM Structures

- Required tables.
- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Default values.
- Required relationships.

### SQL-02: Indexes

- Required indexes.
- Unique indexes.
- Composite indexes.
- Performance considerations.

### SQL-03: Measurement Configuration

- Measurement configuration structures.
- Version management.
- Effective-date handling.

### SQL-04: Analytics Views

- Daily aggregation.
- Monthly aggregation.
- Feature usage aggregation.
- Organization usage aggregation.
- User usage aggregation.
- Operation outcome aggregation.

Do not create redundant views if a single well-designed view or backend query can serve multiple dashboard requirements.

### SQL-05: Security and RLS

- RLS enablement.
- SELECT policies.
- INSERT policies, if required.
- UPDATE restrictions.
- DELETE restrictions.
- Authorized backend access patterns.

### SQL-06: Database Functions and Triggers

Only create functions or triggers that are genuinely required.

Potential examples include:

- Validating operation lifecycle transitions.
- Preventing duplicate event insertion.
- Protecting immutable historical records.
- Maintaining required timestamps.

Do not create unnecessary triggers simply to move application logic into PostgreSQL.

### SQL-07: Optional Initial Configuration

If measurement configuration requires initial records, provide seed SQL.

Use the actual feature IDs and configuration values discovered in the project.

Do not invent feature IDs.

Do not insert fictional organizations, users, or historical usage events.

If actual IDs are unavailable, clearly identify the required configuration inputs and provide a safe template.

---

## 8. SQL QUALITY REQUIREMENTS

All SQL must be:

1. Valid PostgreSQL syntax.
2. Compatible with the actual Supabase environment.
3. Consistent with existing schema naming conventions.
4. Consistent with existing data types.
5. Explicit about foreign-key relationships.
6. Safe to execute in the intended migration sequence.
7. Designed to avoid unintended data loss.
8. Documented with concise comments.
9. Consistent with existing RLS architecture.
10. Suitable for version-controlled migration files.

Use `IF NOT EXISTS` where appropriate, but do not use it as a substitute for checking whether an existing object has the correct definition.

Do not silently overwrite existing database structures.

If an existing object needs modification, explicitly show:

- Current definition.
- Required change.
- Reason for change.
- Potential impact.
- Migration SQL.
- Rollback or recovery considerations.

For destructive or potentially data-affecting changes, provide a separate migration proposal and do not include them in the default execution sequence.

---

## 9. MIGRATION AND IMPLEMENTATION SAFETY

This task is SQL design and migration preparation only.

**DO NOT EXECUTE ANY SQL.**

Do not:

- Apply migrations.
- Modify the live Supabase database.
- Create or delete database objects.
- Change RLS policies.
- Deploy Edge Functions.
- Modify frontend code.
- Change existing business logic.
- Insert production records.

Produce SQL scripts and explain how they should be reviewed and executed later.

### 9.1 Migration Sequence

Provide a recommended migration sequence.

For each migration, specify:

- Purpose.
- Dependencies.
- Objects affected.
- Whether existing data is affected.
- Expected execution risk.
- Validation requirements.
- Rollback or recovery approach.

### 9.2 Existing Data Protection

Before recommending any modification to existing tables, explain:

- Whether existing records remain unchanged.
- Whether backfilling is necessary.
- Whether existing application functions may be affected.
- Whether existing RLS policies may be affected.
- Whether foreign-key constraints could cause deployment problems.

### 9.3 Rollback Strategy

Provide rollback SQL where safely possible.

For changes that cannot be safely reversed without data loss, explicitly state this limitation.

Do not provide destructive rollback commands as if they were harmless.

---

## 10. VALIDATION AND TESTING PLAN

Produce a database validation plan covering at least the following scenarios:

| Test | Expected Result |
|---|---|
| Record a valid usage event | Event is recorded with correct attribution |
| Record a duplicate event | Duplicate is prevented or safely identified |
| Record an event for an unknown feature | Rejected or handled according to the defined validation rule |
| Record an event without valid user context | Rejected or handled according to the defined authorization rule |
| Record a feature execution | One logical operation is created |
| Complete an operation | Operation status and completion time are correctly recorded |
| Fail an operation | Failure status and relevant failure context are recorded |
| Record multiple events for one operation | Events are associated with one logical operation |
| Query daily usage | Results match the source event records |
| Query monthly usage | Results match the source event records |
| Change a user's account type | Historical usage remains attributed to the original event-time context |
| Change organization hierarchy | Historical attribution is not silently rewritten |
| Change feature measurement rules | Historical records retain their original measurement version |
| Query unauthorized FUIM data | Access is denied |
| Query authorized administrative data | Access follows UOAMS authorization |
| Attempt to delete historical events | Deletion is prevented according to the approved policy |
| Query adoption | Ineligible users are excluded from the adoption denominator |

Also include:

- SQL validation queries.
- Referential integrity checks.
- Duplicate event checks.
- Orphan record checks.
- Aggregation reconciliation queries.
- RLS testing scenarios.
- Performance validation recommendations.

---

## 11. REQUIRED FINAL REPORT

Produce the following document:

# RevOS FUIM – Stage 5.2 SQL Schema Design & Migration Preparation Report v1.0

Use this structure:

### Part 1 – Executive Summary
Summarize the recommended physical database architecture.

### Part 2 – Stage 5 Audit Findings Applied
Explain which audit findings materially influenced the SQL design.

### Part 3 – Existing Structure Reuse Matrix
Show which existing RevOS structures will be reused, extended, or left unchanged.

### Part 4 – Final Database Architecture
Present the complete logical and physical architecture.

### Part 5 – Database Object Inventory
List every proposed table, view, function, trigger, and index.

For each object, state whether it is:

- Existing and reused.
- Existing and modified.
- New.
- Optional.

### Part 6 – Table and Column Specifications
Provide complete column-level definitions, including:

- Column name.
- Data type.
- Nullability.
- Default.
- Primary key or foreign key.
- Constraints.
- Description.

### Part 7 – Entity Relationship Design
Explain the relationships between FUIM objects and existing RevOS structures.

### Part 8 – Historical Data and Measurement Integrity
Explain how historical event, operation, entitlement, organization, account-type, and measurement context will be preserved.

### Part 9 – Analytics Architecture
Explain how the database supports daily/monthly reporting and all seven dashboard pages.

### Part 10 – Security and RLS Architecture
Document the security model and administrative access pattern.

### Part 11 – Complete SQL Migration Scripts
Provide all required SQL scripts in executable code blocks, organized by migration file.

Do not omit SQL definitions by using placeholders such as "add the remaining columns."

### Part 12 – Migration Execution Plan
Provide the recommended sequence and dependencies.

### Part 13 – Rollback and Recovery Plan
Explain rollback limitations and recovery procedures.

### Part 14 – Validation and Testing Plan
Provide executable validation queries and expected results where practical.

### Part 15 – Outstanding Issues and Decisions
List any unresolved technical questions, missing evidence, or decisions that require confirmation before implementation.

---

## 12. EVIDENCE AND ACCURACY RULES

Every significant database design decision must be classified as one of:

- VERIFIED: Directly confirmed by the Stage 5 audit and source code/database evidence.
- INFERRED: Strongly supported by available evidence but not directly verified.
- PROPOSED: A recommended new design decision.
- UNVERIFIED: Cannot be confirmed from available project information.

When referencing existing database objects:

- Use their exact names.
- Identify their actual schemas.
- Do not invent columns or relationships.
- Do not assume a migration file proves that an object currently exists in production.
- Distinguish source-code evidence from live database verification.

If the Stage 5 audit report is incomplete or unavailable, stop and identify the missing information. Do not fabricate an audit result.

If the Stage 5 findings conflict with the earlier conceptual FUIM architecture, explain the conflict and recommend a resolution.

The actual RevOS architecture and verified audit evidence take precedence over conceptual examples in this prompt.

---

## 13. FINAL INSTRUCTIONS

Your objective is to produce a complete, technically sound, and implementation-ready SQL schema design for RevOS FUIM.

The output must be specific to the actual RevOS project.

Do not provide a generic tutorial about PostgreSQL or Supabase.

Do not merely repeat the conceptual architecture.

Do not create unnecessary database structures.

Do not execute SQL or modify any project resources.

Most importantly:

**Design the smallest reliable database architecture that fully supports RevOS FUIM, preserves historical usage intelligence, integrates with existing UOAMS, EFME, and PMS structures, and can be implemented safely in the existing Supabase environment.**

Finish by providing a clear list of all SQL migration files generated and the recommended order in which they should eventually be reviewed and executed.