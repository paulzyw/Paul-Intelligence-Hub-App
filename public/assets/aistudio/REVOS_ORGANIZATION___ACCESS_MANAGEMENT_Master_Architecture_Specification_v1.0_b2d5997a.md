# RevOS Unified Organization & Access Management
## Master Architecture Specification v1.0

**Document Classification:** Product & System Architecture  
**Product:** RevOS — AI-Native Revenue Operating System  
**Version:** 1.0  
**Status:** Initial Architecture Specification  
**Architecture Type:** Unified Organization-Centric Multi-Tenant SaaS  
**Primary Technology Context:** React, TypeScript, Supabase Auth, PostgreSQL, RLS and Edge Functions  
**Target Customers:** Individual Professionals and Enterprise Organizations

---

# 1. Executive Summary

## 1.1 Purpose

The RevOS Unified Organization & Access Management System (UOAMS) establishes a centralized account, organization, identity, membership, subscription, permission and data-access management architecture for the entire RevOS platform.

Its primary objective is to enable RevOS to support two fundamentally different customer segments through one unified architecture:

1. Individual Professionals.
2. Enterprise Organizations.

The system must accommodate individual users who independently manage their revenue operations as well as enterprise customers that require multiple employees, organizational structures, management hierarchies, delegated administration and sophisticated data-access controls.

Rather than maintaining separate account architectures for individual and enterprise customers, RevOS will adopt an organization-centric multi-tenant architecture.

Every customer operates within an Organization.

An individual professional receives a Personal Organization, while a company receives an Enterprise Organization.

The underlying identity, membership, authorization and data-isolation architecture remains consistent.

## 1.2 Strategic Objectives

The architecture must achieve the following objectives:

| Objective | Description |
|---|---|
| Unified Account Architecture | Support individual and enterprise customers through one architecture |
| Organization-Centric Data Ownership | Establish Organization ID as the primary tenant boundary |
| Centralized Identity Management | Maintain independent user identities and organizational memberships |
| Enterprise User Management | Support invitations, memberships and user lifecycle management |
| Organizational Hierarchy | Support configurable business units, departments, teams and reporting relationships |
| Hierarchical Data Visibility | Enable managers to access authorized records belonging to all subordinate levels |
| Role-Based Access Control | Define functional permissions through configurable roles |
| Engine-Level Access Control | Control access to individual RevOS engines |
| Record-Level Access Control | Control visibility and modification of individual business records |
| Subscription Management | Manage organizational subscriptions, licenses and engine entitlements |
| Security Governance | Enforce centralized backend authorization and database-level isolation |
| Platform Consistency | Provide a common access-control framework for every RevOS engine |

## 1.3 Architectural Scope

The system applies to the entire RevOS platform:

- GTMOS
- Lead Qualification
- Pipeline Assessment
- Revenue Intelligence
- Dashboard
- Organization Management
- Subscription and Licensing
- User Account Management

No RevOS engine should independently implement its own organization, identity or authorization architecture.

---

# 2. Existing Architecture Baseline

## 2.1 Existing Implemented Capabilities

The following capabilities have already been implemented in RevOS and must be treated as existing system foundations.

| Existing Capability | Current Status | Architectural Treatment |
|---|---|---|
| Organization-Based Data Isolation | Implemented | Preserve |
| Backend-Controlled Supabase Authentication | Implemented | Preserve |
| Supabase PostgreSQL | Existing | Extend |
| Supabase Row Level Security | Existing | Validate and extend |
| Supabase Edge Functions | Existing | Extend where necessary |
| React + TypeScript Frontend | Existing | Extend |

The architecture development must not unnecessarily replace or rebuild these capabilities.

Instead, subsequent technical design must inspect the existing implementation and identify the necessary enhancements.

## 2.2 Architectural Transition

The previous individual-user-oriented data ownership model is replaced conceptually by an organization-centric ownership model.

The fundamental principle is:

**Organization ID determines the tenant boundary. User Membership determines organizational participation. Roles and Permissions determine functional authority. Organizational Hierarchy determines inherited data visibility.**

Existing User ID references must remain where they serve identity, creation, accountability or ownership purposes.

Organization ID becomes the mandatory organizational ownership reference for enterprise business records.

## 2.3 Compatibility Requirements

All existing individual customer data must remain accessible after the introduction of the unified architecture.

Each existing individual user must have a corresponding Personal Organization.

Existing business records must be associated with that Personal Organization.

Existing functionality must continue working without requiring individual users to understand or manage enterprise organization concepts.

---

# 3. Fundamental Architectural Principles

The following principles are mandatory.

## 3.1 Organization-Centric Multi-Tenant Architecture

Every customer operates within an Organization.

There are two primary organization types:

**Personal Organization**

- Created automatically for individual professionals.
- Normally has one active member.
- Owned and administered by the individual.
- Provides private individual business operations.

**Enterprise Organization**

- Created for corporate customers.
- Supports multiple members.
- Supports organizational structures and reporting hierarchies.
- Supports configurable roles and permissions.
- Provides shared enterprise business operations subject to access policies.

Both organization types use the same underlying database and authorization architecture.

## 3.2 Identity and Membership Separation

User Identity and Organization Membership must be independent.

A User represents an individual identity within RevOS.

An Organization Membership represents the individual's participation in a particular organization.

One user can belong to multiple organizations.

Example:

John Smith:

- Has one RevOS User ID.
- Owns Personal Organization A.
- Is a member of Enterprise Organization B.
- Has different roles and permissions in each organization.

The user's authentication identity must never be duplicated merely because the user joins another organization.

## 3.3 Centralized Authorization

All authorization decisions must be based on a centralized authorization framework.

The four engines must not independently determine organizational access.

## 3.4 Separation of Subscription and Permission

Subscription entitlement determines what an organization has purchased.

User permissions determine what an individual member is allowed to access and perform.

These are separate authorization dimensions.

## 3.5 Separation of Organizational Hierarchy and Functional Authority

A user's organizational position determines their reporting relationships.

Their assigned permissions determine their functional authority.

A manager does not automatically receive unrestricted administrative permissions.

## 3.6 Backend-Enforced Security

Frontend visibility controls are not security controls.

All access decisions must be enforced through backend authorization and database-level security mechanisms.

---

# 4. High-Level System Architecture

The architecture consists of six principal management components.

1. Organization Management
2. User Identity and Membership Management
3. Organizational Structure Management
4. Role and Permission Management
5. Subscription and License Management
6. Security and Access Governance

These components collectively support all RevOS engines.

## 4.1 Architecture Diagram

```text
                    RevOS SaaS PLATFORM
                            |
             ORGANIZATION MANAGEMENT
                            |
                +-----------+-----------+
                |                       |
          PERSONAL ORG            ENTERPRISE ORG
                |                       |
           One Member              Multiple Members
                |                       |
                +-----------+-----------+
                            |
                 IDENTITY MANAGEMENT
                            |
                MEMBERSHIP MANAGEMENT
                            |
             ORGANIZATIONAL STRUCTURE
                            |
              ROLE & PERMISSION ENGINE
                            |
              SUBSCRIPTION & ENTITLEMENT
                            |
             CENTRALIZED AUTHORIZATION
                            |
               ORGANIZATION DATA LAYER
                            |
        +-------------------+-------------------+
        |                   |                   |
      GTMOS          LEAD QUALIFICATION    PIPELINE ASSESSMENT
        |                   |                   |
        +-------------------+-------------------+
                            |
                  REVENUE INTELLIGENCE
```

## 4.2 Architectural Responsibility

| Component | Primary Responsibility |
|---|---|
| Organization Management | Organization creation, configuration and lifecycle |
| Identity Management | Individual user identity and authentication |
| Membership Management | User participation in organizations |
| Organizational Structure | Departments, teams and reporting relationships |
| Role Management | Organizational roles and responsibilities |
| Permission Management | Functional and data-access authority |
| Subscription Management | Purchased plans and commercial entitlements |
| License Management | User license allocation |
| Authorization | Centralized access decisions |
| Security Governance | Tenant isolation, audit and security policies |

---

# 5. Organization Management Architecture

## 5.1 Organization Entity

Organization is the central tenant entity.

Every organization must have a unique Organization ID.

Conceptual attributes:

| Attribute | Description |
|---|---|
| organization_id | Unique identifier |
| organization_name | Organization name |
| organization_type | Personal or Enterprise |
| organization_owner | Primary organization owner |
| industry | Industry classification |
| country | Country |
| region | Geographic region |
| organization_status | Lifecycle status |
| created_at | Creation timestamp |
| updated_at | Last update timestamp |

The Organization entity is independent of the authentication identity.

## 5.2 Personal Organization

When an individual registers for RevOS, the system automatically creates a Personal Organization.

The relationship is:

```text
USER IDENTITY
     |
     |
PERSONAL ORGANIZATION
     |
     |
ORGANIZATION MEMBERSHIP
     |
     |
BUSINESS RECORDS
```

The user becomes the initial Organization Owner and Administrator.

The user does not need to configure organizational structures or memberships.

## 5.3 Enterprise Organization

An Enterprise Organization supports multiple employees.

Example:

```text
ABC CORPORATION
|
+-- Organization Owner
|
+-- Organization Administrator
|
+-- Sales Department
|    |
|    +-- Sales Director
|    +-- Sales Managers
|    +-- Sales Representatives
|
+-- Marketing Department
|    |
|    +-- Marketing Director
|    +-- Marketing Managers
|    +-- Marketing Specialists
|
+-- Customer Success Department
|
+-- Revenue Operations Department
```

The organization controls its own users, configuration, access policies and subscriptions.

## 5.4 Organization Isolation

Every organization must be isolated from every other organization.

A user belonging to Organization A must not automatically access Organization B's data.

Membership in multiple organizations must not create implicit cross-organization access.

The active organization context must be explicitly established and validated for every relevant backend operation.

---

# 6. User Identity and Membership Management

## 6.1 User Identity

The User entity represents an individual person.

Authentication is managed through the existing Supabase Auth infrastructure.

Conceptual attributes:

- user_id
- email
- full_name
- authentication_status
- profile_information
- created_at

The Supabase Auth identity remains the authoritative authentication identity.

Application-level profile information must be associated with that identity.

## 6.2 Organization Membership

Organization Membership establishes the relationship between a user and an organization.

Conceptual attributes:

- membership_id
- organization_id
- user_id
- membership_status
- manager_membership_id
- primary_organizational_unit_id
- joined_at

The manager relationship belongs to the membership, not the global user identity.

This allows the same person to have different organizational positions in different organizations.

## 6.3 Multiple Organization Membership

A user may belong to multiple organizations.

Example:

```text
USER: JOHN SMITH
|
+-- PERSONAL ORGANIZATION
|     |
|     +-- Individual Professional
|
+-- ABC CORPORATION
      |
      +-- Sales Manager
```

Each organization maintains its own:

- Membership status.
- Organizational position.
- Roles.
- Permissions.
- Engine access.
- Data visibility.

## 6.4 Membership Lifecycle

Membership statuses should support:

- Invited
- Active
- Suspended
- Deactivated

Membership suspension or deactivation must immediately prevent further access through that membership.

Removing a membership must not delete the user's global authentication identity.

## 6.5 Invitation Architecture

Enterprise administrators can invite employees.

The invitation workflow:

```text
ADMINISTRATOR
     |
INVITE USER
     |
ENTER EMAIL
     |
SELECT INITIAL ROLE
     |
SEND INVITATION
     |
USER ACCEPTS
     |
CHECK EXISTING IDENTITY
     |
+----+-------------------+
|                        |
EXISTING USER        NEW USER
|                        |
LINK IDENTITY        CREATE IDENTITY
|                        |
+-----------+------------+
            |
CREATE ORGANIZATION MEMBERSHIP
            |
ASSIGN ROLE AND INITIAL ACCESS
            |
ACTIVATE MEMBERSHIP
```

An existing RevOS identity must be reused whenever possible.

The system must not create duplicate identities for existing users.

Invitation tokens must be secure, time-limited and organization-specific.

---

# 7. Organizational Structure Management

## 7.1 Purpose

Organizational Structure Management enables enterprise administrators to reproduce their company's management and operational structure within RevOS.

The system must support configurable structures rather than fixed organizational templates.

## 7.2 Organizational Entities

The architecture supports:

| Entity | Purpose |
|---|---|
| Business Unit | Major business division |
| Department | Functional organizational division |
| Team | Operational working group |

Organizations may use any combination of these entities.

They are not all mandatory.

## 7.3 Reporting Hierarchy

Each organization membership may have a manager membership reference.

Conceptually:

```text
VP GLOBAL SALES
       |
       +-- SALES DIRECTOR NORTH AMERICA
       |       |
       |       +-- SALES MANAGER A
       |       |       |
       |       |       +-- SALES REP 1
       |       |       +-- SALES REP 2
       |       |
       |       +-- SALES MANAGER B
       |               |
       |               +-- SALES REP 3
       |
       +-- SALES DIRECTOR EUROPE
               |
               +-- SALES MANAGER C
                       |
                       +-- SALES REP 4
```

The hierarchy must support unlimited practical reporting depth, subject to system performance and operational safeguards.

## 7.4 Hierarchy Rules

1. A membership can have no more than one direct reporting manager in the initial architecture.
2. A manager and subordinate must belong to the same organization.
3. Circular reporting relationships are prohibited.
4. Organizational hierarchy changes must trigger recalculation or updating of descendant relationships.
5. Organizational hierarchy changes must not modify record ownership automatically.
6. A user's hierarchy may be different in another organization.

## 7.5 Organizational Structure Versus Reporting Hierarchy

These concepts must remain separate.

A department describes organizational classification.

A manager relationship describes reporting authority.

For example, two employees can belong to the same department but report to different managers.

Likewise, a manager may supervise employees across multiple teams if the enterprise configuration allows it.

---

# 8. Role Management Architecture

## 8.1 Role Categories

The architecture should support three categories of roles.

### A. Organization Administrative Roles

| Role | Responsibility |
|---|---|
| Organization Owner | Overall organization ownership and commercial accountability |
| Organization Administrator | Organization configuration and user administration |
| Department Administrator | Administration within an authorized department |

### B. Management Roles

Examples:

- CEO
- VP Sales
- Sales Director
- Sales Manager
- Marketing Director
- Customer Success Manager
- Revenue Operations Manager

These represent business responsibilities.

They should not automatically carry unrestricted administrative permissions.

### C. Operational Roles

Examples:

- Sales Representative
- Account Executive
- Marketing Specialist
- Customer Success Representative
- Revenue Operations Analyst

## 8.2 Role Assignment

Users may receive roles appropriate to their organizational responsibilities.

The system must distinguish between:

- Organization-level administrative roles.
- Business functional roles.
- Management roles.

Role assignment must be scoped to an organization.

## 8.3 Custom Roles

The architecture should accommodate custom roles.

However, a fully configurable role builder is not mandatory for the initial implementation.

The initial release may use predefined roles and centrally maintained permission mappings.

---

# 9. Permission Management Architecture

## 9.1 Permission Model

RevOS adopts a centralized Role-Based Access Control model.

Roles are associated with permissions.

Users receive permissions through their assigned roles, subject to applicable policies.

Conceptually:

```text
USER
 |
 ORGANIZATION MEMBERSHIP
 |
 ASSIGNED ROLE
 |
 ROLE PERMISSIONS
 |
 AUTHORIZATION
```

## 9.2 Permission Categories

### A. Organization Administration

- View organization.
- Edit organization settings.
- Manage members.
- Invite members.
- Deactivate members.
- Manage organizational structure.
- Manage roles.
- Assign permissions.
- Manage subscription.

### B. Engine Permissions

- Access GTMOS.
- Access Lead Qualification.
- Access Pipeline Assessment.
- Access Revenue Intelligence.

### C. Functional Permissions

- Create.
- View.
- Edit.
- Delete.
- Assign.
- Approve.
- Export.

### D. Data Scope Permissions

- Own records.
- Team records.
- Department records.
- Business Unit records.
- Hierarchical descendant records.
- Organization-wide records.
- Explicitly shared records.

## 9.3 Permission Evaluation

Permission evaluation must consider:

1. Active organization membership.
2. Organization status.
3. Subscription entitlement.
4. Engine access.
5. Functional permission.
6. Data visibility scope.
7. Record ownership or sharing.
8. Applicable security policies.

No single role assignment should bypass organization isolation.

## 9.4 Separation of View and Modification

Visibility does not automatically imply modification authority.

For example:

A VP Sales may have permission to view all subordinate pipeline opportunities but may not have permission to edit or delete those opportunities.

The system must support independent permissions for different operations.

---

# 10. Hierarchical Data Visibility and Access Control

This is one of the most important capabilities of the entire architecture.

## 10.1 Objective

Enable users in higher organizational positions to access authorized business records belonging to users at all subordinate levels.

The mechanism must work regardless of organizational depth.

For example:

- A Sales Manager accesses direct reports and their records.
- A Sales Director accesses all subordinate managers and their teams.
- A VP Sales accesses all authorized records throughout the subordinate sales organization.

The system must not impose fixed n-1, n-2 or n-3 restrictions.

## 10.2 Hierarchical Inheritance Principle

The system must identify all descendants of the current user's organizational membership.

Conceptually:

```text
CURRENT USER: VP SALES
       |
       +-- SALES DIRECTOR A
       |       |
       |       +-- MANAGER A1
       |       |       |
       |       |       +-- SALES REP 1
       |       |       +-- SALES REP 2
       |       |
       |       +-- MANAGER A2
       |
       +-- SALES DIRECTOR B
               |
               +-- MANAGER B1
                       |
                       +-- SALES REP 3
                       +-- SALES REP 4
```

The VP Sales can access authorized records belonging to every descendant.

## 10.3 Hierarchy Closure Model

The architecture should support an organization hierarchy closure table.

Conceptual table:

`organization_hierarchy_closure`

| Ancestor | Descendant | Depth |
|---|---|---:|
| VP Sales | VP Sales | 0 |
| VP Sales | Director A | 1 |
| VP Sales | Manager A1 | 2 |
| VP Sales | Sales Rep 1 | 3 |
| VP Sales | Sales Rep 2 | 3 |
| Director A | Director A | 0 |
| Director A | Manager A1 | 1 |
| Director A | Sales Rep 1 | 2 |
| Manager A1 | Manager A1 | 0 |
| Manager A1 | Sales Rep 1 | 1 |

The closure table enables efficient descendant lookup.

The reporting relationship remains the source of truth.

The closure table is a derived representation and must be updated whenever reporting relationships change.

## 10.4 Hierarchical Access Rules

The following rules are mandatory:

1. A user can access their own records if authorized.
2. A manager can access authorized records belonging to direct reports.
3. A manager can access authorized records belonging to indirect reports.
4. Access inheritance applies recursively to every descendant level.
5. Access is restricted to the active organization.
6. Access is restricted by engine entitlement and functional permissions.
7. Read and write permissions are evaluated separately.
8. Changes to reporting relationships must affect inherited access.
9. Deactivated or suspended memberships must not retain active access.
10. Hierarchical access must be enforced at the backend and database levels.

## 10.5 Hierarchical Access Example

| User | Organizational Position | Visibility |
|---|---|---|
| John | VP Sales | All authorized subordinate records |
| David | Sales Director | All authorized records beneath David |
| Michael | Sales Manager | All authorized records beneath Michael |
| Peter | Sales Representative | Own authorized records |

## 10.6 Hierarchical Access Across RevOS Engines

The same mechanism must apply to:

| Engine | Hierarchical Data |
|---|---|
| GTMOS | GTM strategies, campaigns and strategic plans |
| Lead Qualification | Leads and qualification assessments |
| Pipeline Assessment | Opportunities and pipeline assessments |
| Revenue Intelligence | Aggregated performance and intelligence reports |

Supporting assessment records, evidence and historical records must inherit the appropriate authorization context of their parent business records.

## 10.7 Hierarchical Access and Organizational Boundaries

Reporting hierarchy alone must not grant access to records outside the user's organization.

For example, a Sales Manager in ABC Corporation cannot access records belonging to XYZ Corporation even if the two organizations contain users with similar names or positions.

---

# 11. Data Ownership Architecture

## 11.1 Organization Ownership

All enterprise business records belong to an organization.

Organization ID is mandatory for organization-owned records.

## 11.2 Individual Accountability

The system must separately identify:

- Who created the record.
- Who currently owns or manages the record.
- Which organization owns the record.
- Which team or organizational unit is associated with the record.

Conceptual business record:

```text
BUSINESS RECORD
|
+-- record_id
+-- organization_id
+-- created_by_user_id
+-- owner_membership_id
+-- organizational_unit_id
+-- created_at
+-- updated_at
```

## 11.3 Creator Versus Owner

Creator and owner are different concepts.

Example:

1. James creates a lead.
2. James assigns the lead to Sarah.
3. Sarah becomes the responsible owner.
4. James remains the original creator.
5. Sarah's manager can access the lead through hierarchical access.

The organization remains the tenant owner throughout the lifecycle.

## 11.4 Data Ownership Across Engines

Every primary business record must follow the common ownership model.

Examples:

| Engine | Primary Records |
|---|---|
| GTMOS | Strategies and campaigns |
| Lead Qualification | Leads and qualification records |
| Pipeline Assessment | Opportunities and assessments |
| Revenue Intelligence | Intelligence reports and insights |

Supporting records must have an explicit and consistent ownership inheritance relationship.

---

# 12. Record-Level Access Control

## 12.1 Access Scope Model

The architecture supports the following data-access scopes.

| Scope | Definition |
|---|---|
| Personal | User's own records |
| Team | Records belonging to the user's team |
| Department | Records belonging to the user's department |
| Business Unit | Records belonging to the business unit |
| Hierarchical | Records belonging to all authorized descendants |
| Organization | Records throughout the organization |
| Explicit Sharing | Individually shared records |

These scopes must be configurable by role, permission and applicable resource type.

## 12.2 Access Inheritance

Access may be inherited through organizational hierarchy.

For example:

A Sales Director may have department-level visibility and additional hierarchical visibility.

However, inheritance must not automatically grant modification rights.

## 12.3 Explicit Record Sharing

The architecture should support sharing specific records with authorized users outside their normal reporting hierarchy.

Example:

A European Sales Director receives access to a strategic opportunity owned by a North American Sales Manager.

The sharing permission may be:

- View.
- Edit.

Explicit sharing must remain organization-bound and must never bypass tenant isolation.

Explicit sharing is an architectural capability, although a complete sharing management interface may be introduced in a subsequent release.

## 12.4 Access Revocation

Access must be recalculated or re-evaluated when:

- A user changes manager.
- A user changes department.
- A user changes team.
- A user loses a role.
- A membership is suspended.
- A membership is deactivated.
- A record is reassigned.
- An explicit sharing permission is revoked.

The system must not depend on stale frontend permission state.

---

# 13. Subscription and License Management

## 13.1 Organization Subscription

Subscription belongs to the organization.

It defines the commercial agreement and purchased product capabilities.

## 13.2 Engine Entitlements

RevOS supports four primary engines:

1. GTMOS
2. Lead Qualification
3. Pipeline Assessment
4. Revenue Intelligence

The organization's subscription determines which engines are available.

## 13.3 User License Management

Enterprise organizations may purchase a defined number of user licenses.

Example:

ABC Corporation:

| Item | Value |
|---|---:|
| Purchased Licenses | 100 |
| Active Users | 65 |
| Available Licenses | 35 |
| Enterprise Subscription | Active |

License availability must be checked before activating additional licensed memberships.

The architecture should accommodate different license types in the future.

## 13.4 Organization Entitlement Versus User Permission

The following distinction is mandatory:

Organization subscription:

Revenue Intelligence is included.

User permission:

Only the VP Sales and Sales Directors are authorized to access Revenue Intelligence.

The system must enforce both conditions.

A user cannot gain access to an engine merely because an administrator attempts to assign permission to it.

---

# 14. Security Architecture

## 14.1 Authentication

Supabase Auth remains the authoritative authentication mechanism.

Authentication establishes the identity of the individual user.

It does not independently establish authorization to access every organization to which the user might belong.

## 14.2 Organization Context

Every organization-sensitive operation must establish:

- Authenticated user identity.
- Active organization context.
- Valid organization membership.
- Applicable organization status.

The backend must validate the organization context.

A frontend-provided Organization ID must never be treated as sufficient authorization.

## 14.3 Row Level Security

Supabase RLS remains a fundamental security enforcement mechanism.

The organization-level isolation already implemented in RevOS must be preserved and validated.

The extended architecture must accommodate:

- Organization membership validation.
- Engine access validation.
- Record ownership validation.
- Hierarchical descendant access.
- Explicit record sharing.
- Functional permission validation.

## 14.4 Centralized Authorization Services

RevOS should establish centralized authorization functions.

Conceptually:

```text
REVOS AUTHORIZATION
|
+-- Validate Identity
|
+-- Validate Organization Membership
|
+-- Validate Organization Status
|
+-- Validate Subscription Entitlement
|
+-- Validate Engine Access
|
+-- Validate Functional Permission
|
+-- Evaluate Record Ownership
|
+-- Evaluate Hierarchical Access
|
+-- Evaluate Explicit Sharing
|
+-- Authorize or Deny
```

Authorization decisions must be enforced on the backend.

Database authorization functions must be designed with particular care around execution privileges, authenticated identity validation and organization boundaries.

SECURITY DEFINER functions, where needed, must use restricted execution privileges and explicitly enforce authorization.

## 14.5 Tenant Isolation

Cross-organization data access is prohibited unless a separately authorized platform-level operation explicitly requires it.

An enterprise administrator has authority only within their organization.

An Organization Owner does not automatically become a platform administrator.

## 14.6 Service-Level Access

Privileged backend services may require controlled access beyond ordinary user permissions.

Such access must be explicitly authorized and must not expose service-role credentials to the frontend.

---

# 15. Integration With RevOS Engines

The Unified Organization & Access Management System is a platform-level capability.

Every engine consumes its services.

## 15.1 GTMOS

GTMOS must support:

- Organization-owned strategies.
- Individual creators and responsible owners.
- Hierarchical strategy visibility.
- Configurable team and department access.
- Enterprise-level strategic reporting.

## 15.2 Lead Qualification

Lead Qualification must support:

- Organization-owned leads.
- Creator and owner identification.
- Hierarchical lead visibility.
- Qualification assessment access inheritance.
- Controlled reassignment.
- Enterprise lead performance reporting.

## 15.3 Pipeline Assessment

Pipeline Assessment must support:

- Organization-owned opportunities.
- Creator and owner identification.
- Hierarchical pipeline visibility.
- Assessment and evidence access inheritance.
- Controlled reassignment.
- Management-level pipeline analysis.

## 15.4 Revenue Intelligence

Revenue Intelligence must support hierarchical and organizational analysis.

Examples:

| User | Intelligence Scope |
|---|---|
| Sales Representative | Own performance |
| Sales Manager | Team performance |
| Sales Director | Subordinate sales organization |
| VP Sales | Entire authorized sales organization |
| CEO | Organization-wide performance, subject to assigned permissions |

Revenue Intelligence must use the same authorization framework when aggregating data.

It must not expose records from departments or users outside the requesting user's authorized scope.

## 15.5 Shared Authorization Principle

No engine should independently create:

- Its own organization membership mechanism.
- Its own reporting hierarchy.
- Its own role definitions.
- Its own permission engine.
- Its own tenant isolation rules.

All engines must consume the centralized RevOS authorization architecture.

---

# 16. Account and Organization Lifecycle

## 16.1 Individual Account Lifecycle

```text
Registration
     |
Create User Identity
     |
Create Personal Organization
     |
Create Membership
     |
Assign Owner Role
     |
Activate Subscription
     |
Activate Engine Entitlements
     |
Start Using RevOS
```

## 16.2 Enterprise Account Lifecycle

```text
Enterprise Subscription
       |
Create Enterprise Organization
       |
Assign Organization Owner
       |
Configure Organization
       |
Create Organizational Structure
       |
Invite Employees
       |
Create Memberships
       |
Assign Roles & Permissions
       |
Configure Engine Access
       |
Activate Enterprise Operations
```

## 16.3 User Lifecycle

The system must support:

- Invitation.
- Activation.
- Role changes.
- Department transfers.
- Manager changes.
- Suspension.
- Deactivation.
- Membership removal.

## 16.4 Organization Lifecycle

Organization status should support:

- Pending Setup.
- Active.
- Suspended.
- Expired.
- Closed.

Status transitions must be governed by backend-controlled business rules.

## 16.5 Data Retention

The existing RevOS account lifecycle principle must be preserved:

For ordinary accounts, after expiration, retain relevant data for seven days before permanent deletion.

Enterprise organizations may have configurable retention periods.

The final technical design must separately define backup deletion, deletion propagation and recovery limitations.

---

# 17. Audit and Governance Architecture

The architecture should accommodate centralized audit logging.

Important auditable activities include:

- Organization creation.
- Organization setting changes.
- User invitations.
- Membership activation and deactivation.
- Role assignments.
- Permission changes.
- Reporting hierarchy changes.
- Engine access changes.
- Subscription changes.
- Record ownership changes.
- Explicit sharing changes.
- Administrative actions.

Audit records should identify:

- Actor.
- Organization.
- Action.
- Target resource.
- Timestamp.
- Relevant change information.

Audit data must be protected from unauthorized modification.

A comprehensive enterprise audit interface may be implemented in a subsequent release.

---

# 18. Scalability and Extensibility

The architecture must accommodate future capabilities without fundamental redesign.

These include:

| Capability | Architectural Requirement |
|---|---|
| SSO / SAML | Enterprise authentication integration |
| SCIM | Automated user provisioning |
| Custom Roles | Configurable organization-specific roles |
| Delegated Administration | Distributed administrative responsibilities |
| Advanced Sharing | More sophisticated record-sharing policies |
| Multiple Business Units | Complex corporate structures |
| Advanced Audit | Enterprise governance |
| API-Based Administration | External provisioning and management |
| Enterprise Analytics | Cross-team and organizational intelligence |

These capabilities should be accommodated architecturally but are not mandatory for the initial release.

---

# 19. Architecture Decision Records

The following decisions are considered foundational and should be treated as frozen unless a material architectural issue is discovered.

| ID | Architecture Decision | Status |
|---|---|---|
| ADR-001 | Organization is the primary tenant boundary | Accepted |
| ADR-002 | Personal and Enterprise Organizations use one architecture | Accepted |
| ADR-003 | User Identity is independent of Organization Membership | Accepted |
| ADR-004 | One user can belong to multiple organizations | Accepted |
| ADR-005 | Organization ID is mandatory for organization-owned business records | Accepted |
| ADR-006 | User identity remains available for creation and accountability | Accepted |
| ADR-007 | Record ownership is distinct from record creation | Accepted |
| ADR-008 | Reporting hierarchy is organization-specific | Accepted |
| ADR-009 | Hierarchical access supports recursive descendant visibility | Accepted |
| ADR-010 | Reporting hierarchy and functional permissions are independent | Accepted |
| ADR-011 | Read and modification permissions are independent | Accepted |
| ADR-012 | Subscription entitlements and user permissions are independent | Accepted |
| ADR-013 | All RevOS engines use centralized authorization | Accepted |
| ADR-014 | Organization-level data isolation is enforced through backend security | Accepted |
| ADR-015 | Explicit record sharing is supported architecturally | Accepted |
| ADR-016 | Existing Supabase authentication and organization isolation must be preserved | Accepted |

---

# 20. Implementation Boundaries and Priorities

The architecture defines the complete target capability.

Implementation should be phased.

## 20.1 Initial Implementation Scope

The following capabilities are essential:

1. Personal Organization.
2. Enterprise Organization.
3. Global User Identity.
4. Organization Membership.
5. Multiple Organization Membership.
6. User Invitation.
7. Organizational Reporting Hierarchy.
8. Hierarchical Descendant Access.
9. Standard Organization Roles.
10. Centralized Permission Management.
11. Engine-Level Access.
12. Record-Level Read and Write Permissions.
13. Organization-Based Data Isolation.
14. Integration Across All Four Engines.

## 20.2 Subsequent Enhancements

The following can be implemented after the initial architecture is operational:

- Advanced custom role builder.
- Advanced explicit sharing interface.
- SSO and SAML.
- SCIM.
- Advanced audit interface.
- Complex multi-business-unit administration.
- Advanced enterprise compliance capabilities.

## 20.3 Existing System Preservation

The technical implementation must:

1. Inspect existing Supabase schemas.
2. Inspect existing RLS policies.
3. Inspect existing Edge Functions.
4. Identify existing organization isolation mechanisms.
5. Preserve working authentication functionality.
6. Preserve existing individual user functionality.
7. Migrate existing records safely.
8. Avoid unnecessary modifications to existing GTMOS, Lead Qualification and Pipeline Assessment business logic.

---

# 21. Architecture Acceptance Criteria

The architecture will be considered successfully implemented when the following conditions are satisfied.

### Organization Architecture

- Personal and Enterprise Organizations can coexist.
- Each organization has an independent tenant boundary.
- A user can belong to multiple organizations.
- Organization switching does not expose data across organizations.

### Identity and Membership

- One user identity can support multiple memberships.
- Enterprise administrators can invite employees.
- Existing identities can join additional organizations.
- Membership suspension immediately revokes organizational access.

### Organizational Hierarchy

- Administrators can configure reporting relationships.
- Circular reporting relationships are rejected.
- Hierarchical depth is not artificially restricted.
- Descendant relationships are maintained correctly.
- Reporting changes affect inherited access.

### Permissions

- Roles can be assigned within organizations.
- Functional permissions are independently evaluated.
- Engine-level access is enforced.
- Read and modification permissions are independent.

### Data Access

- Managers can access authorized subordinate records at every descendant level.
- Users cannot access unauthorized organizational records.
- Explicit sharing can support cross-team collaboration.
- All four engines use the same authorization principles.

### Security

- Backend authorization is mandatory.
- Supabase RLS enforces tenant and record-level security.
- Frontend manipulation cannot bypass authorization.
- Service-level privileges remain protected.

---

# 22. Final Architectural Definition

The RevOS Unified Organization & Access Management System is a centralized, organization-centric, multi-tenant account and authorization architecture designed to support individual professionals and enterprise organizations through one unified platform.

Its architecture is governed by six fundamental capabilities:

1. Organization Management.
2. User Identity and Membership Management.
3. Organizational Structure Management.
4. Role and Permission Management.
5. Subscription and License Management.
6. Security and Access Governance.

The entire architecture operates according to the following principles:

**Organization ID establishes the tenant boundary.**

**User Identity establishes who the individual is.**

**Organization Membership establishes where the individual participates.**

**Organizational Hierarchy establishes reporting relationships and inherited visibility.**

**Roles and Permissions establish what the individual can do.**

**Subscription Entitlements establish what the organization has purchased.**

**Centralized Authorization establishes whether a requested operation is permitted.**

All RevOS engines inherit these principles.

The resulting architecture enables RevOS to evolve from an individual professional revenue productivity platform into a fully integrated enterprise Revenue Operating System without requiring separate account management or data-isolation architectures.

---

**END OF SPECIFICATION**

Document: RevOS Unified Organization & Access Management — Master Architecture Specification v1.0

Version: 1.0