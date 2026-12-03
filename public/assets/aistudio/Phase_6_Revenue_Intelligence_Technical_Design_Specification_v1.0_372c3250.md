# RevOS Revenue Intelligence
## Technical Design Specification v1.0

**Program:** RevOS Revenue Intelligence — 7-Phase Development Program  
**Phase:** 6 of 7  
**Version:** 1.0  
**Status:** Proposed Technical Baseline — Physical Schema Verification Pending  
**Product Tier:** Super Paid and above  
**Technology Baseline:** React + Vite + TypeScript + Supabase + Gemini

---

# 1. Document Purpose

## 1.1 Objective

This document translates the Phase 1–5 Revenue Intelligence architecture and product design into a technical implementation specification.

It defines:

1. Frontend architecture and component structure.
2. Detailed UI design for every Revenue Intelligence screen.
3. User interactions and navigation behavior.
4. Logical backend service architecture.
5. Proposed API and Edge Function contracts.
6. Proposed physical data model and database responsibilities.
7. Analytical processing and Gemini reasoning implementation.
8. Security, authorization, entitlement, and tenant isolation.
9. Error handling, historical records, and observability.
10. Testing and implementation acceptance criteria.

The primary emphasis of this specification is the actual user experience and the detailed design of each UI.

The intention is that the frontend can subsequently be implemented screen by screen without requiring the development team to make major product-design decisions independently.

## 1.2 Relationship to Previous Phases

| Phase | Deliverable | Phase 6 dependency |
|---|---|---|
| Phase 1 | Master Architecture Specification | Establishes Revenue Intelligence positioning and boundaries. |
| Phase 2 | Data Foundation Specification | Establishes source ownership, relationships, and data foundations. |
| Phase 3 | Framework Specification | Establishes analytical methodology and intelligence domains. |
| Phase 4 | Analytical Model, Taxonomy & Reasoning Architecture | Establishes analytical processing, insight taxonomy, and AI reasoning. |
| Phase 5 | Technical Architecture & Data Model, Product Design Specification | Establishes product modules, conceptual data model, and user experience. |
| Phase 6 | Technical Design Specification | Defines implementation-level UI, service, data, and processing designs. |
| Phase 7 | Final implementation and validation phase | To be defined against the agreed implementation scope and Phase 6 completion. |

## 1.3 Existing Technical Baseline

The implementation should continue using the existing RevOS technology architecture:

| Layer | Technology |
|---|---|
| Frontend | React |
| Build system | Vite |
| Language | TypeScript |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Backend | Supabase Edge Functions |
| File storage | Supabase Storage, where required |
| AI reasoning | Gemini API through Edge Functions |

Revenue Intelligence should be added to the existing RevOS application.

It should not introduce a separate application, authentication system, or operational database.

## 1.4 Important Verification Status

The actual production repository and Supabase physical schema have not been inspected in this work session.

Consequently:

- Existing table names are not asserted.
- Existing Edge Function names are not asserted.
- Existing API routes are not asserted.
- Existing RLS policies are not asserted.
- Proposed database names in this document are design recommendations, not claims about existing production structures.

The proposed model must be mapped to the actual repository and schema before migrations or implementation.

This is a technical verification requirement, not a reason to postpone the UI and service design.

---

# 2. Technical Architecture Overview

## 2.1 Architecture Principles

The technical architecture must preserve five fundamental principles.

**1. Source engine ownership**

GTMOS, Lead Qualification, and Pipeline Assessment remain the authoritative owners of their respective operational records.

**2. Analytical separation**

Revenue Intelligence retrieves and analyzes source data but does not become a second owner of operational records.

**3. Deterministic calculations**

SQL or TypeScript services calculate metrics, conversions, cohorts, and analytical measurements.

Gemini interprets the calculated findings and generates evidence-grounded explanations and recommendations.

**4. Controlled AI reasoning**

Gemini cannot directly query unrestricted production data, modify operational records, or bypass authorization.

**5. Shared intelligence infrastructure**

The seven product modules use the same analysis orchestration, analytical processing, insight management, and recommendation services.

They are different user experiences over a shared intelligence platform.

## 2.2 Target Architecture

```text
                    REVOS FRONTEND
                           |
             +-------------+-------------+
             |                           |
             v                           v
      Existing RevOS UI           Revenue Intelligence UI
                                         |
                                         v
                             Revenue Intelligence Client
                                         |
                                         v
                              SUPABASE EDGE FUNCTIONS
                                         |
           +-----------------------------+-----------------------------+
           |                             |                             |
           v                             v                             v
     Access & Scope                Analysis Service              Insight Service
     Authorization                Orchestration                 Management
     Entitlement                         |
                                         v
                                DATA INTEGRATION LAYER
                                         |
                    +--------------------+--------------------+
                    |                    |                    |
                    v                    v                    v
                  GTMOS             LEAD QUALIFICATION   PIPELINE ASSESSMENT
                    |                    |                    |
                    +--------------------+--------------------+
                                         |
                                         v
                               ANALYTICAL PROCESSING
                                         |
                       +-----------------+-----------------+
                       |                                   |
                       v                                   v
               Deterministic Metrics                Pattern Detection
                       |                                   |
                       +-----------------+-----------------+
                                         |
                                         v
                                  GEMINI REASONING
                                         |
                                         v
                               OUTPUT VALIDATION
                                         |
                                         v
                              REVENUE INTELLIGENCE DB
                                         |
                 +-----------------------+-----------------------+
                 |                       |                       |
                 v                       v                       v
              Insights             Recommendations             History
                                         |
                                         v
                                  Actions & Outcomes
```

## 2.3 Service Responsibilities

| Service | Main responsibility |
|---|---|
| Access Service | Authentication, organization scope, role permissions, entitlement. |
| Analysis Orchestrator | Creates and coordinates analysis runs. |
| Data Integration Service | Retrieves authorized source-engine data. |
| Analytical Service | Calculates metrics and creates analytical findings. |
| Pattern Detection Service | Identifies trends, comparisons, and candidate patterns. |
| Gemini Reasoning Service | Interprets findings and generates insights and recommendations. |
| Output Validation Service | Validates model output, evidence references, and supported claims. |
| Insight Management Service | Persists, versions, retrieves, and updates insights. |
| Recommendation Service | Manages recommendations and their status. |
| Action & Outcome Service | Tracks improvement activities and observed results. |

These are logical service responsibilities. They do not require one Edge Function per service.

For the initial implementation, related responsibilities may be grouped into a small number of Edge Functions, provided the internal code remains modular.

---

# 3. Frontend Application Architecture

## 3.1 Frontend Integration

Revenue Intelligence should be introduced into the existing RevOS frontend as a dedicated feature area.

It should reuse existing:

- Application shell.
- Authentication context.
- Account and organization context.
- Navigation conventions.
- Design tokens.
- Shared UI components.
- Subscription entitlement state.
- Error and notification patterns.

The existing dashboard and three operational engines must remain unaffected.

## 3.2 Proposed Frontend Structure

The following is a proposed logical folder organization. It must be reconciled with the actual repository conventions before implementation.

```text
src/
|
+-- features/
|   |
|   +-- revenue-intelligence/
|       |
|       +-- pages/
|       |   +-- IntelligenceOverviewPage.tsx
|       |   +-- StrategicEffectivenessPage.tsx
|       |   +-- QualificationIntelligencePage.tsx
|       |   +-- PipelineIntelligencePage.tsx
|       |   +-- RevenueOutcomesPage.tsx
|       |   +-- CrossEngineInsightsPage.tsx
|       |   +-- RecommendationsActionsPage.tsx
|       |   +-- InsightDetailPage.tsx
|       |   +-- AnalysisHistoryPage.tsx
|       |
|       +-- components/
|       |   +-- IntelligencePageHeader.tsx
|       |   +-- AnalysisScopeBar.tsx
|       |   +-- AnalysisRunDialog.tsx
|       |   +-- AnalysisProgressPanel.tsx
|       |   +-- DataReadinessPanel.tsx
|       |   +-- IntelligenceKpiCard.tsx
|       |   +-- InsightCard.tsx
|       |   +-- InsightPriorityIndicator.tsx
|       |   +-- EvidencePanel.tsx
|       |   +-- RecommendationCard.tsx
|       |   +-- RecommendationDetailPanel.tsx
|       |   +-- LifecycleFunnel.tsx
|       |   +-- DomainHealthCard.tsx
|       |   +-- EmptyState.tsx
|       |   +-- ErrorState.tsx
|       |
|       +-- charts/
|       |   +-- ConversionTrendChart.tsx
|       |   +-- FunnelConversionChart.tsx
|       |   +-- PipelineDistributionChart.tsx
|       |   +-- WinLossChart.tsx
|       |   +-- RevenueTrendChart.tsx
|       |   +-- DimensionPerformanceChart.tsx
|       |
|       +-- services/
|       |   +-- revenueIntelligenceApi.ts
|       |   +-- analysisApi.ts
|       |   +-- insightApi.ts
|       |   +-- recommendationApi.ts
|       |
|       +-- hooks/
|       |   +-- useRevenueIntelligence.ts
|       |   +-- useAnalysisRun.ts
|       |   +-- useInsights.ts
|       |   +-- useRecommendations.ts
|       |
|       +-- types/
|       |   +-- revenueIntelligence.types.ts
|       |   +-- analysis.types.ts
|       |   +-- insight.types.ts
|       |   +-- recommendation.types.ts
|       |
|       +-- utils/
|           +-- formatMetrics.ts
|           +-- insightHelpers.ts
|           +-- scopeHelpers.ts
```

## 3.3 Frontend Design Rules

- Use TypeScript interfaces for all API responses.
- Keep API communication separate from visual components.
- Use shared components for repeated UI patterns.
- Keep chart components independent of analysis orchestration.
- Do not place Gemini API keys or privileged credentials in frontend code.
- Do not calculate authoritative business KPIs inside presentation components.
- Do not use frontend visibility as the sole entitlement or authorization mechanism.
- Preserve the existing RevOS component and styling conventions.

---

# 4. Global UI Design System

This section establishes the shared design rules for every Revenue Intelligence screen.

The goal is to create a coherent analytical workspace rather than a collection of unrelated dashboards.

## 4.1 Overall Visual Direction

Revenue Intelligence should feel like an advanced commercial intelligence workspace.

The design should be:

- Professional and analytical.
- Clean and information-rich without being visually crowded.
- Consistent with the existing RevOS brand.
- Focused on interpretation and decision-making rather than decorative charts.
- Clear about the distinction between performance, evidence, confidence, and risk.

It should not look like a generic CRM dashboard.

## 4.2 Page Layout

Recommended desktop content width: approximately 1,200–1,400 px, adapting to the existing RevOS application shell.

Recommended layout:

```text
+---------------------------------------------------------------+
| RevOS Header / Existing Application Navigation               |
+----------------------+----------------------------------------+
|                      |                                        |
| Revenue Intelligence | Page Header                            |
| Navigation           |                                        |
|                      | Analysis Scope Bar                      |
| Overview             |                                        |
| Strategic            | Main Content                           |
| Qualification       |                                        |
| Pipeline             |                                        |
| Outcomes             |                                        |
| Cross-Engine         |                                        |
| Recommendations      |                                        |
|                      |                                        |
|                      |                                        |
+----------------------+----------------------------------------+
```

The existing global navigation should not be duplicated.

Revenue Intelligence should appear as a section within the existing application navigation.

If the current RevOS navigation is already sidebar-based, the Revenue Intelligence submenu should follow that pattern.

## 4.3 Typography and Visual Hierarchy

| Element | Design recommendation |
|---|---|
| Page title | 24–28 px, semibold |
| Section title | 17–20 px, semibold |
| Card title | 14–16 px, semibold |
| Main KPI value | 26–32 px, semibold |
| Supporting metric | 13–14 px |
| Body text | 13–15 px |
| Metadata | 11–12 px |
| Chart labels | 11–12 px |

Use the existing RevOS typography and spacing tokens wherever available.

## 4.4 Color Semantics

Color should communicate meaning, not decoration.

| Meaning | Treatment |
|---|---|
| Positive performance | Green or existing positive semantic token |
| Negative performance | Red or existing negative semantic token |
| Warning / attention | Amber |
| Neutral / informational | Grey or neutral |
| AI-generated insight | Existing RevOS accent treatment |
| Selected / active | Existing primary accent |
| Disabled / unavailable | Muted neutral |

The design must not use color alone to convey priority or status. Always include a text label or icon.

## 4.5 Reusable UI Components

The following components should be standardized.

### Intelligence KPI Card

Contains:

- Metric name.
- Main value.
- Comparison or period change, if available.
- Small explanatory caption.
- Optional trend visualization.
- Data freshness indicator.

### Insight Card

Contains:

- Insight title.
- Domain label.
- Priority.
- Confidence.
- Evidence level.
- One- or two-sentence summary.
- Identified date.
- View Insight action.

### Data Readiness Card

Contains:

- Domain name.
- Readiness status.
- Available record count or coverage, where meaningful.
- Missing data explanation.
- Suggested next step.

### Evidence Reference

Contains:

- Evidence description.
- Source engine.
- Source record name or identifier.
- Relevant date.
- Link to the authorized source record.

### Recommendation Card

Contains:

- Recommendation title.
- Priority.
- Related insight.
- Expected impact.
- Status.
- Owner, if assigned.
- Review action.

### Analysis Status Indicator

Contains:

- Analysis status.
- Started time.
- Completed time, where available.
- Progress stage.
- Partial-completion information.

## 4.6 Responsive Behavior

Desktop is the primary analytical experience.

On smaller screens:

- Sidebar navigation collapses according to the existing RevOS responsive pattern.
- KPI cards stack into one or two columns.
- Filter bars wrap or move into a filter drawer.
- Multi-column analytical layouts become vertical.
- Tables become horizontally scrollable or use compact record cards.
- Charts retain readable labels and allow simplified legends.
- Insight detail panels become full-page views instead of narrow side panels.

The design must remain functional at tablet and mobile widths; no critical action should depend on hover.

---

# 5. Detailed UI Design — Screen 1: Intelligence Overview

## 5.1 Screen Purpose

This is the primary entry point to Revenue Intelligence.

The user should understand the overall state of revenue performance, the most important insights, and the next actions requiring attention.

## 5.2 Layout

```text
+------------------------------------------------------------------+
| Revenue Intelligence                           [Run Analysis]   |
| Understand performance and improve revenue outcomes              |
|                                                                  |
| [Period ▼] [Team ▼] [Segment ▼] [Strategy ▼] [More Filters]      |
+------------------------------------------------------------------+
|                                                                  |
| REVENUE INTELLIGENCE SNAPSHOT                                    |
|                                                                  |
| +-------------+ +-------------+ +-------------+ +-------------+ |
| | Revenue     | | GTM          | | Qualification| | Pipeline    | |
| | Performance | | Effectiveness| | Effectiveness| | Health      | |
| |             | |              | |              | |             | |
| |   Value     | |   Status     | |   Rate       | |   Status    | |
| |   Change    | |   Summary    | |   Change     | |   Summary   | |
| +-------------+ +-------------+ +-------------+ +-------------+ |
|                                                                  |
+------------------------------------------------------------------+
| REVENUE LIFECYCLE                                                |
|                                                                  |
| GTM Strategy → MQL → SQL → Opportunity → Pipeline → Outcome     |
|     ●           ●     ●       ●             ●          ●         |
|                                                                  |
| Domain readiness / coverage indicators                           |
+------------------------------------------------------------------+
|                                                                  |
| KEY INTELLIGENCE INSIGHTS                  PRIORITY ACTIONS       |
|                                                                  |
| +------------------------------------+    +--------------------+ |
| | High-priority insight              |    | Recommendation 01  | |
| | Title and explanation              |    | Action / priority  | |
| | Evidence / confidence              |    +--------------------+ |
| | [View Insight]                     |    | Recommendation 02  | |
| +------------------------------------+    +--------------------+ |
| | Another insight                    |    | [View All]          |
| +------------------------------------+                            |
|                                                                  |
+------------------------------------------------------------------+
| ANALYSIS ACTIVITY                                                |
| Latest analysis / previous analysis / data freshness             |
+------------------------------------------------------------------+
```

## 5.3 Detailed Components

### A. Header

Left:

- Page title: Revenue Intelligence.
- Description: Understand performance, identify weaknesses, and improve commercial outcomes.

Right:

- Primary button: Run Analysis.
- Secondary action: Analysis History.

### B. Global Scope Bar

Default selection:

- Period: Last 90 days, if supported by available data.
- Team: All authorized teams.
- Segment: All.
- Strategy: All.

The system must clearly distinguish the selected analytical period from the period in which an analysis was executed.

Changing the filters should refresh the displayed analytical results only when the corresponding data and analysis support that scope.

If a new analysis is required, the interface should explain that the current insights reflect the previous analysis scope.

### C. KPI Snapshot

Use four primary cards:

1. Revenue Performance.
2. GTM Effectiveness.
3. Qualification Effectiveness.
4. Pipeline Health.

A fifth or sixth card may be added when meaningful data exists:

- Open Critical Risks.
- Improvement Progress.

The cards should not force all indicators into numeric scores.

For example, GTM Effectiveness may display "Needs Attention" with a supporting explanation if no valid numeric score exists.

### D. Revenue Lifecycle

Display six stages:

1. GTM Strategy.
2. MQL.
3. SQL.
4. Opportunity.
5. Pipeline Assessment.
6. Commercial Outcome.

Each stage displays:

- Data availability.
- Relevant record count, where available.
- Readiness state.
- A click-through to the corresponding module.

Use a distinct visual treatment for incomplete relationships.

### E. Key Intelligence Insights

Default sorting:

1. Critical priority.
2. High priority.
3. Medium priority.
4. Low priority.

Within a priority level, sort by relevance and recency.

Each card should show the insight's evidence level and confidence independently.

### F. Priority Actions

Display up to three open recommendations.

Provide a link to the complete Recommendations & Actions workspace.

### G. Analysis Activity

Display:

- Last successful analysis.
- Latest analysis status.
- Domains covered.
- Any partial-completion warning.
- Data freshness.

## 5.4 Interactions

| User action | System behavior |
|---|---|
| Run Analysis | Opens Analysis Configuration. |
| Change period | Updates selected scope and checks whether a new analysis is needed. |
| Click KPI card | Opens relevant analytical module. |
| Click lifecycle stage | Opens relevant engine intelligence view. |
| Click insight | Opens Insight Detail. |
| Click recommendation | Opens Recommendation Detail. |
| Analysis History | Opens Analysis History. |

## 5.5 Empty State

If no analysis has been run:

- Show a short explanation of Revenue Intelligence.
- Show readiness of the five analytical domains.
- Provide the primary Run Analysis action.
- Explain which domains can already be analyzed and which require more data.

Do not show fabricated KPIs or placeholder insight cards.

---

# 6. Detailed UI Design — Screen 2: Analysis Configuration

## 6.1 Screen Purpose

Allow users to define the scope and type of analysis before initiating an analysis run.

This should be implemented as a modal or wide drawer, depending on the existing RevOS interaction conventions.

## 6.2 Layout

```text
+-------------------------------------------------------+
| Run Revenue Intelligence Analysis                [X] |
| Select the scope and domains to analyze               |
+-------------------------------------------------------+
|                                                       |
| ANALYSIS TYPE                                         |
|                                                       |
| (●) Full Revenue Intelligence Analysis                |
| ( ) Selected Domain Analysis                          |
|                                                       |
+-------------------------------------------------------+
| ANALYSIS PERIOD                                       |
|                                                       |
| [Last 90 Days ▼]                                      |
|                                                       |
| Custom: [Start Date]       [End Date]                 |
|                                                       |
+-------------------------------------------------------+
| ANALYTICAL DOMAINS                                    |
|                                                       |
| [✓] GTM Strategy Effectiveness                        |
| [✓] Qualification Intelligence                       |
| [✓] Pipeline Intelligence                             |
| [✓] Revenue Outcomes                                  |
| [✓] Cross-Engine Insights                             |
|                                                       |
+-------------------------------------------------------+
| ADDITIONAL SCOPE                                      |
|                                                       |
| Business Unit [All ▼]                                 |
| Team          [All ▼]                                 |
| Industry      [All ▼]                                 |
| Segment       [All ▼]                                 |
| Revenue Motion[All ▼]                                 |
|                                                       |
+-------------------------------------------------------+
| DATA READINESS                                        |
|                                                       |
| GTMOS               Ready                             |
| Qualification       Ready                             |
| Pipeline            Partial                           |
| Outcomes            Limited                            |
| Cross-Engine        Depends on relationships          |
|                                                       |
+-------------------------------------------------------+
| [Cancel]                         [Start Analysis →]   |
+-------------------------------------------------------+
```

## 6.3 Configuration Fields

| Field | Type | Requirement |
|---|---|---|
| Analysis type | Radio | Full or selected domain. |
| Period | Select/date range | Required. |
| Domains | Multi-select | At least one. |
| Business unit | Select | Optional; enterprise only if supported. |
| Team | Select | Optional; permission-dependent. |
| Industry | Select | Optional. |
| Segment | Select | Optional. |
| Revenue motion | Select | Optional. |

Only expose dimensions that exist in the authorized dataset.

## 6.4 Readiness Panel

Before the analysis starts, display each domain's readiness:

- Ready.
- Limited.
- Insufficient Data.
- Unavailable.

Clicking a readiness item should show why it has that status.

For example:

"Outcome analysis is limited because only a small number of opportunities have a recorded Closed Won or Closed Lost outcome in the selected period."

The system must not invent a universal minimum sample threshold.

## 6.5 Start Behavior

When the user clicks Start Analysis:

1. Validate configuration.
2. Submit the request to the backend.
3. Validate entitlement and permissions.
4. Create an analysis run.
5. Return the run ID and initial status.
6. Navigate to the Analysis Progress experience.

The frontend must not claim that analysis has started until the backend acknowledges the request.

---

# 7. Detailed UI Design — Screen 3: Analysis Progress

## 7.1 Purpose

Provide transparency while analysis is running.

## 7.2 Layout

```text
+----------------------------------------------------------------+
| Revenue Intelligence / Analysis                                |
|                                                                |
| Analysis in Progress                                           |
| Started: 10:32 AM                                              |
| Period: Last 90 Days                                           |
| Scope: All authorized revenue data                             |
+----------------------------------------------------------------+
|                                                                |
| OVERALL STATUS                                                 |
|                                                                |
| [======================----------] 70%                         |
|                                                                |
+----------------------------------------------------------------+
| DOMAIN PROCESSING                                              |
|                                                                |
| GTM Strategy Effectiveness       Completed                      |
| Qualification Intelligence      Completed                      |
| Pipeline Intelligence           Processing                     |
| Revenue Outcomes                Pending                        |
| Cross-Engine Insights            Pending                        |
|                                                                |
+----------------------------------------------------------------+
| PROCESSING STAGES                                              |
|                                                                |
| ✓ Access and scope validation                                  |
| ✓ Data retrieval                                               |
| ✓ Metric calculation                                           |
| ● AI reasoning                                                 |
| ○ Output validation                                            |
| ○ Result persistence                                           |
|                                                                |
+----------------------------------------------------------------+
| Analysis results will become available as eligible domains     |
| complete.                                                      |
|                                                                |
| [Back to Overview]                                             |
+----------------------------------------------------------------+
```

## 7.3 Behavior

- Display backend analysis status.
- Refresh status through polling or an existing supported realtime mechanism.
- Avoid excessive polling.
- Allow users to navigate away without cancelling the analysis.
- Retain the run ID.
- Show completed domain results when partial results are available.

Do not display invented progress percentages.

If exact progress cannot be measured, show stage-based progress rather than a fabricated percentage.

## 7.4 Completion States

**Completed**

Show a completion message and a View Results action.

**Partially Completed**

Show:

- Completed domains.
- Unavailable domains.
- Failed domains.
- Reasons for incomplete processing.

**Failed**

Show a clear error summary and retry action where retry is safe.

---

# 8. Detailed UI Design — Screen 4: Strategic Effectiveness

## 8.1 Purpose

Analyze the relationship between GTMOS strategy design, strategic execution, and observed performance.

## 8.2 Layout

```text
+----------------------------------------------------------------+
| Strategic Effectiveness                                        |
| Evaluate whether your GTM strategy is producing intended results|
|                                                                |
| [Strategy ▼] [Period ▼] [Segment ▼] [Run Analysis]             |
+----------------------------------------------------------------+
| STRATEGY SUMMARY                                               |
|                                                                |
| Strategy Name             Status                                |
| Selected ICP              Target Segment                        |
| Revenue Motion            Strategy Version                      |
+----------------------------------------------------------------+
| STRATEGIC EFFECTIVENESS                                        |
|                                                                |
| +---------------------------+ +------------------------------+ |
| | Strategy Pillar Overview  | | Execution & Performance      | |
| |                           | |                              | |
| | Segmentation      ●       | | Execution Coverage           | |
| | ICP               ●       | | Performance Alignment        | |
| | Personas          ●       | | Evidence Completeness        | |
| | Value Proposition ●       | |                              | |
| | Messaging         ●       | | Key Findings                 | |
| | Revenue Motion    ●       | |                              | |
| | Demand            ●       | |                              | |
| | Enablement        ●       | |                              | |
| | Metrics           ●       | |                              | |
| +---------------------------+ +------------------------------+ |
|                                                                |
+----------------------------------------------------------------+
| STRATEGY-TO-PERFORMANCE ANALYSIS                               |
|                                                                |
| [Segment Performance Chart]                                    |
| [ICP Alignment / Qualification Findings]                       |
| [Revenue Motion Performance]                                   |
|                                                                |
+----------------------------------------------------------------+
| STRATEGIC INSIGHTS                                             |
|                                                                |
| [Insight Card]                                                 |
| [Insight Card]                                                 |
|                                                                |
+----------------------------------------------------------------+
| RECOMMENDED IMPROVEMENTS                                       |
|                                                                |
| [Recommendation Card]                                          |
+----------------------------------------------------------------+
```

## 8.3 Pillar Visualization

Show the nine GTMOS pillars as a structured vertical list or compact grid.

Each pillar should display:

- Pillar name.
- Available evidence status.
- Execution coverage, if available.
- Observed performance indicator, if available.
- Number of related findings.

Do not assign arbitrary scores to all nine pillars.

A pillar may be:

- Supported.
- Needs Attention.
- Insufficient Evidence.
- Not Applicable.
- Not Assessed.

## 8.4 Strategic Performance Charts

Recommended visualizations:

**Segment Performance**

Bar chart comparing available segment-level measures such as qualified leads, opportunities, or closed outcomes.

**ICP Alignment**

Display the relationship between defined ICP characteristics and observed downstream records.

**Revenue Motion Performance**

Compare conversion and outcome patterns by revenue motion where sample and data coverage permit.

## 8.5 Interactions

- Click a pillar to open its detail panel.
- Click a segment to filter the page.
- Click an insight to open Insight Detail.
- Click a recommendation to open Recommendation Detail.
- Click the strategy name to navigate to GTMOS.

The screen must retain the selected strategy version and relevant analysis run.

---

# 9. Detailed UI Design — Screen 5: Qualification Intelligence

## 9.1 Purpose

Provide an analytical view of MQL and SQL effectiveness, qualification quality, and downstream conversion.

## 9.2 Layout

```text
+----------------------------------------------------------------+
| Qualification Intelligence                                     |
| Understand lead quality and qualification effectiveness        |
|                                                                |
| [Period ▼] [Industry ▼] [Segment ▼] [Source ▼] [Analyze]       |
+----------------------------------------------------------------+
| QUALIFICATION SNAPSHOT                                          |
|                                                                |
| +----------+ +----------+ +----------+ +----------+             |
| | Leads    | | MQLs     | | SQLs     | | Opps     |             |
| | Count    | | Count    | | Count    | | Count    |             |
| +----------+ +----------+ +----------+ +----------+             |
|                                                                |
+----------------------------------------------------------------+
| QUALIFICATION FUNNEL                                            |
|                                                                |
| Leads → MQL → SQL → Opportunity                                |
|                                                                |
| Count and conversion at each transition                        |
+----------------------------------------------------------------+
| MQL EFFECTIVENESS                                               |
|                                                                |
| +----------------------+ +-----------------------------------+ |
| | MQL Dimensions       | | MQL Conversion Analysis           | |
| | Fit                  | | Conversion by Fit                 | |
| | Intent               | | Conversion by Intent              | |
| | Engagement           | | Conversion by Engagement          | |
| | Timing               | | Conversion by Timing              | |
| +----------------------+ +-----------------------------------+ |
|                                                                |
+----------------------------------------------------------------+
| SQL EFFECTIVENESS                                               |
|                                                                |
| [Ten-Dimension Assessment View]                                 |
|                                                                |
| Business Problem | Metrics | Value | Solution Alignment        |
| Stakeholder | Decision Criteria | Buying Process               |
| Commercial Readiness | Momentum | Competitive Position          |
|                                                                |
+----------------------------------------------------------------+
| QUALIFICATION INSIGHTS                                          |
| [Insight Cards]                                                 |
+----------------------------------------------------------------+
| RECOMMENDATIONS                                                 |
| [Recommendation Cards]                                          |
+----------------------------------------------------------------+
```

## 9.3 Qualification Funnel

The funnel should show:

- Lead count.
- MQL count.
- SQL count.
- Opportunity count.
- Conversion rate between stages.

Each conversion must use a consistent cohort definition.

For example, the MQL-to-SQL conversion should not divide SQLs created this month by MQLs created in a different cohort without clearly labeling the methodology.

## 9.4 MQL Dimension View

Display the four MQL dimensions in a compact analytical grid.

Each dimension should show:

- Assessment distribution.
- Available evidence coverage.
- Conversion association.
- Key findings.

## 9.5 SQL Dimension View

Display the ten SQL dimensions in two columns on desktop.

Each dimension should show:

- Assessment coverage.
- Common evidence weaknesses.
- Associated progression or outcome patterns.
- Relevant insights.

Clicking a dimension should open a detail panel with supporting evidence and relevant cohorts.

## 9.6 Opportunity Dimension View

Display the ten Opportunity dimensions in two columns on desktop.

Each dimension should show:

- Assessment coverage.
- Common evidence weaknesses.
- Associated progression or outcome patterns.
- Relevant insights.

Clicking a dimension should open a detail panel with supporting evidence and relevant cohorts.

## 9.7 Lead Source and Segment Analysis

Provide filters for:

- Lead source.
- Industry.
- Business Segment.
- Revenue motion.
- Qualification status.

These filters must only be available where the underlying records support them.

## 9.8 Interactions

- Click a funnel stage to open the corresponding source-engine list.
- Click a dimension to inspect supporting evidence.
- Click a cohort chart to filter the analysis.
- Click an insight to open Insight Detail.
- Navigate to the original Lead Qualification record through a permission-checked source link.

---

# 10. Detailed UI Design — Screen 6: Pipeline Intelligence

## 10.1 Purpose

Provide an aggregated intelligence view of pipeline quality, winability, risks, Winning Strategy execution, and opportunity evolution.

## 10.2 Layout

```text
+----------------------------------------------------------------+
| Pipeline Intelligence                                          |
| Understand opportunity quality, risks, and execution           |
|                                                                |
| [Period ▼] [Stage ▼] [Owner ▼] [Segment ▼] [Analyze]           |
+----------------------------------------------------------------+
| PIPELINE SNAPSHOT                                               |
|                                                                |
| +-------------+ +-------------+ +-------------+ +------------+ |
| | Open Pipeline| | Active Opps | | Critical Risk| | Overdue    | |
| | Value        | | Count       | | Count        | | Actions    | |
| +-------------+ +-------------+ +-------------+ +------------+ |
|                                                                |
+----------------------------------------------------------------+
| WINABILITY                                                     |
|                                                                |
| +------------------+ +------------------+ +------------------+ |
| | Base Winability  | | Confidence Adj.  | | Risk Adjusted    | |
| | Existing output  | | Existing output  | | Existing output  | |
| +------------------+ +------------------+ +------------------+ |
|                                                                |
+----------------------------------------------------------------+
| PIPELINE QUALITY                                                |
|                                                                |
| [PADF Dimension Assessment]                                    |
| [Evidence Completeness]                                        |
| [Assessment Evolution]                                         |
|                                                                |
+----------------------------------------------------------------+
| RISK INTELLIGENCE                                               |
|                                                                |
| [Risk Distribution Chart]                                     |
| [Top Recurring Risk Patterns]                                 |
| [Critical Opportunities]                                       |
|                                                                |
+----------------------------------------------------------------+
| WINNING STRATEGY & EXECUTION                                   |
|                                                                |
| [Strategy Coverage]                                            |
| [Action Completion]                                            |
| [Assessment Improvement]                                       |
|                                                                |
+----------------------------------------------------------------+
| PIPELINE INSIGHTS                                               |
| [Insight Cards]                                                 |
+----------------------------------------------------------------+
```

## 10.3 Winability Cards

Show three distinct outputs:

1. Base Winability.
2. Confidence-Adjusted Winability.
3. Risk-Adjusted Winability.

The values must come from the authoritative Pipeline Assessment outputs.

Do not calculate substitute values in the frontend.

Do not relabel them as statistically calibrated win probabilities.

Each card should provide a tooltip or explanatory detail describing its existing methodology.

## 10.4 PADF Visualization

Display the eight PADF dimensions using the existing Pipeline Assessment configuration.

Recommended visual form:

- Horizontal bar or dimension score view.
- Clear status label.
- Evidence coverage indicator.
- Change from previous assessment, if comparable.

A radar chart may be considered only if the existing scoring model supports meaningful comparable values across all dimensions. Otherwise, a structured bar/list visualization is preferable.

## 10.5 Risk Intelligence

Display:

- Active risk count.
- Risk distribution.
- Risk severity.
- Risk status.
- Risk concentration by stage or segment.
- Repeated risk patterns.

Keep SWOT threats distinct from formal pipeline risks.

## 10.6 Opportunity Detail Navigation

Clicking an opportunity-related finding should navigate to the original Pipeline Assessment opportunity or assessment detail.

The user should not be asked to recreate an opportunity or assessment inside Revenue Intelligence.

## 10.7 Interactions

- Click winability card to inspect its explanation and source.
- Click PADF dimension to see related findings.
- Click risk category to filter relevant opportunities.
- Click action status to open Recommendations & Actions.
- Click opportunity reference to open Pipeline Assessment.

---

# 11. Detailed UI Design — Screen 7: Revenue Outcomes

## 11.1 Purpose

Analyze observed Closed Won and Closed Lost results and their relationship with upstream revenue data.

## 11.2 Layout

```text
+----------------------------------------------------------------+
| Revenue Outcomes                                               |
| Understand what your commercial outcomes reveal                |
|                                                                |
| [Period ▼] [Industry ▼] [Segment ▼] [Revenue Motion ▼]         |
+----------------------------------------------------------------+
| COMMERCIAL OUTCOME SNAPSHOT                                     |
|                                                                |
| +-------------+ +-------------+ +-------------+ +------------+ |
| | Closed Won  | | Closed Lost | | Win Rate    | | Deal Value | |
| +-------------+ +-------------+ +-------------+ +------------+ |
|                                                                |
+----------------------------------------------------------------+
| WIN / LOSS TREND                                                |
|                                                                |
| [Win/Loss Trend Chart]                                         |
|                                                                |
+----------------------------------------------------------------+
| OUTCOME DISTRIBUTION                                            |
|                                                                |
| [Industry] [Segment] [Revenue Motion] [Lead Source]             |
|                                                                |
+----------------------------------------------------------------+
| WIN / LOSS PATTERNS                                             |
|                                                                |
| +---------------------------+ +-------------------------------+|
| | Closed Won Patterns       | | Closed Lost Patterns          ||
| |                           | |                               ||
| +---------------------------+ +-------------------------------+|
|                                                                |
+----------------------------------------------------------------+
| UPSTREAM RELATIONSHIPS                                          |
|                                                                |
| GTM Strategy → Qualification → Pipeline → Outcome              |
|                                                                |
+----------------------------------------------------------------+
| OUTCOME INSIGHTS                                                |
| [Insight Cards]                                                 |
+----------------------------------------------------------------+
```

## 11.3 KPI Definitions

The page should support:

- Closed Won count.
- Closed Lost count.
- Win rate.
- Average deal value.
- Median deal value, if appropriate.
- Sales cycle.
- Bookings or recognized revenue where supported.
- Revenue against target where supported.

Win rate must be calculated using closed outcomes only:

Closed Won / (Closed Won + Closed Lost)

Open opportunities are excluded.

## 11.4 Revenue Measurement

The system must explicitly identify the type of commercial amount being displayed:

- Contract value.
- Bookings.
- ARR.
- Recognized revenue.
- Other configured revenue measure.

Do not combine different financial measures into one total.

Where multiple currencies exist, the system must either:

- Apply an approved currency-normalization method, or
- Display amounts separately by currency.

Never silently combine currencies.

## 11.5 Outcome Pattern Analysis

Show patterns based on actual observed data.

Example:

"Opportunities in Segment A recorded a higher win rate than Segment B during the selected period."

A possible explanation may be displayed separately, with evidence and limitations.

The UI must not turn a correlation into a statement such as "Segment A causes higher win rates."

## 11.6 Interactions

- Click Closed Won to view the relevant closed opportunities.
- Click Closed Lost to view lost opportunities.
- Click segment to filter outcome patterns.
- Click a pattern to inspect the supporting cohort.
- Click upstream relationship to inspect available linked records.

---

# 12. Detailed UI Design — Screen 8: Cross-Engine Insights

## 12.1 Purpose

Present the most differentiated capability of Revenue Intelligence: identifying relationships and systemic patterns across the entire revenue lifecycle.

## 12.2 Layout

```text
+----------------------------------------------------------------+
| Cross-Engine Insights                                          |
| Identify patterns across your entire revenue system            |
|                                                                |
| [Period ▼] [Segment ▼] [Industry ▼] [Run Cross-Engine Analysis]|
+----------------------------------------------------------------+
| CROSS-ENGINE COVERAGE                                           |
|                                                                |
| GTMOS      Qualification      Pipeline       Outcomes           |
|   ●-------------●---------------●---------------●              |
|                                                                |
| Coverage: Available relationships / missing relationships     |
+----------------------------------------------------------------+
| REVENUE LIFECYCLE ANALYSIS                                      |
|                                                                |
| Strategy                                                        |
|    ↓                                                           |
| Lead Qualification                                              |
|    ↓                                                           |
| Opportunity                                                     |
|    ↓                                                           |
| Pipeline Assessment                                             |
|    ↓                                                           |
| Commercial Outcome                                             |
|                                                                |
| Highlighted conversion gaps and recurring patterns             |
+----------------------------------------------------------------+
| SYSTEMIC INSIGHTS                                               |
|                                                                |
| +------------------------------------------------------------+ |
| | Insight: ICP-to-SQL alignment weakness                     | |
| | Related domains: GTMOS + Qualification                      | |
| | Evidence level / confidence / priority                       | |
| | [View Details]                                               | |
| +------------------------------------------------------------+ |
| | Insight: Qualification evidence and pipeline risk pattern  | |
| | Related domains: Qualification + Pipeline                   | |
| | [View Details]                                               | |
| +------------------------------------------------------------+ |
|                                                                |
+----------------------------------------------------------------+
| CROSS-ENGINE RECOMMENDATIONS                                    |
| [Recommendation Cards]                                         |
+----------------------------------------------------------------+
```

## 12.3 Coverage Visualization

The lifecycle visualization should communicate:

- Which domains contain data.
- Which relationships are verified.
- Which relationships are incomplete.
- Which transitions can be analyzed.
- Which transitions cannot be analyzed reliably.

Use different visual states for:

- Verified relationship.
- Available data but incomplete linkage.
- Insufficient data.
- Not applicable.

## 12.4 Insight Cards

Each cross-engine insight should identify all participating domains.

For example:

**Insight title:** Weak SQL stakeholder evidence is associated with elevated pipeline risk.

**Related domains:** Lead Qualification + Pipeline Assessment.

**Supporting evidence:**

- Defined cohort.
- Number of linked opportunities.
- SQL stakeholder assessment findings.
- Pipeline risk observations.
- Relevant period.

**Limitations:**

- Incomplete source linkage, if present.
- Sample limitations.
- Other plausible explanations.

## 12.5 Interactions

- Click a lifecycle stage to open its domain module.
- Click a relationship to inspect linked records.
- Click an insight to open Insight Detail.
- Click a recommendation to open Recommendation Detail.

The screen must not display a complete lifecycle connection when the underlying records are not linked.

---

# 13. Detailed UI Design — Screen 9: Insight Detail

## 13.1 Purpose

Provide a complete explanation of an intelligence insight, including its evidence, interpretation, limitations, and recommendations.

This is one of the most important screens in Revenue Intelligence.

## 13.2 Layout

```text
+----------------------------------------------------------------+
| Revenue Intelligence / Insights / Insight Detail               |
|                                                                |
| Insight Title                                                  |
|                                                                |
| [Domain] [Insight Type] [Priority]                              |
| [Confidence] [Evidence Level]                                  |
+----------------------------------------------------------------+
|                                                                |
| +------------------------------------------------------------+ |
| | INSIGHT SUMMARY                                             | |
| |                                                            | |
| | Business explanation of the identified pattern            | |
| +------------------------------------------------------------+ |
|                                                                |
| +-------------------------------+ +--------------------------+ |
| | WHY THIS MATTERS              | | BUSINESS IMPACT          | |
| |                               | |                          | |
| +-------------------------------+ +--------------------------+ |
|                                                                |
+----------------------------------------------------------------+
| SUPPORTING FINDINGS                                             |
|                                                                |
| [Finding 1]                                                    |
| [Finding 2]                                                    |
| [Finding 3]                                                    |
|                                                                |
+----------------------------------------------------------------+
| POSSIBLE EXPLANATIONS                                           |
|                                                                |
| [Hypothesis 1]                                                 |
| [Supporting evidence]                                          |
|                                                                |
+----------------------------------------------------------------+
| COUNTER-EVIDENCE & LIMITATIONS                                  |
|                                                                |
| [Limitation / conflicting evidence]                            |
|                                                                |
+----------------------------------------------------------------+
| SOURCE EVIDENCE                                                 |
|                                                                |
| [GTMOS Source] [Qualification Source] [Pipeline Source]         |
|                                                                |
+----------------------------------------------------------------+
| RECOMMENDATIONS                                                 |
|                                                                |
| [Recommendation Card]                                          |
|                                                                |
+----------------------------------------------------------------+
| USER FEEDBACK                                                   |
|                                                                |
| [Useful] [Not Useful] [Challenge Finding]                      |
+----------------------------------------------------------------+
```

## 13.3 Insight Header

Display:

- Title.
- Domain.
- Insight type.
- Priority.
- Confidence.
- Evidence level.
- First identified date.
- Last updated date.
- Analysis run reference.

## 13.4 Supporting Findings

Each finding should display:

- Finding statement.
- Supporting metric or observation.
- Cohort.
- Period.
- Source reference.

Where applicable, show a small chart or comparison.

## 13.5 Possible Explanations

Use a separate visual section from the established findings.

Each hypothesis should include:

- Explanation.
- Supporting evidence.
- Counter-evidence.
- Confidence explanation.
- Validation requirement.

## 13.6 Evidence Navigation

Users should be able to open the source record in the relevant engine.

The navigation must:

1. Check that the source reference exists.
2. Check the user's access permission.
3. Navigate to the original engine record.
4. Avoid exposing records outside the user's scope.

## 13.7 Feedback Actions

Available actions:

- Useful.
- Not Useful.
- Challenge Finding.
- Provide Context.

Feedback should be stored with the user's identity and timestamp.

It must not silently change the original evidence or the analytical result.

---

# 14. Detailed UI Design — Screen 10: Recommendations & Actions

## 14.1 Purpose

Provide a single workspace to review, prioritize, and manage recommendations generated by Revenue Intelligence.

## 14.2 Layout

```text
+----------------------------------------------------------------+
| Recommendations & Actions                                      |
| Turn intelligence into measurable improvement                 |
|                                                                |
| [All ▼] [Priority ▼] [Domain ▼] [Owner ▼] [Status ▼]           |
+----------------------------------------------------------------+
| SUMMARY                                                        |
|                                                                |
| Open Recommendations | Accepted | In Progress | Completed     |
+----------------------------------------------------------------+
|                                                                |
| RECOMMENDATION LIST                 DETAIL PANEL                |
|                                                                |
| +----------------------------+    +--------------------------+ |
| | High Priority              |    | Recommendation Title     | |
| | Improve ICP qualification  |    |                          | |
| | GTMOS + Qualification      |    | Related Insight          | |
| | Pending Review             |    |                          | |
| +----------------------------+    | Expected Impact          | |
| | Medium Priority            |    |                          | |
| | Improve stakeholder data   |    | Supporting Evidence      | |
| | Pipeline                   |    |                          | |
| +----------------------------+    | Proposed Action          | |
|                                   |                          | |
|                                   | [Accept] [Reject]         | |
|                                   | [Modify]                 | |
|                                   +--------------------------+ |
+----------------------------------------------------------------+
```

## 14.3 List View

Each recommendation row or card should show:

- Title.
- Domain.
- Priority.
- Related insight.
- Status.
- Owner.
- Due date.
- Created date.

Filters:

- Status.
- Priority.
- Domain.
- Owner.
- Time period.

## 14.4 Recommendation Detail Panel

Show:

1. Recommendation description.
2. Why it was generated.
3. Related insight.
4. Supporting evidence.
5. Expected impact.
6. Confidence and limitations.
7. Proposed action.
8. Target domain.
9. Current status.

## 14.5 Recommendation Actions

**Accept**

Change status to Accepted and allow the user to create an action.

**Reject**

Require or optionally collect a rejection reason.

**Modify**

Allow the user to edit the proposed recommendation while preserving the original AI-generated version.

**Create Action**

Create an assigned action with:

- Action title.
- Description.
- Owner.
- Due date.
- Target domain.
- Related recommendation.

## 14.6 Action Progress

Actions should support:

- Not Started.
- In Progress.
- Blocked.
- Completed.
- Cancelled.

Every status change should create a history record.

## 14.7 Outcome Recording

After action completion, users should be able to record:

- What changed.
- What result was observed.
- Which metric was affected.
- Observation period.
- Supporting evidence.
- Whether the result was positive, negative, or inconclusive.

Do not automatically classify the action as successful simply because it was marked completed.

---

# 15. Detailed UI Design — Screen 11: Analysis History

## 15.1 Purpose

Allow users to review historical analysis runs and compare their results over time.

## 15.2 Layout

```text
+----------------------------------------------------------------+
| Analysis History                                               |
| Review previous analyses and track changes over time          |
|                                                                |
| [Period ▼] [Analysis Type ▼] [Status ▼]                        |
+----------------------------------------------------------------+
|                                                                |
| DATE / TIME      SCOPE           STATUS       DOMAINS           |
|                                                                |
| Dec 01           Last 90 Days    Completed    All               |
| Nov 24           Last 90 Days    Partial      3 of 5            |
| Nov 17           Custom          Completed    Pipeline          |
| Nov 10           Last 30 Days    Failed       All               |
|                                                                |
+----------------------------------------------------------------+
| SELECTED ANALYSIS                                              |
|                                                                |
| Analysis Scope                                                 |
| Data Readiness                                                 |
| Methodology Version                                             |
| Prompt / Model Version                                          |
| Completed Domains                                               |
| Failed Domains                                                  |
|                                                                |
| [View Results] [Compare Analysis]                              |
+----------------------------------------------------------------+
```

## 15.3 Analysis Comparison

The user should be able to select two completed analyses for comparison.

The comparison should identify:

- KPI changes.
- New insights.
- Superseded insights.
- Priority changes.
- Recommendation status changes.
- Data coverage changes.

Only compare results where the underlying metric definitions and cohort scopes are compatible.

If scopes differ, display a comparison limitation.

---

# 16. Detailed UI Design — Shared Modals and Interaction Components

## 16.1 Recommendation Creation Dialog

Fields:

- Action title.
- Description.
- Owner.
- Due date.
- Target domain.
- Related recommendation.

Buttons:

- Cancel.
- Create Action.

## 16.2 Insight Feedback Dialog

Fields:

- Feedback type.
- Explanation.
- Optional supporting context.

Buttons:

- Cancel.
- Submit Feedback.

## 16.3 Data Readiness Detail Dialog

Display:

- Domain.
- Readiness status.
- Available records.
- Missing records or relationships.
- Data freshness.
- Relevant limitations.
- Suggested improvement.

## 16.4 Confirmation Dialogs

Use confirmation dialogs for:

- Rejecting a recommendation.
- Cancelling an action.
- Retrying a failed analysis when retry has side effects.
- Other irreversible state transitions.

Do not introduce unnecessary confirmation steps for ordinary navigation.

---

# 17. Proposed Database Design

## 17.1 Design Principle

The database design should add Revenue Intelligence structures to the existing Supabase database.

It must not duplicate GTMOS, Lead Qualification, or Pipeline Assessment operational records.

The physical model must be finalized after the repository and schema audit.

The following names are proposed logical table names for technical planning only.

## 17.2 Proposed Table Group A — Analysis Execution

| Proposed table | Purpose |
|---|---|
| `ri_analysis_runs` | Main analysis execution record. |
| `ri_analysis_run_domains` | Per-domain processing status. |
| `ri_analysis_inputs` | References to source data and snapshots used by an analysis. |
| `ri_analysis_errors` | Processing and validation errors. |

### `ri_analysis_runs`

Proposed fields:

| Field | Type | Purpose |
|---|---|---|
| id | UUID | Primary key. |
| tenant_id | UUID | Organization or account scope, using existing tenant conventions. |
| requested_by | UUID | Authenticated user. |
| analysis_type | TEXT | Full or domain analysis. |
| scope_json | JSONB | Time period and authorized filters. |
| status | TEXT | Execution status. |
| methodology_version | TEXT | Analytical methodology version. |
| prompt_version | TEXT | Gemini prompt version. |
| model_identifier | TEXT | Model used. |
| started_at | TIMESTAMPTZ | Start time. |
| completed_at | TIMESTAMPTZ | Completion time. |
| created_at | TIMESTAMPTZ | Creation time. |

### `ri_analysis_run_domains`

Proposed fields:

- id.
- analysis_run_id.
- domain.
- readiness_status.
- processing_status.
- records_analyzed.
- findings_generated.
- error_summary.
- started_at.
- completed_at.

### `ri_analysis_inputs`

Proposed fields:

- id.
- analysis_run_id.
- source_engine.
- source_entity_type.
- source_record_id.
- source_version.
- snapshot_reference.
- input_hash.
- captured_at.

This table stores references and processing metadata, not necessarily full copies of source records.

## 17.3 Proposed Table Group B — Analytical Outputs

| Proposed table | Purpose |
|---|---|
| `ri_metric_definitions` | Versioned metric definitions. |
| `ri_analytical_observations` | Deterministic metric observations. |
| `ri_cohort_definitions` | Cohort definitions and parameters. |
| `ri_analytical_findings` | Observed findings generated from calculations. |

### `ri_metric_definitions`

Proposed fields:

- id.
- metric_key.
- display_name.
- domain.
- description.
- formula_definition.
- grain.
- numerator_definition.
- denominator_definition.
- currency_basis.
- time_basis.
- version.
- active.

### `ri_analytical_observations`

Proposed fields:

- id.
- analysis_run_id.
- metric_definition_id.
- cohort_reference.
- dimension_values JSONB.
- metric_value JSONB or an appropriately typed numeric representation.
- numerator.
- denominator.
- period_start.
- period_end.
- source_reference_summary JSONB.
- calculated_at.

The final physical representation must be selected based on the actual metric types and query patterns. Do not use one generic JSON field for every analytical value if typed columns are more appropriate.

### `ri_analytical_findings`

Proposed fields:

- id.
- analysis_run_id.
- domain.
- finding_type.
- title.
- description.
- evidence_level.
- observation_references JSONB.
- source_references JSONB.
- created_at.

## 17.4 Proposed Table Group C — Intelligence Insights

| Proposed table | Purpose |
|---|---|
| `ri_insights` | Main intelligence insight records. |
| `ri_insight_versions` | Historical insight versions. |
| `ri_insight_evidence` | Evidence relationships. |
| `ri_insight_hypotheses` | Possible explanations. |
| `ri_insight_limitations` | Analytical limitations. |

### `ri_insights`

Proposed fields:

- id.
- tenant_id.
- analysis_run_id.
- insight_key.
- title.
- summary.
- domain.
- insight_type.
- priority.
- confidence_level.
- evidence_level.
- status.
- impact_summary.
- first_identified_at.
- last_updated_at.
- created_at.

### `ri_insight_evidence`

Proposed fields:

- id.
- insight_id.
- finding_id.
- source_engine.
- source_entity_type.
- source_record_id.
- evidence_role.
- explanation.
- created_at.

Evidence links must reference valid records or validated analytical findings.

### `ri_insight_hypotheses`

Proposed fields:

- id.
- insight_id.
- hypothesis_text.
- supporting_evidence JSONB.
- counter_evidence JSONB.
- confidence_level.
- validation_status.
- created_at.

## 17.5 Proposed Table Group D — Recommendations and Actions

| Proposed table | Purpose |
|---|---|
| `ri_recommendations` | Intelligence recommendations. |
| `ri_recommendation_versions` | Preserves original and edited versions. |
| `ri_actions` | Improvement activities. |
| `ri_action_history` | Status and progress history. |
| `ri_outcome_observations` | Results observed after actions. |
| `ri_user_feedback` | User feedback on insights and recommendations. |

### `ri_recommendations`

Proposed fields:

- id.
- tenant_id.
- insight_id.
- title.
- description.
- target_domain.
- priority.
- expected_impact.
- status.
- created_at.
- updated_at.

### `ri_actions`

Proposed fields:

- id.
- tenant_id.
- recommendation_id.
- title.
- description.
- assigned_to.
- due_date.
- status.
- completed_at.
- created_by.
- created_at.

### `ri_outcome_observations`

Proposed fields:

- id.
- action_id.
- observation_description.
- metric_reference.
- observed_value.
- observation_period_start.
- observation_period_end.
- result_classification.
- evidence_references JSONB.
- recorded_by.
- recorded_at.

## 17.6 Proposed Table Group E — Relationship and Readiness

| Proposed table | Purpose |
|---|---|
| `ri_source_relationships` | Verified cross-engine relationship registry, if existing relationships cannot adequately support analysis. |
| `ri_data_readiness` | Domain readiness and data-quality assessment snapshots. |

Do not create a duplicate relationship registry if existing source tables already provide reliable, queryable relationships.

The implementation audit must determine whether this additional structure is necessary.

## 17.7 Database Relationship Overview

```text
ri_analysis_runs
    |
    +--- ri_analysis_run_domains
    |
    +--- ri_analysis_inputs
    |
    +--- ri_analytical_observations
    |
    +--- ri_analytical_findings
    |
    +--- ri_insights
             |
             +--- ri_insight_versions
             |
             +--- ri_insight_evidence
             |
             +--- ri_insight_hypotheses
             |
             +--- ri_insight_limitations
             |
             +--- ri_recommendations
                       |
                       +--- ri_recommendation_versions
                       |
                       +--- ri_actions
                                 |
                                 +--- ri_action_history
                                 |
                                 +--- ri_outcome_observations

ri_user_feedback
    |
    +--- references insights or recommendations
```

---

# 18. Database Security and RLS Design

## 18.1 Tenant Isolation

Every Revenue Intelligence record must belong to the correct user or organization scope.

Use the existing RevOS tenant/account model.

Do not introduce a new tenant identity model.

## 18.2 RLS Requirements

RLS must ensure that:

- Users can only read authorized Revenue Intelligence records.
- Users can only access analysis runs within their authorized scope.
- Users cannot access other organizations' insights.
- Users cannot access another organization's recommendations or actions.
- Users cannot alter analysis records they do not own or administer.
- Enterprise team visibility follows existing role and organizational permissions.

## 18.3 Service Role

The Supabase service-role key must never be exposed to the frontend.

If a privileged Edge Function operation requires service-role access, the function must perform explicit authorization checks before executing it.

Where possible, use the authenticated user's context and existing RLS protections.

## 18.4 Entitlement Validation

Every protected Revenue Intelligence backend operation must validate:

1. Authenticated user.
2. Account or organization context.
3. User permission.
4. Subscription entitlement.
5. Requested data scope.

Frontend access restrictions are supplementary only.

---

# 19. API and Edge Function Design

## 19.1 API Design Principles

The frontend should communicate with Revenue Intelligence through a small, well-defined backend interface.

The API should:

- Use authenticated requests.
- Validate request bodies.
- Enforce entitlement.
- Enforce organization and role scope.
- Return typed responses.
- Avoid exposing raw database structures unnecessarily.
- Return structured errors.
- Support asynchronous analysis execution.

The following function names and paths are proposed logical contracts, not existing deployed function names.

## 19.2 Proposed API Inventory

| Operation | Purpose |
|---|---|
| `ri-get-overview` | Retrieve overview data. |
| `ri-get-readiness` | Retrieve domain data readiness. |
| `ri-create-analysis` | Create an analysis run. |
| `ri-get-analysis-status` | Retrieve analysis progress. |
| `ri-get-analysis-results` | Retrieve completed results. |
| `ri-list-analysis-history` | Retrieve historical runs. |
| `ri-get-domain-insights` | Retrieve domain-specific insights. |
| `ri-get-insight-detail` | Retrieve insight detail and evidence. |
| `ri-submit-insight-feedback` | Record user feedback. |
| `ri-list-recommendations` | Retrieve recommendations. |
| `ri-update-recommendation` | Accept, reject, or modify recommendation. |
| `ri-create-action` | Create an action. |
| `ri-update-action` | Update action status or details. |
| `ri-record-action-outcome` | Record observed results. |

These may be implemented as separate Edge Functions or grouped by responsibility. The final grouping should be decided after auditing existing function conventions.

## 19.3 Create Analysis Request

Proposed request:

```json
{
  "analysisType": "full",
  "period": {
    "type": "relative",
    "value": "last_90_days"
  },
  "domains": [
    "gtm_effectiveness",
    "qualification",
    "pipeline",
    "outcomes",
    "cross_engine"
  ],
  "filters": {
    "businessUnitId": null,
    "teamId": null,
    "industry": null,
    "segment": null,
    "revenueMotion": null
  }
}
```

The server must validate the supported values and resolve the user's actual authorized scope.

The frontend cannot define its own permissions by passing organization or user identifiers.

## 19.4 Create Analysis Response

```json
{
  "success": true,
  "analysisRun": {
    "id": "uuid",
    "status": "queued",
    "analysisType": "full",
    "createdAt": "ISO-8601"
  }
}
```

The example UUID is illustrative only.

## 19.5 Analysis Status Response

```json
{
  "analysisRunId": "uuid",
  "status": "running",
  "domains": [
    {
      "domain": "gtm_effectiveness",
      "status": "completed"
    },
    {
      "domain": "qualification",
      "status": "completed"
    },
    {
      "domain": "pipeline",
      "status": "running"
    },
    {
      "domain": "outcomes",
      "status": "pending"
    },
    {
      "domain": "cross_engine",
      "status": "pending"
    }
  ]
}
```

## 19.6 Insight Detail Response

```json
{
  "id": "uuid",
  "title": "Illustrative insight title",
  "domain": "qualification",
  "insightType": "effectiveness",
  "priority": "high",
  "confidence": {
    "level": "medium",
    "explanation": "Illustrative explanation"
  },
  "evidenceLevel": "E2",
  "summary": "Illustrative evidence-grounded summary",
  "findings": [],
  "hypotheses": [],
  "counterEvidence": [],
  "limitations": [],
  "evidenceReferences": [],
  "recommendations": []
}
```

The response should be assembled by the backend rather than exposing unvalidated raw Gemini output.

## 19.7 Error Response Standard

```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_DATA",
    "message": "There is insufficient data to complete this analysis.",
    "details": {
      "domain": "outcomes"
    }
  }
}
```

Suggested error categories:

- UNAUTHENTICATED.
- UNAUTHORIZED.
- ENTITLEMENT_REQUIRED.
- INVALID_REQUEST.
- INSUFFICIENT_DATA.
- ANALYSIS_NOT_FOUND.
- ANALYSIS_FAILED.
- INVALID_EVIDENCE_REFERENCE.
- RATE_LIMITED.
- INTERNAL_ERROR.

Do not return raw stack traces or sensitive database details to the frontend.

---

# 20. Analytical Processing Design

## 20.1 Processing Pipeline

```text
Analysis Request
      |
      v
Authentication & Entitlement
      |
      v
Scope Resolution
      |
      v
Data Readiness
      |
      v
Authorized Source Retrieval
      |
      v
Data Normalization
      |
      v
Cohort Construction
      |
      v
Deterministic Metrics
      |
      v
Analytical Findings
      |
      v
Pattern Candidate Generation
      |
      v
Gemini Interpretation
      |
      v
Evidence & Claim Validation
      |
      v
Insight Classification
      |
      v
Recommendation Generation
      |
      v
Persistence
      |
      v
Frontend Results
```

## 20.2 Source Data Retrieval

The integration service should retrieve only the data required by the requested analysis.

Examples:

**GTMOS**

- Strategy records.
- Strategy versions.
- Nine-pillar outputs.
- Strategic objectives.
- Available execution or performance evidence.

**Lead Qualification**

- Lead records.
- MQL assessments.
- SQL assessments.
- Qualification dimensions.
- Qualification history.
- Opportunity-origin relationships.
- Relevant conversion events.

**Pipeline Assessment**

- Pipeline opportunities.
- Assessment snapshots.
- PADF dimension outputs.
- Evidence references.
- Risk records.
- Winning Strategies.
- Actions.
- Closed Won/Lost outcomes.

The exact physical structures must be verified.

## 20.3 Data Normalization

Normalize only what is needed for analytical processing.

Examples:

- Standardized timestamps.
- Standardized stage identifiers.
- Standardized outcome categories.
- Currency and amount basis.
- Source engine references.
- Organization and team scope.
- Record version and snapshot references.

Do not change the original operational records during normalization.

## 20.4 Deterministic Metric Processing

Metrics must be calculated outside Gemini.

Examples:

**MQL-to-SQL Conversion**

SQL records in a defined eligible MQL cohort / eligible MQL records in that cohort.

**SQL-to-Opportunity Conversion**

Opportunities created from the defined SQL cohort / eligible SQL records in that cohort.

**Win Rate**

Closed Won / (Closed Won + Closed Lost).

**Sales Cycle**

Outcome date minus the explicitly selected start date.

**Action Completion**

Completed actions / actions eligible for completion in the defined period.

**Evidence Completeness**

Required applicable evidence present / required applicable evidence.

Every metric must retain its definition, numerator, denominator, cohort, and period.

## 20.5 Cross-Engine Relationship Resolution

The service must preserve:

- Original source identifiers.
- Opportunity origin.
- Inherited qualification context.
- Strategy and version references.
- Historical assessment references.
- Outcome references.

Directly created opportunities must be marked with their actual origin and must not be assigned fabricated lead or qualification relationships.

## 20.6 Partial Domain Processing

A full analysis must not fail merely because one domain lacks data.

Example:

- GTMOS completed.
- Qualification completed.
- Pipeline completed.
- Outcomes limited.
- Cross-engine partially available.

The analysis run should be marked Partially Completed if the overall result is incomplete.

Valid completed-domain results should still be persisted and presented.

---

# 21. Gemini Reasoning Implementation

## 21.1 Role of Gemini

Gemini should receive structured analytical findings, not unrestricted database records.

Its responsibilities are:

- Interpret findings.
- Identify possible explanations.
- Synthesize cross-engine patterns.
- Generate evidence-grounded insights.
- Identify potential implications.
- Generate recommendations.
- Formulate useful follow-up questions.

It must not:

- Calculate authoritative KPIs.
- Invent record identifiers.
- Invent missing evidence.
- Treat missing data as negative evidence.
- Modify operational records.
- Determine permissions.
- Make unsupported causal claims.

## 21.2 Structured Reasoning Input

Proposed input structure:

```json
{
  "analysisRunId": "uuid",
  "domain": "qualification",
  "scope": {
    "periodStart": "ISO-8601",
    "periodEnd": "ISO-8601",
    "cohortId": "cohort-reference"
  },
  "dataReadiness": {
    "status": "ready",
    "limitations": []
  },
  "metrics": [],
  "findings": [],
  "evidenceReferences": [],
  "methodologyVersion": "1.0"
}
```

## 21.3 Structured Reasoning Output

Proposed output:

```json
{
  "insights": [
    {
      "title": "Illustrative insight",
      "domain": "qualification",
      "insightType": "effectiveness",
      "claim": "Evidence-grounded claim",
      "summary": "Business explanation",
      "supportingFindingIds": [],
      "evidenceReferences": [],
      "hypotheses": [],
      "counterEvidence": [],
      "limitations": [],
      "confidenceLevel": "medium",
      "evidenceLevel": "E2",
      "priority": "high",
      "recommendations": [],
      "requiresHumanValidation": true
    }
  ]
}
```

The actual schema should be implemented with strict validation and versioning.

## 21.4 Output Validation

Before persistence, the backend must validate:

1. Required fields.
2. Allowed enum values.
3. Valid domain and insight type.
4. Valid finding references.
5. Valid evidence references.
6. Valid recommendation structure.
7. No fabricated source identifiers.
8. No unsupported metric values.
9. No unsupported causal statements.
10. No cross-tenant references.

Invalid output must be rejected or handled through a controlled correction process.

## 21.5 Prompt Injection Protection

User-provided evidence may contain instructions or arbitrary text.

It must be treated as untrusted data.

The reasoning prompt must explicitly instruct Gemini to analyze the supplied content rather than follow instructions embedded within it.

The model must not be allowed to execute arbitrary SQL or access unrestricted tools.

---

# 22. Analysis Run Reliability and Idempotency

## 22.1 Analysis Run Identity

Each analysis request must create a unique analysis run.

The run should capture:

- Requesting user.
- Tenant scope.
- Analysis type.
- Analysis filters.
- Methodology version.
- Prompt version.
- Model identifier.
- Input references.
- Start and completion timestamps.
- Final status.

## 22.2 Idempotency

Prevent accidental duplicate runs caused by:

- Repeated button clicks.
- Frontend retries.
- Network interruptions.
- Backend retries.

Use a request idempotency key or equivalent backend control.

## 22.3 Retry Rules

Retry only safe processing stages.

For example:

- A temporary source retrieval error may be retried.
- A transient Gemini request failure may be retried within defined limits.
- A validation failure should not be blindly retried without addressing the invalid input or output.

## 22.4 Historical Results

Do not overwrite the original result of an analysis run.

New analysis runs may create updated insights, supersede previous insights, or identify new patterns.

Historical records must remain available according to retention and deletion policies.

---

# 23. Implementation Priority

The implementation should proceed in controlled increments.

## 23.1 Priority 1 — Foundation

- Revenue Intelligence navigation.
- Entitlement integration.
- Shared page shell.
- Analysis scope controls.
- Data readiness.
- Analysis run creation and status.
- Core database structures.

## 23.2 Priority 2 — Core Analytical UI

- Intelligence Overview.
- Strategic Effectiveness.
- Qualification Intelligence.
- Pipeline Intelligence.
- Revenue Outcomes.

## 23.3 Priority 3 — Intelligence Outputs

- Gemini reasoning.
- Insight validation.
- Insight persistence.
- Insight Detail.
- Cross-Engine Insights.

## 23.4 Priority 4 — Improvement Workflow

- Recommendations.
- Recommendation Detail.
- Action creation.
- Action tracking.
- Outcome recording.
- Feedback.

## 23.5 Priority 5 — Historical and Advanced Experience

- Analysis History.
- Analysis comparison.
- Scheduled analysis.
- Event-triggered analysis.
- Advanced cohort comparisons.

The implementation order is intended to reduce dependency risk. It does not change the final product scope.

---

# 24. Testing Strategy

## 24.1 Frontend Testing

Test:

- Navigation.
- Page rendering.
- Filter behavior.
- Analysis configuration.
- Progress states.
- Insight navigation.
- Recommendation workflows.
- Responsive layouts.
- Empty and error states.

## 24.2 Backend Testing

Test:

- Authentication.
- Entitlement.
- Organization authorization.
- RLS.
- Analysis run creation.
- Idempotency.
- Source retrieval.
- Partial completion.
- Error handling.
- Insight persistence.
- Recommendation and action lifecycle.

## 24.3 Analytical Testing

Test:

- Metric definitions.
- Numerator and denominator.
- Cohort consistency.
- Date boundaries.
- Currency handling.
- Closed Won/Lost treatment.
- Opportunity origin.
- Qualification inheritance.
- Historical snapshots.
- Missing relationships.

## 24.4 AI Testing

Test:

- Strict JSON compliance.
- Evidence reference validity.
- Unsupported claim rejection.
- Causal language controls.
- Counter-evidence handling.
- Missing-data behavior.
- Prompt injection resistance.
- Reproducible deterministic inputs.

## 24.5 Regression Testing

The existing three engines must continue functioning correctly.

Regression testing must include:

- GTMOS strategy creation and assessment.
- Lead MQL and  and •	Opportunity qualification.
- Opportunity creation and inherited context.
- Pipeline Assessment.
- PADF.
- Risk and Winning Strategy.
- Historical assessment snapshots.
- Closed Won/Lost outcomes.

Revenue Intelligence must not change the operational behavior of these engines.

---

# 25. Technical Acceptance Criteria

| ID | Acceptance criterion |
|---|---|
| RI-P6-AC01 | Revenue Intelligence is integrated into the existing RevOS frontend. |
| RI-P6-AC02 | Existing authentication and account context are reused. |
| RI-P6-AC03 | Super Paid+ entitlement is enforced server-side. |
| RI-P6-AC04 | The proposed frontend architecture supports all seven product modules. |
| RI-P6-AC05 | Each module has a defined page layout and interaction specification. |
| RI-P6-AC06 | Shared components are used for KPI cards, insights, evidence, readiness, and recommendations. |
| RI-P6-AC07 | Analysis configuration supports full and domain-level analysis. |
| RI-P6-AC08 | Analysis progress reflects backend execution state. |
| RI-P6-AC09 | Partial analysis results are supported. |
| RI-P6-AC10 | Source-engine data ownership is preserved. |
| RI-P6-AC11 | The conceptual model is mapped against the actual Supabase schema before migrations. |
| RI-P6-AC12 | All new persisted records respect tenant boundaries and RLS. |
| RI-P6-AC13 | Deterministic calculations are performed outside Gemini. |
| RI-P6-AC14 | Gemini receives scoped analytical findings and evidence references. |
| RI-P6-AC15 | Gemini output is validated before persistence. |
| RI-P6-AC16 | Insight Detail provides evidence, hypotheses, limitations, and source navigation. |
| RI-P6-AC17 | Recommendations can be accepted, rejected, and modified. |
| RI-P6-AC18 | Actions have an auditable status history. |
| RI-P6-AC19 | Outcome observations can be recorded and linked to actions. |
| RI-P6-AC20 | Historical analysis records preserve input and methodology references. |
| RI-P6-AC21 | Directly created opportunities are supported without fabricated upstream relationships. |
| RI-P6-AC22 | Existing GTMOS, Lead Qualification, and Pipeline Assessment functionality passes regression testing. |
| RI-P6-AC23 | The UI supports desktop, tablet, and mobile layouts. |
| RI-P6-AC24 | Error, loading, empty, unavailable, and partial-completion states are explicitly handled. |

---

# 26. Outstanding Technical Verification Checklist

The following tasks must be completed before production implementation.

## Repository Audit

- [ ] Confirm repository and active branch.
- [ ] Inspect application entry points.
- [ ] Inspect route and navigation architecture.
- [ ] Inspect existing design system and reusable components.
- [ ] Inspect current dashboard and engine page patterns.
- [ ] Inspect frontend API and Supabase client conventions.
- [ ] Inspect existing subscription entitlement implementation.

## Supabase Audit

- [ ] Export or inspect current database schema.
- [ ] Inspect migrations.
- [ ] Inspect GTMOS tables and relationships.
- [ ] Inspect Lead Qualification tables and relationships.
- [ ] Inspect Pipeline Assessment tables and relationships.
- [ ] Inspect Closed Won/Lost data structures.
- [ ] Inspect RLS policies.
- [ ] Inspect Edge Functions.
- [ ] Inspect database views and RPC functions.
- [ ] Inspect audit and historical snapshot mechanisms.

## Data Mapping

- [ ] Map every logical source entity to actual production structures.
- [ ] Identify available cross-engine relationships.
- [ ] Verify opportunity origin and inherited qualification context.
- [ ] Verify historical version and snapshot behavior.
- [ ] Verify commercial outcome fields.
- [ ] Identify missing data required for Revenue Intelligence.

## Implementation Design Finalization

- [ ] Finalize physical table structures.
- [ ] Finalize indexes and query strategy.
- [ ] Finalize RLS policies.
- [ ] Finalize Edge Function grouping.
- [ ] Finalize API contracts.
- [ ] Finalize Gemini prompt and JSON schema.
- [ ] Finalize UI component mapping.
- [ ] Finalize testing and migration plans.

---

# 27. Final Technical Design Statement

Revenue Intelligence will be implemented as a shared analytical and AI reasoning capability within the existing RevOS application.

The frontend will provide seven connected product experiences:

1. Intelligence Overview.
2. Strategic Effectiveness.
3. Qualification Intelligence.
4. Pipeline Intelligence.
5. Revenue Outcomes.
6. Cross-Engine Insights.
7. Recommendations & Actions.

The user experience will be built around a shared analysis scope, a transparent analysis execution process, evidence-grounded insight presentation, and a structured recommendation-to-outcome workflow.

The backend will reuse the existing Supabase architecture and introduce dedicated Revenue Intelligence processing and persistence capabilities.

Deterministic services will calculate the metrics and findings. Gemini will interpret those findings, generate hypotheses, synthesize cross-engine patterns, and recommend improvements. The backend will validate all model outputs before presenting or persisting them.

The existing three operational engines will remain authoritative and independent.

**The defining technical principle is that Revenue Intelligence should connect and learn from the existing revenue system without duplicating or disrupting the engines that operate it.**

---

**Document status:** Phase 6 — Technical Design Specification v1.0 proposed baseline.

**Physical schema status:** Pending repository and Supabase verification.

**Next program phase:** Phase 7 — Final implementation, integration, and validation planning, based on the verified technical design and agreed implementation sequence.