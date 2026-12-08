# RevOS Organization & User Management
## Product Design Specification v1.0

**Product:** RevOS — Revenue Operating System  
**Module:** Organization & User Management  
**Document Type:** Product Design Specification (PDS)  
**Version:** 1.0  
**Status:** Baseline Design  
**Primary Implementation Environment:** Gemini AI Studio  
**Frontend:** React + Vite + TypeScript  
**Backend Foundation:** Existing Supabase Auth, PostgreSQL, RLS and Edge Functions

---

# 1. Product Overview

## 1.1 Purpose

The RevOS Organization & User Management module provides a unified interface for managing organizational accounts, users, memberships, organizational structures, roles, permissions, and subscription-related access.

It supports two primary customer environments:

**Individual customers**
- Operate within a Personal Organization.
- Usually have one active member.
- Require minimal configuration.
- Can access personal account and organization settings without unnecessary enterprise administration features.

**Enterprise customers**
- Operate within an Enterprise Organization.
- Can have multiple users, departments, business units, teams, and reporting relationships.
- Require centralized user administration.
- Need efficient organizational hierarchy creation and maintenance.
- Need configurable access scopes and role assignments.

Both customer types must use the same underlying organization-centric architecture.

## 1.2 Primary Product Objectives

The module must achieve six objectives:

1. Provide a clear organization and membership management experience.
2. Allow enterprise administrators to create and maintain organizational hierarchies efficiently.
3. Allow administrators to invite, activate, suspend, and deactivate users.
4. Support role assignment and permission administration.
5. Provide visibility into organization subscriptions, licenses, and engine entitlements.
6. Make organizational structure and access management understandable without requiring technical knowledge.

## 1.3 Design Priority

The development priority is:

| Priority | Capability | Importance |
|---|---|---|
| P0 | Organizational hierarchy management | Critical |
| P0 | Organization and membership management | Critical |
| P0 | User invitation and lifecycle management | Critical |
| P0 | Organization switching | Critical |
| P0 | Role assignment | Critical |
| P1 | Department, business unit and team administration | High |
| P1 | Subscription and license visibility | High |
| P1 | Access scope configuration | High |
| P1 | Organizational reporting visibility | High |
| P2 | Advanced administration and governance | Future |

The organizational hierarchy interface is the central feature of this specification.

---

# 2. Product Navigation and Information Architecture

## 2.1 Navigation Position

Organization & User Management should be accessible from the user's account or organization menu.

It should not occupy the primary navigation area used by RevOS's revenue management engines.

Recommended navigation structure:

**User / Organization Menu**
- My Profile
- My Organizations
- Organization Settings
- Organization & User Management
- Subscription & Licenses
- Security Settings
- Sign Out

The availability of administrative navigation items depends on the user's organization role and permissions.

For an individual user with no administrative requirements, the interface should remain simple.

For an enterprise administrator, the full administration experience becomes available.

## 2.2 Administration Workspace

The administration workspace contains the following navigation:

1. Overview
2. Organizational Structure
3. Users & Members
4. Departments & Teams
5. Roles & Permissions
6. Licenses & Entitlements
7. Organization Settings
8. Activity & Audit Log

Recommended layout:

- Left sidebar: administration navigation.
- Top bar: organization name, organization switcher, current administrator profile.
- Main content: selected administration workspace.
- Contextual action area: relevant actions for the current page.

The layout should be consistent across all administration pages.

## 2.3 Organization Switcher

A user may belong to multiple organizations.

The organization switcher should appear in the top navigation.

When selected, display:

- Organization name.
- Organization type.
- User's role in that organization.
- Membership status.
- Available organizations.

Example:

```
Current Organization

[ PW Research                    ▼ ]

Switch Organization

  PW Research
  Personal Organization
  ABC Industrial Group
```

When the user switches organizations:

- The active organization context changes.
- Organization-specific data and navigation update.
- The previous organization's data must not remain accessible through stale frontend state.
- All backend requests must use and validate the selected organization context.

The switcher is a context-selection interface, not a security boundary. Backend authorization remains authoritative.

---

# 3. Administration Overview Dashboard

## 3.1 Purpose

The Overview page gives administrators a consolidated view of the organization's account and membership status.

It should help administrators quickly understand:

- How many users belong to the organization.
- How many users are active.
- How many licenses are allocated.
- How many licenses remain available.
- How the organization is structured.
- Whether there are pending invitations or administrative issues.

## 3.2 UI Layout

Recommended layout:

**Page Header**

Organization Overview

Subtitle:
Manage your organization, users, structure and access.

Top-right:
[ Invite User ] [ Manage Organization ]

**Summary KPI Cards**

Four cards:

| Card | Information |
|---|---|
| Total Members | Total organization memberships |
| Active Members | Members with active status |
| Licenses Available | Purchased licenses minus allocated licenses |
| Organizational Units | Total departments, business units and teams |

These cards should use simple, readable numerical indicators.

**Main Content Area**

Two-column layout.

Left column:
- Organizational Structure Summary
- Department and Team Overview

Right column:
- Pending Invitations
- Recent Administrative Activity
- License Utilization

**Quick Actions**

- Invite User
- Add Department
- Add Team
- Manage Hierarchy
- Assign Roles

## 3.3 Interaction Requirements

Selecting a KPI card should navigate to the corresponding management page with an appropriate filter applied.

For example:
- Selecting Active Members opens Users & Members filtered by Active.
- Selecting Licenses Available opens Licenses & Entitlements.
- Selecting Organizational Units opens Organizational Structure.

Do not create a complicated analytics dashboard. This is an administrative workspace, not a revenue analytics engine.

---

# 4. Organizational Structure Management

## 4.1 Product Importance

This is the most important component of the Organization & User Management module.

The organizational hierarchy determines how enterprise administrators structure their organizations and how RevOS interprets reporting relationships and hierarchical data visibility.

The interface must allow administrators to build and maintain organizational structures efficiently, even when an enterprise has:

- Multiple business units.
- Multiple departments within each business unit.
- Multiple teams within each department.
- Many employees.
- Multiple management levels.
- Complex reporting relationships.

The interface should make organizational structure easy to understand visually and easy to modify operationally.

## 4.2 Organizational Structure Model

The initial supported organizational model is:

```
Organization
│
├── Business Unit A
│   │
│   ├── Department A1
│   │   │
│   │   ├── Team A1-1
│   │   ├── Team A1-2
│   │   └── Team A1-3
│   │
│   └── Department A2
│       │
│       ├── Team A2-1
│       └── Team A2-2
│
├── Business Unit B
│   │
│   ├── Department B1
│   │   ├── Team B1-1
│   │   └── Team B1-2
│   │
│   └── Department B2
│
└── Business Unit C
```

This is the organizational-unit hierarchy.

In addition, individual members have a reporting hierarchy.

For example:

```
Organization
│
└── Business Unit A
    │
    └── Department A1
        │
        ├── Department Director
        │   │
        │   ├── Sales Manager
        │   │   ├── Salesperson 1
        │   │   └── Salesperson 2
        │   │
        │   └── Customer Success Manager
        │       ├── CS Member 1
        │       └── CS Member 2
```

These are related but distinct structures:

- Organizational units define where a member belongs.
- Reporting relationships define who reports to whom.
- Role assignments define what a member is authorized to do.
- Data access policies determine which records a member can access.

The UI must not confuse these concepts.

## 4.3 Core Interface Design

The Organizational Structure page should provide three primary views:

1. Organization Tree View
2. Organization Chart View
3. Member Directory View

These views operate on the same underlying organizational data.

### View 1: Organization Tree View

This is the default view.

It is optimized for administrators who need to create, edit, move, and maintain organizational units efficiently.

Recommended interface:

```
Organizational Structure

[ Search organization units or members... ]

[ + Add Business Unit ] [ + Add Department ] [ + Add Team ]

------------------------------------------------------------

Organization: ABC Industrial Group

▼ ABC Industrial Group
  │
  ├── ▼ Business Unit A
  │     │
  │     ├── ▼ Department A1
  │     │     ├── Team A1-1
  │     │     ├── Team A1-2
  │     │     └── Team A1-3
  │     │
  │     └── Department A2
  │           ├── Team A2-1
  │           └── Team A2-2
  │
  ├── ▼ Business Unit B
  │     │
  │     ├── Department B1
  │     └── Department B2
  │
  └── Business Unit C
```

Each organizational unit should display:

- Unit name.
- Unit type.
- Number of active members.
- Unit manager, if assigned.
- Expand/collapse control.
- Contextual action menu.

Example:

```
▼ Department A1

  24 Members
  Manager: Sarah Chen

  [ ... ]
```

Contextual actions:

- View Details
- Add Child Unit
- Edit Unit
- Assign Manager
- View Members
- Move Unit
- Archive Unit

The contextual menu should display only actions that the current administrator is authorized to perform.

### Tree View Interaction Requirements

The administrator should be able to:

**Expand and collapse**
- Expand one organizational unit.
- Collapse one organizational unit.
- Expand all.
- Collapse all.

**Search**
- Search organizational unit names.
- Search member names.
- Search by manager.
- Display matching units and their parent paths.

**Create**
- Add a new business unit.
- Add a department under a business unit.
- Add a team under a department.
- Add additional supported child units where the architecture permits them.

**Edit**
- Rename an organizational unit.
- Change its description.
- Change its assigned manager.
- Update its parent unit where permitted.

**Move**
- Move a department to another business unit.
- Move a team to another department.
- Move a supported organizational subtree to another valid parent.

Moving an organizational unit must preserve its existing descendants unless the administrator explicitly selects another supported operation.

Before completing a move, display a confirmation dialog that explains the impact.

For example:

```
Move Department A1?

Current Parent:
Business Unit A

New Parent:
Business Unit B

This action will move:
- Department A1
- 3 Teams
- 24 Members

The reporting relationships of members will remain unchanged
unless separately modified.

[ Cancel ] [ Confirm Move ]
```

The application must calculate the affected subtree and show the actual impact. Do not hard-code example counts.

### Drag-and-Drop

Drag-and-drop should be supported as an efficiency enhancement.

Administrators should be able to drag an organizational unit and drop it onto a valid destination.

However:

- Only valid parent-child relationships may be accepted.
- The system must prevent circular hierarchy relationships.
- The system must prevent moving an organization under itself or one of its descendants.
- The system must display the destination before confirming the operation.
- The backend must validate the move independently.

Drag-and-drop is not the only way to move an organizational unit. A contextual Move action must also be available for accessibility and precision.

## 4.4 View 2: Organization Chart View

The Organization Chart View is optimized for visual understanding.

It should display organizational units and their relationships as a hierarchical diagram.

Example:

```
                  ABC Industrial Group
                          │
          ┌───────────────┼───────────────┐
          │               │               │
      Business A      Business B      Business C
          │               │
      ┌───┴───┐       ┌───┴───┐
      │       │       │       │
    Dept A1 Dept A2 Dept B1 Dept B2
      │
   ┌──┴──┐
   │     │
 Team 1 Team 2
```

Each node should show:

- Organizational unit name.
- Organizational unit type.
- Unit manager.
- Number of active members.

Selecting a node opens a right-side details panel.

The panel should display:

- Unit information.
- Parent unit.
- Child units.
- Assigned manager.
- Members.
- Unit-level administrative actions.

The chart should support:

- Zoom in and out.
- Fit to screen.
- Pan.
- Expand and collapse branches.
- Search and highlight.
- Focus on a selected unit.
- Return to the root organization.

For large organizations, the interface should not render every node at full detail simultaneously.

Use progressive expansion and focus-based rendering.

The chart must remain responsive when an organization has hundreds or thousands of memberships and many organizational units.

For large structures, the tree view should remain the primary administrative editing experience. The chart view is primarily for visual comprehension and navigation.

## 4.5 View 3: Member Directory View

This view focuses on the people belonging to organizational units.

Recommended table:

| Member | Job Title | Organizational Unit | Reports To | Role | Status |
|---|---|---|---|---|---|
| Sarah Chen | Director | Department A1 | — | Department Admin | Active |
| David Lee | Manager | Team A1-1 | Sarah Chen | Manager | Active |
| Michael Wang | Sales | Team A1-1 | David Lee | Member | Active |

Table actions:

- Search.
- Filter by business unit.
- Filter by department.
- Filter by team.
- Filter by manager.
- Filter by role.
- Filter by membership status.
- Export, if authorized.

Selecting a member opens the member details panel.

## 4.6 Organizational Unit Creation

The Add Organizational Unit action should open a modal or side panel.

Fields:

| Field | Requirement |
|---|---|
| Unit Name | Required |
| Unit Type | Required |
| Parent Unit | Required except for root-level units |
| Description | Optional |
| Unit Manager | Optional |
| Status | Active by default |

Supported unit types in V1:

- Business Unit
- Department
- Team

The system should use a flexible parent-child model rather than hard-coding a fixed database depth.

However, the V1 UI should guide users through the standard structure:

Organization → Business Unit → Department → Team.

If the architecture permits additional unit levels, these should not require a database redesign. They can be exposed in a later product release.

Validation requirements:

- Unit name must not be empty.
- Parent must belong to the same organization.
- Parent-child type combinations must be valid.
- Duplicate active unit names under the same parent should be prevented or explicitly handled.
- A unit cannot be its own parent.
- Circular relationships are prohibited.

## 4.7 Organizational Unit Details Panel

Selecting an organizational unit should open a side panel rather than forcing the administrator to navigate away from the structure.

The panel should contain four tabs:

1. Overview
2. Members
3. Sub-units
4. Settings

**Overview**
- Unit name.
- Unit type.
- Description.
- Parent unit.
- Manager.
- Active member count.
- Creation date.

**Members**
- Members assigned to the unit.
- Job titles.
- Reporting managers.
- Roles.
- Membership status.

**Sub-units**
- Child departments or teams.
- Member counts.
- Managers.

**Settings**
- Edit unit.
- Move unit.
- Assign manager.
- Archive unit.

This side-panel approach is intended to minimize navigation and administrative effort.

---

# 5. Reporting Hierarchy Management

## 5.1 Purpose

The reporting hierarchy defines manager-subordinate relationships between individual memberships.

This is separate from the organizational-unit hierarchy.

A manager may manage multiple direct reports. A manager should also be able to access records belonging to authorized descendants across multiple reporting levels.

For example:

```
Regional Sales Director
│
├── Sales Manager East
│   ├── Account Executive 1
│   ├── Account Executive 2
│   └── Account Executive 3
│
└── Sales Manager West
    ├── Account Executive 4
    └── Account Executive 5
```

The Regional Sales Director should be able to access authorized data belonging to all descendants, not just direct reports.

## 5.2 Reporting Structure Interface

The Organization Structure page should include a dedicated toggle:

[ Organizational Units ] [ Reporting Hierarchy ]

When Reporting Hierarchy is selected, the interface displays members and their reporting relationships.

Recommended structure:

```
Reporting Hierarchy

[ Search Members... ]

[ + Assign Reporting Manager ]

------------------------------------------------

▼ Sarah Chen
  Department Director

  │
  ├── David Lee
  │   Sales Manager
  │
  │   ├── Michael Wang
  │   └── Jason Liu
  │
  └── Emily Zhang
      Customer Success Manager

      ├── Kevin Zhou
      └── Anna Wu
```

Each member node should display:

- Member name.
- Job title.
- Organizational unit.
- Role.
- Number of direct reports.
- Membership status.

## 5.3 Reporting Relationship Management

Available actions:

- Assign Manager.
- Change Manager.
- Remove Manager.
- View Direct Reports.
- View All Descendants.
- View Member Details.

The administrator should be able to assign a manager using either:

1. A contextual action on the employee node.
2. The Assign Reporting Manager workflow.
3. A member details panel.

The assignment workflow:

**Step 1: Select Member**

Search for the member who needs a manager.

**Step 2: Select Manager**

Search for an eligible manager within the same organization.

**Step 3: Review**

Display:

- Current manager.
- Proposed manager.
- Organizational unit.
- Impact on reporting hierarchy.

**Step 4: Confirm**

Save the new reporting relationship.

## 5.4 Reporting Hierarchy Rules

V1 requirements:

- Each membership may have at most one direct manager.
- A manager may have multiple direct reports.
- A member cannot report to themselves.
- Circular reporting relationships are prohibited.
- Manager and subordinate must belong to the same organization.
- Reporting hierarchy must be independent of role assignment.
- Reporting hierarchy must not automatically grant edit or delete permissions.
- Manager visibility must follow the configured access policy and apply recursively to authorized descendants.

A member may be assigned to an organizational unit without necessarily reporting to its unit manager.

The product must not automatically assume that the department manager is the reporting manager for every member.

---

# 6. Users & Members Management

## 6.1 Purpose

This page manages the people who belong to the current organization.

It should provide administrators with a centralized user directory.

## 6.2 User Directory Interface

Page header:

Users & Members

Description:
Manage organization members, invitations, membership status and access assignments.

Primary action:

[ + Invite User ]

Recommended filters:

- All Members
- Active
- Invited
- Suspended
- Deactivated

Additional filters:

- Organizational Unit
- Role
- Manager
- License Status

Table columns:

| Column | Description |
|---|---|
| Member | Display name and email |
| Job Title | Member's position |
| Organizational Unit | Assigned unit |
| Reports To | Direct manager |
| Role | Assigned organization role |
| License | Allocated or unallocated |
| Status | Membership status |
| Actions | Contextual actions |

## 6.3 Invite User Workflow

The Invite User button opens a modal.

Fields:

- Email address — required.
- Display name — optional, if not already known.
- Job title — optional.
- Organizational unit — optional during invitation.
- Reporting manager — optional.
- Organization role — required.
- License allocation — according to available licenses.

For multiple invitations, support a bulk invitation mode.

The bulk invitation interface should allow administrators to:

- Enter multiple email addresses.
- Upload a CSV file using a defined template.
- Review detected records.
- Resolve invalid or duplicate entries.
- Confirm invitations.

Do not require administrators to complete every organizational assignment during the initial invitation.

An administrator should be able to invite users first and complete their organizational placement later.

## 6.4 Invitation Status

Supported statuses:

- Invited
- Accepted
- Expired
- Revoked

The interface should provide:

- Resend Invitation.
- Revoke Invitation.
- View Invitation Details.

Invitation acceptance must be handled through the existing Supabase Auth process.

The system must not create duplicate global identities merely because an email is invited to another organization.

## 6.5 Member Details Panel

Selecting a member opens a side panel.

Tabs:

1. Profile
2. Organization
3. Reporting
4. Access
5. Activity

**Profile**
- Name.
- Email.
- Job title.
- Global user identity reference.

**Organization**
- Organization membership.
- Organizational unit.
- Membership status.

**Reporting**
- Direct manager.
- Direct reports.
- Reporting hierarchy path.

**Access**
- Organization role.
- Effective permissions summary.
- License allocation.
- Engine entitlements inherited from the organization.

**Activity**
- Relevant membership and administrative events.

Actions:

- Edit Member.
- Change Organizational Unit.
- Assign Manager.
- Change Role.
- Suspend Membership.
- Deactivate Membership.

Global user identity management must remain distinct from organization membership management.

Suspending or deactivating a membership must not delete the user's global Supabase Auth identity.

---

# 7. Departments & Teams Management

## 7.1 Purpose

This page provides an alternative operational interface for managing organizational units.

It is not a replacement for the Organizational Structure page.

It provides administrators with a convenient list-based method to manage departments and teams.

## 7.2 Interface

Use a table with:

| Unit Name | Type | Parent Unit | Manager | Members | Status |
|---|---|---|---|---|---|

Filters:
- Business Unit.
- Department.
- Team.
- Manager.
- Status.

Actions:
- Add Unit.
- Edit Unit.
- Assign Manager.
- View Members.
- Move Unit.
- Archive Unit.

Selecting a unit should open the same Organizational Unit Details Panel defined in Section 4.7.

Avoid creating a second independent editing workflow with different business rules.

All changes must use the same underlying organizational management operations.

---

# 8. Roles & Permissions Management

## 8.1 Purpose

Roles determine what an organization member can do.

They must remain independent from organizational reporting relationships and subscription entitlements.

## 8.2 V1 Role Interface

The initial version should provide predefined roles.

Suggested organization roles:

| Role | Intended Responsibility |
|---|---|
| Organization Owner | Overall organization administration |
| Organization Administrator | Organization and member administration |
| Department Administrator | Authorized department administration |
| Manager | Management functions and authorized descendant visibility |
| Member | Standard operational access |

These are initial role templates, not an instruction to create a complicated custom-role builder in V1.

## 8.3 Role Management Page

Display a role directory:

| Role | Description | Assigned Members | Scope |
|---|---|---:|---|
| Organization Owner | Full organization administration | 1 | Organization |
| Organization Administrator | Administrative functions | 2 | Organization |
| Department Administrator | Department administration | 3 | Department |
| Manager | Team management | 8 | Configured scope |
| Member | Standard user | 35 | Assigned access |

Selecting a role opens a detail panel.

Display:
- Role name.
- Description.
- Permission categories.
- Assigned members.
- Default access scope.

## 8.4 Permission Categories

Permission configuration should be organized into understandable categories:

**Organization Administration**
- View organization.
- Edit organization settings.
- Manage organizational units.
- Manage memberships.

**User Administration**
- Invite users.
- Suspend users.
- Deactivate memberships.
- Assign roles.

**Organizational Management**
- Create departments.
- Create teams.
- Move organizational units.
- Assign managers.

**Revenue Data Access**
- View authorized records.
- Create records.
- Edit owned records.
- Edit assigned records.
- Delete authorized records.

**Engine Access**
- Access GTMOS.
- Access Lead Qualification.
- Access Pipeline Assessment.
- Access Revenue Intelligence.

The engine-access category should not override organization subscription entitlements.

The effective ability to use an engine requires both:
- The organization has the relevant entitlement.
- The member has the required permission.

## 8.5 V1 Boundary

Do not implement an unrestricted visual permission builder in the first version.

Use predefined role templates and centralized permission definitions.

The architecture should allow custom roles in the future without requiring redesign of the organization model.

---

# 9. Licenses & Entitlements

## 9.1 Purpose

This page allows administrators to understand subscription entitlements and allocate purchased licenses to organization members.

Subscription entitlements belong to the organization.

License allocation belongs to the membership.

## 9.2 Interface

**Subscription Summary**

Display:
- Subscription plan.
- Subscription status.
- Start date.
- Expiration date.
- Purchased licenses.
- Allocated licenses.
- Available licenses.

Example:

```
Enterprise Subscription

Purchased Licenses: 100
Allocated Licenses: 76
Available Licenses: 24
```

**Engine Entitlements**

| Engine | Organization Entitlement | Member Access |
|---|---|---|
| GTMOS | Enabled | Permission controlled |
| Lead Qualification | Enabled | Permission controlled |
| Pipeline Assessment | Enabled | Permission controlled |
| Revenue Intelligence | Enabled | Permission controlled |

Display the actual entitlement configuration returned by the backend.

Do not hard-code subscription or engine availability in the frontend.

## 9.3 License Allocation

Administrators should be able to:

- Allocate a license to a member.
- Revoke an allocation.
- View allocated licenses.
- Filter members by license status.

The system must prevent allocations beyond the organization's available license quantity.

If the subscription expires or is suspended, access must follow the centralized entitlement policy.

---

# 10. Organization Settings

## 10.1 Organization Profile

Fields:

- Organization name.
- Organization type.
- Organization description.
- Industry.
- Country or region.
- Website.
- Organization logo.

Some fields may be optional.

## 10.2 Organization Administration

Display:

- Organization ID.
- Organization status.
- Organization owner.
- Creation date.
- Subscription status.
- Membership count.

Organization ID should be read-only.

## 10.3 Organization Lifecycle

Supported organization statuses:

- Pending Setup.
- Active.
- Suspended.
- Expired.
- Closed.

Administrators may only perform lifecycle actions permitted by their authority and the backend policy.

High-impact actions such as suspension or closure must require confirmation.

---

# 11. Activity & Audit Log

## 11.1 Purpose

Provide administrators with visibility into significant organization-management activities.

## 11.2 Events

The initial version should record:

- Organization settings updated.
- Member invited.
- Invitation accepted.
- Invitation revoked.
- Membership suspended.
- Membership reactivated.
- Membership deactivated.
- Role assigned or changed.
- Organizational unit created.
- Organizational unit modified.
- Organizational unit moved.
- Organizational unit archived.
- Reporting manager assigned or changed.
- License allocated or revoked.

## 11.3 Interface

Table:

| Date | Administrator | Activity | Affected Member or Unit | Result |
|---|---|---|---|---|

Filters:
- Date.
- Administrator.
- Event type.
- Affected member.
- Organizational unit.

Audit records should be read-only through this interface.

---

# 12. Core User Workflows

The UI should be designed around a small number of clear administrative workflows.

## 12.1 Create an Enterprise Organization

1. Create or activate the organization.
2. Configure organization profile.
3. Create business units.
4. Create departments.
5. Create teams.
6. Invite users.
7. Assign organizational units.
8. Assign reporting managers.
9. Assign organization roles.
10. Allocate licenses.
11. Review the completed structure.

The workflow must allow administrators to complete these activities incrementally.

Do not force all information to be completed in one long setup wizard.

## 12.2 Build Organizational Hierarchy

Recommended administrator workflow:

1. Open Organizational Structure.
2. Select Add Business Unit.
3. Create business units.
4. Select a business unit.
5. Add departments.
6. Select a department.
7. Add teams.
8. Assign unit managers.
9. Review the hierarchy in Tree View.
10. Review the visual structure in Organization Chart View.

The system should support creating the hierarchy before inviting all users.

## 12.3 Assign Employees to Units

1. Open Users & Members.
2. Select one or multiple members.
3. Select Assign Organizational Unit.
4. Search and select the destination unit.
5. Review the change.
6. Confirm.

Bulk assignment should be supported.

The system should provide a confirmation summary showing how many members will be reassigned.

## 12.4 Establish Reporting Relationships

1. Open Reporting Hierarchy.
2. Search for the employee.
3. Select Assign Manager.
4. Search for the manager.
5. Review the resulting hierarchy.
6. Confirm.

The system should immediately update the reporting hierarchy after successful backend confirmation.

## 12.5 Change an Organizational Structure

1. Select the organizational unit.
2. Choose Move Unit.
3. Select a valid destination parent.
4. Display affected descendants and membership counts.
5. Confirm the change.
6. Refresh the hierarchy from authoritative backend data.

Moving an organizational unit must not silently alter reporting relationships, roles, or user identities.

Any additional changes must be separately requested and explicitly confirmed.

---

# 13. Individual User Experience

The individual user experience must remain simple.

An individual user should not be required to understand enterprise administration concepts.

For a Personal Organization with one member:

- Organization Overview may show a simplified view.
- Organizational Structure may display the user as the only member.
- Departments & Teams should not be prominently displayed.
- Reporting Hierarchy should be hidden or shown as a minimal single-member view.
- Roles & Permissions should display the user's effective role without exposing unnecessary configuration.
- Licenses & Entitlements should show the individual's current subscription and access.

The individual user should still have access to:
- My Profile.
- Organization Settings.
- Subscription.
- Security Settings.

The same underlying architecture must support both individual and enterprise experiences.

The UI should adapt based on organization type and the user's permissions.

---

# 14. Responsive Design Requirements

The administration workspace must support desktop and tablet use.

Desktop is the primary target for enterprise hierarchy administration.

Recommended behavior:

**Desktop**
- Full left navigation.
- Wide organizational tree.
- Side-panel details.
- Multi-column dashboard.

**Tablet**
- Collapsible navigation.
- Responsive tree.
- Side panel becomes an overlay.
- Tables support horizontal scrolling or responsive column reduction.

**Mobile**
- Support essential member and organization information.
- Support basic member status and invitation operations where practical.
- Provide simplified tree navigation.
- Do not attempt to display a large organizational chart as a dense desktop-style diagram.

Complex hierarchy construction and bulk administration should be optimized for desktop.

---

# 15. UI Design System Requirements

The module must follow the existing RevOS design system.

Gemini must inspect the existing application before implementing visual changes.

Do not introduce a separate visual language for account management.

## 15.1 Visual Principles

- Professional B2B SaaS interface.
- Clean and information-oriented.
- Clear visual hierarchy.
- Minimal unnecessary decoration.
- Consistent spacing and typography.
- Reusable components.
- Clear status indicators.
- Responsive layouts.

## 15.2 Component Requirements

Reuse existing components where possible.

Required reusable UI components include:

- Administration Sidebar.
- Organization Switcher.
- Page Header.
- KPI Card.
- Data Table.
- Search and Filter Bar.
- Status Badge.
- Contextual Action Menu.
- Confirmation Dialog.
- Modal Form.
- Side Details Panel.
- Organization Tree Node.
- Organization Chart Node.
- Member Avatar.
- Empty State.
- Loading State.
- Error State.
- Toast Notification.

## 15.3 Status Indicators

Use consistent visual indicators for:

| Status | Meaning |
|---|---|
| Active | Operational |
| Invited | Invitation pending |
| Suspended | Temporarily disabled |
| Deactivated | Membership inactive |
| Expired | Subscription or invitation expired |
| Pending Setup | Organization setup incomplete |

Do not communicate status only through color. Include text labels and accessible indicators.

## 15.4 Interaction Feedback

All administrative actions must provide clear feedback.

Examples:

- Unit created successfully.
- Member invitation sent.
- Reporting manager updated.
- Organizational unit moved.
- License allocation completed.
- Permission update rejected.

For failed operations, provide a meaningful explanation without exposing sensitive backend details.

---

# 16. Data and UI Integration Requirements

The Product Design Specification does not redefine the underlying architecture.

The UI must consume the existing organization-centric data model and centralized authorization services.

## 16.1 Required Conceptual Entities

The interface should be based on the following concepts:

- Organization.
- Global User Identity.
- Organization Membership.
- Organizational Unit.
- Reporting Relationship.
- Organization Role.
- Permission.
- Subscription.
- License Allocation.
- Engine Entitlement.
- Audit Event.

The technical implementation must map these concepts to the existing database schema before creating new tables.

Do not assume that every conceptual entity requires a new table.

## 16.2 Organization Context

Every administration request must operate within the selected organization context.

The backend must validate:
- The current authenticated user.
- The user's membership in the organization.
- Membership status.
- Required administrative permission.
- The target record's organization ownership.

The frontend must never be treated as the authority for access decisions.

## 16.3 Hierarchy Data

The hierarchy interface must obtain:

- Organizational units.
- Parent-child relationships.
- Unit managers.
- Membership counts.
- Member assignments.
- Reporting relationships.
- Relevant authorization information.

For large organizations, the UI should support paginated or progressively loaded data.

Avoid loading the entire organization's membership and hierarchy repeatedly when only one branch is needed.

## 16.4 Hierarchy Updates

Organizational hierarchy changes must be persisted through backend-controlled operations.

The frontend should not directly manipulate hierarchy relationships through unrestricted database writes.

For moves and reporting changes:

1. Submit the requested operation.
2. Validate permissions and hierarchy constraints on the backend.
3. Persist the change transactionally.
4. Return the updated hierarchy information.
5. Refresh affected UI components.

The frontend must not present an unconfirmed local change as a successfully persisted operation.

---

# 17. Empty, Loading and Error States

Every major page must define these states.

## 17.1 Empty States

Examples:

**No organizational units**

"Your organization has not created any organizational units yet."

Action:
[ Create Business Unit ]

**No members**

"No members have been added to this organization yet."

Action:
[ Invite User ]

**No reporting relationships**

"Reporting relationships have not been configured."

Action:
[ Configure Reporting Hierarchy ]

**No pending invitations**

"No pending invitations."

## 17.2 Loading States

Use:
- Skeleton cards.
- Skeleton tables.
- Tree-loading indicators.
- Side-panel loading indicators.

Do not block the entire administration workspace if only one panel is loading.

## 17.3 Error States

Examples:
- Unable to load organizational structure.
- You do not have permission to perform this action.
- The selected destination is not valid.
- This organizational move would create a circular hierarchy.
- The available license quantity is insufficient.

Provide a retry action where appropriate.

---

# 18. Permissions-Based UI Behavior

The interface must adapt to the current user's effective permissions.

Examples:

| Capability | Organization Admin | Department Admin | Manager | Member |
|---|---|---|---|---|
| View Organization | Yes | Authorized scope | Authorized scope | Basic |
| Manage Organization Settings | Yes | No | No | No |
| Create Organizational Units | Yes | Authorized scope | No | No |
| Invite Users | Yes | Authorized scope | No | No |
| Assign Roles | Yes | Limited, if authorized | No | No |
| View Descendant Records | According to policy | According to policy | According to policy | According to policy |
| Manage Reporting Relationships | Yes | Authorized scope | Only if explicitly authorized | No |
| View Subscription | Yes | No | No | Own access summary |

This is a product-level illustration.

The actual permission matrix must come from the centralized authorization service.

Do not independently implement a second authorization engine inside the frontend.

When a user does not have permission to perform an operation:
- Hide the action where appropriate.
- Do not rely on hiding as a security control.
- Reject unauthorized backend requests.
- Display a clear permission message if an attempted action is rejected.

---

# 19. V1 Scope and Future Enhancements

## 19.1 Required V1 Capabilities

The initial implementation should include:

1. Organization switcher.
2. Administration overview.
3. Organization profile management.
4. Organizational Tree View.
5. Organization Chart View.
6. Organizational unit creation and editing.
7. Organizational unit move.
8. Reporting Hierarchy View.
9. Reporting manager assignment.
10. User directory.
11. User invitation.
12. Membership lifecycle management.
13. Organizational unit assignment.
14. Role assignment using predefined roles.
15. Subscription and license visibility.
16. Basic license allocation.
17. Activity and audit log.
18. Individual and enterprise UI adaptation.

## 19.2 Future Enhancements

Do not implement these unless specifically requested:

- Advanced custom role builder.
- SAML/SSO administration.
- SCIM provisioning.
- Automated HR system synchronization.
- Matrix reporting.
- Multiple direct managers.
- Complex delegation workflows.
- Advanced access certification.
- Bulk organizational restructuring tools.
- Advanced analytics on organizational performance.
- Cross-organization data sharing.

The architecture should accommodate these capabilities in the future.

---

# 20. Acceptance Criteria

The implementation is considered functionally complete when the following conditions are satisfied.

## 20.1 Organization Management

- Users can switch between organizations to which they belong.
- Organization context is consistently reflected throughout the administration interface.
- Individual and enterprise organizations display appropriate experiences.
- Organization settings can be managed by authorized administrators.

## 20.2 Organizational Hierarchy

- Administrators can create business units, departments and teams.
- Administrators can view the structure in Tree View.
- Administrators can view the structure in Organization Chart View.
- Administrators can search and expand/collapse organizational branches.
- Administrators can edit organizational units.
- Administrators can move units to valid parent units.
- The system prevents circular organizational structures.
- Moving a unit preserves its descendants.
- The system displays the impact of a move before confirmation.
- The system does not silently change reporting relationships.

## 20.3 Reporting Hierarchy

- Administrators can assign and change reporting managers.
- Administrators can view direct reports and descendants.
- The system prevents self-reporting and circular reporting.
- Each membership has no more than one direct manager in V1.
- Reporting relationships remain independent of role assignments.

## 20.4 User Management

- Administrators can view and search organization members.
- Administrators can invite users.
- Administrators can manage invitation status.
- Administrators can assign members to organizational units.
- Administrators can suspend or deactivate memberships.
- Membership changes do not delete global user identities.

## 20.5 Roles and Entitlements

- Administrators can assign predefined organization roles.
- Effective permissions are retrieved from centralized authorization.
- Engine entitlements are displayed from backend data.
- The interface distinguishes organization entitlements from member permissions.
- License allocation cannot exceed available licenses.

## 20.6 Security

- All organization-specific operations are organization-scoped.
- Backend authorization validates all administrative operations.
- RLS enforces tenant isolation.
- Unauthorized users cannot modify organizational structures or memberships.
- Frontend visibility is never the sole security control.
- Audit records are generated for significant administrative changes.

---

# 21. Final Product Design Definition

RevOS Organization & User Management v1.0 is a unified administration experience built around one organization-centric architecture.

The product has three major management dimensions:

**1. Organizational Structure**
- Business units.
- Departments.
- Teams.
- Organizational managers.

**2. People and Reporting**
- Global user identities.
- Organization memberships.
- Member assignments.
- Manager-subordinate relationships.

**3. Access and Entitlements**
- Organization roles.
- Permissions.
- Subscription entitlements.
- License allocations.

The most important user experience is the Organizational Structure workspace.

It must provide administrators with an efficient combination of:

- Tree View for structural administration.
- Organization Chart View for visual understanding.
- Member Directory View for people management.
- Reporting Hierarchy View for manager-subordinate relationships.

These views must operate on the same authoritative organizational data.

The resulting experience should allow an enterprise administrator to build, inspect, modify and maintain a complex organizational hierarchy without needing technical assistance.

At the same time, individual users should experience a simple and lightweight account-management interface.

**The governing product principle is:**

Make enterprise organizational management powerful and efficient, while keeping individual account management simple.

---

# End of Document
**RevOS Organization & User Management — Product Design Specification v1.0**