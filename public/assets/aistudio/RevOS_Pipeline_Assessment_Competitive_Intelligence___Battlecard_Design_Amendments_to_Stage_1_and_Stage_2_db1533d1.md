# RevOS Pipeline Assessment
# Competitive Intelligence & Battlecard
## Design Amendments to Stage 1 and Stage 2

**Version:** 1.1  
**Purpose:** Incorporate optional feature activation and subscription-based access eligibility.

---

# 1. Optional Activation Within Pipeline Assessment

## 1.1 Design Principle

Competitive Intelligence & Battlecard is an optional advanced analytical capability within Pipeline Assessment.

It is not a mandatory component of the Pipeline Assessment workflow.

Users can complete and use Pipeline Assessment without activating or using Competitive Intelligence.

When activated, its analytical outputs become additional inputs to the existing Pipeline Assessment integrated reasoning process.

When not activated, Competitive Intelligence must have no influence on Pipeline Assessment calculations, assessments, Winning Strategy, or Recommended Actions.

## 1.2 Section Placement and Activation

Competitive Intelligence will be presented as a collapsible section within the existing Pipeline Assessment interface.

The section should be initially folded (collapsed).

When the user clicks the section header, it unfolds and displays:

- Competitive Intelligence & Battlecard description.
- A brief explanation of its analytical benefits.
- A checkbox for selecting whether to use Competitive Intelligence in the current opportunity assessment.

Proposed interaction:

**Competitive Intelligence & Battlecard**

[Collapsed / Expanded Section]

When expanded:

- Brief feature introduction.
- Explanation of its role in strengthening competitive analysis and Winning Strategy.
- Checkbox: **Use Competitive Intelligence for this opportunity**

The checkbox is the explicit activation control.

## 1.3 Activation Workflow

The intended workflow is:

1. User opens an opportunity in Pipeline Assessment.
2. User sees the Competitive Intelligence section in its collapsed state.
3. User clicks the section header to expand it.
4. User reviews the feature description.
5. User checks the activation checkbox.
6. RevOS verifies the user's feature entitlement.
7. If eligible, the Competitive Intelligence & Battlecard workspace becomes accessible.
8. User enters the tool and performs competitive analysis.
9. Completed analytical outputs become available to Pipeline Assessment integrated reasoning.

If the user does not select the checkbox, Competitive Intelligence remains inactive and is excluded from the Pipeline Assessment reasoning process.

## 1.4 Deactivation Behavior

Users should be able to deactivate Competitive Intelligence for an opportunity by clearing the checkbox.

When deactivated:

- Competitive Intelligence outputs must no longer be included in subsequent Pipeline Assessment reasoning.
- Existing Competitive Intelligence records should be retained.
- Existing analysis should not be automatically deleted.
- Previously generated Pipeline Assessment results should not be silently overwritten.
- If the user subsequently requests refreshed Pipeline Assessment reasoning, the deactivated Competitive Intelligence inputs must be excluded.

Reactivating the capability should make the existing saved analysis available again, subject to the user's current entitlement.

## 1.5 Activation and Completion Are Different

The system must distinguish between feature activation and analytical completion.

| State | Meaning |
|---|---|
| Not Selected | User has not activated Competitive Intelligence. |
| Selected – Not Started | User has activated it but has not started the analysis. |
| In Progress | Competitive analysis is underway. |
| Completed | Required competitive analysis has been completed. |
| Requires Update | Existing analysis requires refreshing. |

This distinction is important because selecting the checkbox does not mean the analysis has been completed.

Likewise, an analysis that was completed previously should not automatically be considered active if the user subsequently deactivates the capability.

---

# 2. Subscription-Based Feature Eligibility

## 2.1 Access Principle

Competitive Intelligence & Battlecard is an advanced feature of RevOS Pipeline Assessment.

Access is available to:

| Account Type | Competitive Intelligence Access |
|---|---|
| Free | Not Eligible |
| Paid | Eligible |
| Super Paid | Eligible |
| Enterprise | Eligible |

The feature entitlement must be enforced by the existing RevOS Backend Feature Entitlements architecture.

The frontend checkbox or navigation visibility must not be the sole access-control mechanism.

## 2.2 Eligibility Verification

When a user attempts to activate Competitive Intelligence, RevOS must verify the user's current account entitlement.

The verification should use the existing entitlement infrastructure.

The system must not introduce a separate subscription or authorization mechanism specifically for Competitive Intelligence.

## 2.3 Free Account Experience

Free users are not eligible to access Competitive Intelligence.

The feature may be displayed as an advanced capability to communicate its availability in higher subscription tiers, but Free users must not be able to activate or enter the tool.

If the section is expanded, the interface should:

- Explain that Competitive Intelligence is an advanced feature.
- Indicate that an eligible Paid, Super Paid, or Enterprise account is required.
- Provide an appropriate upgrade pathway if one already exists in RevOS.

The activation checkbox should be disabled or replaced with a clear upgrade action.

No Competitive Intelligence AI processing should be initiated for an ineligible account.

## 2.4 Paid, Super Paid and Enterprise Experience

Eligible users may:

1. Expand the section.
2. Select the activation checkbox.
3. Enter the Competitive Intelligence workspace.
4. Access all five functional pages.
5. Generate and manage competitive intelligence outputs.
6. Use the resulting intelligence in Pipeline Assessment integrated reasoning.

Feature availability must be consistent across these three eligible account types unless a future entitlement specification explicitly introduces different usage limits or capabilities.

## 2.5 Backend Enforcement

The backend must independently verify:

- User identity.
- Account entitlement.
- Organization context, where applicable.
- Opportunity ownership and access permissions.
- Permission to perform Competitive Intelligence operations.

Unauthorized API or Edge Function requests must be rejected even if a user attempts to bypass frontend restrictions.

---

# 3. Updated Pipeline Assessment Integration Rules

The optional activation decision becomes a prerequisite for including Competitive Intelligence in Pipeline Assessment reasoning.

The updated rules are:

| Account Eligibility | Activation Selected | Analysis Status | Integrated Reasoning Behavior |
|---|---|---|---|
| Free | Not Available | Not Started | Exclude Competitive Intelligence. |
| Eligible | No | Any existing status | Exclude Competitive Intelligence. |
| Eligible | Yes | Not Started | Do not include unavailable analytical outputs. |
| Eligible | Yes | In Progress | Use only sufficiently complete, valid outputs, with appropriate caveats. |
| Eligible | Yes | Completed | Incorporate available competitive intelligence. |
| Eligible | Yes | Requires Update | Use existing outputs only where appropriate, with an update warning. |

The most important rule is:

**Competitive Intelligence must only contribute to Pipeline Assessment when the user has explicitly activated it for the opportunity and the account is currently entitled to access the feature.**

A previously completed analysis must not automatically become an input merely because it exists in the database.

## 3.1 Integrated Reasoning Inputs

The revised reasoning architecture is:

**Existing Pipeline Assessment Analysis**

+

**SWOT Analysis (where available)**

+

**Value Engineering (where available)**

+

**Competitive Intelligence (only when explicitly activated and eligible)**

↓

**Existing Pipeline Assessment Integrated Reasoning**

↓

**Overall Winning Strategy and Recommended Actions**

The absence of Competitive Intelligence must not affect the normal operation of the existing Pipeline Assessment engine.

---

# 4. Updated Functional Architecture

The five-page Competitive Intelligence workspace remains unchanged:

1. Competitive Landscape.
2. Competitor Profiles.
3. Competitive Comparison.
4. Battlecards.
5. Competitive Win Strategy.

However, access to this workspace is now controlled by the activation and entitlement mechanism described above.

The section itself is located within Pipeline Assessment, while the five-page workspace becomes accessible after successful activation.

The existing horizontal tab navigation remains unchanged.

---

# 5. Updated Requirements for Stage 3

Stage 3 must incorporate the following additional data and control requirements.

### A. Opportunity-Level Activation State

The data architecture must support an activation state for Competitive Intelligence associated with the relevant opportunity.

It must distinguish:

- Not selected.
- Selected.
- Deactivated.

The implementation should reuse existing opportunity-level configuration structures if appropriate.

### B. Analytical Completion State

The activation state must remain separate from the analytical completion state.

### C. Account Entitlement

Competitive Intelligence access must be governed by the existing Backend Feature Entitlements architecture.

### D. Integration Eligibility

The integrated reasoning process must check both:

1. Whether Competitive Intelligence is activated for the opportunity.
2. Whether the user is currently entitled to access it.

### E. Data Retention

Deactivation must not delete existing competitive intelligence records.

### F. Security

Backend enforcement must prevent Free users and other unauthorized users from accessing Competitive Intelligence data or executing its AI functions.

### G. Historical Assessment Integrity

Deactivating Competitive Intelligence must not silently rewrite previously generated Pipeline Assessment results.

A new reasoning execution must use the current activation and entitlement state.

---

# 6. Updated Acceptance Criteria

The following additional scenarios must be included in the eventual implementation testing.

1. Eligible user leaves the section collapsed and does not activate Competitive Intelligence.
2. Eligible user expands the section but leaves the checkbox unchecked.
3. Eligible user activates Competitive Intelligence.
4. Eligible user enters the five-page workspace.
5. Eligible user completes the analysis and uses it in Pipeline Assessment reasoning.
6. Eligible user deactivates Competitive Intelligence after completing an analysis.
7. Deactivated analysis is excluded from subsequent integrated reasoning.
8. Previously saved analysis remains available after deactivation.
9. Eligible user reactivates a previously used capability.
10. Free user attempts to activate Competitive Intelligence.
11. Free user attempts to access Competitive Intelligence through a direct URL or API request.
12. An account's entitlement changes after Competitive Intelligence has previously been used.
13. Existing Pipeline Assessment functionality continues normally when Competitive Intelligence is not activated.

---

# 7. Updated Design Principles

The following principles are now mandatory:

**1. Optional by Design**

Competitive Intelligence is never required to complete Pipeline Assessment.

**2. Explicit User Activation**

The tool only becomes an input to integrated reasoning when the user explicitly selects it for the opportunity.

**3. Subscription-Controlled Eligibility**

Only Paid, Super Paid, and Enterprise accounts are eligible.

**4. Backend-Enforced Access**

Existing RevOS entitlement and authorization mechanisms must enforce access.

**5. Independent Activation and Completion States**

Selecting the feature does not imply that analysis has been completed.

**6. Preserve Existing Data**

Deactivation must not delete previously saved competitive intelligence.

**7. No Impact on Existing Workflow**

Pipeline Assessment must continue operating normally when Competitive Intelligence is not selected.

**8. No Duplicate Entitlement Architecture**

The feature must reuse existing RevOS Backend Feature Entitlements.

---

**End of Design Amendments V1.1**