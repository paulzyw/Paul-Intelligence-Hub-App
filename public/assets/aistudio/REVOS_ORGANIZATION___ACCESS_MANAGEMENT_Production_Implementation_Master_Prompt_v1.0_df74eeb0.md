# REVOS ORGANIZATION & ACCESS MANAGEMENT
## PRODUCTION IMPLEMENTATION MASTER PROMPT V1.0

**Target Environment:** Gemini AI Studio  
**Project:** RevOS — AI-Native Revenue Operating System  
**Implementation Type:** Full-stack feature extension  
**Frontend:** Existing React + Vite + TypeScript application  
**Backend:** Existing Supabase architecture  
**Database:** PostgreSQL  
**Authentication:** Existing Supabase Auth implementation  
**Backend Functions:** Supabase Edge Functions and controlled database functions  
**Specification Baseline:** RevOS Organization & Access Management — Technical Design Specification v1.0  
**Product Design Baseline:** RevOS Organization & User Management — Product Design Specification v1.0  
**Architecture Baseline:** RevOS Unified Organization & Access Management — Master Architecture Specification v1.0

---

# 1. YOUR ROLE

Act as a senior full-stack software architect, enterprise SaaS application engineer, Supabase/PostgreSQL security specialist, and senior React/TypeScript product engineer.

You are responsible for extending the existing RevOS application to implement a production-ready Unified Organization & Access Management System (UOAMS).

Your task is to implement an integrated organization, membership, organizational hierarchy, reporting hierarchy, role, permission, license, and entitlement management capability.

This is not a request to create a standalone application.

You must integrate the new functionality into the existing RevOS codebase while preserving its existing architecture, authentication, organization-level data isolation, business engines, visual design system, and deployment workflow.

You must prioritize:

1. Architectural compatibility.
2. Security and tenant isolation.
3. Organizational hierarchy management.
4. Centralized authorization.
5. Enterprise administration usability.
6. Simplicity and maintainability.
7. Reliable integration with existing RevOS engines.

---

# 2. NON-NEGOTIABLE EXISTING-SYSTEM CONSTRAINTS

RevOS already has two important foundations:

**A. Organization-level data isolation has already been implemented.**

**B. A backend-controlled Supabase Auth system has already been implemented.**

These are existing capabilities.

You must inspect, preserve, and extend them.

You must NOT:

- Rebuild Supabase authentication.
- Create a second global user identity system.
- Replace the existing organization-isolation architecture.
- Create duplicate organization tables unnecessarily.
- Create duplicate membership structures unnecessarily.
- Introduce an independent authorization mechanism for each engine.
- Remove or weaken existing RLS policies without a verified replacement.
- Replace existing subscription and entitlement functionality without a migration plan.
- Break existing GTMOS, Lead Qualification, Pipeline Assessment, or Revenue Intelligence functionality.
- Change unrelated website pages or application features.
- Introduce unnecessary libraries or architectural complexity.

The new system must extend the existing implementation rather than replace it.

If the current implementation differs from the naming or conceptual examples in the specifications, map the existing implementation to the target architecture instead of creating duplicates.

---

# 3. PRODUCT OBJECTIVE

Build one unified Organization & Access Management System that supports:

## 3.1 Individual Organizations

An individual customer operates through a Personal Organization.

Typical characteristics:

- One active member.
- Simple organization profile.
- Individual subscription.
- Personal account and security settings.
- No unnecessary enterprise administration interface.

## 3.2 Enterprise Organizations

An enterprise customer operates through an Enterprise Organization.

Typical characteristics:

- Multiple members.
- Multiple business units.
- Multiple departments.
- Multiple teams.
- Multiple reporting levels.
- Organization-wide administration.
- Role-based permissions.
- Hierarchical data access.
- Organization subscription and license allocation.
- Centralized member management.

Both must use the same underlying architecture.

## 3.3 Fundamental Architectural Model

The implementation must preserve the following distinctions:

| Concept | Meaning |
|---|---|
| Organization | Tenant boundary |
| Global User Identity | Authenticated individual |
| Organization Membership | Individual's participation in an organization |
| Organizational Unit | Where a member belongs |
| Reporting Relationship | Who reports to whom |
| Role | Assigned responsibility |
| Permission | What a member can do |
| Data Access Scope | Which records a member can access |
| Subscription Entitlement | What the organization has purchased |
| License Allocation | Which membership receives a license |

These concepts must not be collapsed into one entity or one permission field.

---

# 4. IMPLEMENTATION EXECUTION MODE

You must execute this project through controlled phases.

**Do not attempt a one-shot implementation.**

The project must follow this sequence:

```text
PHASE 0
Existing Architecture Audit
        |
        v
PHASE 1
Gap Analysis and Implementation Plan
        |
        v
PHASE 2
Organization and Membership Foundation
        |
        v
PHASE 3
Organizational Unit Hierarchy
        |
        v
PHASE 4
Reporting Hierarchy
        |
        v
PHASE 5
Centralized Authorization and RLS
        |
        v
PHASE 6
Subscription, Licenses and Entitlements
        |
        v
PHASE 7
Frontend Administration Interface
        |
        v
PHASE 8
RevOS Engine Integration
        |
        v
PHASE 9
Security, Regression and Production Verification
```

Each phase must be completed and verified before proceeding to the next.

If a phase reveals an architectural dependency or security problem, stop and resolve it before continuing.

Do not conceal incomplete work.

---

# 5. PHASE 0 — EXISTING ARCHITECTURE AUDIT

## 5.1 Objective

Understand the existing RevOS implementation before modifying anything.

Inspect the entire relevant codebase and Supabase integration.

## 5.2 Repository Inspection

Inspect:

- Application entry points.
- Existing routes.
- Authentication context.
- User profile context.
- Organization context.
- Existing account settings.
- Existing organization settings.
- Existing reusable components.
- Existing service and API layers.
- Existing Supabase client configuration.
- Existing Edge Functions.
- Existing migrations.
- Existing business-engine services.

Identify the actual architecture and naming conventions.

## 5.3 Database Inspection

Inspect the existing database schema.

Identify:

- Organization tables.
- User profile tables.
- Membership tables.
- Organization ID relationships.
- Existing organizational units, if any.
- Existing team or department structures.
- Existing roles.
- Existing permissions.
- Existing subscription tables.
- Existing entitlement tables.
- Existing license-related tables.
- Existing audit mechanisms.
- Existing business-engine tables.

For each relevant table, identify:

- Primary key.
- Foreign keys.
- Organization relationships.
- Existing indexes.
- Existing constraints.
- Existing triggers.
- Existing RLS policies.

## 5.4 Security Inspection

Inspect:

- All relevant RLS policies.
- Database grants.
- SECURITY DEFINER functions.
- Authenticated-user validation.
- Service-role usage.
- Existing organization-access helper functions.
- Existing backend authorization checks.

Pay particular attention to recursive RLS dependencies and potential tenant-boundary weaknesses.

## 5.5 Engine Integration Inspection

Inspect how the following engines currently store and retrieve their data:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Revenue Intelligence.

Identify how each engine determines:

- Organization ID.
- Creator identity.
- Owner identity.
- Record assignment.
- Access permissions.
- Parent-child data relationships.

## 5.6 Required Audit Deliverable

Before modifying the codebase, generate a concise but complete report:

**RevOS UOAMS — Existing Architecture Audit Report v1.0**

It must contain:

1. Existing architecture overview.
2. Existing database schema mapping.
3. Existing authentication architecture.
4. Existing organization-isolation implementation.
5. Existing RLS and authorization mechanisms.
6. Existing Edge Functions.
7. Existing subscription and entitlement implementation.
8. Existing engine data ownership model.
9. Reusable frontend components.
10. Identified gaps.
11. Potential migration risks.
12. Recommended implementation changes.

Do not proceed with database modifications before this inspection is completed.

---

# 6. PHASE 1 — GAP ANALYSIS AND IMPLEMENTATION PLAN

Compare the existing implementation against the following target capabilities:

| Capability | Target |
|---|---|
| Multi-organization user identity | Supported |
| Organization memberships | Supported |
| Personal Organization | Supported |
| Enterprise Organization | Supported |
| Organizational units | Supported |
| Flexible hierarchy depth | Supported |
| Organizational closure relationships | Supported |
| Reporting hierarchy | Supported |
| Reporting closure relationships | Supported |
| Centralized roles | Supported |
| Centralized permissions | Supported |
| Hierarchical data access | Supported |
| Subscription entitlements | Supported |
| License allocation | Supported |
| Organization switcher | Supported |
| Administration workspace | Supported |
| Organizational hierarchy UI | Supported |
| Audit events | Supported |

Classify each capability as:

- Already implemented.
- Partially implemented.
- Not implemented.
- Requires modification.
- Requires migration.

Produce:

**RevOS UOAMS — Implementation Gap Analysis v1.0**

The report must include:

- Required database changes.
- Required backend changes.
- Required frontend changes.
- Security implications.
- Migration dependencies.
- Implementation order.

Only after completing this analysis should implementation begin.

---

# 7. PHASE 2 — ORGANIZATION AND MEMBERSHIP FOUNDATION

## 7.1 Objective

Ensure that the existing organization and authentication architecture supports multiple organization memberships per global user identity.

## 7.2 Requirements

Implement or extend:

- Organization model.
- Organization type.
- Organization lifecycle status.
- Global user identity mapping.
- Organization membership.
- Membership status.
- Membership administration.

Membership statuses:

```text
invited
active
suspended
deactivated
```

Organization statuses:

```text
pending_setup
active
suspended
expired
closed
```

## 7.3 Core Rules

- One global user identity can belong to multiple organizations.
- A user should have no more than one active membership per organization.
- Membership suspension must not suspend the global Auth identity.
- Membership deactivation must not delete the global Auth identity.
- Organization-specific roles must be associated with organization membership.
- All organization-specific operations must validate the organization context.

## 7.4 Organization Switching

Extend the existing frontend organization context.

The organization switcher must:

1. Display organizations to which the user belongs.
2. Display the user's role in each organization.
3. Allow switching between authorized organizations.
4. Refresh organization-specific permissions.
5. Refresh subscription entitlements.
6. Clear stale organization-specific data.
7. Prevent cross-organization state leakage.

Do not create a second authentication context.

---

# 8. PHASE 3 — ORGANIZATIONAL UNIT HIERARCHY ENGINE

This phase is a critical implementation priority.

## 8.1 Objective

Build a flexible organizational hierarchy engine capable of supporting complex enterprise structures.

The V1 organizational model must support:

```text
Organization
    |
    Business Unit
        |
        Department
            |
            Team
```

The database architecture must support arbitrary hierarchy depth.

Do not hard-code exactly three organizational levels into the database.

## 8.2 Data Model

Reuse existing tables where possible.

If no equivalent structure exists, introduce:

`organization_units`

Conceptual fields:

- id
- organization_id
- parent_unit_id
- name
- unit_type
- description
- manager_membership_id
- status
- created_at
- updated_at

Also introduce the derived closure structure:

`organization_unit_closure`

Conceptual fields:

- organization_id
- ancestor_unit_id
- descendant_unit_id
- depth

The authoritative relationship is `organization_units.parent_unit_id`.

The closure table is a derived query optimization.

## 8.3 Integrity Requirements

The backend must prevent:

- A unit becoming its own parent.
- Circular hierarchy.
- Cross-organization parent relationships.
- Invalid parent-child combinations.
- Managers from another organization.
- Invalid manager memberships.

All hierarchy-changing operations must be transactional.

## 8.4 Required Backend Operations

Implement or extend the following logical operations:

```text
get_organization_hierarchy
get_organization_unit_details
create_organization_unit
update_organization_unit
preview_organization_unit_move
move_organization_unit
archive_organization_unit
validate_organization_hierarchy
```

These are logical operations, not a requirement to create one Edge Function per operation.

Group functions sensibly according to existing architecture.

## 8.5 Subtree Movement

The `move_organization_unit` operation is especially important.

When moving a unit:

1. Validate caller identity and permission.
2. Validate organization context.
3. Validate source and destination.
4. Reject self-parenting.
5. Reject descendant-parenting.
6. Identify the entire subtree.
7. Update parent relationship.
8. Recalculate external closure relationships.
9. Preserve internal subtree relationships.
10. Record the audit event.
11. Return updated hierarchy information.

The entire operation must be atomic.

A failed move must leave the original hierarchy unchanged.

The frontend must obtain a move preview before confirmation.

---

# 9. PHASE 4 — REPORTING HIERARCHY ENGINE

## 9.1 Objective

Implement reporting relationships independently of organizational-unit relationships.

Example:

```text
Regional Sales Director
    |
    +-- Sales Manager East
    |       |
    |       +-- Account Executive 1
    |       +-- Account Executive 2
    |
    +-- Sales Manager West
            |
            +-- Account Executive 3
            +-- Account Executive 4
```

The director must be able to retrieve authorized descendants across multiple reporting levels.

## 9.2 Data Model

Reuse existing structures where possible.

Otherwise introduce:

`membership_reporting_relationships`

and:

`membership_reporting_closure`

The authoritative relationship must be the direct manager assignment.

The closure table is derived.

## 9.3 V1 Rules

- Each membership may have at most one direct manager.
- A manager may have multiple direct reports.
- Self-reporting is prohibited.
- Circular reporting is prohibited.
- Both memberships must belong to the same organization.
- Both memberships must be active when assigned.

Do not assume the department manager must be the direct manager of every member in that department.

## 9.4 Required Operations

```text
get_reporting_hierarchy
assign_reporting_manager
remove_reporting_manager
preview_reporting_change
validate_reporting_hierarchy
```

All reporting changes must be transactional and audited.

---

# 10. PHASE 5 — CENTRALIZED AUTHORIZATION AND RLS

## 10.1 Objective

Implement one centralized authorization architecture shared by every RevOS engine.

Do not create independent authorization mechanisms for individual engines.

## 10.2 Authorization Dimensions

The backend must evaluate:

1. Authenticated user.
2. Organization membership.
3. Membership status.
4. Organization status.
5. Assigned role.
6. Required permission.
7. Data-access scope.
8. Organizational hierarchy.
9. Reporting hierarchy.
10. Record ownership.
11. Explicit record sharing.
12. Subscription entitlement.
13. Engine entitlement.

## 10.3 Role Templates

V1 role templates:

- Organization Owner.
- Organization Administrator.
- Department Administrator.
- Manager.
- Member.

Reuse existing role definitions if available.

Do not introduce a custom role builder in V1.

## 10.4 Permission Catalog

Create or extend centralized permissions.

Examples:

```text
organization.view
organization.update

membership.view
membership.invite
membership.update
membership.suspend
membership.deactivate
membership.assign_role
membership.assign_unit

organization_unit.view
organization_unit.create
organization_unit.update
organization_unit.move
organization_unit.archive

reporting.view
reporting.assign_manager
reporting.update

subscription.view
license.view
license.allocate
license.revoke

audit.view

engine.gtm_os.access
engine.lead_qualification.access
engine.pipeline_assessment.access
engine.revenue_intelligence.access
```

Use stable permission keys.

## 10.5 Centralized Authorization Service

Implement or extend a common authorization service.

Conceptual API:

```typescript
authorizeOrganizationAction({
  organizationId,
  permissionKey,
  resourceType,
  resourceId
});
```

The actual authorization must happen server-side.

Frontend permission helpers may control visibility only.

## 10.6 Data Access Scopes

Support:

- Personal.
- Team.
- Department.
- Business Unit.
- Hierarchical Descendants.
- Organization.
- Explicit Sharing.

A manager's descendant visibility does not automatically grant edit or delete rights.

## 10.7 RLS Requirements

Review existing policies before changing them.

Implement or extend RLS for:

- Organizations.
- Memberships.
- Organizational units.
- Hierarchy closure tables.
- Reporting relationships.
- Reporting closure tables.
- Roles.
- Permissions.
- Role assignments.
- Subscriptions.
- Entitlements.
- License allocations.
- Audit events.
- Existing business-engine records.

Test tenant isolation and permission enforcement.

Never rely on frontend visibility as the security mechanism.

## 10.8 SECURITY DEFINER Requirements

If privileged database functions are necessary:

- Use a fixed safe search_path.
- Fully qualify referenced objects.
- Restrict EXECUTE permissions.
- Validate auth.uid().
- Do not trust caller-supplied user IDs.
- Enforce organization boundaries.
- Avoid unrestricted data retrieval.
- Audit sensitive operations.

Do not use SECURITY DEFINER indiscriminately.

---

# 11. PHASE 6 — SUBSCRIPTION, LICENSE AND ENTITLEMENT INTEGRATION

## 11.1 Objective

Integrate organization subscriptions, license allocation, and member permissions.

These are separate concepts.

**Subscription entitlement:** What the organization purchased.

**License allocation:** Which membership receives a license.

**Permission:** What that membership can do.

## 11.2 Requirements

Reuse existing RevOS subscription and payment architecture.

Implement or extend:

- Organization subscription retrieval.
- Organization engine entitlements.
- License summary.
- Membership license allocation.
- License revocation.
- License utilization.

## 11.3 Engine Entitlements

Initial engine keys:

```text
gtm_os
lead_qualification
pipeline_assessment
revenue_intelligence
```

Engine access requires:

- Organization entitlement enabled.
- Member permission granted.
- Membership active.
- Organization status permitting access.

Do not hard-code engine entitlement availability in the frontend.

## 11.4 License Integrity

The backend must prevent:

- Duplicate active allocations.
- Allocations exceeding purchased licenses.
- Allocation to ineligible memberships.
- Unauthorized allocation or revocation.

Use transactional operations to prevent concurrent over-allocation.

---

# 12. PHASE 7 — FRONTEND ADMINISTRATION INTERFACE

This phase is the main user-facing implementation.

The frontend must be fully integrated into the existing RevOS application and follow its current design system.

Do not redesign the entire RevOS website.

Do not introduce an unrelated visual language.

## 12.1 Navigation

Add or extend the user/organization menu:

```text
My Profile
My Organizations
Organization Settings
Organization & User Management
Subscription & Licenses
Security Settings
Sign Out
```

Display administrative options according to effective permissions.

## 12.2 Administration Workspace

Build:

```text
Organization & User Management

    Overview
    Organizational Structure
    Users & Members
    Departments & Teams
    Roles & Permissions
    Licenses & Entitlements
    Organization Settings
    Activity & Audit Log
```

Use:

- Left sidebar.
- Organization switcher in top navigation.
- Page header.
- Main content area.
- Contextual actions.
- Reusable side panels and dialogs.

## 12.3 Administration Overview

Display four KPI cards:

- Total Members.
- Active Members.
- Licenses Available.
- Organizational Units.

Provide quick actions:

- Invite User.
- Add Business Unit.
- Add Department.
- Add Team.
- Manage Hierarchy.

Also display:

- Pending invitations.
- Organizational structure summary.
- License utilization.
- Recent administrative activities.

Do not turn this into a complicated analytics dashboard.

---

# 13. CRITICAL UI REQUIREMENT — ORGANIZATIONAL STRUCTURE WORKSPACE

This is one of the most important parts of the entire implementation.

The quality of this interface will materially determine how efficiently enterprise administrators can manage their organizations.

Build it carefully.

## 13.1 Three Primary Views

The Organizational Structure workspace must provide:

1. Organization Tree View.
2. Organization Chart View.
3. Member Directory View.

All three views must use the same backend data and hierarchy operations.

## 13.2 Organization Tree View

This is the default view and primary editing interface.

Required controls:

```text
Organizational Structure

[ Search units or members... ]

[ + Add Business Unit ]
[ + Add Department ]
[ + Add Team ]

[ Tree View ] [ Chart View ] [ Member Directory ]
```

Display the organization hierarchy using expandable and collapsible nodes.

Each node should display:

- Unit name.
- Unit type.
- Active member count.
- Manager name.
- Contextual actions.

Node actions:

- View Details.
- Add Child Unit.
- Edit Unit.
- Assign Manager.
- View Members.
- Move Unit.
- Archive Unit.

Required tree operations:

- Expand one branch.
- Collapse one branch.
- Expand all.
- Collapse all.
- Search.
- Highlight results.
- Navigate to parent.
- Navigate to selected unit.
- Progressive branch loading.

## 13.3 Organizational Unit Details Panel

Selecting a unit opens a right-side panel.

Tabs:

**Overview**
- Name.
- Type.
- Description.
- Parent unit.
- Manager.
- Active member count.

**Members**
- Assigned members.
- Job titles.
- Reporting managers.
- Roles.
- Status.

**Sub-units**
- Child units.
- Managers.
- Member counts.

**Settings**
- Edit.
- Move.
- Assign Manager.
- Archive.

Avoid unnecessary page navigation for routine operations.

## 13.4 Add Organizational Unit Workflow

Use a modal or side panel.

Fields:

- Unit name.
- Unit type.
- Parent unit.
- Description.
- Unit manager.

The form must dynamically validate parent-child compatibility.

V1 hierarchy:

```text
Business Unit
    |
    Department
        |
        Team
```

Support flexible hierarchy depth in the backend.

## 13.5 Move Organizational Unit Workflow

Provide a contextual Move action.

Workflow:

1. Select Move Unit.
2. Display current parent.
3. Search/select destination parent.
4. Call backend move-preview operation.
5. Display affected descendants.
6. Display affected member count.
7. Display proposed new path.
8. Validate destination.
9. Ask for explicit confirmation.
10. Execute backend move.
11. Refresh affected hierarchy branches.

Example confirmation:

```text
Move Department A1?

Current Parent:
Business Unit A

New Parent:
Business Unit B

Affected:
3 Teams
24 Members

Reporting relationships will remain unchanged.

[Cancel] [Confirm Move]
```

All values must come from actual backend data.

## 13.6 Drag-and-Drop

Support drag-and-drop as an additional convenience.

Requirements:

- Valid destinations only.
- Visual destination feedback.
- Circular movement prevention.
- Move preview.
- Explicit confirmation.
- Backend validation.

Do not make drag-and-drop the only way to move units.

A normal Move dialog must always be available.

## 13.7 Organization Chart View

Build a visual hierarchical diagram.

Required capabilities:

- Zoom in.
- Zoom out.
- Pan.
- Fit to screen.
- Expand branches.
- Collapse branches.
- Search and highlight.
- Focus on selected unit.
- Open unit details panel.

Each node displays:

- Unit name.
- Unit type.
- Manager.
- Active member count.

For large organizations, use progressive expansion and focus-based rendering.

Do not render thousands of fully expanded nodes simultaneously.

Use a suitable existing library if one is already installed. If no suitable library exists, select a lightweight and actively maintained React-compatible solution.

Do not add a large dependency merely for decorative functionality.

## 13.8 Member Directory View

Provide a table:

| Member | Job Title | Organizational Unit | Reports To | Role | Status |
|---|---|---|---|---|---|

Required features:

- Search.
- Filtering.
- Pagination.
- Sorting.
- Member detail panel.
- Unit assignment.
- Manager assignment.

---

# 14. CRITICAL UI REQUIREMENT — REPORTING HIERARCHY

This view must be separate from Organizational Units.

Add a clear switch:

```text
[ Organizational Units ] [ Reporting Hierarchy ]
```

Display reporting relationships in an expandable tree.

Each node should display:

- Member name.
- Job title.
- Organizational unit.
- Role.
- Number of direct reports.
- Membership status.

Actions:

- Assign Manager.
- Change Manager.
- Remove Manager.
- View Direct Reports.
- View All Descendants.
- View Member Details.

## 14.1 Assign Manager Workflow

1. Select member.
2. Search eligible manager.
3. Select manager.
4. Display current and proposed relationship.
5. Validate reporting hierarchy.
6. Confirm.
7. Persist through backend.
8. Refresh affected branches.

The backend must prevent circular reporting.

The system must not automatically assign every employee to the manager of their organizational unit.

---

# 15. USER AND MEMBERSHIP MANAGEMENT UI

Build a centralized member directory.

Required functions:

- Invite user.
- Bulk invite.
- Resend invitation.
- Revoke invitation.
- Edit member.
- Assign organizational unit.
- Assign reporting manager.
- Assign role.
- Allocate license.
- Suspend membership.
- Reactivate membership where permitted.
- Deactivate membership.

The invitation workflow should support:

- Individual email invitation.
- Multiple email invitations.
- CSV import using a defined template.
- Duplicate detection.
- Invalid email detection.
- Invitation status tracking.

The system must reuse the existing Supabase Auth invitation process.

Do not create a separate authentication or password-management workflow.

---

# 16. ROLE AND PERMISSION UI

Implement predefined V1 roles:

- Organization Owner.
- Organization Administrator.
- Department Administrator.
- Manager.
- Member.

Display:

- Role name.
- Description.
- Assigned member count.
- Permission categories.
- Effective access scope.

Do not implement an unrestricted custom-role builder in V1.

Role assignments must be persisted through backend-controlled operations.

The UI must display permissions returned by the centralized authorization service.

---

# 17. LICENSE AND ENTITLEMENT UI

Display:

- Subscription plan.
- Subscription status.
- Start date.
- Expiration date.
- Purchased licenses.
- Allocated licenses.
- Available licenses.

Display engine entitlement status for:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Revenue Intelligence.

Provide:

- Allocate license.
- Revoke license.
- Filter by license status.

Never calculate authoritative license availability solely in the frontend.

---

# 18. INDIVIDUAL USER EXPERIENCE

The Personal Organization interface must be lightweight.

For individual users:

- Simplified organization overview.
- Simple membership display.
- No unnecessary department management.
- No unnecessary reporting hierarchy configuration.
- Subscription and entitlement visibility.
- Personal account and security settings.

The enterprise administration interface must not be forced on individual customers.

Use the same architecture and components where appropriate, with permission- and organization-type-based presentation.

---

# 19. ACTIVITY AND AUDIT LOG UI

Display important administrative events:

- User invited.
- Membership status changed.
- Role assigned.
- Organizational unit created.
- Organizational unit moved.
- Reporting manager changed.
- License allocated.
- Organization settings updated.

Provide:

- Date filtering.
- Event filtering.
- Administrator filtering.
- Affected resource filtering.

Audit information is read-only.

---

# 20. FRONTEND ENGINEERING REQUIREMENTS

## 20.1 Code Structure

Follow the existing repository structure.

Use modular components.

Suggested logical component organization:

```text
OrganizationManagement/
    Overview/
    OrganizationalStructure/
        OrganizationTree/
        OrganizationChart/
        MemberDirectory/
        OrganizationUnitDetails/
        OrganizationalUnitForms/
        MoveUnitDialog/
    ReportingHierarchy/
    Members/
    Roles/
    Licenses/
    Settings/
    Audit/
    Shared/
```

This is a conceptual organization.

Adapt it to the existing codebase conventions.

## 20.2 Service Layer

Centralize API calls.

Suggested logical service modules:

```text
organizationService
membershipService
organizationUnitService
reportingHierarchyService
authorizationService
roleService
licenseService
auditService
```

Do not duplicate database access code across components.

## 20.3 TypeScript

Use strongly typed models.

Avoid:

- Excessive `any`.
- Duplicated interfaces.
- Untyped API responses.
- Unsafe assumptions about nullable fields.

Reuse existing application types when possible.

## 20.4 State Management

Reuse the existing state-management approach.

Ensure:

- Organization context is consistent.
- Hierarchy updates refresh affected views.
- Stale data is cleared when organizations switch.
- Failed updates do not leave the UI in an inconsistent state.
- Loading and error states are handled.

## 20.5 UX Quality

Every major page must include:

- Loading state.
- Empty state.
- Error state.
- Permission-denied state.
- Success feedback.

All operations that modify hierarchy or membership relationships must provide clear confirmation and feedback.

---

# 21. SECURITY IMPLEMENTATION REQUIREMENTS

These requirements override convenience or UI implementation shortcuts.

## 21.1 Organization Isolation

Every organization-specific backend operation must validate:

- Authenticated user.
- Active membership.
- Organization ID.
- Organization status.
- Required permission.
- Target record ownership.

Never trust organization_id supplied by the frontend without validating it.

## 21.2 RLS

Preserve and extend the existing RLS architecture.

Test:

- Cross-organization reads.
- Cross-organization writes.
- Cross-organization hierarchy moves.
- Unauthorized membership operations.
- Unauthorized role assignments.
- Unauthorized license allocation.
- Suspended memberships.
- Deactivated memberships.
- Parent-child record authorization.

## 21.3 Hierarchical Access

Managers may receive authorized visibility into reporting descendants.

This must not automatically grant:

- Edit.
- Delete.
- Role assignment.
- Membership suspension.
- Organizational administration.

Each action requires its own permission.

## 21.4 Service Role

Never expose the service role key in frontend code.

Privileged backend operations must validate user identity and organization membership before performing actions.

## 21.5 Audit

Record all significant administrative changes.

The UI must not provide audit deletion or modification functionality.

---

# 22. TESTING AND VERIFICATION

Do not treat successful compilation as proof of completion.

## 22.1 Functional Tests

Test:

- Organization switching.
- Organization overview.
- Organizational unit creation.
- Organizational unit editing.
- Organizational unit movement.
- Hierarchy search.
- Hierarchy expansion.
- Organization chart rendering.
- Reporting manager assignment.
- Reporting hierarchy retrieval.
- Member invitations.
- Membership suspension.
- Role assignment.
- License allocation.
- Audit generation.

## 22.2 Hierarchy Integrity Tests

Test:

1. Create a business unit.
2. Create departments.
3. Create teams.
4. Build a multi-level hierarchy.
5. Move a department with multiple teams.
6. Verify all descendants remain connected.
7. Verify closure table correctness.
8. Attempt a circular move.
9. Confirm rejection.
10. Verify the original hierarchy remains unchanged after rejection.

## 22.3 Reporting Integrity Tests

Test:

1. Assign direct manager.
2. Assign multiple direct reports.
3. Retrieve all descendants.
4. Change manager.
5. Attempt self-reporting.
6. Attempt circular reporting.
7. Confirm rejection.
8. Verify reporting closure consistency.

## 22.4 Multi-Organization Tests

Use:

- One user belonging to two organizations.
- Different roles in each organization.
- Different organization entitlements.
- Different membership statuses where supported.

Verify that switching organizations does not expose stale or unauthorized data.

## 22.5 Engine Regression Tests

Verify that the implementation does not break:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Revenue Intelligence.

Test both individual and enterprise contexts where applicable.

## 22.6 Build Verification

Run the existing project's supported:

- TypeScript checks.
- Lint checks.
- Unit tests.
- Integration tests.
- Production build.

Resolve new errors introduced by the implementation.

Do not silently suppress existing errors without documenting them.

---

# 23. DATABASE MIGRATION AND DEPLOYMENT RULES

Every database modification must be represented through version-controlled migrations.

Requirements:

- Do not make undocumented manual production changes.
- Do not drop existing tables without an approved migration plan.
- Do not delete existing records during schema changes.
- Use safe defaults and nullable transitions where appropriate.
- Backfill data before enforcing new mandatory constraints.
- Verify foreign-key integrity.
- Verify RLS after each migration.
- Keep migrations reproducible.

Before production deployment:

1. Review migration SQL.
2. Apply migrations to a test environment.
3. Validate existing data.
4. Run security tests.
5. Run regression tests.
6. Verify rollback or recovery strategy.
7. Deploy backend changes.
8. Deploy frontend changes.
9. Perform production smoke tests.

Follow the existing GitHub Actions and deployment workflow.

Do not change the hosting platform or deployment architecture as part of this task.

---

# 24. PHASE COMPLETION REPORTING

At the end of each implementation phase, provide a report containing:

**1. Phase Summary**
What was implemented.

**2. Files Changed**
List relevant files.

**3. Database Changes**
List migrations and schema modifications.

**4. Backend Changes**
List Edge Functions, RPCs, and authorization changes.

**5. Frontend Changes**
List new and modified components.

**6. Security Changes**
Explain RLS and authorization impact.

**7. Tests**
List tests performed and actual results.

**8. Known Issues**
Document unresolved issues.

**9. Next Phase**
Identify prerequisites for continuing.

A phase is not complete simply because its frontend components have been generated.

Backend persistence, security, and functional verification must also be completed.

---

# 25. IMPLEMENTATION PRIORITY

If implementation capacity or development time is constrained, follow this priority:

| Priority | Capability |
|---|---|
| P0 | Preserve authentication and tenant isolation |
| P0 | Organization and membership foundation |
| P0 | Organizational hierarchy engine |
| P0 | Reporting hierarchy engine |
| P0 | Centralized authorization |
| P0 | RLS enforcement |
| P1 | Organizational Tree View |
| P1 | Member management |
| P1 | Reporting Hierarchy View |
| P1 | Organization Chart View |
| P1 | Roles and permissions UI |
| P1 | License and entitlement UI |
| P2 | Audit enhancements |
| P2 | Advanced bulk operations |

Do not sacrifice backend security to accelerate frontend development.

---

# 26. FINAL IMPLEMENTATION ACCEPTANCE CRITERIA

The project is considered complete only when all of the following are true.

### Organization and Membership
- Existing authentication is preserved.
- Existing organization isolation is preserved.
- One global identity can belong to multiple organizations.
- Membership lifecycle is operational.
- Organization switching works reliably.

### Organizational Hierarchy
- Administrators can create and edit organizational units.
- Arbitrary hierarchy depth is supported by the backend.
- Tree View works.
- Organization Chart View works.
- Search and progressive expansion work.
- Subtree moves work transactionally.
- Circular hierarchy is prevented.
- Hierarchy closure data is consistent.

### Reporting Hierarchy
- Reporting relationships are independent of organizational units.
- Manager assignment works.
- Descendant retrieval works.
- Circular reporting is prevented.
- Manager visibility does not automatically grant write permissions.

### Authorization
- Centralized authorization is operational.
- Roles and permissions are consistent.
- Hierarchical access scopes work.
- Engine entitlements are independently evaluated.
- All relevant RLS policies enforce tenant boundaries.

### User Management
- Invitations work.
- Membership administration works.
- Unit assignments work.
- Role assignments work.
- License allocation works.

### RevOS Integration
- GTMOS remains operational.
- Lead Qualification remains operational.
- Pipeline Assessment remains operational.
- Revenue Intelligence remains operational.

### Production Readiness
- Migrations are version-controlled.
- Security tests pass.
- Regression tests pass.
- Production build succeeds.
- No critical unresolved security issues remain.

---

# 27. FINAL EXECUTION INSTRUCTION

Begin with **PHASE 0 — Existing Architecture Audit**.

Do not immediately modify the application.

First inspect the repository, database schema, authentication architecture, RLS policies, Edge Functions, and existing engine integration.

Then produce:

1. Existing Architecture Audit Report v1.0.
2. Implementation Gap Analysis v1.0.
3. Proposed Migration and Implementation Plan.

After these deliverables, proceed phase by phase.

If you encounter an architectural conflict between the existing implementation and this target design:

- Preserve existing working functionality.
- Identify the conflict.
- Explain the technical implications.
- Propose the smallest safe change.
- Do not silently redesign the architecture.

If a critical decision cannot be made safely from the available code or schema, stop and report the exact issue rather than inventing an implementation.

The final objective is to deliver a production-ready Unified Organization & Access Management System that integrates naturally into RevOS.

**Most importantly, make enterprise organizational hierarchy management efficient, intuitive, scalable, and secure—while keeping individual account management simple.**

Begin with PHASE 0.