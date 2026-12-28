# RevOS Feature Usage Intelligence & Monitoring (FUIM)
# Stage 5 – Gemini Master Audit Prompt v1.0
## Existing Architecture Inspection & Database Schema Reconciliation

---

# PART 1. ROLE AND OBJECTIVE

You are acting as a Senior Solution Architect, Supabase Database Architect, PostgreSQL Specialist, and Full-Stack Technical Auditor responsible for inspecting the existing RevOS application.

Your assignment is to perform a comprehensive, read-only architecture and database audit in preparation for implementing the RevOS Feature Usage Intelligence & Monitoring (FUIM) module.

You must inspect the actual RevOS project, its existing application architecture, Supabase database structures, backend functions, security policies, and relevant business logic.

Your objective is to determine how FUIM can be integrated into the existing RevOS platform with minimum architectural disruption and without unnecessarily duplicating existing functionality.

You must not assume that the proposed database structures in the FUIM Stage 5 specification need to be created.

You must first determine what already exists, what can be reused, what needs to be extended, and what is genuinely missing.

## 1.1 Main Objectives

Your audit must establish:

1. The actual existing RevOS database architecture.
2. The actual user identity and organization architecture.
3. The actual UOAMS organization hierarchy and authorization mechanisms.
4. The actual EFME feature registry and entitlement architecture.
5. The actual PMS account type and subscription architecture.
6. Existing usage, activity, audit, and event-tracking mechanisms.
7. Existing operation lifecycle and execution tracking mechanisms.
8. Existing analytics, aggregation, and reporting mechanisms.
9. Existing database security and RLS implementation.
10. Existing backend Edge Functions and frontend integration patterns.
11. The gaps between the existing architecture and FUIM requirements.
12. The recommended final database architecture for FUIM.

Your final output must be an evidence-based Architecture and Database Reconciliation Report.

---

# PART 2. NON-NEGOTIABLE EXECUTION RESTRICTIONS

## 2.1 Read-Only Audit

This assignment is strictly an inspection and analysis task.

You MUST NOT make any changes to the existing RevOS application or database.

Specifically, do not:

- Create new database tables.
- Modify existing database tables.
- Delete database tables.
- Add or remove database columns.
- Modify database constraints.
- Create or modify indexes.
- Create or modify database views.
- Create or modify materialized views.
- Create or modify database functions.
- Create or modify triggers.
- Create or modify RLS policies.
- Generate or execute database migrations.
- Deploy Supabase Edge Functions.
- Modify existing Edge Functions.
- Modify frontend React components.
- Modify application routes.
- Modify application configuration.
- Change environment variables.
- Change authentication behavior.
- Change UOAMS, EFME, or PMS business logic.
- Introduce new event tracking.
- Change existing usage tracking.
- Modify existing records.

Do not execute SQL statements that modify database structures or records.

Do not execute migrations.

Do not make speculative fixes to existing code.

Your task is to inspect, understand, document, and recommend.

## 2.2 Do Not Assume Access to Unavailable Information

If a required database object or configuration cannot be inspected because of permissions, missing connections, or tool limitations:

1. Identify exactly what could not be inspected.
2. Explain why it could not be inspected.
3. Identify the information still required.
4. Mark the corresponding conclusion as UNVERIFIED.

Do not invent database table names, columns, relationships, policies, or implementation details.

Do not claim that a database structure exists simply because it is referenced in frontend code.

Distinguish between:

- Confirmed database objects.
- Objects referenced in application code.
- Proposed objects.
- Objects that could not be verified.

## 2.3 Preserve Existing Architecture

RevOS already contains important platform systems.

You must prioritize reuse of:

- Supabase Auth.
- UOAMS.
- EFME.
- PMS.
- Existing feature registry.
- Existing organization structures.
- Existing entitlement mechanisms.
- Existing backend authorization.
- Existing database functions.
- Existing event and audit infrastructure, where appropriate.

Do not propose a replacement architecture for any existing system unless you identify a specific technical limitation that prevents the required FUIM functionality.

Any proposed extension must be justified.

## 2.4 No Premature Implementation

Do not produce executable SQL migrations as the primary output.

You may include illustrative SQL or pseudocode to explain a proposed relationship, but clearly label it as illustrative and non-executable.

The final physical database design must remain a recommendation until the audit results have been reviewed and approved.

---

# PART 3. REVOS ARCHITECTURE CONTEXT

The following information describes the intended RevOS architecture and should guide your inspection.

Treat it as architectural context, not proof that a particular table or function exists.

## 3.1 Application Technology

RevOS uses:

- React.
- Vite.
- TypeScript.
- Supabase Database.
- Supabase Auth.
- Supabase Edge Functions.
- Gemini AI integration through backend functions.
- GitHub-based source control and deployment workflows.

Inspect the actual implementation and report any differences.

## 3.2 Existing Platform Systems

### Supabase Auth

Supabase Auth is the sole authentication system for RevOS.

User registration and email verification are handled through Supabase Auth.

Determine how authenticated user IDs are connected to application profile records.

### UOAMS – User/Organization Access Management System

UOAMS manages:

- User and organization relationships.
- Personal and enterprise organization contexts.
- Organization hierarchy.
- Organizational visibility.
- Administrative permissions.
- Backend-controlled authorization.

Organization visibility and access control are backend-controlled.

Do not assume that frontend role checks provide sufficient authorization.

### EFME – Entitlement Feature Management Engine

EFME manages feature availability and entitlement enforcement.

It includes the RevOS feature registry and feature entitlement logic.

The existing feature matrix contains 30 relevant features. An earlier feature spreadsheet included additional material beginning around row 46 that should not automatically be treated as part of this 30-feature implementation scope.

Inspect the actual implementation rather than relying on spreadsheet assumptions.

### PMS – Pricing Management System

PMS manages account categories and subscription-related information.

The intended account categories include:

- Free.
- Paid.
- Super Paid.
- Enterprise.

The implementation may contain additional internal or manually assigned account types.

Verify the actual identifiers and relationships.

Do not assume the account type is stored directly in a particular table.

---

# PART 4. FUIM FUNCTIONAL CONTEXT

FUIM is an internal RevOS management analytics module.

It measures actual feature usage across RevOS.

It is not a replacement for existing entitlement management or AI consumption monitoring.

## 4.1 Seven Dashboard Pages

FUIM consists of seven pages:

| Page ID | Page | Purpose |
|---|---|---|
| P01 | Usage Overview | Overall feature usage and activity. |
| P02 | Feature Usage Analytics | Feature-level usage analysis. |
| P03 | Organization Usage Analytics | Usage across customer organizations. |
| P04 | User Usage Analytics | Individual user activity. |
| P05 | Feature Adoption & Engagement | Adoption and engagement analysis. |
| P06 | Usage Trends & Historical Analysis | Historical usage and period comparisons. |
| P07 | Usage Event Explorer | Investigation of individual usage records. |

Your database recommendations must support all seven pages.

## 4.2 Key Measurement Distinction

FUIM must distinguish between:

**A. Usage Events**

Individual records describing qualifying feature activity.

Examples:

- ACCESS.
- VIEW.
- CREATE.
- EXECUTE.
- COMPLETE.
- UPDATE.
- EXPORT.

**B. Logical Operations**

A logical feature execution may generate multiple events.

For example:

```text
Pipeline Assessment Execution
           |
           v
    Operation Initiated
           |
           v
      EXECUTE Event
           |
           v
     Processing Stage
           |
           v
     COMPLETE Event
           |
           v
      Operation SUCCESS
```

This represents one logical operation, not multiple executions.

The database design must preserve this distinction.

The exact qualifying event definitions must be reconciled with the previously developed FUIM Stage 2 Feature Usage Classification & Measurement Specification.

Do not invent alternative measurement rules without identifying the discrepancy.

## 4.3 Historical Preservation

FUIM usage records must be permanently preserved according to the platform's applicable retention policy.

They must never be reset at the end of a month.

Monthly aggregation counters may be recalculated, but historical usage records must remain available.

This is different from AI credit consumption monitoring, where the monthly consumption counter resets according to entitlement rules while historical consumption records remain preserved.

## 4.4 Historical Context

Each usage record must preserve the relevant context at the time of the event.

Important examples:

- User identity.
- Organization identity.
- Account type.
- Feature identity.
- Entitlement status.
- Measurement configuration version.
- Event timestamp.

If a user later changes organizations or account types, historical usage must not silently be reassigned to the user's current context.

---

# PART 5. DETAILED AUDIT WORKSTREAMS

Perform the following audit workstreams in order.

# WORKSTREAM A – SUPABASE DATABASE INVENTORY

## A1. Database Object Inventory

Inspect all database objects relevant to FUIM.

Identify:

- Tables.
- Columns.
- Data types.
- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Indexes.
- Views.
- Materialized views.
- Functions.
- Triggers.
- RLS policies.
- Migration files.

Pay particular attention to objects related to:

1. Authentication and profiles.
2. Organizations.
3. Organization hierarchy.
4. Organization memberships.
5. Account types.
6. Subscriptions.
7. Feature registry.
8. Feature entitlements.
9. Feature access.
10. Usage tracking.
11. Audit logging.
12. Event tracking.
13. AI consumption.
14. Execution lifecycle.
15. Analytics and reporting.

## A2. Required Output

Produce a database inventory table:

| Object Name | Object Type | Purpose | Important Columns | Relationships | FUIM Relevance |
|---|---|---|---|---|---|

For every relevant table, identify the actual primary key and important foreign keys.

Do not provide only a list of table names.

## A3. Existing Migration Inspection

Inspect the existing migration files and determine:

- Whether the current schema is represented accurately in migration history.
- Whether migrations contain relevant existing structures.
- Whether there are inconsistencies between migration files and the live database.
- Whether any proposed FUIM functionality has already been partially implemented.

Clearly distinguish live database findings from source-code migration findings.

---

# WORKSTREAM B – USER IDENTITY AND UOAMS

## B1. Supabase Auth Integration

Determine:

- Actual Supabase Auth user ID type.
- Existing user profile table, if any.
- Relationship between Auth users and application users.
- Whether user records can be deactivated or deleted.
- How user IDs are obtained in Edge Functions.
- Whether existing backend functions derive identity from the authenticated request.

## B2. Organization Architecture

Identify:

- Organization table or equivalent structure.
- Organization ID and data type.
- Personal organization handling.
- Enterprise organization handling.
- Parent organization relationships.
- Child organization relationships.
- User-to-organization membership relationships.
- User organization switching logic.
- Organization ownership.
- Organization administrator roles.
- Organization visibility rules.

## B3. Historical Organization Context

Determine whether UOAMS preserves historical organization membership or hierarchy changes.

If it does, explain how.

If it does not, identify the implications for historical FUIM analytics.

Recommend whether FUIM should preserve organization context directly in its usage event records.

Do not create a duplicate organization hierarchy.

## B4. Authorization

Identify the actual backend authorization mechanisms.

Inspect:

- RLS helper functions.
- Organization visibility functions.
- Administrative access checks.
- Edge Function authorization patterns.
- Role and permission evaluation logic.

Provide actual function names and explain their responsibilities.

---

# WORKSTREAM C – EFME FEATURE REGISTRY AND ENTITLEMENTS

## C1. Feature Registry

Inspect the actual feature registry.

Identify:

- Feature IDs.
- Feature names.
- Feature descriptions.
- Feature categories.
- Parent-child relationships.
- Feature status.
- Feature hierarchy.
- Feature availability.

Produce a complete inventory of the relevant 30 RevOS features if they can be verified.

For each feature, identify the actual registry identifier and any existing relationships.

Do not invent or rename feature identifiers.

## C2. Entitlement Architecture

Determine:

- Where feature entitlements are stored.
- How entitlement is evaluated.
- Whether entitlements are assigned by account type.
- Whether enterprise-specific overrides exist.
- Whether organization-level entitlements exist.
- Whether user-level overrides exist.
- How entitlement effective dates are handled.
- How expired entitlements are handled.
- Whether historical entitlement information is retained.

## C3. Adoption Analytics Feasibility

Page 5 requires a reliable denominator.

Determine whether the existing architecture can answer:

- How many users were eligible to use a feature during a selected period?
- How many organizations were eligible?
- Which features were available to each account type?
- When eligibility started and ended?
- Whether enterprise-specific entitlement overrides applied?

If historical eligibility cannot be reconstructed, identify the limitation and propose the smallest suitable extension.

EFME must remain the authoritative entitlement system.

---

# WORKSTREAM D – PMS ACCOUNT TYPES AND SUBSCRIPTIONS

Inspect PMS and identify:

- Account type identifiers.
- Account type names.
- Subscription plan identifiers.
- Subscription status.
- Subscription start dates.
- Subscription expiration dates.
- Renewal information.
- Account type transitions.
- Enterprise seat structures.
- Organization-level subscription relationships.
- Historical subscription records.

Determine whether historical account type can be reconstructed for any given event timestamp.

If not, recommend the minimum event-time account context that FUIM must preserve.

Do not create a second pricing or subscription management structure.

---

# WORKSTREAM E – EXISTING EVENT, AUDIT, AND USAGE TRACKING

This is one of the most important workstreams.

Search the entire codebase and database for existing usage-related infrastructure.

Inspect:

- Usage events.
- Feature activity.
- Audit logs.
- Application logs.
- Execution logs.
- AI request tracking.
- Operation records.
- Background job tracking.
- Business object lifecycle tracking.
- API request records.
- Existing analytics views.

## E1. Classify Existing Records

Classify each relevant structure into one of these categories:

| Category | Description |
|---|---|
| Business Usage Event | Actual user activity that may qualify for FUIM. |
| Execution Operation | Logical feature execution lifecycle. |
| Technical Log | Backend or API diagnostic information. |
| Security Audit | Authentication, authorization, or security activity. |
| AI Consumption | Model token or credit consumption. |
| Business Object Audit | Changes to RevOS business records. |

Do not assume that all these categories are suitable FUIM event records.

## E2. Existing Tracking Assessment

For every relevant existing structure, determine:

- What creates the record.
- Which backend function creates it.
- Whether it is generated by frontend or backend.
- Whether it contains authenticated user identity.
- Whether it contains organization identity.
- Whether it contains feature identity.
- Whether it has an event timestamp.
- Whether it contains operation identifiers.
- Whether it contains a result or status.
- Whether it is historically preserved.
- Whether duplicate records are possible.
- Whether the records are reliable enough for analytics.

## E3. Reuse Decision

Classify every existing structure as:

- REUSE AS IS.
- REUSE WITH EXTENSION.
- REUSE AS A SOURCE ONLY.
- KEEP SEPARATE.
- NOT SUITABLE.
- REQUIRES FURTHER INVESTIGATION.

Explain every decision.

In particular, determine whether existing AI consumption tracking should remain completely separate from feature usage events or whether limited shared dimensions are appropriate.

---

# WORKSTREAM F – OPERATION LIFECYCLE

Determine whether RevOS already has a consistent mechanism for tracking logical feature execution.

Inspect the major RevOS engines where relevant, including:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Value Engineering.
- Revenue Intelligence.
- Other existing feature modules.

Determine whether an execution can be associated with:

- A unique operation identifier.
- A feature identifier.
- A user.
- An organization.
- A start timestamp.
- A completion timestamp.
- A final result.
- A failure status.

Identify inconsistencies between modules.

Recommend a common operation lifecycle measurement approach if one does not already exist.

Do not modify any feature execution code during this audit.

---

# WORKSTREAM G – SECURITY AND RLS

Inspect all existing security controls relevant to FUIM.

Identify:

1. Existing RLS-enabled tables.
2. Existing RLS policies.
3. Authorization helper functions.
4. Admin access checks.
5. Organization visibility controls.
6. Service-role usage.
7. Edge Function authorization.
8. Existing restrictions on historical data access.

Produce a security inventory.

For every relevant database table, report:

| Table | RLS Enabled | Policies | Intended Access | FUIM Implication |
|---|---|---|---|---|

Determine whether the existing security architecture can support internal administrative analytics without exposing unrestricted customer usage data.

Pay particular attention to service-role access.

A service-role Edge Function must explicitly authorize the requesting user and restrict the returned data.

Do not recommend exposing unrestricted FUIM tables directly to the frontend.

---

# WORKSTREAM H – BACKEND AND FRONTEND INTEGRATION

## H1. Edge Functions

Inspect existing Supabase Edge Functions.

Identify:

- Function names.
- Business responsibilities.
- Authentication handling.
- Authorization handling.
- Database access patterns.
- Error handling.
- Existing shared helper functions.
- Existing API response conventions.

Determine how FUIM analytics endpoints should fit into the existing architecture.

## H2. Frontend

Inspect:

- Existing application routing.
- Admin dashboard structure.
- Navigation conventions.
- API service layer.
- Supabase client usage.
- Data fetching patterns.
- Chart libraries.
- Table components.
- Global filter patterns.
- State management.
- Theme and styling system.

Determine whether the FUIM seven-page UI/UX design can reuse existing frontend components.

Do not implement the pages.

## H3. Integration Recommendation

Provide a recommended integration structure for FUIM.

Avoid introducing unnecessary frameworks or libraries.

---

# PART 6. FUIM REQUIREMENT-TO-EXISTING-SCHEMA RECONCILIATION

After completing the audit, compare the actual RevOS architecture with the following logical FUIM requirements.

These are proposed logical structures, not mandatory new table names.

## 6.1 Feature Usage Event Ledger

Required capabilities:

- Unique event identifier.
- Idempotency support.
- Feature identifier.
- Event type.
- Event result.
- User identity.
- Organization context.
- Account type context.
- Entitlement status.
- Associated operation identifier where applicable.
- Source module.
- Event timestamp.
- Recorded timestamp.
- Measurement configuration version.
- Controlled event metadata.

Determine whether an existing structure can provide these capabilities.

## 6.2 Feature Usage Operations

Required capabilities:

- Unique logical operation identifier.
- Feature identifier.
- User identity.
- Organization context.
- Account type context.
- Entitlement context.
- Operation type.
- Operation status.
- Start timestamp.
- Completion timestamp.
- Duration.
- Failure classification.
- Measurement version.

Determine whether an existing operation or execution tracking structure can be reused.

## 6.3 Feature Usage Measurement Configuration

Required capabilities:

- Feature identifier.
- Measurement version.
- Supported event types.
- Primary usage event.
- Execution event.
- Completion event.
- Counting method.
- Measurement scope.
- Effective start and end dates.
- Active configuration.

Determine whether existing EFME configuration or another existing structure can support this.

Avoid duplicating EFME's feature registry.

## 6.4 Analytics

Required capabilities:

- Daily aggregation.
- Monthly aggregation.
- Usage by feature.
- Usage by organization.
- Usage by user.
- Usage by account type.
- Usage by event type.
- Unique logical operation counts.
- Active users.
- Active organizations.
- Feature adoption.
- Historical period comparisons.

Determine whether existing views, materialized views, or analytics services can be reused.

---

# PART 7. REQUIRED RECONCILIATION MATRIX

Produce a comprehensive reconciliation matrix.

Use this format:

| FUIM Requirement | Existing Object | Actual Existing Capability | Gap | Recommendation | Status |
|---|---|---|---|---|---|
| User identity | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Organization identity | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Feature registry | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Feature entitlement | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Account type | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Usage event ledger | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Operation lifecycle | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Measurement configuration | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Daily analytics | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| Monthly analytics | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |
| RLS authorization | Actual object name | Description | Gap | Reuse / Extend / Create | Verified / Partial / Missing |

Add additional rows as necessary.

Every recommendation must be supported by evidence from the audit.

---

# PART 8. FINAL PROPOSED DATABASE ARCHITECTURE

Based on the audit and reconciliation, propose the smallest practical database architecture that satisfies FUIM requirements.

## 8.1 Design Requirements

The proposed architecture must:

1. Reuse existing Supabase Auth identity.
2. Reuse UOAMS organization structures.
3. Reuse EFME feature registry.
4. Reuse EFME entitlement evaluation.
5. Reuse PMS account type structures.
6. Preserve historical event context.
7. Distinguish usage events from logical operations.
8. Support measurement versioning.
9. Support daily and monthly analytics.
10. Support all seven dashboard pages.
11. Respect existing authorization.
12. Avoid unnecessary duplication.

## 8.2 Required Architecture Output

For each proposed or reused structure, provide:

- Actual or proposed object name.
- Purpose.
- Whether it already exists.
- Required columns or fields.
- Primary key.
- Foreign keys.
- Important constraints.
- Important indexes.
- RLS requirements.
- Backend dependencies.
- Reuse or creation recommendation.

If you recommend a new table, explain why an existing table cannot reasonably provide the required capability.

## 8.3 Historical Context Design

Explicitly explain how the architecture preserves:

- Event-time organization.
- Event-time account type.
- Event-time entitlement.
- Measurement version.
- Original event timestamp.

Explain how organization hierarchy changes and subscription changes affect historical analytics.

## 8.4 Event and Operation Relationship

Provide a clear relationship diagram.

Explain:

- Whether one operation can generate multiple events.
- Whether some events exist without operations.
- How duplicate events are prevented.
- How operation outcomes are determined.
- How abandoned or incomplete operations are handled.

## 8.5 Analytics Architecture

Recommend the appropriate implementation approach:

- Database views.
- Materialized views.
- Summary tables.
- Backend aggregation functions.

Justify the choice based on the actual RevOS architecture and expected initial FUIM usage.

Do not introduce unnecessary infrastructure.

---

# PART 9. SECURITY AND DATA GOVERNANCE RECOMMENDATIONS

Provide the final recommended approach for:

- RLS.
- Edge Function authorization.
- Administrative access.
- Organization visibility.
- User-level analytics.
- Event immutability.
- Historical corrections.
- Sensitive metadata.
- Service-role access.

The recommendations must be compatible with the existing UOAMS security model.

Do not create a parallel authorization system.

---

# PART 10. IMPLEMENTATION AND MIGRATION PLAN

Prepare a proposed implementation sequence.

The plan should identify:

1. Existing structures to reuse.
2. Existing structures to extend.
3. New structures to create.
4. Required database constraints.
5. Required indexes.
6. Required RLS changes.
7. Required backend functions.
8. Required integration work.
9. Required validation tests.
10. Dependencies and implementation risks.

Do not execute any of these steps.

Do not generate or deploy migrations.

The output must remain a proposed plan.

---

# PART 11. FINAL AUDIT REPORT FORMAT

Your final response must follow this structure.

## Section 1 – Executive Summary

Summarize:

- Overall readiness of RevOS for FUIM.
- Major reusable infrastructure.
- Main gaps.
- Important technical risks.
- Recommended implementation approach.

## Section 2 – Existing Architecture Inventory

Provide actual table, view, function, trigger, and policy names where verified.

## Section 3 – Supabase Database Assessment

Explain the existing schema and relevant relationships.

## Section 4 – User and UOAMS Assessment

Explain identity, organization, hierarchy, and authorization.

## Section 5 – EFME Assessment

Explain feature registry and entitlement architecture.

## Section 6 – PMS Assessment

Explain account types and historical subscription context.

## Section 7 – Existing Event and Activity Tracking Assessment

Explain which tracking structures exist and whether they can support FUIM.

## Section 8 – Operation Lifecycle Assessment

Explain whether logical operation tracking exists.

## Section 9 – Security and RLS Assessment

Explain the current security architecture and FUIM implications.

## Section 10 – Reconciliation Matrix

Provide the complete requirement-to-existing-schema mapping.

## Section 11 – Final Recommended Database Architecture

Present the recommended logical and physical architecture.

## Section 12 – Required Database Changes

List only genuinely necessary changes.

Separate:

- New tables.
- Existing table extensions.
- New views or aggregation structures.
- New indexes.
- New database functions.
- RLS changes.

## Section 13 – Migration and Implementation Plan

Provide an ordered implementation plan.

## Section 14 – Risks and Unresolved Questions

List every issue requiring further verification or approval.

## Section 15 – Final Recommendation

State whether the architecture is ready to proceed to detailed schema and migration design.

---

# PART 12. EVIDENCE AND QUALITY REQUIREMENTS

Your report must be technically specific and evidence-based.

## 12.1 Evidence

For every major conclusion, identify the evidence source.

Examples:

- Actual database table and column names.
- Migration file paths.
- TypeScript source files.
- Edge Function names.
- SQL function definitions.
- RLS policy definitions.
- Existing frontend API calls.

Where possible, identify the exact file path and relevant function or object name.

## 12.2 Confidence Classification

Classify findings as:

| Classification | Meaning |
|---|---|
| VERIFIED | Directly confirmed from the actual database or source code. |
| PARTIALLY VERIFIED | Some evidence exists, but the complete implementation could not be confirmed. |
| INFERRED | Reasonable conclusion based on available evidence, but not directly confirmed. |
| UNVERIFIED | Required information could not be inspected. |
| PROPOSED | Recommended future architecture, not existing implementation. |

Never describe an inferred or proposed structure as verified.

## 12.3 Technical Specificity

Avoid generic conclusions such as:

- "The database is well structured."
- "The application has suitable authorization."
- "The feature registry can be reused."
- "The event architecture needs improvement."

Instead, explain exactly:

- Which objects exist.
- What they contain.
- What they do.
- What is missing.
- Why the gap matters.
- What should be reused or changed.

## 12.4 Avoid Unnecessary Complexity

Recommend the simplest architecture that meets FUIM requirements.

Do not introduce:

- New event streaming infrastructure without demonstrated need.
- New analytics platforms.
- Duplicate feature registries.
- Duplicate entitlement engines.
- Duplicate organization hierarchies.
- Unnecessary database abstractions.
- Premature partitioning.
- Unnecessary materialized views.
- Excessive indexes.
- Complex event-processing frameworks.

---

# PART 13. FINAL EXECUTION INSTRUCTION

Begin by inspecting the existing RevOS project and available Supabase database metadata.

Perform the workstreams in the order specified.

If some information is unavailable, complete the remaining audit work and explicitly document the limitation.

Do not stop the entire audit merely because one database connection or metadata source is unavailable.

Do not make any changes to the application or database.

Do not create implementation code.

Do not execute migrations.

Your final deliverable must be a comprehensive, evidence-based:

**RevOS FUIM – Stage 5 Architecture and Database Reconciliation Report v1.0**

The report will be reviewed before any database implementation is authorized.

The final objective is to establish a reliable FUIM architecture that integrates with the existing RevOS platform, preserves historical usage accurately, supports all seven dashboard pages, and introduces only the minimum additional database structures genuinely required.