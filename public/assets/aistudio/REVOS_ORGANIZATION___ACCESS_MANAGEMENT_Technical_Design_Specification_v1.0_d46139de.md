# RevOS Organization & Access Management
## Technical Design Specification v1.0

**Product:** RevOS — Revenue Operating System  
**Module:** Unified Organization & Access Management (UOAMS)  
**Document Type:** Technical Design Specification (TDS)  
**Version:** 1.0  
**Status:** Baseline Technical Design  
**Implementation Environment:** Gemini AI Studio  
**Frontend:** React + Vite + TypeScript  
**Backend:** Supabase  
**Database:** PostgreSQL  
**Authentication:** Existing Supabase Auth implementation  
**Backend Functions:** Supabase Edge Functions  
**AI Integration:** Existing Gemini-based architecture

---

# 1. Technical Design Objectives

## 1.1 Purpose

This document defines the technical architecture and implementation requirements for RevOS Organization & Access Management.

It translates the following product capabilities into technical components:

1. Organization management.
2. Global user identity and organization membership.
3. Organizational unit management.
4. Organizational hierarchy management.
5. Reporting hierarchy management.
6. Centralized role and permission management.
7. Hierarchical data-access control.
8. Organization subscription and license management.
9. Engine entitlements.
10. Audit and governance.
11. Integration with existing RevOS engines.

The implementation must provide a unified technical foundation that can support both individual users and enterprise organizations.

## 1.2 Existing Architecture Baseline

The following capabilities are already implemented and must be treated as existing foundations:

- Supabase Auth authentication.
- Organization-level data isolation.
- Existing organization-related database structures.
- Existing backend-controlled authentication and authorization mechanisms.
- Existing RevOS business engines.
- Existing organization-scoped business data.

The precise implementation details must be discovered from the existing repository and Supabase project.

Gemini must not assume that the current database uses the exact table names or structures proposed in this document.

## 1.3 Technical Design Principles

The implementation must follow these principles:

| Principle | Technical Requirement |
|---|---|
| Preserve existing foundations | Extend existing authentication and organization isolation |
| Organization-centric | Organization ID is the primary tenant boundary |
| Identity separation | Global user identity is distinct from organization membership |
| Centralized authorization | All engines use a common authorization mechanism |
| Backend enforcement | RLS and backend authorization enforce access |
| Hierarchical flexibility | Organizational depth is not hard-coded |
| Independent structures | Organizational units and reporting relationships are separate |
| Entitlement separation | Subscription entitlement is distinct from user permission |
| Auditability | Significant administrative changes are recorded |
| Incremental implementation | Introduce changes through controlled migrations |

---

# 2. Target Technical Architecture

## 2.1 Architecture Overview

The target architecture contains five major layers.

```text
                    RevOS Frontend
              React + Vite + TypeScript
                          |
                          |
              Organization Context Layer
                          |
                          |
             Centralized Authorization Layer
                          |
             Supabase Edge Functions / RPC
                          |
                          |
                  PostgreSQL Database
                          |
        ------------------------------------
        |               |                  |
   Organization     Hierarchy         Access Control
   & Membership     Management         & Entitlements
        |               |                  |
        ------------------------------------
                          |
                   RevOS Business Engines
                          |
          -----------------------------------
          |               |                 |
        GTMOS      Lead Qualification   Pipeline Assessment
                          |
                  Revenue Intelligence
```

The architecture must maintain a common organization and authorization foundation across all RevOS engines.

## 2.2 Responsibility Boundaries

### Frontend

Responsible for:

- Displaying organization information.
- Organization switching.
- Organizational hierarchy visualization.
- User administration interfaces.
- Role and license administration interfaces.
- Sending authorized management requests.
- Displaying operation results.

The frontend must not independently determine authoritative access rights.

### Supabase Edge Functions

Responsible for:

- Validating administrative operations.
- Enforcing business rules.
- Coordinating multi-step changes.
- Calling controlled database operations.
- Generating audit events.
- Returning standardized responses.

### PostgreSQL

Responsible for:

- Persisting organization and membership data.
- Enforcing relational integrity.
- Maintaining hierarchy relationships.
- Enforcing RLS.
- Supporting recursive hierarchy queries.
- Supporting transactional administrative operations.

### Centralized Authorization

Responsible for determining:

- Which organization the user can access.
- Whether the user has an active membership.
- Which permissions the user possesses.
- Which data-access scope applies.
- Whether a manager can access descendant records.
- Whether organization entitlements permit engine access.

---

# 3. Existing-System Inspection and Compatibility Requirements

## 3.1 Mandatory Inspection Before Implementation

Before writing migrations or modifying application code, Gemini must inspect:

**Database**
- Existing organizations table.
- Existing profiles or user identity tables.
- Existing membership structures.
- Existing organization_id columns.
- Existing organizational or team structures.
- Existing subscription and payment structures.
- Existing business-engine tables.
- Existing database functions and triggers.

**Security**
- Existing RLS policies.
- Existing database grants.
- Existing SECURITY DEFINER functions.
- Existing authentication validation logic.
- Existing organization-access checks.
- Existing Supabase Auth integration.

**Backend**
- Existing Edge Functions.
- Existing organization context resolution.
- Existing authorization utilities.
- Existing engine API request flows.

**Frontend**
- Existing authentication context.
- Existing organization context.
- Existing routing.
- Existing user profile model.
- Existing dashboard and account settings.
- Existing reusable components and design system.

## 3.2 Inspection Deliverable

Gemini must first generate an implementation inventory containing:

| Area | Existing Implementation | Required Change | Risk |
|---|---|---|---|
| Authentication | Inspect | Preserve or extend | High |
| Organization isolation | Inspect | Preserve or extend | Critical |
| Membership | Inspect | Extend if necessary | High |
| RLS | Inspect | Add targeted policies | Critical |
| Edge Functions | Inspect | Add controlled operations | High |
| Engine data | Inspect | Integrate authorization | Critical |
| Frontend context | Inspect | Extend organization management | Medium |

## 3.3 Migration Rules

The following are mandatory:

1. Do not recreate existing organization tables unnecessarily.
2. Do not create a second global user identity system.
3. Do not replace Supabase Auth.
4. Do not remove existing RLS policies without understanding their purpose.
5. Do not weaken existing organization isolation.
6. Do not introduce duplicate permission systems.
7. Do not modify business-engine data structures unnecessarily.
8. Use additive and reversible migrations wherever possible.
9. Preserve existing records and relationships.
10. Test migrations against representative existing data.

The final implementation schema must be based on the actual repository and database inspection.

---

# 4. Core Data Model

## 4.1 Conceptual Entity Model

The target system uses the following conceptual entities:

```text
Organization
    |
    |--- Organization Membership
    |         |
    |         |--- User Identity
    |         |
    |         |--- Organization Role Assignment
    |         |
    |         |--- Organizational Unit Assignment
    |         |
    |         |--- Reporting Relationship
    |         |
    |         |--- License Allocation
    |
    |--- Organizational Units
    |         |
    |         |--- Parent / Child Relationships
    |
    |--- Organization Subscription
    |         |
    |         |--- Engine Entitlements
    |
    |--- Organization Roles
    |         |
    |         |--- Role Permissions
    |
    |--- Audit Events
```

This is a logical model. Existing tables may already implement some of these concepts.

## 4.2 Organization

The organization is the primary tenant entity.

Conceptual attributes:

| Attribute | Type | Requirement |
|---|---|---|
| id | UUID | Primary key |
| name | Text | Required |
| organization_type | Enum | Personal / Enterprise |
| status | Enum | Lifecycle status |
| owner_user_id | UUID | Global user identity |
| created_at | Timestamp | Required |
| updated_at | Timestamp | Required |

Organization statuses:

- pending_setup
- active
- suspended
- expired
- closed

Requirements:

- All organization-specific records must be associated with an organization.
- Organization IDs must not be changed through ordinary administration.
- Organization lifecycle changes must be backend-controlled.
- A global user may belong to multiple organizations.

Do not duplicate organization ownership information across unrelated tables when it can be derived safely from an existing relationship.

## 4.3 Global User Identity

Supabase Auth remains the source of authentication identity.

The existing profile structure should be reused where possible.

Conceptual relationship:

```text
auth.users.id
      |
      |
public.profiles.id
      |
      |
organization_memberships.user_id
```

A global user identity must not be recreated for every organization.

A single user can have multiple organization memberships.

## 4.4 Organization Membership

Membership represents a user's participation in an organization.

Conceptual table:

`organization_memberships`

| Column | Type | Description |
|---|---|---|
| id | UUID | Membership ID |
| organization_id | UUID | Tenant |
| user_id | UUID | Global Auth identity |
| job_title | Text | Optional |
| organizational_unit_id | UUID | Assigned organizational unit |
| status | Enum | Membership status |
| joined_at | Timestamp | Optional |
| created_at | Timestamp | Required |
| updated_at | Timestamp | Required |

Membership statuses:

- invited
- active
- suspended
- deactivated

Important rules:

- A user may have multiple memberships.
- One user should have no more than one active membership in the same organization.
- Membership suspension must not suspend the global Auth identity.
- Membership deactivation must not delete the global Auth identity.
- Membership IDs must be used for membership-level ownership and reporting relationships.
- Organization-specific role assignments must reference membership, not merely global user ID.

Use database constraints to prevent duplicate active memberships.

Where pending invitations are stored separately, enforce uniqueness for pending invitations within an organization as well.

---

# 5. Organizational Unit Data Model

## 5.1 Organizational Units Table

Use a flexible parent-child structure.

Proposed logical table:

`organization_units`

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| organization_id | UUID | Tenant |
| parent_unit_id | UUID | Parent organizational unit |
| name | Text | Unit name |
| unit_type | Enum/Text | Business Unit / Department / Team |
| description | Text | Optional |
| manager_membership_id | UUID | Assigned manager |
| status | Enum | Active / Archived |
| created_at | Timestamp | Required |
| updated_at | Timestamp | Required |

The table must support arbitrary hierarchy depth at the database level.

V1 UI should guide the standard structure:

```text
Organization
    |
    Business Unit
        |
        Department
            |
            Team
```

Parent-child validation must be performed by the backend and, where possible, reinforced by database constraints or triggers.

A parent and child must belong to the same organization.

A unit must not be its own parent.

Circular relationships must be prohibited.

Unit managers must be active memberships in the same organization.

## 5.2 Organizational Unit Membership

A membership should have one primary organizational-unit assignment in V1.

The `organizational_unit_id` reference on the membership can represent this assignment if it is sufficient for the existing architecture.

If the existing product requires multiple organizational-unit affiliations, use a separate membership-unit association table rather than adding multiple unit ID columns.

V1 should not introduce multiple primary organizational-unit assignments unless there is a concrete requirement.

---

# 6. Organizational Hierarchy Engine

## 6.1 Design Objective

The hierarchy engine is a foundational backend component.

It must support:

- Hierarchy creation.
- Hierarchy traversal.
- Parent-child validation.
- Subtree retrieval.
- Subtree movement.
- Descendant calculation.
- Hierarchy visualization data.
- Efficient member counts.
- Organizational access-scope evaluation.

The engine must not depend on frontend tree construction for authoritative relationships.

## 6.2 Recommended Hierarchy Representation

Use two related structures:

1. `organization_units` — authoritative parent-child relationship.
2. `organization_unit_closure` — derived hierarchy index.

The closure table supports efficient ancestor and descendant queries.

Conceptual table:

`organization_unit_closure`

| Column | Type | Description |
|---|---|---|
| organization_id | UUID | Tenant |
| ancestor_unit_id | UUID | Ancestor unit |
| descendant_unit_id | UUID | Descendant unit |
| depth | Integer | Distance between ancestor and descendant |

Examples:

For:

```text
Business Unit A
    |
    Department A1
        |
        Team A1-1
```

The closure table contains:

| Ancestor | Descendant | Depth |
|---|---|---:|
| Business Unit A | Business Unit A | 0 |
| Department A1 | Department A1 | 0 |
| Team A1-1 | Team A1-1 | 0 |
| Business Unit A | Department A1 | 1 |
| Business Unit A | Team A1-1 | 2 |
| Department A1 | Team A1-1 | 1 |

Every unit must have a self-reference with depth 0.

## 6.3 Closure Table Integrity

The closure table is a derived structure, not the source of truth.

The parent-child relationship in `organization_units` is authoritative.

Requirements:

- Maintain closure relationships transactionally.
- Never allow users to modify closure rows directly.
- Rebuild or validate closure relationships through controlled backend procedures.
- Ensure all closure relationships remain within one organization.
- Prevent cycles.
- Ensure closure rows accurately reflect the authoritative parent-child tree.

A consistency-check operation should be available to administrators or internal maintenance processes.

## 6.4 Create Organizational Unit Operation

Backend operation:

`create_organization_unit`

Inputs:

```json
{
  "organization_id": "uuid",
  "name": "Department A1",
  "unit_type": "department",
  "parent_unit_id": "uuid",
  "description": "Optional description",
  "manager_membership_id": "uuid"
}
```

Execution:

1. Validate authenticated identity.
2. Resolve organization membership.
3. Verify the caller's permission.
4. Validate the parent unit.
5. Validate unit type and parent-child compatibility.
6. Validate the proposed manager.
7. Create the organizational unit.
8. Insert the closure self-reference.
9. Insert ancestor closure relationships.
10. Generate audit event.
11. Return the created unit and relevant hierarchy information.

All database writes must occur within one transaction.

If any step fails, the operation must roll back.

## 6.5 Move Organizational Unit Operation

Backend operation:

`move_organization_unit`

Inputs:

```json
{
  "organization_id": "uuid",
  "unit_id": "uuid",
  "new_parent_unit_id": "uuid"
}
```

Before execution, the backend must:

1. Verify the caller's permission.
2. Confirm both units belong to the same organization.
3. Confirm the new parent is valid for the unit type.
4. Confirm the new parent is not the unit itself.
5. Confirm the new parent is not a descendant of the unit.
6. Identify the complete subtree.
7. Calculate the affected hierarchy relationships.

The operation must then:

1. Remove obsolete external ancestor-descendant closure relationships for the subtree.
2. Update the unit's parent reference.
3. Insert the new external ancestor-descendant closure relationships.
4. Preserve internal relationships within the moved subtree.
5. Record the operation in the audit log.
6. Return the updated hierarchy.

The operation must be transactional.

### Move Preview

Provide a separate read-only operation:

`preview_organization_unit_move`

It returns:

- Current parent.
- Proposed parent.
- Number of affected descendants.
- Number of affected memberships.
- Existing unit path.
- Proposed unit path.
- Validation errors, if any.

The frontend uses this information to display the confirmation dialog.

The preview is not a guarantee that the operation will remain valid. The final move must repeat all validation inside the transaction.

## 6.6 Retrieve Organizational Hierarchy

Backend operation:

`get_organization_hierarchy`

Inputs:

```json
{
  "organization_id": "uuid",
  "root_unit_id": null,
  "max_depth": 5,
  "include_member_counts": true
}
```

The operation should support:

- Full organization hierarchy.
- Subtree retrieval.
- Depth-limited retrieval.
- Unit details.
- Member counts.
- Unit manager information.

The frontend should progressively load branches for large organizations.

Do not require the entire hierarchy to be downloaded every time an administrator opens a unit details panel.

## 6.7 Hierarchy Performance

The implementation should:

- Index organization_id.
- Index parent_unit_id.
- Index ancestor_unit_id.
- Index descendant_unit_id.
- Use pagination for member lists.
- Use subtree queries rather than repeatedly traversing the entire organization.
- Avoid N+1 queries when retrieving member counts.
- Cache non-sensitive hierarchy presentation data only where appropriate.

The hierarchy engine must support hundreds or thousands of memberships without requiring a redesign.

---

# 7. Reporting Hierarchy Engine

## 7.1 Separate Reporting Model

Reporting relationships are separate from organizational-unit relationships.

Proposed table:

`membership_reporting_relationships`

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| organization_id | UUID | Tenant |
| membership_id | UUID | Subordinate |
| manager_membership_id | UUID | Direct manager |
| created_at | Timestamp | Required |
| updated_at | Timestamp | Required |

V1 rules:

- One direct manager per membership.
- Multiple direct reports per manager.
- No self-reporting.
- No circular reporting.
- Both memberships must belong to the same organization.
- Both memberships must be active when the relationship is established.

The absence of a manager represents a top-level reporting position.

## 7.2 Reporting Closure Table

To support efficient recursive descendant access, use:

`membership_reporting_closure`

| Column | Type | Description |
|---|---|---|
| organization_id | UUID | Tenant |
| ancestor_membership_id | UUID | Manager or ancestor |
| descendant_membership_id | UUID | Subordinate or descendant |
| depth | Integer | Reporting distance |

Each active membership has a self-reference at depth 0.

The closure table is derived from the authoritative direct reporting relationship.

## 7.3 Assign Reporting Manager

Backend operation:

`assign_reporting_manager`

Inputs:

```json
{
  "organization_id": "uuid",
  "membership_id": "uuid",
  "manager_membership_id": "uuid"
}
```

Execution:

1. Validate caller and permission.
2. Validate subordinate membership.
3. Validate manager membership.
4. Confirm both belong to the same organization.
5. Prevent self-reporting.
6. Prevent circular reporting.
7. Update the direct reporting relationship.
8. Recalculate affected closure relationships.
9. Record audit event.
10. Return updated reporting information.

Removing a manager must not deactivate either membership.

## 7.4 Reporting Hierarchy Retrieval

Backend operation:

`get_reporting_hierarchy`

Supports:

- Organization-wide reporting hierarchy for authorized administrators.
- Subtree retrieval from a selected manager.
- Direct reports.
- All descendants.
- Member details.
- Organizational-unit labels.

The operation must respect the caller's authorization scope.

---

# 8. Centralized Authorization Architecture

## 8.1 Purpose

RevOS must have one centralized authorization mechanism.

GTMOS, Lead Qualification, Pipeline Assessment, Revenue Intelligence, and all future engines must use the same authorization foundation.

Do not implement independent role checks in each engine.

## 8.2 Authorization Dimensions

The authorization system evaluates:

1. Authenticated user identity.
2. Organization membership.
3. Membership status.
4. Organization status.
5. Assigned role.
6. Required permission.
7. Organizational scope.
8. Reporting hierarchy.
9. Record ownership.
10. Explicit record sharing.
11. Subscription entitlement.
12. Engine entitlement.

## 8.3 Conceptual Authorization Flow

```text
Incoming Request
       |
       v
Authenticated Supabase User
       |
       v
Resolve Organization Membership
       |
       v
Check Organization Status
       |
       v
Check Membership Status
       |
       v
Resolve Assigned Roles
       |
       v
Resolve Required Permission
       |
       v
Evaluate Data Access Scope
       |
       v
Check Record Ownership / Hierarchy / Sharing
       |
       v
Check Subscription Entitlement if Required
       |
       v
Allow or Reject
```

The actual implementation should distinguish operation authorization from engine entitlement checks.

For example, a user may have permission to access Revenue Intelligence, but the organization may not have purchased the entitlement.

In that case, access is denied.

## 8.4 Roles and Permissions Data Model

Proposed logical tables:

### `organization_roles`

| Column | Type |
|---|---|
| id | UUID |
| organization_id | UUID |
| role_key | Text |
| role_name | Text |
| description | Text |
| is_system_role | Boolean |
| created_at | Timestamp |

### `permissions`

| Column | Type |
|---|---|
| id | UUID |
| permission_key | Text |
| category | Text |
| description | Text |

Permission definitions should be centrally maintained.

### `organization_role_permissions`

| Column | Type |
|---|---|
| role_id | UUID |
| permission_id | UUID |

### `membership_role_assignments`

| Column | Type |
|---|---|
| id | UUID |
| organization_id | UUID |
| membership_id | UUID |
| role_id | UUID |
| assigned_by_membership_id | UUID |
| created_at | Timestamp |

The system should support multiple roles per membership at the data-model level if required by the existing design.

However, V1 UI should keep role assignment simple and avoid unnecessary role combinations.

If the existing system already has a suitable role model, extend it rather than creating duplicate role tables.

## 8.5 Initial Permission Catalog

Use stable permission keys.

Suggested initial catalog:

**Organization**

```text
organization.view
organization.update
organization.suspend
organization.close
```

**Membership**

```text
membership.view
membership.invite
membership.update
membership.suspend
membership.deactivate
membership.assign_role
membership.assign_unit
```

**Organizational Units**

```text
organization_unit.view
organization_unit.create
organization_unit.update
organization_unit.move
organization_unit.archive
organization_unit.assign_manager
```

**Reporting**

```text
reporting.view
reporting.assign_manager
reporting.update
```

**Subscription and Licenses**

```text
subscription.view
license.view
license.allocate
license.revoke
```

**Audit**

```text
audit.view
```

**Revenue Records**

```text
revenue_record.view
revenue_record.create
revenue_record.update_owned
revenue_record.update_assigned
revenue_record.delete
```

**Engines**

```text
engine.gtm_os.access
engine.lead_qualification.access
engine.pipeline_assessment.access
engine.revenue_intelligence.access
```

These are initial definitions. The implementation must map them to the actual existing permission system if one already exists.

## 8.6 Role Templates

V1 role templates:

- Organization Owner.
- Organization Administrator.
- Department Administrator.
- Manager.
- Member.

Role templates should be created through controlled migrations or provisioning functions.

The Organization Owner must have an appropriate protected administrative role.

The system must prevent accidental removal of the final authorized organization owner.

The implementation must define safe ownership transfer before allowing the existing owner to leave or deactivate their membership.

## 8.7 Authorization Service

Create or extend a centralized authorization module.

Suggested logical function:

`authorize_organization_action`

Inputs:

```json
{
  "organization_id": "uuid",
  "permission_key": "organization_unit.move",
  "resource_type": "organization_unit",
  "resource_id": "uuid"
}
```

Expected response:

```json
{
  "allowed": true,
  "organization_id": "uuid",
  "membership_id": "uuid",
  "permission_key": "organization_unit.move",
  "access_scope": "organization"
}
```

A denied response should contain a safe error code.

Important:

- The frontend must not be able to supply a trusted user ID.
- Authenticated identity must come from the verified Supabase session.
- The organization context must be checked against actual membership.
- Permission evaluation must occur server-side.
- Do not expose internal authorization details to unauthorized callers.

The function above describes the logical contract. The implementation may use database functions, Edge Functions, or a combination.

---

# 9. Hierarchical Data Access Control

## 9.1 Data Access Scopes

V1 should support the following conceptual scopes:

| Scope | Description |
|---|---|
| Personal | User-owned records |
| Team | Records within the assigned team |
| Department | Records within the assigned department subtree or defined department scope |
| Business Unit | Records within the assigned business-unit subtree or defined business-unit scope |
| Hierarchical Descendants | Records belonging to authorized reporting descendants |
| Organization | All authorized organization records |
| Explicit Sharing | Records explicitly shared with the user or membership |

The precise interpretation of Department and Business Unit scope must be consistent across all engines.

## 9.2 Access Evaluation

A user's ability to access a record is determined by:

- Organization membership.
- Required permission.
- Record ownership or assignment.
- Organizational-unit scope, where applicable.
- Reporting hierarchy, where applicable.
- Explicit sharing, where applicable.
- Any additional engine-specific constraints.

The presence of a manager-subordinate relationship does not automatically grant edit or delete permissions.

For example:

A sales manager may have permission to view records belonging to all reporting descendants.

This does not mean the manager can automatically delete every subordinate's records.

## 9.3 Reporting Descendant Visibility

The reporting closure table should allow queries of the form:

```sql
SELECT descendant_membership_id
FROM membership_reporting_closure
WHERE organization_id = :organization_id
  AND ancestor_membership_id = :manager_membership_id;
```

The result must be used only after validating the caller's permission and applicable access scope.

## 9.4 Organizational Unit Visibility

The organizational unit closure table should support descendant queries.

Example:

```sql
SELECT descendant_unit_id
FROM organization_unit_closure
WHERE organization_id = :organization_id
  AND ancestor_unit_id = :unit_id;
```

This supports department- and business-unit-level access.

## 9.5 Record-Level Access

Existing business records should retain their current organization_id.

Where needed, records should have or be mapped to:

- created_by_user_id.
- owner_membership_id.
- organizational_unit_id.
- assigned_membership_id, where applicable.

These fields must not be added indiscriminately to every child table.

Use the actual business-engine relationships to determine where ownership and scope are stored.

For child records, evidence, assessment histories, and supporting objects, authorization should normally inherit from the parent business record.

## 9.6 Explicit Sharing

The architecture should support organization-scoped explicit sharing.

A conceptual table may be:

`record_access_shares`

| Column | Type |
|---|---|
| id | UUID |
| organization_id | UUID |
| resource_type | Text |
| resource_id | UUID |
| membership_id | UUID |
| access_level | Enum |
| created_by_membership_id | UUID |
| created_at | Timestamp |

Initial access levels:

- view
- edit

Sharing must never cross organization boundaries.

V1 may use existing record-sharing mechanisms if available. Do not introduce a new sharing system without first inspecting the existing business-record ownership model.

---

# 10. Subscription, License and Engine Entitlement Architecture

## 10.1 Separation of Responsibilities

Three concepts must remain distinct:

**Subscription**
What the organization has purchased.

**License Allocation**
Which organization members have been allocated a license.

**Permission**
What a member is authorized to do.

A license does not automatically grant every permission.

A permission does not override subscription restrictions.

## 10.2 Logical Data Model

Reuse existing billing and subscription tables wherever possible.

The target logical model includes:

- Organization Subscription.
- Subscription Plan.
- Subscription Entitlements.
- License Allocation.
- Membership Role Assignment.

Potential tables, only if not already represented:

`organization_subscriptions`

`organization_entitlements`

`membership_license_allocations`

The schema must be reconciled with the existing RevOS payment and entitlement architecture before implementation.

## 10.3 License Allocation

A membership may have a license allocation associated with its organization.

The allocation operation must:

1. Verify organization administration permission.
2. Confirm active organization subscription.
3. Calculate available license quantity.
4. Confirm the membership is eligible.
5. Prevent duplicate active allocations.
6. Persist the allocation transactionally.
7. Record the audit event.

Concurrent allocation requests must not exceed the purchased license quantity.

Use transactional database operations and appropriate locking or atomic constraints.

## 10.4 Engine Entitlements

Initial engines:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Revenue Intelligence.

Entitlement keys should be stable and centrally defined.

Example:

```text
gtm_os
lead_qualification
pipeline_assessment
revenue_intelligence
```

Engine access requires both organization entitlement and member permission.

The backend must be authoritative.

Do not rely on frontend feature flags as the enforcement mechanism.

---

# 11. Organization Context and Frontend Integration

## 11.1 Organization Context

The frontend should maintain a centralized organization context.

Conceptual structure:

```typescript
interface OrganizationContext {
  activeOrganizationId: string;
  organization: OrganizationSummary | null;
  currentMembership: MembershipSummary | null;
  organizationRoleKeys: string[];
  permissions: string[];
  organizationStatus: string;
  loading: boolean;
}
```

This is an illustrative contract, not a requirement to duplicate the current application's context implementation.

Extend the existing context provider if one already exists.

## 11.2 Organization Switching

When the user switches organizations:

1. Validate that the selected organization belongs to the authenticated user.
2. Update active organization context.
3. Clear organization-specific cached data.
4. Refresh membership and permission information.
5. Refresh entitlement information.
6. Reload organization-specific navigation and data.
7. Prevent requests from continuing under the previous organization context.

The backend must independently validate organization membership for every request.

## 11.3 Frontend Authorization Utility

The frontend may use a helper such as:

```typescript
can("organization_unit.move")
```

Its purpose is to control UI presentation.

It must not replace backend authorization.

For example:

- Hide Move Unit when the user lacks permission.
- The backend must still reject unauthorized move requests.

## 11.4 Shared UI Services

The frontend should use reusable service functions for:

- Organization retrieval.
- Membership retrieval.
- Organizational hierarchy retrieval.
- Organizational unit operations.
- Reporting relationship operations.
- Role management.
- License management.
- Audit retrieval.

Do not embed direct database access logic throughout individual components.

---

# 12. Backend API and Function Design

## 12.1 General Design

Use existing Supabase Edge Functions and database functions wherever appropriate.

Do not create a large number of unnecessary Edge Functions.

A practical V1 structure is:

**Organization Management**
- get organization details.
- update organization details.

**Membership Management**
- list members.
- invite members.
- update membership.
- suspend or deactivate membership.

**Organizational Hierarchy**
- get hierarchy.
- create organizational unit.
- update organizational unit.
- preview unit move.
- execute unit move.
- archive organizational unit.

**Reporting Hierarchy**
- get reporting hierarchy.
- assign reporting manager.
- remove reporting manager.

**Access Management**
- get effective permissions.
- assign organization role.
- retrieve role definitions.

**License Management**
- get license summary.
- allocate license.
- revoke license.

**Audit**
- retrieve audit events.

These are logical operations. They may be grouped into fewer Edge Functions according to the existing codebase conventions.

## 12.2 API Response Format

Use a consistent response structure.

Success:

```json
{
  "success": true,
  "data": {},
  "error": null
}
```

Failure:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "INVALID_HIERARCHY_MOVE",
    "message": "The selected destination is not valid."
  }
}
```

Do not expose database stack traces or sensitive internal information.

## 12.3 Authentication

Every authenticated administrative operation must:

1. Validate the Supabase access token.
2. Resolve the authenticated user from the verified token.
3. Resolve the relevant organization membership.
4. Validate membership status.
5. Validate organization status.
6. Evaluate the required permission.
7. Execute the operation.
8. Record the audit event where applicable.

Do not trust user_id, role, or permission values supplied by the frontend.

## 12.4 Service Role Restrictions

The Supabase service role key must never be exposed to the frontend.

Where Edge Functions use privileged database access:

- Verify the user token first.
- Resolve and validate organization membership.
- Perform explicit authorization checks.
- Scope all queries by organization_id.
- Avoid unrestricted queries.
- Record significant administrative operations.

Prefer user-context database operations with RLS wherever practical.

Use privileged execution only where required for controlled transactional operations or privileged maintenance.

---

# 13. RLS and Database Security

## 13.1 Security Model

RLS is a critical enforcement layer.

All organization-specific tables must have policies that enforce tenant boundaries.

A user must not be able to access another organization's records by changing organization_id in a request.

## 13.2 RLS Coverage

The inspection and implementation process must cover:

- Organizations.
- Organization memberships.
- Organizational units.
- Organizational unit closure.
- Reporting relationships.
- Reporting closure.
- Roles.
- Role permissions.
- Membership role assignments.
- Subscriptions.
- Entitlements.
- License allocations.
- Audit events.
- Record-sharing tables.
- Existing business-engine records.

## 13.3 RLS Policy Principles

Policies should enforce:

1. Authenticated identity.
2. Valid organization membership.
3. Active membership status.
4. Organization boundary.
5. Required operation permission.
6. Appropriate data scope.

For example, a member may be allowed to read organizational-unit records within their organization while only administrators can modify them.

Do not create one broad policy that allows every active member to perform all operations.

## 13.4 Avoid Recursive RLS

A common PostgreSQL security problem occurs when an RLS policy queries a table whose own RLS policy calls the original policy again.

Avoid recursive authorization dependencies.

Use carefully designed database helper functions or controlled authorization views.

If SECURITY DEFINER functions are used:

- Set a fixed safe search_path.
- Fully qualify referenced objects.
- Restrict EXECUTE privileges.
- Validate auth.uid() inside the function.
- Never accept an arbitrary user ID as a trusted identity.
- Enforce organization boundaries.
- Avoid exposing unrestricted data.
- Audit privileged operations.

Do not mark every helper function SECURITY DEFINER by default.

## 13.5 RLS Policy Implementation

Gemini must generate actual policies based on the existing schema.

It must not blindly apply generic SQL policies from this document.

Before adding a policy:

- Inspect existing policies.
- Determine whether PostgreSQL policies combine permissively or restrictively.
- Check existing grants.
- Verify that new policies do not accidentally widen access.
- Test both authorized and unauthorized access.

## 13.6 RLS Test Scenarios

At minimum, test:

**Tenant isolation**
- User A from Organization A cannot read Organization B data.
- User A cannot update Organization B records.
- User A cannot move Organization B organizational units.
- User A cannot retrieve Organization B memberships.

**Membership**
- Suspended memberships cannot access organization resources.
- Deactivated memberships cannot access organization resources.
- A user with membership in Organization A and B can access each only within the active authorized context.

**Hierarchy**
- A manager can view authorized descendant records.
- A manager cannot automatically modify descendant records without permission.
- A manager cannot access unrelated branches when their scope does not permit it.

**Administrative functions**
- Unauthorized members cannot invite users.
- Unauthorized members cannot assign roles.
- Unauthorized members cannot move units.
- Unauthorized members cannot allocate licenses.

---

# 14. Audit and Governance

## 14.1 Audit Data Model

Use an existing audit mechanism if available.

Otherwise, introduce an organization-scoped audit table.

Conceptual table:

`organization_audit_events`

| Column | Type |
|---|---|
| id | UUID |
| organization_id | UUID |
| actor_user_id | UUID |
| actor_membership_id | UUID |
| event_type | Text |
| resource_type | Text |
| resource_id | UUID |
| before_data | JSONB |
| after_data | JSONB |
| metadata | JSONB |
| created_at | Timestamp |

The event record should identify:

- Who performed the action.
- Which organization was affected.
- What action occurred.
- Which resource was affected.
- When the action occurred.

Do not store passwords, access tokens, secret keys, or unnecessary personal data in audit records.

## 14.2 Audited Operations

At minimum:

- Organization settings updated.
- Member invited.
- Invitation revoked.
- Membership suspended.
- Membership reactivated.
- Membership deactivated.
- Role assigned.
- Role changed.
- Organizational unit created.
- Organizational unit updated.
- Organizational unit moved.
- Organizational unit archived.
- Reporting manager assigned.
- Reporting manager changed.
- License allocated.
- License revoked.

## 14.3 Audit Integrity

Audit records must not be editable through the administration UI.

Normal users must not be able to delete audit events.

Retention should follow the RevOS data-retention and governance policy.

---

# 15. Membership and Organization Lifecycle

## 15.1 Invitation Lifecycle

```text
Invitation Created
       |
       v
Invitation Sent
       |
       v
Invitation Accepted
       |
       v
Membership Active
```

Alternative outcomes:

- Expired.
- Revoked.

Invitation acceptance must be connected to the existing Supabase Auth process.

Do not create a second authentication process.

## 15.2 Membership Lifecycle

```text
Invited
   |
   v
Active
   |
   +------> Suspended
   |            |
   |            v
   |          Active
   |
   v
Deactivated
```

The implementation must define which transitions are allowed.

Deactivation is not the deletion of the global identity.

## 15.3 Organization Expiration

RevOS's existing account lifecycle policy specifies that relevant account data is retained for seven days after expiration and then permanently deleted, subject to configurable enterprise retention.

The technical implementation must:

- Preserve organization and membership records during the retention period.
- Restrict access according to the subscription lifecycle policy.
- Support enterprise-specific retention configuration.
- Define deletion propagation across related business records.
- Define how backup retention and deletion are handled.
- Ensure that organization closure and expiration are not treated as identical operations.

Do not implement immediate destructive deletion as part of ordinary subscription expiration.

---

# 16. Integration With Existing RevOS Engines

## 16.1 Centralized Integration Requirement

Every RevOS engine must consume the same organization and authorization context.

The engines are:

1. GTMOS.
2. Lead Qualification.
3. Pipeline Assessment.
4. Revenue Intelligence.

The implementation must not create engine-specific organization membership or role systems.

## 16.2 Engine Authorization

Before an engine operation is executed, the backend must validate:

- Authenticated identity.
- Organization membership.
- Active membership.
- Organization status.
- Required engine permission.
- Organization entitlement.
- Record-level authorization where applicable.

## 16.3 Business Record Ownership

Existing business records should be mapped to the organization-centric model.

Where necessary, records should carry:

- organization_id.
- created_by_user_id.
- owner_membership_id.
- organizational_unit_id.
- assigned_membership_id.

These attributes should be added only where they are needed for access evaluation and ownership tracking.

Do not unnecessarily duplicate organization and membership information across every nested evidence table.

## 16.4 Parent-Child Authorization Inheritance

For supporting objects such as:

- Evidence.
- Assessment histories.
- Supporting documents.
- Analysis outputs.
- Related activities.

Authorization should normally be inherited from the parent business record.

The backend must validate the parent record before returning or modifying child records.

Do not rely on a child record's client-supplied parent ID.

## 16.5 Revenue Intelligence

Revenue Intelligence consumes information from multiple RevOS engines.

Its authorization must respect the source records' organization and access scope.

A user must not gain access to otherwise unauthorized source records merely because they appear in an aggregated Revenue Intelligence result.

The aggregation layer must enforce the same access boundaries.

---

# 17. Performance and Scalability

## 17.1 Database Indexing

Review and add indexes where necessary.

Recommended index categories:

**Organization**
- organization ID.

**Membership**
- organization_id.
- user_id.
- status.
- organizational_unit_id.

**Organizational Units**
- organization_id.
- parent_unit_id.
- status.

**Organizational Unit Closure**
- organization_id + ancestor_unit_id.
- organization_id + descendant_unit_id.

**Reporting Relationships**
- organization_id + membership_id.
- organization_id + manager_membership_id.

**Reporting Closure**
- organization_id + ancestor_membership_id.
- organization_id + descendant_membership_id.

**Roles**
- organization_id.
- membership_id.
- role_id.
- permission key.

**Audit**
- organization_id + created_at.
- organization_id + event_type.

Indexes must be based on actual query patterns and existing indexes, avoiding redundant indexes.

## 17.2 Large Organization Support

The system should support large enterprise structures without forcing the frontend to load all data at once.

Use:

- Paginated member lists.
- Search endpoints.
- Progressive tree expansion.
- Subtree retrieval.
- Batched member counts.
- Server-side filtering.
- Efficient closure-table queries.

The organization chart should load only the visible and relevant nodes where practical.

## 17.3 Caching

Potential cache targets:

- Organization summary.
- Membership summary.
- Permission summary.
- Entitlement summary.
- Hierarchy branches.

Authorization-sensitive information must not be cached across organization contexts.

When roles, memberships, or reporting relationships change, relevant cached information must be invalidated.

A permission cache must never remain valid after membership suspension or role revocation beyond the defined consistency window.

---

# 18. Error Handling

Use consistent application error codes.

Examples:

| Error Code | Meaning |
|---|---|
| UNAUTHENTICATED | User is not authenticated |
| MEMBERSHIP_NOT_FOUND | No valid organization membership |
| MEMBERSHIP_INACTIVE | Membership is not active |
| ORGANIZATION_ACCESS_DENIED | Organization access is denied |
| PERMISSION_DENIED | Required permission is missing |
| INVALID_PARENT_UNIT | Parent unit is invalid |
| CROSS_ORGANIZATION_OPERATION | Operation crosses tenant boundary |
| CIRCULAR_UNIT_HIERARCHY | Organizational cycle detected |
| CIRCULAR_REPORTING_RELATIONSHIP | Reporting cycle detected |
| INVALID_MANAGER | Manager assignment is invalid |
| LICENSE_LIMIT_REACHED | No available license |
| ORGANIZATION_INACTIVE | Organization is not active |
| RESOURCE_NOT_FOUND | Requested resource does not exist |
| VALIDATION_ERROR | Input validation failed |

Errors returned to the frontend must be understandable and safe.

Sensitive database details must remain in server-side logs.

---

# 19. Testing Strategy

## 19.1 Unit Tests

Test:

- Permission evaluation.
- Membership validation.
- Organization context resolution.
- Organizational unit parent-child validation.
- Circular hierarchy detection.
- Reporting relationship validation.
- License allocation calculations.
- Entitlement evaluation.

## 19.2 Integration Tests

Test:

- Organization creation and retrieval.
- User invitation and acceptance.
- Membership suspension and reactivation.
- Organizational unit creation.
- Organizational unit movement.
- Reporting manager assignment.
- Descendant retrieval.
- Role assignment.
- License allocation.
- Audit event creation.

## 19.3 Security Tests

Security tests are mandatory.

Use at least two organizations and multiple memberships with different roles and scopes.

Verify:

- Cross-organization reads are blocked.
- Cross-organization writes are blocked.
- Unauthorized administrative actions are blocked.
- Suspended memberships are blocked.
- Reporting hierarchy does not automatically grant edit rights.
- Frontend-supplied organization IDs cannot bypass authorization.
- Service-role operations are properly validated.
- Child records cannot bypass parent authorization.
- Engine entitlements cannot be bypassed.

## 19.4 Hierarchy Stress Tests

Test with representative structures:

**Small**
- 1 business unit.
- 3 departments.
- 10 teams.
- 30 members.

**Medium**
- 5 business units.
- 30 departments.
- 100 teams.
- 500 members.

**Large**
- 20 business units.
- 200 departments.
- 1,000 teams.
- 5,000 members.

These are test profiles, not hard platform limits.

Test:

- Tree retrieval.
- Search.
- Subtree expansion.
- Subtree movement.
- Closure-table consistency.
- Reporting descendant retrieval.
- Bulk member assignment.

Measure query latency and identify bottlenecks before optimizing.

## 19.5 Migration Tests

Before production deployment:

1. Back up or establish a recoverable database state.
2. Apply migrations in a test environment.
3. Verify existing organization records.
4. Verify existing memberships.
5. Verify existing business-engine data.
6. Verify all existing RLS policies.
7. Run tenant-isolation tests.
8. Run regression tests against all engines.
9. Confirm rollback or recovery procedures.

---

# 20. Implementation Sequence

Implementation must follow a controlled sequence.

Do not build all interfaces before the backend security foundation is established.

## Phase 0 — Existing Architecture Audit

Deliverables:

- Database schema inventory.
- Existing RLS inventory.
- Existing Edge Function inventory.
- Existing authentication and organization context analysis.
- Existing engine ownership analysis.
- Migration and compatibility assessment.

Exit criteria:

- Existing implementation is understood.
- Gaps are documented.
- No duplicate architecture is introduced.

## Phase 1 — Core Organization and Membership Foundation

Implement or extend:

- Organization model.
- Global user identity mapping.
- Organization memberships.
- Membership lifecycle.
- Organization context resolution.

Exit criteria:

- One user can belong to multiple organizations.
- Existing authentication works.
- Existing organization isolation remains intact.

## Phase 2 — Organizational Unit Hierarchy

Implement:

- Organizational units.
- Parent-child relationships.
- Closure table.
- Unit creation and editing.
- Unit movement.
- Hierarchy retrieval.
- Hierarchy consistency validation.

Exit criteria:

- Complex organizational structures can be created.
- Circular hierarchy is prevented.
- Subtree moves are transactional.
- Hierarchy retrieval is efficient.

## Phase 3 — Reporting Hierarchy

Implement:

- Direct reporting relationships.
- Reporting closure table.
- Manager assignment.
- Reporting hierarchy retrieval.
- Descendant queries.

Exit criteria:

- Reporting hierarchy is independent of unit hierarchy.
- Circular reporting is prevented.
- Recursive descendants can be retrieved accurately.

## Phase 4 — Centralized Authorization

Implement or extend:

- Permission catalog.
- Role definitions.
- Role assignments.
- Authorization service.
- Access-scope evaluation.
- RLS integration.

Exit criteria:

- All relevant administrative operations are protected.
- Existing tenant isolation remains intact.
- Authorization is reusable by every engine.

## Phase 5 — Subscription and License Integration

Implement or extend:

- Organization subscription integration.
- Engine entitlements.
- License allocation.
- License limits.
- Membership-level access evaluation.

Exit criteria:

- Subscription, license, and permission are independently evaluated.
- License allocation cannot exceed entitlement.

## Phase 6 — Frontend Integration

Implement:

- Organization switcher.
- Administration overview.
- Organizational Tree View.
- Organization Chart View.
- Reporting Hierarchy View.
- Member Directory.
- Role management.
- License management.
- Organization settings.
- Audit log.

Exit criteria:

- UI operations use authoritative backend services.
- Individual and enterprise experiences work.
- Hierarchy management is usable and responsive.

## Phase 7 — Engine Integration and Regression Testing

Integrate centralized authorization with:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Revenue Intelligence.

Exit criteria:

- Every engine uses the same organization and permission context.
- Existing functionality remains intact.
- Cross-organization data access is blocked.

## Phase 8 — Production Readiness

Complete:

- Security testing.
- Migration verification.
- Performance testing.
- Error handling.
- Audit verification.
- Backup and recovery review.
- Production deployment checklist.

---

# 21. Technical Acceptance Criteria

The system is technically complete when the following conditions are satisfied.

## 21.1 Organization and Membership

- Existing Supabase Auth remains operational.
- Existing organization isolation is preserved.
- One global user identity can belong to multiple organizations.
- Membership status is independent of global Auth identity.
- Membership operations are organization-scoped.

## 21.2 Organizational Hierarchy

- Organizational units support arbitrary hierarchy depth.
- The standard V1 hierarchy is supported.
- Closure relationships are maintained correctly.
- Circular hierarchy is prevented.
- Subtree movement is transactional.
- Parent-child relationships are validated.
- The frontend can retrieve full and partial hierarchy structures.
- Hierarchy consistency can be checked and repaired through controlled operations.

## 21.3 Reporting Hierarchy

- Each membership has no more than one direct manager in V1.
- Reporting relationships are organization-scoped.
- Circular reporting is prevented.
- Descendant relationships can be queried efficiently.
- Reporting relationships do not automatically grant write permissions.

## 21.4 Authorization

- Centralized authorization is available.
- Permission definitions are consistent across engines.
- Organization membership is validated.
- RLS enforces tenant isolation.
- Data scopes are evaluated consistently.
- Engine entitlement and permission checks are independent.
- Unauthorized actions are rejected by the backend.

## 21.5 Security

- Service role credentials are never exposed to the frontend.
- SECURITY DEFINER functions are restricted and validated.
- Cross-organization access is prevented.
- Audit events are recorded.
- Child-record access respects parent authorization.
- Existing RLS policies are not weakened accidentally.

## 21.6 Performance

- Hierarchy retrieval supports progressive loading.
- Member lists are paginated.
- Subtree operations use indexed queries.
- Closure-table consistency is maintained.
- Large organizations can be managed without loading all members and hierarchy nodes simultaneously.

---

# 22. Gemini AI Studio Implementation Instructions

This section defines the required implementation behavior.

Gemini must treat this document as the technical design baseline.

## 22.1 First: Inspect, Do Not Immediately Modify

Before writing code:

1. Inspect the complete existing RevOS repository.
2. Inspect Supabase integration.
3. Inspect existing database migrations.
4. Inspect existing RLS policies.
5. Inspect existing Edge Functions.
6. Inspect organization context and authentication.
7. Inspect existing account-management components.
8. Identify existing authorization mechanisms.
9. Identify the ownership structure of business-engine records.

Produce an implementation assessment before modifying the system.

## 22.2 Second: Map Existing Components

Create an explicit mapping:

| Target Capability | Existing Component | Required Action |
|---|---|---|
| Organization | Actual existing table | Reuse / Extend |
| Global Identity | Supabase Auth and profile | Reuse / Extend |
| Membership | Actual existing table | Reuse / Extend |
| Organization Context | Existing frontend provider | Reuse / Extend |
| Authorization | Existing backend mechanism | Reuse / Extend |
| RLS | Existing policies | Preserve / Extend |
| Organizational Hierarchy | Existing structure or new component | Assess |
| Reporting Hierarchy | Existing structure or new component | Assess |
| Subscription | Existing billing model | Reuse / Extend |

Do not create a new implementation simply because the existing code uses different naming.

## 22.3 Third: Implement in Phases

Follow the implementation sequence in Section 20.

Do not skip the backend security foundation.

Do not implement the frontend hierarchy editor against mock data as a substitute for the real hierarchy engine.

Temporary mock data may be used for isolated UI prototyping, but the production implementation must connect to real backend operations.

## 22.4 Fourth: Preserve Existing RevOS Functionality

During implementation:

- Do not break existing login.
- Do not break existing organization switching.
- Do not break existing business-engine workflows.
- Do not change unrelated revenue-engine logic.
- Do not remove existing database records.
- Do not replace existing subscription logic without a migration plan.
- Do not weaken existing RLS.
- Do not introduce duplicate authorization logic.

## 22.5 Fifth: Report Completion Transparently

For each phase, provide:

1. Files inspected.
2. Existing components reused.
3. Database changes.
4. RLS changes.
5. Edge Function changes.
6. Frontend changes.
7. Tests performed.
8. Test results.
9. Outstanding issues.
10. Migration or deployment requirements.

Do not report an operation as complete merely because the frontend interface has been built.

Backend persistence, authorization, RLS, and integration must also be verified.

## 22.6 Final Implementation Principle

The goal is not to create a separate account-management application inside RevOS.

The goal is to establish a unified organization, identity, hierarchy, and authorization foundation that all RevOS engines can use.

Organizational hierarchy management is a central capability of this foundation.

It must be efficient for administrators, reliable at the database level, secure across organizational boundaries, and scalable as enterprise structures grow.

---

# End of Document

**RevOS Organization & Access Management — Technical Design Specification v1.0**