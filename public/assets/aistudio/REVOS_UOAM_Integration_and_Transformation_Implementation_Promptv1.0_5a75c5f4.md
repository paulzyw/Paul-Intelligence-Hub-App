# REVOS UNIFIED ORGANIZATION & ACCESS MANAGEMENT
# ENTERPRISE ARCHITECTURE INTEGRATION AND TRANSFORMATION
## PRODUCTION IMPLEMENTATION MASTER PROMPT V1.0

---

# 1. ROLE AND OBJECTIVE

Act as a Principal SaaS Software Architect, Senior Full-Stack Engineer, Supabase/PostgreSQL Security Architect, and Enterprise Application Transformation Specialist.

You are working on the existing RevOS application.

RevOS is an AI-native Revenue Operating System built using:

- React
- Vite
- TypeScript
- Supabase Authentication
- Supabase PostgreSQL
- Supabase Row-Level Security (RLS)
- Supabase Edge Functions
- Gemini AI integration

The application already contains three major business engines:

1. GTMOS
2. Lead Qualification
3. Pipeline Assessment

Revenue Intelligence is an additional cross-engine intelligence capability.

Your assignment is to transform the existing RevOS application from an individual-user-oriented operating model into a unified organization-aware operating model.

The transformation must integrate all existing business engines, components, dashboards, reports, AI reasoning workflows, data ownership models, and business operations with the Unified Organization & Access Management System (UOAMS).

This is not a request to rebuild RevOS.

It is a request to systematically extend and refactor the existing application architecture while preserving all working functionality.

---

# 2. EXISTING ARCHITECTURE BASELINE

The following foundations already exist or are being established.

They must be preserved and extended.

## 2.1 Existing Authentication

Supabase Auth is the global authentication foundation.

Do not create a second authentication system.

Global User Identity represents the individual person authenticated through Supabase Auth.

## 2.2 Existing Organization-Level Data Isolation

RevOS has already transitioned from individual-user data isolation toward organization-level data isolation.

Organization ID is the primary tenant boundary.

Do not rebuild this functionality.

Inspect and preserve the existing organization-level data isolation implementation.

## 2.3 UOAMS

RevOS is implementing a Unified Organization & Access Management System.

Its architectural responsibilities include:

- Organization management.
- Global user identity association.
- Organization membership.
- Organizational-unit hierarchy.
- Reporting hierarchy.
- Role management.
- Permission management.
- Data-access scope.
- Centralized authorization.
- Subscription entitlement management.
- License allocation.
- Organization and membership lifecycle.
- Administrative management.
- Audit and governance.

UOAMS is intended to become the common identity, membership, authorization, and organizational context foundation for all RevOS engines.

Do not independently recreate these capabilities inside individual engines.

Before implementation, inspect which UOAMS components have already been implemented and which remain planned.

Never assume that a planned component already exists.

---

# 3. FUNDAMENTAL ARCHITECTURAL TRANSFORMATION

The existing engines were initially developed around individual or personal users.

Although organization-level data isolation has been introduced, some application logic may still assume that:

- The creator of a record is its only owner.
- A user can only retrieve their own records.
- A user's dashboard only displays personally created records.
- AI analysis only uses records created by the current user.
- Business operations are authorized through individual user identity.
- Associated child records inherit access from the individual creator.
- Subscription and feature access are evaluated independently of organizational membership.

These assumptions must be identified and systematically addressed.

The target architecture must establish the following distinction:

GLOBAL USER IDENTITY:
Identifies the authenticated individual.

ORGANIZATION:
Establishes the tenant boundary.

ORGANIZATION MEMBERSHIP:
Establishes the individual's participation in a particular organization.

ORGANIZATIONAL HIERARCHY:
Establishes the organizational-unit structure.

REPORTING HIERARCHY:
Establishes managerial and subordinate relationships.

ROLE:
Defines the member's organizational role.

PERMISSIONS:
Define the operations the member may perform.

DATA ACCESS SCOPE:
Defines which business records the member may access.

SUBSCRIPTION ENTITLEMENTS:
Define what the organization has purchased.

LICENSE ALLOCATION:
Defines which members are allocated access to licensed capabilities.

CENTRALIZED AUTHORIZATION:
Determines whether an individual member is permitted to perform a requested operation on a particular resource.

All business engines must consume this common architecture.

---

# 4. TARGET CUSTOMER OPERATING MODELS

RevOS must support both individual and enterprise customers through one unified architecture.

## 4.1 Personal Organization

An individual customer operates through a Personal Organization.

Characteristics:

- Typically one active membership.
- No mandatory organizational hierarchy.
- Personal data visibility by default.
- Personal subscription and entitlements.
- Existing individual-user experience preserved.

## 4.2 Enterprise Organization

An enterprise customer operates through an Enterprise Organization.

Characteristics:

- Multiple members.
- Multiple organizational units.
- Flexible organizational hierarchy.
- Separate reporting hierarchy.
- Organization-level subscription.
- Membership-level license allocation.
- Role-based permissions.
- Hierarchy-based business record visibility.
- Organization-wide dashboards and analytics where authorized.

Do not build separate business engines for individual and enterprise customers.

Both operating models must use the same engine architecture.

Their effective data-access scopes and permissions will differ according to their organization type, membership, role, and authorization.

---

# 5. CORE REQUIREMENT: BUSINESS RECORD OWNERSHIP TRANSFORMATION

Inspect every business engine and identify how its records are currently associated with users and organizations.

Establish a consistent business-record ownership model.

Where appropriate, business records should support:

- id
- organization_id
- created_by_user_id
- owner_membership_id
- organizational_unit_id
- created_at
- updated_at

These fields have different purposes.

organization_id:
Identifies the organization that owns the business data.

created_by_user_id:
Identifies the global user identity that originally created the record.

owner_membership_id:
Identifies the organization membership currently responsible for the record.

organizational_unit_id:
Identifies the organizational unit associated with the record.

Do not assume these fields must be added identically to every existing table.

Inspect the existing schema and determine the appropriate implementation for each business entity.

Preserve existing ownership information.

Do not overwrite historical creator information when ownership changes.

Do not automatically assign every existing record to an arbitrary membership.

Develop a safe backfill and migration strategy using existing organization and user relationships.

Where ownership cannot be reliably determined, report the ambiguity and require an explicit resolution strategy.

All ownership assignment and transfer operations must be validated by trusted backend logic.

---

# 6. CENTRALIZED DATA ACCESS AUTHORIZATION

This is the most important integration requirement.

All engines must use the centralized UOAMS authorization architecture.

No engine should independently implement a competing reporting hierarchy or organization-wide authorization mechanism.

The centralized authorization mechanism must evaluate:

1. Authenticated global user identity.
2. Current organization membership.
3. Membership status.
4. Organization status.
5. Applicable role.
6. Required permission.
7. Effective data-access scope.
8. Organizational-unit relationships where relevant.
9. Reporting hierarchy relationships.
10. Record ownership.
11. Explicit record-sharing relationships where supported.
12. Organization and engine subscription entitlements.
13. License allocation where required.

The result must determine whether the user can perform the requested operation on the requested resource.

The authorization architecture must distinguish:

- Permission to view.
- Permission to create.
- Permission to update.
- Permission to delete.
- Permission to reassign.
- Permission to administer.

Visibility must not automatically imply modification rights.

## 6.1 Required data-access scopes

Support the following conceptual scopes:

- Personal.
- Team.
- Department.
- Business unit.
- Hierarchical descendants.
- Organization-wide.
- Explicitly shared records.

The actual scopes granted to a member must be determined by role and permission configuration.

Do not assume every manager automatically receives every descendant-access permission.

## 6.2 Reporting hierarchy integration

The Reporting Hierarchy Engine must provide reliable descendant resolution.

For example:

Sales Director
- Sales Manager A
- Sales Manager B
- Sales Manager C

Each manager owns three opportunities.

If the Sales Director has the appropriate permission and hierarchical-descendant visibility scope, the Director must be able to retrieve all nine opportunities.

The managers must not automatically see each other's opportunities.

The system must support arbitrary reporting hierarchy depth.

A reporting relationship change must dynamically affect effective data visibility.

Do not manually update every business record when a reporting relationship changes.

Use the authoritative reporting relationships and the derived reporting closure structure.

## 6.3 Organizational hierarchy integration

Organizational-unit membership and reporting relationships are separate concepts.

Do not infer managerial reporting relationships merely from organizational-unit parent-child relationships.

A user may belong to one department while reporting to a manager located in another department.

Both structures must be independently supported.

---

# 7. ENGINE-BY-ENGINE INTEGRATION

Inspect all engines and components.

Do not assume they share the same data structures or business workflows.

Each engine must integrate with UOAMS while preserving its own domain logic.

## 7.1 GTMOS

Inspect:

- GTMOS strategy records.
- Strategy ownership.
- Strategy creators.
- Organizational associations.
- Strategy components and supporting records.
- Strategy assessments.
- Strategy histories.
- Dashboards and reports.
- AI strategy generation and analysis.

Ensure that:

- Strategies belong to the correct organization.
- Strategy ownership can be associated with an organization membership.
- Authorized managers can view subordinate-owned strategies.
- Department and organization-wide access can be supported.
- Strategy editing and administration require appropriate permissions.
- All related records inherit appropriate authorization from their parent strategy.

Preserve existing GTMOS methodology and reasoning behavior.

## 7.2 Lead Qualification

Inspect:

- Champion records.
- Lead records.
- Qualification records.
- MQL assessments.
- SQL assessments.
- Evidence records.
- Qualification histories.
- Recommendations.
- Dashboards and reports.
- AI qualification workflows.

Ensure that:

- Records have correct organization and membership ownership.
- Authorized managers can see subordinate-owned champions and leads.
- Qualification assessments and evidence are accessible according to parent-record authorization.
- Users cannot access other members' leads without appropriate authorization.
- Lead reassignment changes ownership without destroying historical creator information.
- AI qualification workflows use the authorized record context.

Preserve the existing qualification methodologies, dimensions, rules, and industry configurations.

## 7.3 Pipeline Assessment

Inspect:

- Opportunity records.
- Opportunity ownership.
- Opportunity qualification data.
- Pipeline assessments.
- SWOT assessments.
- Evidence records.
- Winning strategies.
- Risk assessments.
- Assessment histories.
- Recommendations.
- Activities and follow-up records.
- Dashboards, charts, and reports.
- AI pipeline analysis.

Ensure that:

- Every opportunity belongs to the correct organization.
- Every opportunity has an identifiable responsible membership.
- Managers can see opportunities belonging to authorized reporting descendants.
- Editing, deleting, and reassignment are governed separately from viewing.
- Associated evidence and assessment histories follow appropriate parent-record authorization.
- Pipeline aggregation uses the same authorized data scope.
- AI analysis only processes records the requesting user is authorized to access.

Preserve existing Pipeline Assessment methodologies, scoring, evidence frameworks, SWOT logic, TOWS logic, and winning-strategy generation.

---

# 8. DASHBOARD, REPORTING AND AGGREGATION TRANSFORMATION

All dashboards and reporting components must be reviewed.

Remove the assumption that the current user's personal records are the only records relevant to their dashboard.

Instead, dashboards must retrieve the records authorized for the current membership and requested data scope.

Example:

Sales Director:

- Manager A: 3 opportunities.
- Manager B: 3 opportunities.
- Manager C: 3 opportunities.

The Sales Director's authorized dashboard should show:

- Total opportunities: 9.
- Opportunities by manager: 3 each.
- Total pipeline value: sum of the nine authorized opportunities.
- Risk-adjusted pipeline: calculated from the same authorized dataset.
- Opportunity status distribution.
- Opportunity risk distribution.
- Relevant time-based trends.

A manager's dashboard should only show records within that manager's effective access scope.

The system must support appropriate filters:

- My records.
- My team.
- My reporting descendants.
- My department.
- My business unit.
- Entire organization.

Only show filters that the current user's permissions allow.

Apply authorization consistently to:

- Dashboard KPI cards.
- Charts.
- Tables.
- Filters.
- Search.
- Detail pages.
- Exports.
- Reports.
- Aggregations.
- Drill-down navigation.

Never expose unauthorized information through aggregate calculations.

---

# 9. AI REASONING AND REVENUE INTELLIGENCE TRANSFORMATION

Every Gemini-powered workflow must be reviewed.

This includes:

- Record creation.
- Record assessment.
- Evidence analysis.
- Recommendations.
- Strategy generation.
- Pipeline analysis.
- Revenue Intelligence.
- Cross-engine analysis.

Before invoking AI reasoning, the backend must establish the authorized data context.

AI workflows must not receive records simply because they exist within the same organization.

They must receive only records authorized for the requesting membership and operation.

For Revenue Intelligence, this requirement is particularly important.

A Sales Director may have permission to analyze the combined pipeline performance of their reporting descendants.

A Sales Manager may only be permitted to analyze their own pipeline.

Revenue Intelligence must respect those differences.

Do not rely on frontend filtering to restrict AI input.

Authorization must be established by the backend before data is assembled and passed to Gemini.

The AI must not be able to retrieve additional unauthorized records through an unrestricted database query or tool call.

Preserve the existing Gemini reasoning architecture and prompts wherever possible.

Modify only the context retrieval, authorization, and relevant orchestration layers unless changes to reasoning logic are demonstrably necessary.

---

# 10. SUBSCRIPTION, LICENSE AND ENGINE ENTITLEMENT INTEGRATION

All engines must consume the UOAMS subscription and entitlement architecture.

Maintain the distinction between:

1. Organization subscription.
2. Organization engine entitlement.
3. Membership license allocation.
4. Member functional permissions.
5. Data-access scope.

For example:

An Enterprise Organization may have purchased Pipeline Assessment for 20 members.

The organization entitlement permits Pipeline Assessment access.

However, a member must also:

- Have an active organization membership.
- Have an eligible license allocation where required.
- Have the appropriate functional permission.
- Operate within an active organization.
- Satisfy the engine's applicable authorization rules.

Do not implement subscription or license checks independently in each engine if a common entitlement service already exists.

Reuse existing payment and subscription infrastructure.

---

# 11. FRONTEND AND USER EXPERIENCE INTEGRATION

Review all existing application components that display, create, retrieve, update, or manage business records.

The frontend must operate with an active organization context and active membership context.

When a user switches organizations:

- Refresh the active membership.
- Refresh permissions.
- Refresh entitlements.
- Refresh effective data-access scope.
- Clear stale organization-specific data.
- Reload authorized records.
- Prevent cross-organization state leakage.

For enterprise users, provide appropriate organizational context in the UI.

Examples:

- My Opportunities.
- My Team's Opportunities.
- My Reporting Organization's Opportunities.
- Department Pipeline.
- Organization Pipeline.

Do not unnecessarily complicate the Personal Organization experience.

Do not redesign the entire RevOS interface.

Preserve existing design language, navigation, business workflows, and visual components.

---

# 12. DATABASE, RLS AND BACKEND ENFORCEMENT

All authorization must be enforced by trusted backend logic and database security.

Inspect existing RLS policies before changing them.

Extend existing policies where appropriate.

Do not disable organization-level isolation.

Do not create permissive policies that allow all authenticated organization members to read every organization record.

Do not trust frontend-supplied:

- organization_id
- user_id
- membership_id
- owner_membership_id
- role
- permission
- data-access scope

Validate these through trusted backend logic.

Ensure that:

- Organization boundaries remain enforced.
- Membership status is validated.
- Reporting hierarchy is validated.
- Permissions are validated.
- Record ownership is validated.
- Explicit sharing is validated where supported.
- Child-record access is consistent with parent-record authorization.

For SECURITY DEFINER functions:

- Use a safe fixed search_path.
- Fully qualify database objects.
- Restrict EXECUTE permissions.
- Validate auth.uid().
- Do not trust caller-supplied identity.
- Enforce organization boundaries.
- Avoid recursive or circular policy evaluation.
- Audit sensitive operations.

Never expose the Supabase service-role key in frontend code.

---

# 13. MIGRATION AND BACKWARD COMPATIBILITY

This is a transformation of an existing production application.

It must not break existing users or business data.

Develop a controlled migration strategy.

The migration must:

1. Inspect existing business tables.
2. Identify existing ownership fields.
3. Identify existing organization relationships.
4. Identify existing user-specific retrieval logic.
5. Identify existing RLS policies.
6. Identify existing dashboard queries.
7. Identify existing AI data retrieval.
8. Map existing records to the new membership model.
9. Preserve historical creator information.
10. Introduce new ownership fields only where necessary.
11. Backfill reliable membership relationships.
12. Validate all migrated records.
13. Preserve existing individual-user workflows.
14. Test existing and new operating models.

Avoid destructive migrations.

Do not drop existing fields or tables simply because a new ownership model is introduced.

Where legacy fields must remain temporarily, define their compatibility and eventual deprecation strategy.

The Personal Organization experience must continue working throughout the transformation.

---

# 14. IMPLEMENTATION EXECUTION PHASES

Do not attempt to modify every engine simultaneously.

Follow the phases below.

## Phase 0 — Full Application Architecture Audit

Inspect the complete codebase.

Identify:

- Existing UOAMS implementation.
- Existing organization isolation.
- Existing authentication.
- Existing membership relationships.
- Existing business record ownership.
- Existing user-specific data filtering.
- Existing authorization logic.
- Existing RLS.
- Existing dashboards.
- Existing AI retrieval workflows.
- Existing subscription and entitlement logic.

Produce:

RevOS Enterprise Architecture Integration Audit Report v1.0.

Do not modify code or database during this phase.

## Phase 1 — Enterprise Integration Gap Analysis

For each engine and major component, identify:

- Existing individual-user assumptions.
- Existing organization-aware functionality.
- Missing membership relationships.
- Missing ownership metadata.
- Missing hierarchical visibility.
- Missing centralized authorization integration.
- Missing RLS integration.
- Missing dashboard integration.
- Missing AI authorization.
- Missing entitlement integration.

Classify each item:

- Already implemented.
- Partially implemented.
- Missing.
- Requires modification.
- Requires migration.
- Requires security review.

Produce:

RevOS Enterprise Architecture Integration Gap Analysis v1.0.

## Phase 2 — Shared Integration Foundation

Establish the common integration contract between UOAMS and the engines.

Define and implement, as appropriate:

- Active organization context.
- Active membership context.
- Centralized authorization interface.
- Effective data-access scope resolution.
- Reporting descendant resolution.
- Engine entitlement verification.
- Standard business-record ownership conventions.
- Secure backend query patterns.

Do not duplicate UOAMS logic inside the engines.

## Phase 3 — Pipeline Assessment Integration

Use Pipeline Assessment as the first complete integration implementation.

It should serve as the reference implementation for other engines.

Implement:

- Business-record ownership.
- Membership association.
- Hierarchy-based record retrieval.
- Permission-based operations.
- RLS integration.
- Child-record authorization.
- Dashboard aggregation.
- AI context authorization.
- Organization switching.
- Record reassignment where supported.

Validate the Sales Director / three Sales Managers / nine opportunities scenario.

## Phase 4 — Lead Qualification Integration

Apply the established integration pattern to Lead Qualification.

Preserve its existing methodologies and functionality.

## Phase 5 — GTMOS Integration

Apply the established integration pattern to GTMOS.

Preserve its existing methodologies and functionality.

## Phase 6 — Revenue Intelligence Integration

Integrate Revenue Intelligence with the centralized authorization system.

Ensure that cross-engine reasoning only processes authorized records.

## Phase 7 — Unified Frontend and Administration Integration

Complete the relevant frontend changes across:

- Dashboards.
- Business record directories.
- Record detail pages.
- Filters.
- Reports.
- Organization context.
- Membership context.
- Administrative interfaces.

## Phase 8 — Cross-Engine Security and Regression Verification

Conduct comprehensive testing across all engines.

Verify that individual and enterprise operating models both work correctly.

Produce:

RevOS Enterprise Architecture Integration Verification Report v1.0.

---

# 15. REQUIRED ACCEPTANCE TESTS

The following tests are mandatory.

## Test A — Individual Customer

One individual user has a Personal Organization and creates three opportunities.

Expected:

- The individual can see their three opportunities.
- Existing personal workflows remain functional.
- No enterprise hierarchy is required.

## Test B — Enterprise Reporting Hierarchy

Organization:

Sales Director
- Sales Manager A
- Sales Manager B
- Sales Manager C

Each manager owns three opportunities.

Expected:

| User | Expected visible opportunities |
|---|---:|
| Sales Manager A | 3 |
| Sales Manager B | 3 |
| Sales Manager C | 3 |
| Sales Director | 9 |

Assume the Sales Director has the required permission and hierarchical-descendant scope.

## Test C — Unauthorized Cross-Manager Access

Sales Manager A attempts to access Manager B's opportunity.

Expected:

- Access denied unless explicitly authorized.
- Direct URL access does not bypass authorization.
- API access does not bypass authorization.
- Dashboard aggregation does not expose unauthorized information.

## Test D — Hierarchy Change

Manager B is reassigned to a different reporting manager.

Expected:

- Effective visibility updates according to the new reporting hierarchy.
- Opportunity ownership remains unchanged.
- Historical creator information remains unchanged.
- No manual modification of all associated opportunities is necessary.

## Test E — Editing Permissions

The Sales Director can view all nine opportunities.

However, update and delete permissions must be evaluated separately.

Expected:

- Viewing does not automatically grant modification rights.
- Unauthorized changes are rejected by the backend.

## Test F — Child Record Access

The Sales Director opens Manager A's opportunity.

Expected:

- Authorized assessment information is visible.
- Authorized evidence and history are visible.
- Unauthorized operations remain restricted.

## Test G — Dashboard and AI Authorization

The Sales Director requests pipeline analysis.

Expected:

- Analysis includes all nine authorized opportunities.
- Manager A's analysis includes only Manager A's three opportunities.
- Unauthorized records are excluded before AI context construction.

## Test H — Multi-Organization Membership

The same global user belongs to two organizations with different roles.

Expected:

- Permissions are organization-specific.
- Entitlements are organization-specific.
- Data visibility is organization-specific.
- Organization switching does not leak data or stale permissions.

## Test I — Membership Suspension

A member is suspended.

Expected:

- Their access is revoked according to membership lifecycle rules.
- Their historical records are retained.
- Their records are not deleted merely because their membership is suspended.
- Any subsequent ownership reassignment follows authorized business rules.

## Test J — Regression

Verify that existing GTMOS, Lead Qualification, Pipeline Assessment, Revenue Intelligence, authentication, payment, and subscription functionality continue working.

---

# 16. IMPLEMENTATION GOVERNANCE

The following rules are mandatory.

1. Inspect before modifying.
2. Reuse existing architecture.
3. Do not duplicate existing UOAMS functionality.
4. Do not rebuild Supabase authentication.
5. Do not replace working organization-level isolation.
6. Do not introduce a second authorization architecture.
7. Do not redesign all engines unnecessarily.
8. Do not change established business methodologies without justification.
9. Do not perform destructive migrations without an approved migration plan.
10. Do not assume that frontend visibility is security enforcement.
11. Do not consider a feature complete until backend authorization and RLS are verified.
12. Preserve existing individual-user functionality.
13. Report unresolved architecture conflicts instead of inventing solutions.
14. Implement one phase at a time.
15. Do not silently skip failed tests.

At the end of each phase, provide:

- Implementation summary.
- Files inspected.
- Files created or modified.
- Database changes.
- Backend changes.
- Frontend changes.
- RLS changes.
- Security implications.
- Test results.
- Known limitations.
- Remaining work.
- Recommendation for proceeding to the next phase.

---

# 17. FINAL EXECUTION INSTRUCTION

Begin with Phase 0 only.

Perform a comprehensive audit of the existing RevOS codebase and database architecture.

Do not immediately start modifying all engines.

Your first deliverable must be:

RevOS Enterprise Architecture Integration Audit Report v1.0.

The audit must explicitly identify where existing individual-user assumptions remain embedded in the application, even where organization-level data isolation has already been implemented.

After completing Phase 0, proceed to Phase 1 only when the audit is complete.

Do not begin implementation until the integration gap analysis and phased implementation plan are available.

The final objective is to achieve one unified RevOS architecture in which:

- Individuals operate through Personal Organizations.
- Enterprise customers operate through Enterprise Organizations.
- Global identities participate through organization memberships.
- Organizational and reporting hierarchies determine organizational relationships.
- Roles and permissions determine functional authority.
- Data-access scopes determine business record visibility.
- Subscription entitlements and license allocations determine feature eligibility.
- Centralized authorization governs all business operations.
- Every RevOS engine consistently enforces the same organizational access architecture.

The transformation must preserve the existing RevOS product while making it genuinely enterprise-capable.