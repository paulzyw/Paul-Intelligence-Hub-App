# RevOS Competitive Intelligence Enhancement
## UI/UX Design Specification V1.0

**Stage:** 3B — UI/UX Design  
**Product:** RevOS Pipeline Assessment — Competitive Intelligence & Battlecard  
**Specification Version:** 1.0  
**Status:** Design Baseline  
**Design Approach:** Additive enhancement to the existing implementation

---

# 1. Design Objectives

The purpose of this specification is to define the user interface and interaction design for the Company, Solution & Competitive SWOT enhancement.

The design must achieve the following objectives:

1. Enable users to establish a structured profile of their own company.
2. Enable users to establish a structured profile of the specific solution being proposed to the customer.
3. Support AI-assisted profile completion through explicit user-triggered AI Autofill.
4. Provide clear visibility into the quality, completeness, evidence, and review status of profile information.
5. Present a comparative Competitive SWOT analysis that evaluates our company and solution against competitors in the context of the opportunity.
6. Incorporate the new information into Competitive Win Strategy development.
7. Preserve the existing five-page Competitive Intelligence workspace and its established workflows.
8. Minimize changes to existing UI components and functionality.

This is an enhancement to the existing tool, not a redesign or replacement.

## 1.1 Non-negotiable Design Principles

- Retain the existing five horizontal tabs.
- Do not introduce a sixth page or a separate Competitive SWOT engine.
- Do not create a new application-level navigation framework.
- Preserve the existing Pipeline Assessment visual style and interaction patterns.
- Reuse existing forms, cards, buttons, badges, status indicators, and modal patterns wherever possible.
- Keep company-level and solution-level information distinct.
- Make AI-generated content editable and subject to user review.
- Never represent AI-generated information as independently verified.
- Keep existing Competitive Intelligence activation and entitlement rules.
- Do not change the existing Pipeline Assessment overall strategy ownership.

---

# 2. Workspace Structure

The existing five-page structure remains unchanged.

| Existing Tab | Enhanced UI Scope |
|---|---|
| Competitive Landscape | Add Our Company Profile and Our Solution Profile as foundational sections; update AI Discover Landscape behavior and results validation. |
| Competitor Profiles | Retain existing competitor profile functionality; improve visual integration with company and solution context where necessary. |
| Competitive Comparison | Add clearer separation between company-level and solution-level comparison results; retain existing scoring methodology. |
| Battlecards | Retain existing battlecard functionality; allow relevant company, solution, and Competitive SWOT findings to inform battlecard content. |
| Competitive Win Strategy | Introduce the Competitive SWOT section and incorporate company/solution profiles and SWOT findings into strategy development. |

The five tabs remain:

1. Competitive Landscape
2. Competitor Profiles
3. Competitive Comparison
4. Battlecards
5. Competitive Win Strategy

## 2.1 Navigation and Layout

The existing horizontal tab bar remains at the top of the Competitive Intelligence section.

All new sections must follow the existing page container width, card layout, spacing, typography, and responsive behavior.

The Company Profile and Solution Profile should be placed within the existing Competitive Landscape page as foundational information sections. This keeps the information close to the competitive landscape workflow without introducing additional navigation.

The Competitive SWOT should be presented within the existing Competitive Win Strategy page, ahead of the strategy-generation and strategy-results sections.

This placement reflects the analytical sequence:

**Our Company & Solution → Competitive Landscape → Competitor Intelligence → Competitive Comparison → Competitive SWOT → Battlecards & Competitive Win Strategy**

The UI should not force users to complete every section before they can use the existing tool. Incomplete information should be clearly identified and reflected in AI reasoning limitations.

---

# 3. Competitive Landscape Page — Enhanced Design

This page receives the most significant UI enhancement because it becomes the starting point for defining the selling company and the proposed solution.

The page should contain the following sections:

1. Our Company Profile
2. Our Solution Profile
3. Competitive Landscape
4. AI Discover Landscape

The new profile sections should appear before the existing competitive landscape content.

They should use collapsible cards or accordion-style sections to avoid making the page unnecessarily long.

## 3.1 Section A — Our Company Profile

### A.1 Section Header

**Title:** Our Company Profile

**Supporting description:**

Define your company's business capabilities, market positioning, industry expertise, and organizational strengths to establish the company-level foundation for competitive analysis.

The section header should include:

- Profile status.
- Information completeness indicator.
- Last updated timestamp, when available.
- Expand/collapse control.

Suggested status indicators:

| Status | UI Label |
|---|---|
| No profile information | Not Started |
| Mandatory information entered | Initial Information Entered |
| AI-generated profile saved | AI Generated |
| User has reviewed profile | User Reviewed |
| User has explicitly approved profile | User Approved |
| Existing information needs reassessment | Requires Update |

These states should follow the lifecycle rules defined in Stage 3A.

### A.2 Initial Information Form

The initial form contains three mandatory inputs.

| Field | UI Component | Requirement |
|---|---|---|
| Company Name | Text input | Mandatory |
| Official Company Website | URL input | Mandatory |
| Company Overview / Business Description | Multiline text area | Mandatory |

Suggested field guidance:

- Company Name: Enter the legal or commonly recognized company name.
- Official Company Website: Provide the company's official website.
- Company Overview: Briefly describe the company's business, products, services, markets, and core activities.

The initial form should remain visible even after AI Autofill is completed, so users can review and update the foundational information.

### A.3 AI Autofill Interaction

Place an **AI Autofill** button beneath the mandatory fields.

Button behavior:

- Disabled until all three mandatory fields are completed and pass validation.
- Enabled when all mandatory fields are valid.
- Clicking initiates the existing Gemini-powered profile generation workflow.
- Show a loading indicator and clear progress feedback while generation is running.
- Prevent accidental duplicate submissions while the request is processing.

Suggested button label:

**AI Autofill Company Profile**

Suggested helper text:

"Use AI to develop the remaining company profile dimensions based on your initial information and available supporting information."

AI Autofill must be an explicit user action. Do not automatically generate the profile when users save the mandatory fields.

### A.4 Generated Company Profile Content

After successful generation, display the following profile dimensions.

Use collapsible subsections to keep the interface manageable.

| Profile Dimension | Display Content |
|---|---|
| Industry and Market Positioning | Industry presence, market positioning, target markets |
| Core Business Areas | Main business units, products, and services |
| Industry Expertise | Relevant industry knowledge and domain experience |
| Organizational Competencies | Core organizational capabilities |
| Technology Capabilities | Technology expertise and technical resources |
| Implementation and Delivery | Deployment, implementation, and service delivery capabilities |
| Customer Support and Services | Customer support, maintenance, and ongoing services |
| Commercial Positioning | Commercial model and market positioning |
| Customer Experience and Track Record | Relevant customer experience and documented track record |
| Strategic Advantages and Limitations | Company-level strengths and potential limitations |

Each subsection should display its content in an editable form.

Use a consistent interaction pattern:

- Expand to view.
- Edit to modify.
- Save changes.
- Cancel unsaved changes.

Do not force users to edit every dimension individually. Provide a practical way to review and save the complete profile.

### A.5 Profile Actions

Provide the following actions, subject to existing application patterns:

- **Edit Profile**
- **Save Changes**
- **AI Autofill / Regenerate**
- **Mark as Reviewed**
- **Approve Profile**

Approval must be an explicit user action.

If users regenerate an existing profile:

1. Preserve the currently saved profile.
2. Generate updated content as a draft.
3. Present the proposed changes for review.
4. Allow the user to accept, reject, or edit the generated changes.
5. Do not overwrite approved information without explicit confirmation.

If generation fails, retain the previously saved profile.

---

## 3.2 Section B — Our Solution Profile

### B.1 Section Header

**Title:** Our Solution Profile

**Supporting description:**

Define the specific product or solution being proposed to the customer, including its capabilities, technical characteristics, business value, applicability, and potential limitations.

This profile must represent the actual solution being sold in the current opportunity, not the entire product portfolio of the company.

Use the same visual and interaction pattern as Our Company Profile.

### B.2 Initial Information Form

The initial form contains four mandatory inputs.

| Field | UI Component | Requirement |
|---|---|---|
| Solution / Product Name | Text input | Mandatory |
| Solution Category | Select/dropdown | Mandatory |
| Solution Description | Multiline text area | Mandatory |
| Target Industry / Customer Segment | Select or text input, consistent with existing RevOS classification components | Mandatory |

The Solution Category should reuse existing RevOS classification values where applicable rather than introducing an unrelated classification system.

### B.3 AI Autofill Interaction

Place an **AI Autofill Solution Profile** button beneath the initial information fields.

Button behavior:

- Disabled until all four mandatory fields are valid.
- Enabled after validation.
- Triggered only by an explicit user click.
- Displays loading/progress feedback.
- Prevents duplicate requests during generation.

Suggested helper text:

"Use AI to develop a structured profile of the proposed solution, including capabilities, technical characteristics, customer value, and potential limitations."

### B.4 Generated Solution Profile Content

Display the following twelve dimensions using collapsible subsections.

| Profile Dimension | Display Content |
|---|---|
| Solution Identity and Description | Product identity, purpose, and scope |
| Core Functions and Capabilities | Primary features and functional capabilities |
| Technical Architecture | Architecture, deployment model, and technical characteristics |
| Customer Problem and Requirement Coverage | Customer needs and requirements addressed |
| Business Value Proposition | Business outcomes and measurable value |
| Differentiating Capabilities | Relevant points of differentiation |
| Industry Applicability | Applicable industries and customer environments |
| Integration and Interoperability | Integration capabilities and dependencies |
| Implementation and Deployment | Deployment approach and implementation requirements |
| Scalability and Flexibility | Scalability, adaptability, and configuration |
| Commercial Positioning | Licensing, pricing model, and commercial characteristics where supported |
| Solution Limitations | Known constraints, dependencies, and limitations |

All generated content must be editable.

The user should be able to save the profile without completing every dimension, provided the mandatory initial information is valid.

Missing information should remain clearly identified rather than being filled with invented claims.

### B.5 Profile Actions

Use the same actions and lifecycle behavior as Our Company Profile:

- Edit Profile
- Save Changes
- AI Autofill / Regenerate
- Mark as Reviewed
- Approve Profile

Company and solution profile statuses should be tracked independently.

Approving one profile must not automatically approve the other.

---

# 4. Profile Evidence and Information Status UI

Both profiles need a lightweight way to distinguish the origin and reliability of information.

Avoid placing excessive badges on every line of text. Use compact indicators at subsection or field level where they provide meaningful information.

## 4.1 Information Classification

| Classification | Suggested UI Indicator | Meaning |
|---|---|---|
| User-Provided Information | User Provided | Entered directly by the user |
| Source-Supported Information | Source Supported | Supported by an identified source |
| AI-Generated Hypothesis | AI Generated | Generated by Gemini and not independently verified |
| User-Reviewed | Reviewed | Reviewed by a user |
| User-Approved | Approved | Explicitly approved by a user |
| Unknown / Requires Validation | Requires Validation | Insufficient or uncertain information |

The UI should distinguish information provenance from review status.

For example, AI-generated content can subsequently be user-reviewed without changing its original provenance.

## 4.2 Evidence Details

Where supporting evidence exists, provide an expandable **Evidence & Sources** area.

It should display, where available:

- Source name.
- Source type.
- Source description or reference.
- Source date.
- Related profile dimension.
- Evidence classification.
- Verification status.

Do not imply that a source supports every statement in a profile simply because the source is associated with that profile.

## 4.3 Completeness Indicator

Display a compact completeness indicator for each profile.

Suggested labels:

- Comprehensive
- Substantial
- Partial
- Limited
- Insufficient

The indicator should reflect the availability and quality of information, not the competitive strength of the company or solution.

A profile with comprehensive information is not necessarily a strong competitor or a superior solution.

---

# 5. AI Discover Landscape — UI and Behavior Enhancement

The existing **AI Discover Landscape** feature must be retained.

The enhancement concerns its reasoning instructions, input context, and output validation—not a replacement of the feature.

## 5.1 Updated User Interaction

The existing discovery interface should remain visually unchanged unless a minor adjustment is necessary to communicate the enhanced behavior.

Before running discovery, the system should identify:

- Our Company Name.
- Known company aliases, where available.
- Our Solution / Product Name.
- Known solution aliases, where available.

These are supplied to Gemini as exclusion information.

## 5.2 Exclusion Rule

The generated competitive landscape must exclude Our Company and Our Solution from competitor results.

This exclusion applies to:

- Direct competitors.
- Indirect competitors.
- Incumbent/existing solutions.
- Alternative technologies.
- Other competitive alternatives.

Our Company must not appear as a competitor in the generated results.

The discovery results should be validated before they are presented or saved.

## 5.3 Ambiguous Matches

If a result appears to be an alias, subsidiary, product name, or related entity that may belong to Our Company:

- Do not silently classify it as a competitor.
- Flag the result for user review.
- Provide an appropriate action to confirm or correct its classification.

## 5.4 Existing Records

Do not automatically delete existing competitor records that may represent Our Company or Our Solution.

Where potential matches are identified, flag them for review.

---

# 6. Competitor Profiles Page — UI Enhancements

The existing Competitor Profiles page should remain substantially unchanged.

The purpose of the enhancement is to improve the consistency of competitor information relative to the newly established company and solution profiles.

## 6.1 Existing Functionality

Retain:

- Competitor selection.
- Competitor profile creation and editing.
- Existing profile dimensions.
- Existing AI-assisted profile development.
- Existing evidence management behavior.

## 6.2 Contextual Improvements

Where appropriate, display a compact context indicator showing that competitor profiles are evaluated against:

- Our Company Profile.
- Our Solution Profile.
- The current customer opportunity.

This reinforces the distinction between absolute competitor capability and competitive relevance to the specific opportunity.

No new competitor profile dimensions should be added solely for the purpose of this enhancement unless implementation inspection identifies a necessary gap.

---

# 7. Competitive Comparison Page — UI Enhancements

The existing Competitive Comparison page should retain its scoring logic, calculation methodology, and general layout.

The primary enhancement is to make the two analytical levels explicit.

## 7.1 Separate Company-Level and Solution-Level Assessment

The comparison interface should distinguish:

**A. Company-Level Comparison**

Evaluates organizational capabilities, including:

- Industry expertise.
- Organizational competencies.
- Technology capabilities.
- Implementation and delivery.
- Customer support.
- Commercial positioning.
- Relevant track record.
- Strategic capabilities and limitations.

**B. Solution-Level Comparison**

Evaluates the specific proposed solution against competing alternatives, including:

- Functional capabilities.
- Technical architecture.
- Customer requirement coverage.
- Business value.
- Differentiating capabilities.
- Integration.
- Implementation.
- Scalability.
- Commercial characteristics.
- Solution limitations.

These should be displayed as clearly separated sections within the existing page.

If the current implementation already has suitable section or card components, reuse them.

## 7.2 Scoring Presentation

Retain the existing five-point capability scale:

- 5 — Exceptional
- 4 — Strong
- 3 — Adequate
- 2 — Limited
- 1 — Weak
- N/A — Not Applicable
- Unknown — Insufficient Information

Retain the existing customer-priority and weighted-score calculations.

Display, where supported by existing components:

- Customer priority.
- Our capability score.
- Competitor capability score.
- Comparative difference.
- Evidence coverage.
- Supporting evidence.
- Confidence or information limitations.

Do not convert Unknown into zero or an average score.

## 7.3 Comparison Summary

Provide a compact summary distinguishing:

- Company-level competitive advantages.
- Company-level competitive disadvantages.
- Solution-level competitive advantages.
- Solution-level competitive disadvantages.
- Areas of competitive parity.
- Important information gaps.

This summary becomes an input to Competitive SWOT.

---

# 8. Competitive Win Strategy Page — Competitive SWOT UI

The Competitive SWOT analysis is a new analytical capability within the existing Competitive Win Strategy page.

It must not become a sixth tab or a separate engine.

## 8.1 Page Structure

The enhanced page should follow this sequence:

1. Existing Competitive Win Strategy page header and introduction.
2. Competitive Analysis Readiness / Input Summary.
3. Competitive SWOT Analysis.
4. Competitive Win Strategy Generation.
5. Competitive Win Strategy Results.
6. Existing recommended actions and related outputs.

The precise placement of existing components should be preserved wherever possible. The new SWOT section should be inserted without unnecessarily rearranging the existing page.

## 8.2 Competitive Analysis Readiness

At the top of the page, show a compact summary of the availability and status of the principal inputs.

| Input | Example Status |
|---|---|
| Our Company Profile | Approved / Reviewed / In Progress |
| Our Solution Profile | Approved / Reviewed / In Progress |
| Competitor Profiles | Complete / Partial |
| Competitive Comparison | Completed / Requires Update |
| Threat Assessment | Completed / Partial |
| Battlecards | Available / Not Started |
| Value Engineering Business Case | Available / Not Linked |

This is an informational summary, not a new mandatory workflow gate.

If some information is missing, the UI should identify the limitation and explain that resulting analysis may be provisional.

## 8.3 Competitive SWOT Section

**Section Title:** Competitive SWOT Analysis

**Supporting description:**

Evaluate our company and proposed solution against competing alternatives in the context of the customer's priorities and the current opportunity. Identify the strengths, weaknesses, opportunities, and threats that influence our competitive position and ability to win.

The section should use four clearly distinguishable SWOT cards or panels:

- Strengths
- Weaknesses
- Opportunities
- Threats

A conventional four-quadrant layout is preferred where it fits the existing responsive page width.

On narrower screens, the four panels may stack vertically.

### A. Strengths

Display internal capabilities that provide competitive advantages.

Each finding should show:

- Finding title.
- Short description.
- Assessment level: Company, Solution, or Combined.
- Relevant competitor, if applicable.
- Customer relevance.
- Evidence/confidence indicator.
- Strategic implication.

### B. Weaknesses

Display internal limitations or disadvantages that may reduce our ability to win.

The UI must distinguish an evidenced limitation from an information gap.

Missing competitor or company information must not be presented as a confirmed weakness.

### C. Opportunities

Display external circumstances that can be exploited to improve our competitive position.

Examples include:

- Unmet customer requirements.
- Competitor capability gaps supported by evidence.
- Industry or technology shifts.
- Customer priorities that favor our solution.
- Opportunities to strengthen the value proposition.

### D. Threats

Display external competitive factors that could reduce our probability of winning.

Threat findings should retain the existing likelihood, impact, confidence, and mitigation information where applicable.

The threat priority scale remains unchanged.

## 8.4 Finding Detail Interaction

Each SWOT finding should be displayed as a compact card.

Selecting a finding opens its detail view, using an existing modal, drawer, or expandable-card interaction pattern.

The detail view should contain:

- Finding title.
- Full description.
- SWOT category.
- Assessment level.
- Related competitor.
- Customer priority.
- Competitive significance.
- Evidence and source details.
- Evidence classification.
- Analytical confidence.
- Strategic implication.
- Recommended response.
- AI-generated / user-reviewed / user-approved status.

Users should be able to review and edit findings according to existing application conventions.

## 8.5 Competitive SWOT Generation and Refresh

Provide an explicit action:

**Generate Competitive SWOT**

After generation:

- Display loading/progress feedback.
- Present results for review.
- Allow users to edit and save findings.
- Retain existing results if generation fails.
- Mark findings as AI Generated until reviewed.
- Never automatically mark generated findings as approved.

When relevant upstream inputs change, display **Requires Update** on the affected SWOT analysis.

Provide a refresh action, but do not automatically regenerate the entire SWOT whenever a source profile changes.

If the existing SWOT is approved, a refreshed version must not silently overwrite it.

---

# 9. Competitive SWOT and Competitive Win Strategy Integration UI

Competitive SWOT is intended to provide a structured analytical foundation for Competitive Win Strategy.

The user should be able to inspect SWOT findings before generating or refreshing the strategy.

## 9.1 Strategy Generation Action

Retain the existing strategy-generation action and interaction pattern.

Update its supporting description to communicate that the reasoning incorporates:

- Our Company Profile.
- Our Solution Profile.
- Competitor Intelligence.
- Competitive Comparison.
- Competitive SWOT.
- Threat Assessment.
- Battlecards.
- Relevant Value Engineering business case.
- Existing Pipeline Assessment opportunity and SWOT context.

Do not introduce a second independent strategy-generation process.

## 9.2 SWOT-to-Strategy Mapping

Where appropriate, display a compact mapping of the SWOT findings to strategic response categories:

| Strategy Category | Purpose |
|---|---|
| SO Strategy | Use strengths to capture opportunities |
| WO Strategy | Address weaknesses to exploit opportunities |
| ST Strategy | Use strengths to defend against threats |
| WT Strategy | Reduce exposure to weaknesses and threats |

This mapping may be presented as a small summary panel or as part of the strategy-generation results.

It should not create a separate strategy workflow.

## 9.3 Strategy Results

Retain the existing Competitive Win Strategy result structure.

Enhance the results where necessary to include:

- Recommended competitive positioning.
- Priority differentiation themes.
- Company-level advantage utilization.
- Solution-level differentiation.
- Weakness mitigation.
- Threat response.
- Customer value proposition.
- Commercial strategy.
- Recommended sales actions.
- Evidence and validation requirements.

Where feasible, provide traceability from a strategic recommendation back to the relevant SWOT finding, comparison result, competitor intelligence, or evidence.

Do not require every recommendation to be linked to every source.

## 9.4 Pipeline Assessment Ownership

The Competitive Win Strategy remains a specialist competitive-intelligence output.

The overall Pipeline Assessment Winning Strategy and Recommended Actions remain owned by the existing Pipeline Assessment reasoning process.

The UI must not imply that the Competitive Intelligence module replaces or independently controls the overall Pipeline Assessment strategy.

---

# 10. Status, Dependency and Staleness Indicators

The enhancement introduces more dependencies between profiles, comparison, SWOT, battlecards, and strategy.

The UI should make these dependencies understandable without exposing complex technical details.

## 10.1 Status Indicators

Use existing RevOS status badge styles.

Suggested labels:

- Not Started
- In Progress
- Completed
- Requires Update
- AI Generated
- User Reviewed
- User Approved
- Partial Information
- Insufficient Information

Do not use a single status field to represent both analysis completion and user approval.

## 10.2 Staleness Behavior

When an upstream input changes, affected downstream components should show **Requires Update**.

Examples:

| Changed Input | Affected Outputs |
|---|---|
| Our Company Profile | Comparison, SWOT, Battlecards, Win Strategy |
| Our Solution Profile | Comparison, SWOT, Battlecards, Win Strategy |
| Competitor Profile | Comparison, SWOT, Threat Assessment, Battlecards, Win Strategy |
| Competitive Comparison | SWOT, Battlecards, Win Strategy |
| Competitive SWOT | Relevant Battlecards, Win Strategy |
| Threat Assessment | Battlecards, Win Strategy |
| Battlecards | Win Strategy |

The UI should:

1. Preserve existing saved results.
2. Display a visible stale indicator.
3. Explain which upstream information changed, where practical.
4. Allow users to initiate an update.
5. Avoid silently treating stale outputs as current.

Do not automatically regenerate all dependent analysis.

## 10.3 Partial Information

If some inputs are missing:

- Display a Partial Information indicator.
- Identify important missing inputs where practical.
- Allow the user to continue where the methodology permits.
- Ensure AI reasoning identifies limitations.
- Do not display a partial analysis as comprehensive or fully validated.

---

# 11. Activation, Entitlement and Access UI

All existing access and activation rules remain unchanged.

## 11.1 Eligible Accounts

Competitive Intelligence functionality remains available to:

- Paid
- Super Paid
- Enterprise

## 11.2 Free Accounts

Free users remain ineligible.

Retain the existing upgrade messaging and access behavior.

Free users must not be able to:

- Activate Competitive Intelligence.
- Run AI Autofill.
- Run AI Discover Landscape.
- Generate Competitive SWOT.
- Generate or refresh Competitive Win Strategy through this functionality.

The backend remains responsible for enforcing entitlement. Disabling a button in the frontend is not sufficient.

## 11.3 Deactivation

When the user deactivates Competitive Intelligence:

- Preserve saved company and solution profiles.
- Preserve competitor intelligence and analysis history.
- Exclude Competitive Intelligence information from subsequent Pipeline Assessment reasoning.
- Retain previous Pipeline Assessment results without silently rewriting them.

The existing activation checkbox and section behavior remain in place.

---

# 12. Visual Design and Interaction Standards

The enhancement must look and behave like part of the existing RevOS Pipeline Assessment interface.

## 12.1 Visual Consistency

Reuse the existing:

- Color palette.
- Typography.
- Page backgrounds.
- Card backgrounds.
- Borders and dividers.
- Buttons and button hierarchy.
- Form inputs.
- Dropdowns.
- Icons.
- Status badges.
- Modals and drawers.
- Spacing and layout conventions.
- Loading and error states.

Do not introduce a new visual theme.

## 12.2 Information Hierarchy

Use a consistent hierarchy:

1. Page title.
2. Section title.
3. Section description.
4. Profile or analysis status.
5. Primary action.
6. Detailed content.
7. Supporting evidence and metadata.

Use collapsible sections to reduce excessive page length.

## 12.3 Button Hierarchy

Follow existing RevOS conventions for:

- Primary actions: Generate, Save, Approve.
- Secondary actions: Edit, Review, Refresh.
- Destructive or potentially irreversible actions: Delete, Replace, Discard.

Regeneration and replacement of approved information should require explicit confirmation.

## 12.4 Loading, Error and Empty States

All AI-powered operations should have consistent states.

**Loading**
- Display progress feedback.
- Identify the operation being performed.
- Prevent duplicate submissions.

**Success**
- Confirm completion.
- Present generated content for review.
- Do not automatically approve it.

**Error**
- Display a concise, understandable error message.
- Preserve previously saved content.
- Allow retry where appropriate.

**Empty State**
- Explain what information is expected.
- Provide the appropriate next action.
- Avoid presenting an empty card without context.

---

# 13. Responsive Design

The enhanced interface should follow the existing responsive behavior of RevOS.

Key requirements:

- Retain the horizontal tab bar and existing responsive navigation behavior.
- Allow profile sections to collapse.
- Use stacked cards on narrow screens.
- Avoid horizontal overflow in SWOT panels and comparison tables.
- Preserve readability of evidence indicators and status labels.
- Ensure all actions remain accessible on mobile layouts.

No separate mobile-specific application design is required.

---

# 14. User Workflow Summary

The intended user experience is:

**Step 1 — Establish Our Company Profile**
- Enter company name, official website, and company overview.
- Trigger AI Autofill.
- Review and refine generated company information.
- Save and optionally approve the profile.

**Step 2 — Establish Our Solution Profile**
- Enter solution name, category, description, and target industry/customer segment.
- Trigger AI Autofill.
- Review and refine generated solution information.
- Save and optionally approve the profile.

**Step 3 — Discover the Competitive Landscape**
- Use the existing AI Discover Landscape feature.
- Gemini identifies relevant competitors and alternatives.
- Our Company and Our Solution are excluded from competitor results.
- Review ambiguous matches if any are flagged.

**Step 4 — Develop Competitor Intelligence**
- Review and update competitor profiles.
- Maintain supporting evidence.
- Identify information gaps.

**Step 5 — Conduct Competitive Comparison**
- Compare our company and solution separately against competitors.
- Review customer priorities, comparative scores, and evidence coverage.

**Step 6 — Generate Competitive SWOT**
- Review the available input readiness.
- Generate the Competitive SWOT.
- Review, edit, and save findings.

**Step 7 — Develop Battlecards and Competitive Win Strategy**
- Use the enhanced competitive intelligence and SWOT findings.
- Generate or refresh battlecards and Competitive Win Strategy.
- Review the recommendations and evidence requirements.

**Step 8 — Integrate with Pipeline Assessment**
- The existing Pipeline Assessment reasoning process conditionally incorporates valid, current Competitive Intelligence outputs.
- The overall Pipeline Assessment remains responsible for the final Winning Strategy and Recommended Actions.

This is the intended analytical sequence, not a mandatory linear navigation lock. Users may continue using existing functionality where inputs are incomplete, subject to existing validation and entitlement rules.

---

# 15. Scope Boundaries

The following are included in this UI/UX enhancement:

- Our Company Profile section.
- Our Solution Profile section.
- AI Autofill interactions for both profiles.
- Profile editing, saving, review, and approval.
- Profile evidence and provenance indicators.
- AI Discover Landscape exclusion behavior and ambiguous-match handling.
- Clearer company-level and solution-level comparison presentation.
- Competitive SWOT section within the existing Competitive Win Strategy page.
- SWOT finding review and editing.
- SWOT generation and refresh interactions.
- Enhanced Competitive Win Strategy input and output presentation.
- Staleness and dependency indicators.
- Responsive layout and consistent interaction states.

The following are explicitly excluded:

- A sixth Competitive Intelligence page.
- A separate Competitive SWOT engine.
- A new application-level navigation system.
- A new visual theme.
- Rebuilding existing competitor profiles, comparison, battlecards, or strategy workflows.
- Continuous competitor monitoring.
- Paid external competitor intelligence integrations.
- Automated competitor pricing surveillance.
- Autonomous verification of all company or competitor claims.
- Changes to the existing account entitlement model.
- Changes to the existing AI credit accounting model.
- Replacement of the existing Pipeline Assessment reasoning process.

---

# 16. UI/UX Acceptance Criteria

The enhancement will be considered UI/UX complete when the following conditions are satisfied.

| ID | Acceptance Criterion |
|---|---|
| UX-01 | The existing five horizontal tabs remain unchanged. |
| UX-02 | Our Company Profile is accessible within the existing Competitive Landscape page. |
| UX-03 | Our Solution Profile is accessible within the existing Competitive Landscape page. |
| UX-04 | Company AI Autofill is unavailable until all three mandatory inputs are valid. |
| UX-05 | Solution AI Autofill is unavailable until all four mandatory inputs are valid. |
| UX-06 | Both generated profiles are editable and can be saved. |
| UX-07 | AI-generated information is not automatically approved. |
| UX-08 | Regeneration does not silently overwrite approved content. |
| UX-09 | Evidence provenance and information status are distinguishable. |
| UX-10 | AI Discover Landscape excludes Our Company and Our Solution from competitor results. |
| UX-11 | Ambiguous own-company or own-solution matches are flagged for review. |
| UX-12 | Company-level and solution-level comparisons are visually distinct. |
| UX-13 | Existing comparison calculations and scoring methodology are retained. |
| UX-14 | Competitive SWOT is accessible within the existing Competitive Win Strategy page. |
| UX-15 | Competitive SWOT presents Strengths, Weaknesses, Opportunities, and Threats. |
| UX-16 | SWOT findings can be inspected and reviewed. |
| UX-17 | SWOT findings can be refreshed without silently overwriting approved results. |
| UX-18 | Competitive Win Strategy incorporates the new company, solution, and SWOT information. |
| UX-19 | Upstream changes produce appropriate Requires Update indicators. |
| UX-20 | Partial and insufficient information are clearly represented. |
| UX-21 | Existing activation and account entitlement behavior is retained. |
| UX-22 | Existing Pipeline Assessment remains the owner of the overall Winning Strategy. |
| UX-23 | All enhancements follow the existing RevOS visual and interaction conventions. |
| UX-24 | Existing functionality remains intact and usable. |

---

# 17. Stage 3B Completion and Next Stage

Stage 3B establishes the UI/UX design baseline for the Company, Solution & Competitive SWOT enhancement.

The design preserves the existing Competitive Intelligence workspace and its five-page navigation while introducing the necessary profile, evidence, comparison, and SWOT interfaces.

No implementation or code changes are included in this stage.

The next deliverable under the frozen roadmap is:

**Stage 4 — Gemini Reasoning Strategy & Prompt Specification V1.0**

This stage will define how Gemini should:

1. Generate Our Company Profile.
2. Generate Our Solution Profile.
3. Discover competitors while excluding Our Company and Our Solution.
4. Evaluate company-level and solution-level competitive capabilities.
5. Generate evidence-based Competitive SWOT findings.
6. Incorporate the enhanced intelligence into Competitive Win Strategy.
7. Preserve evidence provenance, confidence, uncertainty, and anti-hallucination controls.

The Stage 4 design must build on the completed Stages 1, 2, 3A, and 3B without changing the frozen roadmap or unnecessarily expanding the implementation scope.