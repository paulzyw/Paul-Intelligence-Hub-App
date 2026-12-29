# RevOS Pipeline Assessment
# Competitive Intelligence & Battlecard
# UI/UX Design Specification V1.0

**Stage:** 4 – UI/UX Design Specification  
**Product:** RevOS Pipeline Assessment  
**Document Status:** Design Specification  
**Version:** 1.0

---

# 1. Design Objectives and Principles

## 1.1 Purpose

This document defines the user interface, page layouts, navigation, interaction patterns, visual components, information presentation, and user experience requirements for the Competitive Intelligence & Battlecard capability embedded within RevOS Pipeline Assessment.

The design covers:

1. Opportunity-level Competitive Intelligence activation.
2. Subscription eligibility and access states.
3. Competitive Landscape.
4. Competitor Profiles.
5. Competitive Comparison.
6. Battlecards.
7. Competitive Win Strategy.
8. Evidence presentation and management.
9. Analysis lifecycle and review states.
10. Integration with the existing Pipeline Assessment experience.

The objective is to make competitive analysis intuitive, structured, and actionable without introducing unnecessary complexity.

## 1.2 Core UX Principles

| Principle | Design Requirement |
|---|---|
| Native Pipeline Assessment experience | Follow the existing Pipeline Assessment visual style and interaction conventions. |
| Opportunity-centric | Keep the user within the context of the selected opportunity. |
| Progressive disclosure | Present the feature activation control before exposing the detailed workspace. |
| Five-page horizontal navigation | Use one horizontal tab bar for the five Competitive Intelligence pages. |
| Evidence transparency | Make the source and reliability of competitive information visible. |
| Action-oriented | Help users translate competitive findings into practical sales actions. |
| Consistent AI experience | Reuse existing RevOS AI generation, loading, review, and approval interaction patterns. |
| Minimal complexity | Avoid unnecessary dialogs, nested navigation, duplicate information, and excessive controls. |
| Responsive usability | Maintain usability across desktop, tablet, and smaller screens while preserving the horizontal tab navigation concept. |

## 1.3 Visual Consistency Requirement

The Competitive Intelligence workspace must strictly maintain the existing Pipeline Assessment UI style.

Reuse the existing:

- Color scheme;
- Typography;
- Page backgrounds;
- Cards and panels;
- Buttons and form controls;
- Borders and dividers;
- Spacing and layout conventions;
- Icons and status indicators;
- Charts and data visualization styles;
- AI interaction patterns;
- Modal and confirmation dialog styles.

Do not introduce a new visual theme.

Do not redesign the existing Pipeline Assessment interface.

Do not create a separate application-level navigation framework.

The Competitive Intelligence section should look and behave like another integrated capability within Pipeline Assessment.

---

# 2. Overall Navigation and Workspace Structure

## 2.1 Entry Point

Competitive Intelligence is accessed from within an existing Pipeline Assessment opportunity.

It must not appear as a separate top-level RevOS engine or independent application module.

Within Pipeline Assessment, it appears as a dedicated collapsible section.

## 2.2 Opportunity-Level Collapsible Section

The Competitive Intelligence section is initially collapsed.

Its header should display:

**Competitive Intelligence & Battlecard**

Suggested supporting description:

*Analyze competitors, evaluate competitive positioning, develop battlecards, and strengthen your opportunity win strategy.*

The header should also display an appropriate lifecycle indicator, such as:

- Not Selected;
- Selected – Not Started;
- In Progress;
- Completed;
- Requires Update.

The header should use the existing Pipeline Assessment section-header style.

### Expanded State

When the user expands the section, display:

1. A concise feature introduction.
2. An activation control.
3. Current activation and entitlement information, where relevant.
4. A brief explanation of the workspace when activated.

The activation checkbox must use the exact label:

**Use Competitive Intelligence for this opportunity**

Below it, display a concise explanation:

*When enabled, Competitive Intelligence analysis can be incorporated into Pipeline Assessment's AI-generated Winning Strategy and Recommended Actions.*

The interface should make clear that activating the feature does not automatically mean that the analysis is complete.

## 2.3 Activation and Access States

The interface must support the following scenarios.

### State A – Eligible Account, Not Activated

Display the unchecked activation checkbox.

The user may select it to activate Competitive Intelligence for the opportunity.

Once selected:

- Save the activation state.
- Make the five-page workspace accessible.
- Display the horizontal tab bar and default to Competitive Landscape.
- Set analysis status to Not Started if no substantive analysis exists.

### State B – Eligible Account, Activated

Display the checked activation checkbox.

Show the five-page workspace underneath the activation area.

The workspace should remain accessible when the user returns to the opportunity.

### State C – Free Account

Free accounts are not eligible.

Display the feature introduction, followed by an upgrade-oriented explanation.

Suggested message:

*Competitive Intelligence is an advanced Pipeline Assessment capability available with Paid, Super Paid, and Enterprise accounts.*

The activation checkbox must be disabled or replaced with the existing RevOS upgrade action.

If the existing RevOS interface provides an upgrade pathway, reuse it.

Do not create a separate pricing or checkout workflow.

No Competitive Intelligence workspace access or AI processing should be provided to Free accounts.

### State D – Previously Activated but Now Ineligible

If a previously eligible account loses entitlement:

- Preserve the saved Competitive Intelligence records.
- Display an access restriction message.
- Do not allow entry into the five-page workspace or new AI processing.
- Do not delete saved information.

Suggested message:

*Your current subscription does not include access to Competitive Intelligence. Previously saved analysis is retained, but this feature is currently unavailable.*

Any historical-data viewing or export behavior must follow the broader RevOS account-access policy.

### State E – Deactivated Opportunity with Existing Data

If the user unchecks the activation checkbox:

- Collapse or hide the five-page workspace.
- Preserve all saved records.
- Show the section as Not Selected.
- Exclude Competitive Intelligence from future integrated reasoning.

Do not delete data.

If the user activates the feature again, restore access to the saved analysis.

## 2.4 Workspace Navigation

Once activated, display one horizontal tab bar at the top of the Competitive Intelligence workspace.

The five tabs must appear in this order:

1. Competitive Landscape
2. Competitor Profiles
3. Competitive Comparison
4. Battlecards
5. Competitive Win Strategy

The tab bar must:

- Remain within the Competitive Intelligence section.
- Use the existing Pipeline Assessment tab/navigation visual style.
- Clearly identify the active tab.
- Display a compact status indicator where useful.
- Preserve the selected opportunity context.
- Avoid navigating the user away from Pipeline Assessment.

Clicking a tab should display the corresponding page inside the same workspace.

Do not introduce additional top-level navigation for individual pages.

## 2.5 Workspace Header

Below the activation control and above the horizontal tabs, display a compact workspace header.

Suggested content:

**Competitive Intelligence Workspace**

- Opportunity name;
- Customer name;
- Overall analysis status;
- Last updated timestamp, where available.

The opportunity and customer information should be inherited from the existing Pipeline Assessment context.

Do not duplicate a full opportunity information panel.

---

# 3. Shared UI Components and Interaction Standards

The five pages should use a consistent set of reusable components.

## 3.1 Section Cards

Use the existing Pipeline Assessment card style to group related information.

Each card should have:

- Clear title;
- Optional short description;
- Relevant content;
- Contextual actions;
- Optional status indicator.

Avoid placing every individual data field in a separate card.

Group logically related information to keep the interface compact.

## 3.2 Status Indicators

Use existing RevOS status badges or equivalent components.

The following lifecycle states must be supported:

| Status | UI Meaning |
|---|---|
| Not Started | No substantive analysis yet |
| In Progress | Analysis is underway |
| Completed | Analysis has reached the defined completion state |
| Requires Update | Existing analysis may be outdated |

Activation status must be displayed separately from analysis lifecycle status.

AI content review status should also remain separate:

- AI Generated;
- User Reviewed;
- User Approved.

Do not overload one status badge with multiple meanings.

## 3.3 Evidence Indicators

Evidence classifications should be visually identifiable throughout the workspace.

Use consistent badges or labels for:

- Verified Evidence;
- User-Provided Information;
- AI-Generated Hypothesis;
- Unverified Information;
- Unknown / Insufficient Information.

The interface must not visually imply that an AI-generated hypothesis is verified information.

Evidence indicators should be compact and should not dominate the page.

## 3.4 Confidence Indicators

Where confidence is relevant, display the Stage 2 confidence scale.

| Value | Label |
|---|---|
| 5 | Very High |
| 4 | High |
| 3 | Moderate |
| 2 | Low |
| 1 | Very Low |
| — | Unknown |

A compact badge, label, or existing RevOS confidence visualization may be used.

Do not represent Unknown as zero.

## 3.5 AI Action Controls

Reuse existing RevOS AI interaction patterns.

Typical actions may include:

- Generate with AI;
- Analyze with AI;
- Regenerate;
- Review;
- Approve;
- Edit;
- Save.

AI generation actions should clearly communicate their scope.

For example:

- Generate Competitor Profile;
- Generate Competitive Comparison;
- Generate Battlecard;
- Generate Competitive Win Strategy.

Avoid ambiguous buttons such as simply "Run AI" when a more descriptive action is possible.

## 3.6 Empty States

Each page should have a useful empty state.

An empty state should:

1. Explain what information belongs on the page.
2. Identify the next useful action.
3. Provide a relevant entry or AI-assisted action where appropriate.

Avoid showing empty charts or blank tables without explanation.

## 3.7 Confirmation and Error States

Use existing RevOS confirmation dialogs and notification patterns.

Confirmation should be required for consequential actions such as:

- Deactivating Competitive Intelligence;
- Regenerating content that will replace current content;
- Deleting user-created records, where deletion is supported.

Ordinary navigation and saving should not require unnecessary confirmation.

Error messages should explain the issue and provide a practical next step.

---

# 4. Page 1 – Competitive Landscape

## 4.1 Page Objective

Enable users to identify and organize all relevant competitors and competing alternatives within the opportunity.

This page establishes the competitive environment used by the remaining four pages.

## 4.2 Page Layout

Recommended layout:

```text
+------------------------------------------------------------+
| Competitive Intelligence Workspace                        |
| [Opportunity] [Customer] [Analysis Status]                  |
+------------------------------------------------------------+
| Landscape | Profiles | Comparison | Battlecards | Win Strategy |
+------------------------------------------------------------+
| Competitive Landscape                                      |
| Identify competitors and competing alternatives.           |
|                                                            |
| [ + Add Competitor ]              [ Analyze Landscape AI ] |
|                                                            |
| Competitive Overview                                       |
| [Total Competitors] [Direct] [Indirect] [Other Alternatives]|
|                                                            |
| Competitor Landscape Table                                 |
|                                                            |
| Name | Type | Position | Intelligence Status | Actions     |
|                                                            |
| ...                                                        |
|                                                            |
| Landscape Insights                                         |
| [AI-generated summary and key observations]                |
+------------------------------------------------------------+
```

## 4.3 Competitive Overview Cards

At the top of the page, display compact summary cards:

- Total identified competitors and alternatives;
- Direct competitors;
- Indirect competitors;
- Other alternatives, including incumbents and status quo.

These cards should provide a quick overview of the competitive environment.

Do not use excessive decorative charts.

## 4.4 Competitor Landscape Table

The main table should contain:

| Column | Description |
|---|---|
| Competitor / Alternative | Name |
| Type | Direct, indirect, incumbent, alternative technology, internal development, status quo |
| Competitive Position | Short description of its role |
| Intelligence Status | Comprehensive, Substantial, Partial, Limited, Insufficient |
| Last Updated | Most recent update |
| Actions | View/Edit/Remove, subject to existing permissions |

The competitor type should be represented with compact labels or badges.

The table should support:

- Adding a competitor;
- Editing a competitor;
- Viewing its profile;
- Removing an entry where permitted;
- Navigating to the relevant competitor profile.

## 4.5 Add Competitor Interaction

Clicking **Add Competitor** should open an existing-style modal or inline form.

Required fields:

- Competitor or alternative name;
- Competitor type.

Optional fields:

- Short description;
- Competitive position;
- Additional notes.

The user should be able to save an initial competitor entry without completing a full competitor profile.

## 4.6 AI Landscape Analysis

Provide an action:

**Analyze Landscape with AI**

The AI may help:

- Organize existing competitor entries;
- Identify potential gaps in the landscape;
- Summarize the competitive environment;
- Suggest relevant competitor categories for further investigation.

AI must not autonomously invent specific competitors or present speculative competitors as confirmed market participants.

Any proposed additions must be clearly labelled as suggestions and require user confirmation before becoming saved competitor records.

## 4.7 Landscape Insights Panel

Display a concise AI-generated summary containing:

- Overall competitive situation;
- Important competitor categories;
- Major known competitive threats;
- Areas requiring further investigation.

Include evidence and confidence indicators where relevant.

## 4.8 Empty State

Suggested message:

*No competitors or alternatives have been identified for this opportunity yet. Add the relevant competitors, incumbent solutions, or alternative approaches to begin your competitive analysis.*

Primary action:

**Add Competitor**

Secondary action:

**Get AI Assistance**

---

# 5. Page 2 – Competitor Profiles

## 5.1 Page Objective

Develop structured competitor intelligence profiles using user-provided information, supporting evidence, and AI-assisted analysis.

Each competitor should have an individual profile.

## 5.2 Page Layout

Recommended structure:

```text
+------------------------------------------------------------+
| Competitor Profiles                                        |
| Build structured intelligence about each competitor.       |
|                                                            |
| Competitor Selector                                        |
| [ Competitor A v ]                         [ + Add Profile ]|
|                                                            |
| +----------------------+---------------------------------+ |
| | Profile Navigation  | Competitor Information          | |
| |                      |                                 | |
| | Company Positioning  | Company & Market Positioning    | |
| | Products & Solutions |                                 | |
| | Industry Expertise   | Information fields               | |
| | Technical Capability |                                 | |
| | Delivery Capability  |                                 | |
| | Commercial Position  | Evidence                         | |
| | Service & Support    |                                 | |
| | Customer Relationship| [Edit] [Save] [Generate with AI] | |
| | Business Value       |                                 | |
| | Strategic Position   |                                 | |
| +----------------------+---------------------------------+ |
|                                                            |
| Overall Competitor Profile Assessment                      |
| [AI-generated summary]                                     |
+------------------------------------------------------------+
```

The left-side profile navigation is internal to Page 2. It must not be confused with the main five-tab horizontal navigation.

## 5.3 Competitor Selector

Provide a dropdown or compact selector to switch between competitors already registered in Page 1.

When a competitor is selected, load its profile.

Provide a clear action to add a competitor if required.

## 5.4 Profile Sections

Each profile should organize information into the ten approved analytical dimensions.

### A. Company and Market Positioning
- Company overview;
- Market position;
- Target customer segments;
- Geographic presence;
- Relevant competitive positioning.

### B. Products and Solutions
- Main products;
- Solution capabilities;
- Relevant functionality;
- Product maturity;
- Known limitations.

### C. Industry and Domain Expertise
- Relevant industry experience;
- Domain specialization;
- Industry-specific references;
- Regulatory or operational knowledge.

### D. Technical Competence
- Technical architecture;
- Technology capabilities;
- Integration;
- Scalability;
- Performance;
- Security, where relevant.

### E. Implementation and Delivery
- Implementation approach;
- Project delivery capability;
- Deployment model;
- Implementation complexity;
- Support for transformation.

### F. Commercial Positioning
- Pricing approach, if known;
- Commercial model;
- Contractual flexibility;
- Total cost considerations;
- Known commercial differentiation.

Do not infer competitor pricing or commercial terms without supporting information.

### G. Service and Support
- Support model;
- Service availability;
- Maintenance;
- Customer success;
- Technical support.

### H. Customer Relationship
- Existing relationship;
- Incumbency;
- Customer familiarity;
- Known customer satisfaction;
- Switching considerations.

### I. Business Value Proposition
- Claimed business benefits;
- Quantified outcomes, if supported;
- Productivity and cost benefits;
- Financial value proposition.

### J. Strategic Positioning
- Market strategy;
- Product direction;
- Strategic partnerships;
- Long-term positioning;
- Potential strategic advantages.

## 5.5 Information Presentation

Each section should support:

- Editable information;
- Evidence references;
- Evidence classification;
- Source information;
- Confidence where applicable;
- Last updated information.

Use expandable sections or grouped panels to avoid overwhelming the user with all ten dimensions simultaneously.

The interface should clearly identify incomplete sections.

## 5.6 AI-Assisted Profile Development

Provide two levels of AI assistance.

**Section-level generation**

Allows the user to generate or improve an individual profile section.

Example:

**Generate Technical Capability Analysis**

**Overall profile generation**

Allows the user to generate a consolidated competitor profile based on the available information.

Example:

**Generate Competitor Profile with AI**

AI must use existing profile information and supporting evidence.

It must not fill missing information with fabricated facts.

Where information is unavailable, the AI should identify the information gap and recommend how to validate it.

## 5.7 Profile Completeness

Display an overall intelligence completeness indicator:

- Comprehensive;
- Substantial;
- Partial;
- Limited;
- Insufficient.

This indicator describes information completeness, not competitor capability strength.

Do not use a high completeness indicator to imply that the competitor is strong.

## 5.8 Empty State

Suggested message:

*Select a competitor from the landscape to develop its intelligence profile. You can enter information manually or use AI assistance to structure and analyze available information.*

---

# 6. Page 3 – Competitive Comparison

## 6.1 Page Objective

Evaluate our solution against competitors using customer-specific requirements, priorities, and evidence.

This page is the primary quantitative and qualitative comparison interface.

## 6.2 Page Layout

Recommended structure:

```text
+------------------------------------------------------------+
| Competitive Comparison                                     |
| Evaluate our solution against customer priorities.         |
|                                                            |
| Comparison Context                                         |
| [Customer] [Opportunity] [Solution]                         |
|                                                            |
| Customer Priorities                                        |
| [Manage Priorities]                                        |
|                                                            |
| Competitive Comparison Matrix                              |
|                                                            |
| Criteria | Priority | Weight | Our Solution | Competitor A |
|          |          |        |              | Competitor B |
|                                                            |
| Comparative Score Summary                                  |
| [Our Solution] [Competitor A] [Competitor B]               |
|                                                            |
| Competitive Advantage / Disadvantage                       |
| [Key findings]                                             |
|                                                            |
| Evidence Coverage and Confidence                           |
| [Coverage indicators and information gaps]                 |
|                                                            |
| [Generate Comparison with AI]                              |
+------------------------------------------------------------+
```

## 6.3 Comparison Context

Display a compact context header with:

- Customer;
- Opportunity;
- Our solution;
- Selected competitors.

These values should be inherited where possible.

Do not ask the user to re-enter information already available in Pipeline Assessment.

## 6.4 Customer Priority Configuration

Provide an action:

**Manage Customer Priorities**

The user should be able to:

- Review comparison criteria;
- Set priority scores from 1–5;
- Adjust relative weights where supported;
- Add relevant customer-specific criteria where permitted by the approved methodology.

The interface should explain that customer priority determines the importance of a criterion in the comparison.

Suggested priority labels:

| Score | Priority |
|---|---|
| 5 | Critical |
| 4 | Very Important |
| 3 | Important |
| 2 | Moderate |
| 1 | Low |

Criterion weights must be normalized consistently.

## 6.5 Competitive Comparison Matrix

The comparison matrix should support our solution and multiple competitors.

Recommended columns:

| Column | Description |
|---|---|
| Evaluation Criterion | Capability or requirement |
| Customer Priority | Priority 1–5 |
| Weight | Normalized weight |
| Our Solution | Capability score |
| Competitor A | Capability score |
| Competitor B | Capability score |
| Evidence | Supporting information |
| Analysis | Comparative interpretation |

The matrix should be scrollable horizontally when necessary.

Use consistent visual indicators for the five capability scores.

The scoring scale:

- 5 – Exceptional;
- 4 – Strong;
- 3 – Adequate;
- 2 – Limited;
- 1 – Weak;
- N/A – Not Applicable;
- Unknown – Insufficient Information.

Unknown and N/A must have distinct visual treatments.

Neither should be represented as a numerical zero.

## 6.6 Comparison Score Summary

Display a compact summary for our solution and each selected competitor.

The comparison should use the approved weighted scoring formula:

**Weighted Score = Σ (Normalized Criterion Weight × Capability Score / 5)**

Scores are presented on a 0–100 scale.

The interface must communicate that the score is based on available applicable information.

Where some criteria are unknown, show the evidence coverage and relevant limitations.

Do not present a provisional score as fully reliable without explaining its coverage.

## 6.7 Comparative Advantage Visualization

Provide a clear visualization of relative competitive positioning.

Recommended presentation:

- Our solution's overall weighted score;
- Each competitor's overall weighted score;
- Relative score differences;
- Important customer-priority advantages and disadvantages.

A horizontal bar chart or compact comparison chart may be used, consistent with existing RevOS chart conventions.

Avoid overly complicated radar charts or multiple overlapping visualizations.

The chart should be supported by a detailed comparison matrix rather than replacing it.

## 6.8 Differentiation Analysis

Display a dedicated section with three groups:

**Competitive Advantages**
- Criteria where our solution has a meaningful advantage.

**Competitive Disadvantages**
- Criteria where a competitor has a meaningful advantage.

**Competitive Parity**
- Criteria where the solutions are broadly comparable.

Prioritize findings using:

- Customer importance;
- Magnitude of competitive difference;
- Evidence quality;
- Demonstrability;
- Relevance to the purchase decision.

## 6.9 Evidence Coverage and Confidence

Display:

- Overall evidence coverage;
- Coverage by competitor where appropriate;
- Major information gaps;
- Confidence in key comparative findings.

Evidence coverage should follow the approved weighted-criteria methodology.

A high coverage percentage must not be interpreted as proof that all information is independently verified.

## 6.10 AI Comparison Generation

Provide:

**Generate Competitive Comparison with AI**

AI should:

1. Evaluate available competitor profiles.
2. Consider customer requirements and priorities.
3. Assess our solution and competing alternatives consistently.
4. Apply the approved scoring methodology.
5. Identify missing information.
6. Generate comparative findings.
7. Explain key competitive advantages and disadvantages.

The user must be able to review the generated comparison and edit relevant information.

AI must not assign definitive ratings where evidence is insufficient.

## 6.11 Empty State

Suggested message:

*Build your customer-priority comparison by evaluating our solution against the identified competitors. Competitor profiles and supporting evidence will improve the quality of the analysis.*

Primary action:

**Set Customer Priorities**

Secondary action:

**Generate Comparison with AI**

---

# 7. Page 4 – Battlecards

## 7.1 Page Objective

Translate competitor intelligence and comparative findings into practical, customer-facing competitive selling guidance.

Battlecards should help sales professionals prepare for competitor objections, communicate differentiation, and respond effectively during customer interactions.

## 7.2 Page Layout

Recommended structure:

```text
+------------------------------------------------------------+
| Battlecards                                                |
| Prepare competitive responses and customer-facing messages.|
|                                                            |
| Competitor Selector                                        |
| [ Competitor A v ]                      [ Generate Battlecard]|
|                                                            |
| +--------------------------------------------------------+ |
| | Competitor Overview                                    | |
| | Key competitive positioning                            | |
| +--------------------------------------------------------+ |
|                                                            |
| +---------------------------+----------------------------+ |
| | Competitor Strengths      | Competitor Vulnerabilities | |
| +---------------------------+----------------------------+ |
|                                                            |
| +---------------------------+----------------------------+ |
| | Our Competitive Advantages| Likely Competitor Arguments| |
| +---------------------------+----------------------------+ |
|                                                            |
| +--------------------------------------------------------+ |
| | Recommended Counterarguments                           | |
| +--------------------------------------------------------+ |
|                                                            |
| +--------------------------------------------------------+ |
| | Customer-Facing Messages                                | |
| +--------------------------------------------------------+ |
|                                                            |
| +---------------------------+----------------------------+ |
| | Discovery Questions       | Proof Points                | |
| +---------------------------+----------------------------+ |
|                                                            |
| +--------------------------------------------------------+ |
| | Recommended Sales Actions                               | |
| +--------------------------------------------------------+ |
+------------------------------------------------------------+
```

## 7.3 Competitor Selector

Provide a dropdown to select the competitor for whom the battlecard is being prepared.

A separate battlecard should be maintained for each relevant competitor.

If no competitors exist, direct the user back to Competitive Landscape.

## 7.4 Battlecard Sections

### A. Competitor Overview

Summarize:

- Competitor positioning;
- Relevant products or solutions;
- Customer relationship;
- Competitive role in the opportunity.

### B. Competitor Strengths

Display evidence-supported competitor strengths.

### C. Competitor Vulnerabilities

Display identified weaknesses or vulnerabilities.

Do not confuse missing information with an actual weakness.

### D. Our Competitive Advantages

Display the strongest customer-relevant differentiators supported by the comparison.

### E. Likely Competitor Arguments

Identify likely competitor claims or positioning.

Clearly distinguish evidence-supported observations from AI-generated hypotheses.

### F. Recommended Counterarguments

Provide practical responses supported by:

- Comparative findings;
- Customer requirements;
- Evidence;
- Value Engineering results, where relevant.

### G. Customer-Facing Messages

Provide concise messages that a sales professional can use in customer discussions.

The messages should be:

- Relevant to the customer;
- Focused on business value;
- Differentiated;
- Evidence-supported;
- Appropriate to the customer's decision criteria.

### H. Discovery and Challenge Questions

Provide questions that help sales professionals:

- Clarify customer priorities;
- Challenge competitor assumptions;
- Expose potential gaps;
- Validate competitor claims;
- Understand decision criteria.

### I. Proof Points

Display supporting evidence such as:

- Customer references;
- Documented performance results;
- Case studies;
- Technical documentation;
- Quantified business outcomes.

Only use proof points available in the evidence base.

### J. Recommended Sales Actions

Provide practical next steps.

Examples:

- Validate a competitor's claimed capability;
- Arrange a technical demonstration;
- Introduce a relevant customer reference;
- Quantify the financial impact;
- Address a specific implementation concern.

## 7.5 AI Battlecard Generation

Provide:

**Generate Battlecard with AI**

AI should use:

- Competitor profile;
- Competitive comparison;
- Evidence;
- Customer priorities;
- SWOT findings where relevant;
- Value Engineering outputs where relevant.

The battlecard must be customer- and opportunity-specific.

Avoid generic competitive selling advice.

## 7.6 Battlecard Presentation

The interface should be easy to scan during sales preparation.

Use grouped cards, short paragraphs, and concise bullet points.

Important customer-facing messages and recommended actions should receive clear visual emphasis.

Avoid presenting the battlecard as one long AI-generated text block.

## 7.7 Review and Approval

Allow the user to:

- Edit generated content;
- Mark content as reviewed;
- Approve content where the existing workflow supports approval.

Clearly distinguish AI Generated, User Reviewed, and User Approved.

---

# 8. Page 5 – Competitive Win Strategy

## 8.1 Page Objective

Synthesize the competitive intelligence findings into a focused competitive strategy for the opportunity.

This page should help users understand how to position against competitors and improve their probability of winning.

It is not a replacement for the overall Pipeline Assessment Winning Strategy.

## 8.2 Page Layout

Recommended structure:

```text
+------------------------------------------------------------+
| Competitive Win Strategy                                   |
| Define how to win against the identified competitors.      |
|                                                            |
| Competitive Situation                                      |
| [AI-generated strategic summary]                            |
|                                                            |
| Customer Priorities                                        |
| [Key decision criteria]                                    |
|                                                            |
| Competitive Threats                                        |
| [Threat priority and mitigation]                            |
|                                                            |
| Differentiation Priorities                                 |
| [Most important competitive advantages]                    |
|                                                            |
| Recommended Positioning                                    |
| [How to position our solution]                              |
|                                                            |
| Competitive Response Strategy                              |
| [How to respond to competitors]                             |
|                                                            |
| Risk Mitigation                                            |
| [Risks and actions]                                         |
|                                                            |
| Recommended Sales Actions                                  |
| [Prioritized actions]                                      |
|                                                            |
| Outstanding Intelligence Gaps                              |
| [Information requiring validation]                          |
|                                                            |
| [Generate Competitive Win Strategy with AI]                |
+------------------------------------------------------------+
```

## 8.3 Competitive Situation Summary

Provide an executive-style overview of:

- Competitive environment;
- Main competitors;
- Customer priorities;
- Our relative position;
- Main threats;
- Key differentiation opportunities.

This should be concise and suitable for sales and management review.

## 8.4 Competitive Threats

Display identified threats with:

- Threat category;
- Likelihood;
- Impact;
- Threat priority;
- Evidence confidence;
- Recommended mitigation.

Use the Stage 2 methodology:

**Threat Priority = Likelihood × Impact**

Priority categories:

- Low: 1–4;
- Moderate: 5–9;
- High: 10–16;
- Critical: 17–25.

Evidence confidence must be displayed separately.

A high threat score based on weak evidence must be identified as a hypothesis requiring validation.

## 8.5 Differentiation Priorities

Identify the most important competitive differentiators.

Each priority should communicate:

- Differentiation area;
- Customer importance;
- Competitive advantage;
- Supporting evidence;
- Business relevance;
- Recommended proof or demonstration.

Where Value Engineering information is available, quantified customer value may strengthen the differentiation narrative.

## 8.6 Recommended Positioning

Provide a concise strategic positioning statement explaining:

- Why our solution is relevant;
- Where it is differentiated;
- Which customer priorities it addresses;
- How to position it against competing alternatives.

Avoid generic product marketing language.

## 8.7 Competitive Response Strategy

Organize recommended competitive responses by competitor or threat.

For each relevant response, show:

- Competitive situation;
- Recommended response;
- Supporting argument;
- Evidence or proof point;
- Suggested customer engagement action.

## 8.8 Risk Mitigation

Present key competitive risks and their corresponding mitigation actions.

The interface should distinguish between:

- Identified threats;
- Unverified threats;
- Information gaps;
- Risks requiring management attention.

## 8.9 Recommended Sales Actions

Provide a prioritized action list.

Suggested fields:

| Field | Description |
|---|---|
| Action | Recommended sales action |
| Competitive Objective | What the action is intended to achieve |
| Priority | High, Medium, or Low |
| Related Competitor | Relevant competitor, if applicable |
| Supporting Evidence | Related evidence or finding |
| Status | Existing RevOS action status, if supported |

Do not introduce a separate project-management or task-management system.

Use existing RevOS action functionality where available.

## 8.10 Outstanding Intelligence Gaps

Display the most important unanswered questions.

Examples:

- Competitor implementation capability has not been validated.
- Customer perception of the incumbent remains unclear.
- Competitor pricing information is unavailable.
- A claimed technical advantage lacks supporting evidence.

Prioritize information gaps according to their potential impact on the opportunity decision.

## 8.11 AI Strategy Generation

Provide:

**Generate Competitive Win Strategy with AI**

AI should synthesize all relevant Competitive Intelligence findings.

The user should be able to review and edit the generated strategy.

The resulting Competitive Win Strategy should be available to the integrated Pipeline Assessment reasoning process when all entitlement, activation, authorization, and output-validity conditions are satisfied.

---

# 9. Evidence Management UI

## 9.1 Objective

Evidence must be accessible wherever users need to evaluate or validate a competitive finding.

It should not be confined to a separate evidence-management page.

## 9.2 Evidence Presentation

Use a consistent evidence indicator and expandable evidence details.

For example:

```text
Technical Capability: Strong

Evidence: Verified Evidence
Source: Technical documentation
Source Date: 2026-10
Confidence: High

[View Evidence]
```

The presentation should clearly separate:

- Finding;
- Evidence classification;
- Source;
- Verification status;
- Confidence.

## 9.3 Evidence Details Panel

Clicking **View Evidence** should display a compact detail panel or modal containing:

- Evidence title;
- Description;
- Evidence category;
- Source type;
- Source reference;
- Source date;
- Verification status;
- Confidence, where applicable;
- Related competitor or analytical finding.

## 9.4 Add Evidence Interaction

Where relevant, users should be able to add supporting evidence through the existing RevOS upload or data-entry conventions.

The interface should support:

- Manual evidence entry;
- Source reference entry;
- Document reference or attachment, where existing upload capabilities support it;
- Linking evidence to the relevant competitor or analysis.

Do not introduce a separate document management system.

## 9.5 Evidence Gap Indicators

Where information is missing, display a concise indication such as:

- Evidence Missing;
- Validation Required;
- Insufficient Information.

Provide a practical next step, such as adding evidence or reviewing the relevant profile.

---

# 10. Cross-Page Interaction and Workflow

## 10.1 Intended User Journey

The expected workflow is:

1. Open a Pipeline Assessment opportunity.
2. Expand Competitive Intelligence.
3. Review the feature description and entitlement.
4. Activate Competitive Intelligence.
5. Open Competitive Landscape.
6. Identify relevant competitors and alternatives.
7. Develop Competitor Profiles.
8. Perform Competitive Comparison.
9. Generate and review Battlecards.
10. Develop Competitive Win Strategy.
11. Return to the overall Pipeline Assessment reasoning process.
12. Generate or refresh the integrated Winning Strategy and Recommended Actions when desired.

This is the recommended workflow, not a mandatory linear navigation restriction.

Users should be able to revisit any page through the horizontal tab bar.

## 10.2 Cross-Page Navigation

Where useful, provide contextual links between pages.

Examples:

- Clicking a competitor in Competitive Landscape opens its profile.
- Clicking a competitor in Competitive Comparison opens its profile.
- Clicking a comparison finding in a Battlecard opens the relevant comparison context.
- Clicking an intelligence gap in Competitive Win Strategy opens the relevant profile or evidence area.

These interactions should preserve the current opportunity context.

## 10.3 Save Behavior

Use existing RevOS save conventions.

Where possible, preserve user work when switching tabs.

The user should not lose unsaved changes without a clear warning.

Avoid unnecessary save confirmation dialogs for every interaction.

## 10.4 Regeneration Behavior

When a user regenerates an AI output:

- Make the generation scope clear.
- Preserve existing content until replacement is successfully generated and saved.
- Provide an appropriate confirmation when existing user-edited content may be replaced.
- Update the relevant timestamps and lifecycle indicators.
- Identify downstream outputs that may require updates.

Do not silently overwrite reviewed or approved content.

---

# 11. Loading, Error, and Edge States

## 11.1 Loading States

Use the existing RevOS AI loading presentation.

Loading indicators should explain the current activity.

Examples:

- Analyzing competitor information;
- Evaluating competitive capabilities;
- Generating battlecard;
- Developing competitive win strategy.

Where practical, preserve the current page layout while processing.

## 11.2 AI Generation Failure

If generation fails:

- Preserve existing content.
- Display an understandable error.
- Allow the user to retry.
- Do not mark the analysis Completed if the required output was not successfully generated.

## 11.3 Insufficient Information

If the available evidence is insufficient:

- Display the information gaps.
- Avoid fabricated analysis.
- Allow the user to continue with available information.
- Identify conclusions that are provisional.

## 11.4 Requires Update State

When an upstream change makes an output stale:

- Display a Requires Update indicator.
- Identify the affected section.
- Explain briefly why an update is recommended.
- Provide an appropriate regenerate or review action.

Do not automatically discard previous results.

## 11.5 Entitlement Failure

If the account is no longer entitled:

- Prevent access to Competitive Intelligence operations.
- Display the existing upgrade or subscription-management pathway where appropriate.
- Preserve previously saved data.
- Do not initiate AI processing.

## 11.6 Activation Change During Use

If the user deactivates Competitive Intelligence:

- Ask for confirmation if appropriate.
- Save the deactivation state.
- Stop making the workspace available for new operations.
- Preserve all existing data.
- Ensure future integrated reasoning excludes the feature.

Do not delete the user's previous work.

---

# 12. Responsive Design Requirements

The Competitive Intelligence workspace should remain usable across desktop, tablet, and mobile screen sizes.

## 12.1 Desktop

Use the standard Pipeline Assessment content width and layout conventions.

The five tabs should display in one horizontal row.

Tables and comparison matrices should use available horizontal space.

## 12.2 Tablet

Maintain the horizontal tab navigation.

Where space is constrained, allow horizontal scrolling within the tab bar rather than replacing it with a different navigation system.

Comparison matrices may use horizontal scrolling.

## 12.3 Mobile

Maintain the horizontal tab concept.

Allow the tab bar to scroll horizontally.

Cards should stack vertically.

Wide tables should support horizontal scrolling or an appropriate compact presentation.

Do not hide important evidence classifications, scores, or confidence indicators.

The interface should prioritize usability rather than trying to display all comparison columns simultaneously.

---

# 13. UI/UX Scope Boundaries

The following are outside the V1 interface scope:

1. A separate Competitive Intelligence application.
2. A separate top-level RevOS navigation item.
3. A new visual theme.
4. A new application-wide navigation framework.
5. A standalone evidence-management module.
6. Complex competitor relationship network visualization.
7. Interactive market intelligence dashboards.
8. Automated external competitor news feeds.
9. Continuous competitor monitoring interfaces.
10. Advanced sales task-management features.
11. Complex collaborative editing or real-time multi-user co-authoring unless already supported by existing RevOS capabilities.

The objective is to provide a complete, practical competitive analysis workspace without introducing functionality beyond the approved V1 scope.

---

# 14. Stage 7 Implementation Requirements

This UI/UX specification defines the expected interface and behavior.

It does not prescribe exact React component names, file structures, database fields, or implementation details.

During Stage 7, Gemini must inspect the existing RevOS codebase and identify:

- Existing Pipeline Assessment page structure;
- Existing collapsible sections;
- Existing horizontal tab components;
- Existing card and panel components;
- Existing buttons, forms, modals, and confirmation dialogs;
- Existing AI generation interactions;
- Existing charts and data visualization components;
- Existing status badges;
- Existing responsive layout conventions;
- Existing entitlement and authorization integration;
- Existing opportunity context and data-loading patterns.

Gemini must reuse these components and conventions wherever practical.

Before implementation, Gemini must provide an implementation roadmap explaining:

1. Which existing components can be reused.
2. Which new UI components are genuinely necessary.
3. How the five pages will fit into the existing Pipeline Assessment section.
4. How activation and entitlement states will be presented.
5. How data and AI operations will be connected.
6. How responsive behavior will be handled.
7. How existing Pipeline Assessment functionality will be protected.

Gemini must wait for approval before modifying code.

---

# 15. Stage 4 Acceptance Criteria

Stage 4 is complete when the following requirements are satisfied.

| # | Acceptance Criterion |
|---|---|
| 1 | Competitive Intelligence is designed as an integrated collapsible section within Pipeline Assessment. |
| 2 | The section is initially collapsed. |
| 3 | The exact opportunity-level activation control is defined. |
| 4 | Free, eligible, downgraded, activated, and deactivated states are specified. |
| 5 | The five pages use one horizontal tab bar in the approved order. |
| 6 | Existing Pipeline Assessment visual design is preserved. |
| 7 | Competitive Landscape has a defined layout and interaction model. |
| 8 | Competitor Profiles has a defined layout and structured profile presentation. |
| 9 | Competitive Comparison has a defined comparison matrix, score presentation, and evidence coverage display. |
| 10 | Battlecards have a defined customer-facing information layout. |
| 11 | Competitive Win Strategy has a defined strategic synthesis layout. |
| 12 | Evidence classifications and confidence indicators are consistently presented. |
| 13 | Analysis lifecycle, activation, and AI review/approval statuses remain distinct. |
| 14 | AI generation, editing, saving, review, and regeneration interactions are defined. |
| 15 | Cross-page navigation and data dependencies are addressed. |
| 16 | Loading, error, insufficient-information, stale-output, and entitlement states are defined. |
| 17 | Responsive behavior preserves the horizontal tab navigation concept. |
| 18 | Stage 7 requires codebase inspection and approval of the implementation roadmap before code changes. |

---

# 16. Relationship to the Overall Development Roadmap

| Stage | Deliverable | Status |
|---|---|---|
| Stage 1 | Functional Architecture & Workflow Design Specification V1.0 | Completed |
| Stage 2 | Methodology & Analytical Framework Specification V1.0 | Completed |
| Stage 3 | Data Architecture, Evidence Management & Integration Specification V1.0 | Completed |
| Stage 4 | UI/UX Design Specification V1.0 | Completed |
| Stage 5 | AI Reasoning & Battlecard Generation Design | Pending |
| Stage 6 | Pipeline Assessment Intelligence Integration Design | Pending |
| Stage 7 | Implementation, Testing & Production Validation | Pending |

Stage 4 establishes the complete user experience and interface requirements.

Stage 5 will define the AI reasoning methodology, prompt architecture, generation workflows, structured output requirements, and validation rules.

Stage 6 will define how Competitive Intelligence outputs are incorporated into the existing Pipeline Assessment reasoning process.

Stage 7 will consolidate the approved designs into one implementation process, beginning with codebase inspection and a detailed implementation roadmap before any code changes.

---

**End of Document**

**Document:** RevOS Pipeline Assessment – Competitive Intelligence UI/UX Design Specification  
**Version:** 1.0  
**Stage:** 4 – UI/UX Design Specification