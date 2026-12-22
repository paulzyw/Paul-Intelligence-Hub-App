# RevOS Value Engineering Engine — User Manual & Documentation

**Version:** 1.0  
**Scope:** End-to-End 14-Step Value Engineering Workflow, Cross-Cutting Modules, AI Assistants, Deterministic Financial Engine, Executive Reporting, Portability, and Governance  

---

## Table of Contents

1. [Introduction & Core Principles](#1-introduction--core-principles)
2. [Getting Started & Portfolio Management](#2-getting-started--portfolio-management)
3. [Cross-Cutting Workspace Modules](#3-cross-cutting-workspace-modules)
4. [Phase 1 — Project Context & Solution Definition (Steps 1–2)](#4-phase-1--project-context--solution-definition-steps-12)
5. [Phase 2 — Customer Discovery & Value Architecture (Steps 3–8)](#5-phase-2--customer-discovery--value-architecture-steps-38)
6. [Phase 3 — Baseline, Quantification & Financial Modeling (Steps 9–11)](#6-phase-3--baseline-quantification--financial-modeling-steps-911)
7. [Phase 4 — Business Case & Value Realization (Steps 12–14)](#7-phase-4--business-case--value-realization-steps-1214)
8. [Appendix A — AI Reasoning Components (`VE-AI-01` – `VE-AI-12`)](#appendix-a--ai-reasoning-components-ve-ai-01--ve-ai-12)
9. [Appendix B — 8 VE Dimensions Framework](#appendix-b--8-ve-dimensions-framework)
10. [Appendix C — 6 Value Driver Families & 29 Canonical Value Drivers](#appendix-c--6-value-driver-families--29-canonical-value-drivers)
11. [Appendix D — Benefit Types (`BT-01`–`BT-11`) & Calculation Methods (`FM-001`–`FM-015`)](#appendix-d--benefit-types-bt-01bt-11--calculation-methods-fm-001fm-015)
12. [Appendix E — Business Case Sections (`BC-01`–`BC-13`), `BC-VAL` Rules & 7-Page PDF Layout](#appendix-e--business-case-sections-bc-01bc-13-bc-val-rules--7-page-pdf-layout)
13. [Appendix F — Security, RBAC, Quotas & Troubleshooting](#appendix-f--security-rbac-quotas--troubleshooting)

---

## 1. Introduction & Core Principles

The **RevOS Value Engineering Engine** is an end-to-end workspace for building evidence-backed, financially rigorous customer business cases—from initial discovery through post-sale value realization tracking.

### Architectural & Methodology Principles

1. **Evidence Boundary (Fact vs. Assumption vs. AI Hypothesis)**  
   Every claim, KPI baseline, root cause, and financial assumption is tagged with its provenance (`verified_evidence`, `customer_reported`, `user_confirmed`, `documented_solution_capability`, `user_assumption`, `external_benchmark`, `ai_hypothesis`, or `unknown_unvalidated`). AI never fabricates customer data or silently promotes hypotheses into verified facts.

2. **Human-in-the-Loop Confirmation Gates**  
   All 12 AI reasoning assistants (`VE-AI-01` through `VE-AI-12`) produce structured *proposals*. Users must explicitly review and click **Adopt**, **Accept**, **Edit**, or **Reject** before proposals become active project records.

3. **Deterministic Financial Engine**  
   AI assistants never compute NPV, IRR, ROI, payback, or cash-flow totals. All economic outputs are executed deterministically in Step 12 and persisted as immutable calculation runs (`ve_financial_calculation_runs`). Any upstream edit to financial inputs or streams flags the run as **Stale** and requires recalculation before approving a Business Case.

4. **Full Causal Traceability**  
   The engine links every executive claim backward through an auditable chain:  
   `Customer Context → Evidence → Discovery Workshops → Business Problems → Root Causes → VE Dimensions & Impacts → Canonical Value Drivers → Value Hypotheses → KPI Baselines & Assumptions → Benefit & Cost Streams → Calculation Run → Business Case → Post-Sale Telemetry`.

5. **Strict Per-User & Enterprise Data Isolation**  
   Every project is strictly isolated under the authenticated user and active workspace (`Personal` or `Enterprise`). In Enterprise organizations, visibility respects hierarchy scope (`Team View`) and explicit record sharing (`Share / Reassign`).

### The 4-Phase, 14-Step Lifecycle

| Phase | Step Range | Focus |
| :--- | :--- | :--- |
| **Phase 1** | Steps 1–2 | Project Context & Solution Definition |
| **Phase 2** | Steps 3–8 | Customer Discovery & Value Architecture |
| **Phase 3** | Steps 9–11 | Baseline, Quantification & Financial Modeling |
| **Phase 4** | Steps 12–14 | Business Case & Value Realization |

---

## 2. Getting Started & Portfolio Management

When you open the **Value Engineering Engine**, you land on the **Dashboard** and **All VE Projects** views.

### Top Header Controls

- **Team View (Enterprise Only):** Filter portfolio records by your authorized hierarchy scope (e.g., *My Projects*, *Team*, or *Organization*).
- **Refresh:** Reloads the latest project list, trash counter, and active quota status.
- **Import (`.revos-value`):** Available right on the initial portfolio screen so new users or teammates can import an exported Value Engineering project archive into their isolated workspace immediately.
- **Export (`.revos-value`):** Packages one or multiple non-trashed projects into a portable `.revos-value` archive (from the header or per project row).
- **Create VE Project:** Launches the 7-Step Creation Wizard.
- **User Manual:** Opens this guide inside the app with live search, quick step navigation, and Markdown download.

### Portfolio Tabs & Lifecycle States

Inside **All VE Projects**, filter projects across:
- **Active:** Working engagements currently in progress.
- **Archived:** Read-only completed or paused engagements (can be restored via **Restore**).
- **All:** Combined view of Active and Archived projects.
- **Trash:** Soft-deleted projects. From Trash you can **Restore** a project back to its previous state or **Permanently Delete** it.

> **Tip:** Both active and archived projects count toward your workspace **ENT-005 VE Business Cases** quota. Moving unused projects to Trash frees quota capacity after permanent deletion.

### Creating a New Project (Creation Wizard)

Click **Create VE Project** to start either:
- **Blank Standalone Project:** Enter project name, customer organization name, objective, background, and optional analysis horizon (`1`–`20` years; default `3`).
- **Link to CRM Opportunity:** Pre-fill context from an existing opportunity in **Pipeline Canvas** (`pipeline_opportunities`) or **Lead Qualification** (`lead_qualification`).

During creation, you optionally configure the **3D Classification** (defaults to `not_yet_determined` if skipped so you can finish it in Step 1):
1. **Customer Business Segment** (12 sectors / 80 segments)
2. **Revenue Motion** (6 Solution Engagement Motions × 4 Customer Growth Motions)
3. **Solution Category** (15 domains / 66 categories)

Upon completion, the engine seeds **Context Snapshot v1**, **14 workflow steps**, and **6 discovery workshops (`WS-01`–`WS-06`)**.

### Portable Project Archives (`.revos-value` Export / Import)

Use **Export (`.revos-value`)** and **Import (`.revos-value`)** to back up, transfer, or share entire projects across accounts while keeping data isolation intact.

- **What is included:** All 35 Value Engineering project tables (context snapshots, solution profiles, workshops, responses, evidence metadata, problems, root causes, dimensions, value drivers, hypotheses, KPIs, assumptions, financial models, calculation runs, business cases, versions, executive briefs, realization plans, and telemetry) plus inline PDF/image evidence files up to `2 MB` each.
- **Integrity & Security:** Export strips source tenant IDs, owner IDs, membership IDs, and internal CRM links. Every archive carries a **SHA-256 checksum** verified on import.
- **Automatic Deduplication & Quota Check:** Imported projects automatically avoid title collisions and run an **ENT-005** quota pre-check before writing into your account.
- **Quick Onboarding:** New users can click **Import (`.revos-value`)** on the initial empty dashboard to load a full reference engagement immediately.

### Sharing & Reassigning (Enterprise Workspaces)

Inside an open project in an Enterprise organization, users with `revenue_record.share` or `revenue_record.reassign` permissions see **Share / Reassign** in the header. Use it to grant read/edit access to teammates or transfer project ownership.

---

## 3. Cross-Cutting Workspace Modules

When a project is open, the **Workflow Rail** stays pinned at the top with three quick-access workspace views alongside the **4-Phase / 14-Step** lifecycle tabs:

### 3.1 Project Overview

Your command center for a single engagement:
- **Next Recommended Action Engine:** Automatically inspects open impact flags, incomplete classifications, missing objectives, and unexecuted AI runs to direct you to the highest-priority next step.
- **Upstream Impact Flags Banner:** Alerts you when a context snapshot, classification, or assumption changed after downstream steps were completed.
- **4 KPI Summary Cards & Phase Progress Tiles:** Shows lifecycle completion percentage, evidence count, workshop progress (`WS-01`–`WS-06`), and Business Case readiness.

### 3.2 Discovery Workshops Hub (`WS-01` – `WS-06`)

All six structured discovery workshops live here and are also accessible directly via **Step 3 (`WS-01`)** and **Step 4 (`WS-02`)**:

| Workshop | Focus |
| :--- | :--- |
| **WS-01** | Business Context Discovery (linked from Step 3) |
| **WS-02** | Business Problem Discovery (linked from Step 4) |
| **WS-03** | Root Cause Investigation |
| **WS-04** | Business Impact & Scope Discovery |
| **WS-05** | Solution Fit & Capability Alignment |
| **WS-06** | Baseline, KPI & Financial Inputs Discovery |

Within each workshop, questions are organized by tier:
- **Level 1 Standard:** Core methodology questions seeded automatically.
- **Level 1B Contextual:** Industry/motion/solution-specific questions injected from the 3D classification.
- **Level 2 Follow-Ups (`VE-AI-02`):** Adaptive questions generated by AI to close missing evidence or vague responses.
- **Custom Questions:** User-authored discovery questions tailored to the customer.

**Workshop Actions:**
1. Record stakeholder answers and attach supporting files from the Evidence Repository.
2. Run **VE-AI-02** to generate follow-up questions targeting gaps.
3. Run **VE-AI-03 Synthesize** or **VE-AI-04 Gap Audit** to generate a versioned **Workshop Analysis Report**.
4. Review report findings (`Accept` / `Edit` / `Reject`). On `WS-02`, promote verified candidate problems directly into **Step 5 (Business Problems & Root Causes)**.

### 3.3 Evidence Repository

Centralized, private storage (`ve-evidence` bucket) for source documents attached to any project object.

- **Allowed File Types:** `PDF`, `PNG`, `JPEG`, `WEBP`, `TXT`, `CSV`, `JSON`, `XLSX`, `DOCX`.
- **Max File Size:** `2 MB` per file.
- **Provenance Types:** Verified Evidence, Customer Reported, User Confirmed, Documented Capability, User Assumption, External Benchmark, AI Hypothesis, Unknown / Unvalidated.
- **Validation & Linking:** Track confidence and validation status on every artifact, and link evidence records to capabilities, workshop responses, problems, root causes, KPIs, or financial streams across Steps 1–14.

---

## 4. Phase 1 — Project Context & Solution Definition (Steps 1–2)

### Step 1 · Initial Context & 3D Classification

- **Purpose:** Establish the commercial and industry context that powers all downstream taxonomy guidance, contextual workshop questions, and AI reasoning.
- **What to Do:**
  1. Confirm **Customer Organization**, **Project Objective**, **Customer Background**, and **Analysis Horizon** (`1`–`20` years).
  2. Set or refine the **3D Classification**:
     - Customer Business Segment (12 sectors / 80 segments)
     - Revenue Motion: Solution Engagement Motion (SEM) + Customer Growth Motion (CGM)
     - Solution Category (15 domains / 66 categories)
  3. Review the **Cross-Dimensional Contextual Intelligence** preview showing relevant VE Dimensions and typical Value Drivers for your classification.
  4. Save changes to generate a **versioned Context Snapshot**. Changing classifications after later steps are active creates an **Upstream Impact Flag** so you know to review downstream work.
  5. Click **Run VE-AI-01 Customer Context Analyzer** to evaluate strategic context, identify missing information, and review recommendations through the human confirmation gate.
- **Outputs:** Confirmed 3D classification, versioned Context Snapshot, optional CRM Opportunity link, and reviewed `VE-AI-01` context analysis.

### Step 2 · Solution Profile & Capabilities Registry

- **Purpose:** Define the *actual* proposed solution separately from the generic solution category, ensuring value claims rely only on documented capabilities.
- **What to Do:**
  1. Fill out the **Solution Profile**: solution name, vendor name, description, solution form factor, and deployment model.
  2. Add entries to the **Solution Capabilities Registry** and assign each capability's validation status (e.g., documented, unvalidated) and link supporting product docs from the **Evidence Repository**.
  3. Run **VE-AI-06 Solution Capability Analysis** to inspect coverage, capability gaps, and evidence alignment. (The engine strictly prevents unsubstantiated claims not backed by documented capabilities.)
- **Outputs:** Saved Solution Profile, validated Solution Capabilities list, evidence links, and `VE-AI-06` analysis.

---

## 5. Phase 2 — Customer Discovery & Value Architecture (Steps 3–8)

### Step 3 · Discovery Workshop WS-01 (Business Context)

- **Purpose:** Conduct structured customer discovery around operating model, strategic priorities, constraints, and key stakeholders.
- **What to Do:**
  1. Answer **Level 1**, **Level 1B Contextual**, and **Custom** questions in `WS-01`.
  2. Attach source files or meeting notes via the Evidence attachment dialog.
  3. Run **VE-AI-02** to generate Level 2 follow-up questions where details are thin.
  4. Run **VE-AI-03 Synthesize** or **VE-AI-04 Gap Audit** to compile a versioned workshop report.
- **Outputs:** Completed `WS-01` responses, linked evidence, follow-up questions, and Workshop Report.

### Step 4 · Discovery Workshop WS-02 (Business Problems)

- **Purpose:** Uncover, verify, and prioritize real customer business problems—explicitly separating customer-reported complaints from independently verified issues.
- **What to Do:**
  1. Capture stakeholder responses across `WS-02` questions and attach proof artifacts.
  2. Run **VE-AI-03 Synthesize** / **VE-AI-04 Gap Audit** on `WS-02`.
  3. In the **Reports** tab, review candidate business problems and promote verified items into **Step 5**.
- **Outputs:** Structured `WS-02` discovery record and promoted Business Problem candidates.

### Step 5 · Business Problems & Root Causes

- **Purpose:** Maintain the authoritative causal registry linking every prioritized Business Problem to its underlying operational, structural, or technical Root Causes.
- **What to Do:**
  1. Review problems promoted from `WS-02` or add problems directly. Assign validation status (`unreviewed`, `requires_verification`, `verified` / `validated`, etc.) and severity.
  2. Add **Root Causes** linked to each Business Problem, specifying cause category.
  3. Attach **supporting** vs. **contradictory** evidence to test whether each root cause holds up under scrutiny.
  4. Run **VE-AI-03 Root Cause Analyzer** to propose additional causal hypotheses, then explicitly adopt, edit, or reject each draft.
- **Outputs:** Validated Business Problems, mapped Root Causes, supporting/contradictory evidence links.

### Step 6 · VE Dimensions & Business Impacts

- **Purpose:** Evaluate where business performance is impacted across the universal **8 VE Dimensions (`VE-D01`–`VE-D08`) & 65 Subdimensions** framework (see [Appendix B](#appendix-b--8-ve-dimensions-framework)).
- **What to Do:**
  1. Prerequisite: Define at least one Business Problem in Step 5 before running AI.
  2. Click **Run VE-AI-05 Assessment** to evaluate relevant dimensions and subdimensions against your project's problems and root causes.
  3. Review and adjust each dimension's applicability (`relevant`, `potentially_relevant`, `not_relevant`) and priority (`high`, `medium`, `low`). Not all 8 dimensions must apply to every project.
  4. Record or adopt **Business Impacts** specifying impact type, severity, and recurrence tied back to root causes.
- **Outputs:** Prioritized VE Dimension assessments and structured Business Impacts registry.

### Step 7 · Value Driver Tree

- **Purpose:** Map how documented solution capabilities address root causes through standardized value creation mechanisms while preventing double-counting.
- **What to Do:**
  1. Select canonical Value Drivers from the **29 Canonical Value Drivers across 6 Families** (see [Appendix C](#appendix-c--6-value-driver-families--29-canonical-value-drivers)).
  2. Run **Run VE-AI-07 Architect** (requires at least one Business Problem in Step 5) to propose recommended canonical Value Drivers, capability-to-driver mappings, and causal edge suggestions.
  3. Adopt desired proposals into your active **Value Driver Tree** (`Problem → Root Cause → Solution Capability → Value Driver`).
  4. Review **Solution Mappings** and **Double-Counting Overlap Checks** for drivers that frequently overlap (e.g., `VD-OP-001` vs. `VD-OP-003` or `VD-CO-001`). Exclude or split overlapping mechanisms before financial modeling.
- **Outputs:** Project-specific Value Driver instances, Solution Mappings, causal tree edges, and overlap risk audit.

### Step 8 · Value Hypotheses

- **Purpose:** Translate the Value Driver Tree into explicit, testable hypotheses connecting solution mechanisms to expected operational and economic outcomes.
- **What to Do:**
  1. Run **VE-AI-08 Value Hypothesis Generator** to draft structured hypotheses and supporting assumptions, or create hypotheses manually.
  2. Review each proposal through the **Accept / Edit / Reject** gate.
  3. Verify **causal chain completeness**, expected improvement range, required preconditions, confidence tier, and verification criteria.
- **Outputs:** Reviewed Value Hypotheses ready for KPI baseline quantification.

---

## 6. Phase 3 — Baseline, Quantification & Financial Modeling (Steps 9–11)

### Step 9 · Baselines, 3-Level KPIs & Assumptions

- **Purpose:** Establish verified current-state operational baselines, target KPIs, and transparent modeling assumptions (`WS-06` alignment).
- **What to Do:**
  1. Click **Run VE-AI-09 KPI Advisor** to propose 3-level KPIs and planning assumptions.
  2. **Understanding the Confirmation Banner:** When `VE-AI-09` finishes, proposals appear inside an amber **VE-AI-09 Proposal · Confirmation Required** panel. The amber highlight indicates AI-generated drafts that have **not yet been committed to your active registry**. Click **Adopt KPI** on individual KPI cards (or **Adopt** on proposed assumptions) to confirm and copy them into the **Baseline vs Target KPI Registry** and Assumptions table. Note that cards showing `Baseline: TBD` simply mean the AI did not find a verified baseline number in discovery notes—you enter the real baseline value directly in the Registry editor after adopting.
  3. Use **Add KPI Baseline** (or edit an adopted KPI) to configure:
     - **KPI Code & Name**
     - **Directionality:** `Increase is Better`, `Decrease is Better`, `Target Range`, or `Context Dependent` *(critical for Step 14 variance coloring!)*
     - **Baseline Value & Target Value**
     - **Unit** (e.g., `%`, `hours`, `months`, `USD`) and **Cadence** (`monthly`, `quarterly`, `annual`)
     - **Validation Status:** `unreviewed`, `requires_verification`, `validated`, or `rejected`
     - **Definition & Calculation Notes**
  4. Document and validate **Assumptions** across categories (`operational`, `financial`, `technical`, `market`, `organizational`), keeping clear separation between verified customer facts, user assumptions, and external benchmarks.
  5. Toggle **Mark Step 9 Complete** when baselines and assumptions are ready.
- **Outputs:** Baseline vs Target KPI Registry, validated Assumptions register, and `VE-AI-09` audit log.

### Step 10 · Economic Benefits

- **Purpose:** Quantify operational improvements into structured annual/periodic economic benefit streams.
- **What to Do:**
  1. Create **Benefit Streams** linked to active Value Drivers and KPIs.
  2. Assign each stream:
     - **Benefit Type (`BT-01` – `BT-11`)** (see [Appendix D](#appendix-d--benefit-types-bt-01bt-11--calculation-methods-fm-001fm-015))
     - **Calculation Method (`run_rate_ramp` or `FM-001` – `FM-015`)**
     - **Full Run-Rate Value**, **Start Period**, **Duration**, and **Recurrence** (`recurring` vs. `one_time`; `FM-007` and `BT-06` follow one-time handling in calculations)
     - **Ramp Profile / Inline Periodic Amounts** for custom period-by-period realization (e.g., partial Year 1 adoption)
  3. Manage **Overlap Status** and **Validation Status** (`excluded` streams are retained for audit history but omitted from deterministic totals).
- **Outputs:** Classified, ramp-scheduled Benefit Streams ready for cash-flow evaluation.

### Step 11 · Investment & Total Cost of Ownership (TCO)

- **Purpose:** Configure financial model parameters and capture every initial and recurring cost required to achieve the modeled benefits.
- **What to Do:**
  1. Configure **Financial Model Settings**:
     - **Currency** (e.g., `USD`)
     - **Analysis Horizon:** Years or Months (`1`–`20` years or `1`–`120` months)
     - **Annual Discount Rate** (e.g., `9.5%`; automatically converts to periodic monthly rate when using monthly horizons)
     - **Cash Flow Timing:** `end_of_period` or `start_of_period`
  2. Add **Cost Streams** classified as:
     - **Initial Implementation / Capex (`initial_investment`):** Typically Year 0 (`start_period = 0`).
     - **Recurring Subscription / Services / Opex (`recurring_cost`):** Typically starting Period 1 with optional duration or explicit period overrides.
  3. Mark excluded or superseded cost items as `excluded` rather than deleting if you want to preserve audit history.
- **Outputs:** Financial Model configuration and complete TCO cost schedule.

---

## 7. Phase 4 — Business Case & Value Realization (Steps 12–14)

### Step 12 · Deterministic Financial Evaluation & Sensitivity

- **Purpose:** Execute server-side deterministic financial evaluation and persist immutable audit snapshots.
- **What to Do:**
  1. Optionally set **Ramp Offset (mo)** (`0`–`24`) to model implementation/launch delay before benefits start. *(Leave `0` if lag is already built into Step 10 Year 1 values.)*
  2. Click **Execute Calculation Run** to compute and persist a new immutable `ve_financial_calculation_runs` snapshot containing:
     - **ROI %** (Net Benefit / TCO)
     - **NPV** (at configured annual discount rate) & **BCR** (Benefit-to-Cost Ratio)
     - **Simple Payback** & **Discounted Payback** (months)
     - **IRR %** & Viability indicator
     - **Periodic & Cumulative Cash-Flow Trajectory Chart** (Cost vs. Gross Benefit vs. Cumulative Cash Flow)
     - **Scenario Analysis:** Conservative, Base, and Upside
     - **Tornado Sensitivity Chart:** Downside vs. Upside NPV delta ranked by spread
     - **Deterministic Audit Checks:** `VAL-FIN` and `REC-FIN` verification checks
  3. Use the **Run History Selector** to inspect prior runs. If Step 10 or Step 11 changes later, an amber **Stale Alert** banner appears—click **Re-Run Calculation** before compiling or approving a Business Case.
  4. Optionally click **AI Narrative Interpreter** (`VE-AI-09`) to generate plain-language executive commentary on the authoritative run.
  5. Toggle **Mark Step 12 Complete**.
- **Outputs:** Authoritative immutable Calculation Run, cash-flow tables, scenario/sensitivity bounds, and audit checks.

### Step 13 · Executive Business Case Studio & Stakeholder Briefs

- **Purpose:** Synthesize all discovery, causal architecture, and deterministic financial math into a 13-section Executive Business Case, validate governance rules, export executive deliverables, and tailor stakeholder briefs.
- **What to Do:**
  1. Click **Compile Case** or **VE-AI-10 Synthesize Case** to generate a versioned Business Case automatically bound to the **latest** Step 12 Calculation Run.
  2. **13 Canonical Sections (`BC-01` – `BC-13`):** Click any section to edit its narrative using the built-in rich-text (**Tiptap**) editor. Saving creates a new immutable **Version History** snapshot (`v1`, `v2`, …) that can be restored later. *(All HTML output renders through an allowlisted React parser for XSS safety.)*
  3. **Validation Panel (`BC-VAL-001` – `BC-VAL-020`):** Review blocking errors and warnings (see [Appendix E](#appendix-e--business-case-sections-bc-01bc-13-bc-val-rules--7-page-pdf-layout)). Approval is blocked (`409`) if the linked calculation run is **Stale** or required blocking checks fail.
  4. **Report Export Dropdown:** Click **Report Export** and select:
     - **7-Page PDF Studio:** Opens a full-screen A4 print/PDF preview (`Download 7-Page PDF` via `html-to-image` + `jsPDF`, or `Print` outside embedded frames).
     - **JSON Download:** Exports structured Business Case JSON.
  5. **VE-AI-11 Executive Stakeholder Communication Builder:** Generate role-tailored briefs (pending human review) for **CFO**, **CEO**, **COO**, **CIO / CTO**, **Business Unit Leader**, or **Executive Sponsor / Steering Committee**.
- **Outputs:** Versioned Business Case, governance validation report, 7-page executive PDF, JSON export, and audience-specific executive briefs.

### Step 14 · Value Realization Plan & Telemetry

- **Purpose:** Operationalize the approved Business Case into a 5-phase post-sale delivery roadmap and track real-world KPI attainment against targets.
- **What to Do:**
  1. **5-Phase Value Realization Plan:**
     - **Phase 1 — Baseline:** Establish verified baseline KPIs, ownership, and governance cadences.
     - **Phase 2 — Deploy:** Implement core solution capabilities, integrations, and workflows.
     - **Phase 3 — Adopt:** Scale user enablement across target business units and regions.
     - **Phase 4 — Realize:** Track operational KPI improvements and capture audited economic benefits.
     - **Phase 5 — Optimize:** Compare expectation vs. actual realized value and tune performance.
  2. **Milestones & Activities:** Create, assign, and track status for implementation milestones across all five phases.
  3. **Log Measurement (Periodic Telemetry):**
     - Select an operational KPI from the dropdown—its **Target Value** auto-fills from Step 9 automatically.
     - Enter the **Observed Actual Value**, measurement date, and notes.
  4. **Realization Variance Chart & KPI Filter:**
     - Filter the variance chart by a specific KPI to inspect trend attainment clearly.
     - Variance coloring is **direction-aware**: for `decrease_is_better` KPIs (e.g., Cycle Time, Error Rate, Cost per Unit), values *below* target show **green** (favorable) and values *above* target show **red** (unfavorable); for `increase_is_better` KPIs, higher-than-target values show **green**.
  5. **VE-AI-12 Realization Insights:** Generate post-sale variance analysis and recommended optimization milestones, with one-click milestone adoption.
  6. **Export Telemetry (CSV):** Export periodic realization readings for external reporting or BI dashboards.
- **Outputs:** Active 5-phase realization plan, tracked milestones, logged KPI telemetry readings, direction-aware variance charts, CSV export, and `VE-AI-12` variance insights.

---

## Appendix A — AI Reasoning Components (`VE-AI-01` – `VE-AI-12`)

All AI executions run strictly server-side through the `value-engineering` Edge Function with JWT verification, EFME feature authorization, and Gemini quota accounting (`ENT-001`, `ENT-008`, `ENT-009`).

| ID | Name | Domain / Step | Purpose |
| :--- | :--- | :--- | :--- |
| **VE-AI-01** | Customer Context Analyzer | Step 1 | Evaluates 3D classification, strategic context, and missing discovery facts. |
| **VE-AI-02** | Contextual Discovery Question Generator | Steps 3–4 / Workshops | Proposes Level-2 follow-up questions targeting evidence gaps. |
| **VE-AI-03** | Workshop Synthesis / Root Cause Analyzer | Steps 3–5 | Synthesizes discovery findings and proposes causal root cause drafts. |
| **VE-AI-04** | Workshop Gap Audit | Workshops (`WS-01`–`06`) | Audits discovery responses for contradictions, thin answers, and missing proof. |
| **VE-AI-05** | Multi-Dimensional VE & Impact Analyzer | Step 6 | Recommends applicable VE Dimensions (`VE-D01`–`08`), subdimensions, and business impacts. |
| **VE-AI-06** | Solution Capability Analyzer | Step 2 | Evaluates documented capabilities, gaps, and evidence alignment. |
| **VE-AI-07** | Value Driver Tree Architect | Step 7 | Recommends canonical Value Drivers, capability mappings, and overlap checks. |
| **VE-AI-08** | Value Hypothesis Proposal Generator | Step 8 | Drafts testable value hypotheses, ranges, and required assumptions. |
| **VE-AI-09** | KPI & Baseline Advisor / Financial Interpreter | Steps 9 & 12 | Proposes 3-level KPIs/assumptions (Step 9) and interprets authoritative calculation runs (Step 12). |
| **VE-AI-10** | Business Case Synthesis Generator | Step 13 | Synthesizes the 13-section Executive Business Case (`BC-01`–`BC-13`). |
| **VE-AI-11** | Executive Stakeholder Communication Architect | Step 13 | Generates audience-specific briefs (CFO, CEO, COO, CIO/CTO, BU Leader, Sponsor). |
| **VE-AI-12** | Realization Planner & Variance Analyst | Step 14 | Analyzes post-sale telemetry variances and recommends optimization milestones. |

---

## Appendix B — 8 VE Dimensions Framework

The universal framework contains **8 primary dimensions** and **65 subdimensions** (`ve-dimensions-framework.json` v1.0.0):

| ID | Dimension Name | Subdimensions | Analytical Focus |
| :--- | :--- | :---: | :--- |
| **VE-D01** | Operational Performance | 8 | Effectiveness, efficiency, productivity, quality, and consistency of operational processes. |
| **VE-D02** | Asset & Equipment Performance | 8 | Asset reliability, availability, utilization, maintenance effectiveness, and lifecycle economics. |
| **VE-D03** | Cost & Resource Efficiency | 8 | Use of financial, human, material, energy, and operating resources. |
| **VE-D04** | Revenue & Business Growth | 9 | Revenue generation, customer acquisition/retention, sales productivity, and commercial expansion. |
| **VE-D05** | Working Capital & Financial Performance | 8 | Cash flow, working capital, financial resources, capital investment, and financial performance. |
| **VE-D06** | Risk, Compliance & Resilience | 8 | Operational, financial, regulatory, cybersecurity, safety, and business continuity risks. |
| **VE-D07** | Sustainability & Environmental Performance | 8 | Energy, water, materials efficiency, and environmental impact. |
| **VE-D08** | Strategic & Organizational Performance | 8 | Strategy execution, decision quality, resource coordination, and workforce effectiveness. |

---

## Appendix C — 6 Value Driver Families & 29 Canonical Value Drivers

From `value-driver-configuration.json` (v1.0.0). Custom canonical driver creation is disabled to preserve cross-project comparability; custom project-specific descriptions are supported on every driver instance.

### `VD-F01` · Operational Efficiency (`OP`) — 5 Drivers
- `VD-OP-001` Process Productivity Improvement
- `VD-OP-002` Process Cycle Time Reduction
- `VD-OP-003` Throughput and Capacity Improvement
- `VD-OP-004` Quality and Rework Improvement
- `VD-OP-005` Workflow Automation

### `VD-F02` · Cost Optimization (`CO`) — 6 Drivers
- `VD-CO-001` Labor Cost Optimization
- `VD-CO-002` Material and Consumable Optimization
- `VD-CO-003` Energy and Utility Optimization
- `VD-CO-004` Maintenance and Asset Cost Optimization
- `VD-CO-005` Procurement Cost Optimization
- `VD-CO-006` Waste and Loss Reduction

### `VD-F03` · Revenue and Commercial Growth (`RG`) — 6 Drivers
- `VD-RG-001` Customer Acquisition Improvement
- `VD-RG-002` Revenue Conversion Improvement
- `VD-RG-003` Customer Retention Improvement
- `VD-RG-004` Customer Expansion Improvement
- `VD-RG-005` Pricing and Margin Optimization
- `VD-RG-006` Time-to-Market Acceleration

### `VD-F04` · Working Capital and Financial Efficiency (`WC`) — 4 Drivers
- `VD-WC-001` Receivables and Collection Efficiency
- `VD-WC-002` Inventory Capital Optimization
- `VD-WC-003` Payables and Payment Management
- `VD-WC-004` Capital and Cash Flow Efficiency

### `VD-F05` · Risk Reduction and Business Resilience (`RK`) — 4 Drivers
- `VD-RK-001` Operational Risk Reduction
- `VD-RK-002` Compliance and Regulatory Risk Reduction
- `VD-RK-003` Cybersecurity and Information Risk Reduction
- `VD-RK-004` Business Continuity and Supply Chain Resilience

### `VD-F06` · Sustainability and Strategic Performance (`ST`) — 4 Drivers
- `VD-ST-001` Environmental Resource Efficiency
- `VD-ST-002` Carbon and Emissions Reduction
- `VD-ST-003` Management Decision Effectiveness
- `VD-ST-004` Workforce and Organizational Effectiveness

---

## Appendix D — Benefit Types (`BT-01`–`BT-11`) & Calculation Methods (`FM-001`–`FM-015`)

### Benefit Types

| ID | Label | Category |
| :--- | :--- | :--- |
| `BT-01` | Direct Cost Reduction | Cost Savings |
| `BT-02` | Cost Avoidance | Cost Avoidance |
| `BT-03` | Operational Productivity Gain | Productivity |
| `BT-04` | Cycle Time & Speed Acceleration | Time-to-Value |
| `BT-05` | Revenue Expansion / Earlier Commercialization | Revenue Growth |
| `BT-06` | Revenue Retention & Churn Reduction | Revenue Protection |
| `BT-07` | Risk & Compliance Loss Prevention | Risk Mitigation |
| `BT-08` | Capital & Asset Utilization Efficiency | Working Capital |
| `BT-09` | Vendor & Tool Consolidation Savings | Cost Savings |
| `BT-10` | Quality & Rework Reduction | Operational Quality |
| `BT-11` | Strategic & Customer Experience Uplift | Strategic Value |

### Calculation Methods

- `run_rate_ramp` — Run-Rate & Periodic Ramp
- `FM-001` — Direct Operating Cost Reduction
- `FM-002` — Labor Cost Reduction
- `FM-003` — Material Cost Reduction
- `FM-004` — Energy Cost Reduction
- `FM-005` — Recoverable Production Value
- `FM-006` — Incremental Contribution Margin
- `FM-007` — Working Capital Release *(One-Time)*
- `FM-008` — Financing Cost Reduction
- `FM-009` — Expected Loss Reduction
- `FM-010` — Capital Expenditure Avoidance
- `FM-011` — Cost Avoidance
- `FM-012` — Revenue Leakage Recovery
- `FM-013` — Time-to-Market Acceleration
- `FM-014` — Asset Lifecycle Extension
- `FM-015` — Productivity-Capacity Benefit

---

## Appendix E — Business Case Sections (`BC-01`–`BC-13`), `BC-VAL` Rules & 7-Page PDF Layout

### 13 Canonical Business Case Sections

| ID | Title | Content Summary |
| :--- | :--- | :--- |
| `BC-01` | Executive Summary | Challenge, solution, expected value & modeled outcome |
| `BC-02` | Business Need & Current State | Operating context, problems, root causes & baseline |
| `BC-03` | Current-State & Future-State Process | Workflow transformation & documented capabilities |
| `BC-04` | Business Objectives & KPI Framework | Measurable objectives, units & KPI targets |
| `BC-05` | Value Driver Tree | Problem → Root Cause → Capability → Driver → Benefit |
| `BC-06` | Benefits Model | Financial & non-financial benefit streams & classification |
| `BC-07` | Investment & Total Cost of Ownership | Initial investment, recurring costs & TCO |
| `BC-08` | Benefit Realization Ramp | Periodic realization schedule & timing dependencies |
| `BC-09` | Cash-Flow Summary | Periodic & cumulative net cash flow |
| `BC-10` | Financial Evaluation | ROI, NPV, IRR, simple & discounted payback |
| `BC-11` | Sensitivity & Scenario Analysis | Conservative, Base, Upside & Tornado drivers |
| `BC-12` | Implementation & Value Realization Plan | 5-phase roadmap & telemetry accountability |
| `BC-13` | Executive Decision Page | Opportunity, Value, Investment & Key Considerations |

### 7-Page PDF Studio Structure

| Page | Title & Contents |
| :--- | :--- |
| **Page 1** | Cover, Headline Metrics & **1. Executive Summary (`BC-01`)** including **1.1 Business Challenge**, **1.2 Business Problem**, **1.3 Root Cause**, and **1.4 Proposed Solution Capabilities** |
| **Page 2** | **2. Executive Decision Brief (`BC-13`)** — Opportunity, Quantified Value Outcome, Required Investment & TCO, Key Decision Considerations |
| **Page 3** | **3. Business Need, Transformation & Value Architecture (`BC-02`–`BC-05`)** — Business Need & Current State, **Current vs. Future Process (Before / After)**, Value Driver Tree Summary, Objectives & Baseline KPIs table |
| **Page 4** | **4. Quantified Benefits & Total Cost of Ownership (`BC-06`–`BC-08`)** — Benefit Streams table & Investment / Cost Schedule table |
| **Page 5** | **5. Cash Flow, Financial Outcome & Sensitivity (`BC-09`–`BC-11`)** — Cash-Flow Table, **Financial Evaluation (`BC-10`)**, Conservative/Base/Upside Scenarios & Tornado Sensitivity Bounds |
| **Page 6** | **6. 5-Phase Implementation & Value Realization Plan (`BC-12`)** — Phase 1 Baseline through Phase 5 Optimize |
| **Page 7** | **7. Executive Decision Page** — `1. The Opportunity`, `2. The Value`, `3. The Investment`, `4. Modeled Economics` (Gross Value, Expected Net Value / Cumulative CF, ROI, NPV, IRR, Payback), `5. Key Decision Considerations`, Disclosed Assumptions & `BC-VAL` Governance Gate Summary |

### 20 `BC-VAL` Validation Rules

- **Blocking Errors (`error`):** `BC-VAL-001` Required Section Count (13), `BC-VAL-002` Section Sequence, `BC-VAL-003` Required Content Blocks, `BC-VAL-004` Business Claim Traceability, `BC-VAL-006` Solution Capability Traceability, `BC-VAL-007` Value Driver References, `BC-VAL-008` Benefit Classification, `BC-VAL-009` Financial Calculation Run Reference (non-stale), `BC-VAL-010` Single Calculation Run Consistency, `BC-VAL-011` Financial Metric Reconciliation, `BC-VAL-012` Financial Period & Currency Explicit, `BC-VAL-016` Financial Metric Validity, `BC-VAL-017` Unsupported Commitment Prevention, `BC-VAL-018` Human Review Gate, `BC-VAL-019` Version Metadata Preserved, `BC-VAL-020` Historical Version Preservation.
- **Advisory Warnings (`warning`):** `BC-VAL-005` Problem & Root Cause Validation, `BC-VAL-013` Assumption Disclosure, `BC-VAL-014` Double-Counting Disclosure, `BC-VAL-015` Missing Evidence Disclosure.

---

## Appendix F — Security, RBAC, Quotas & Troubleshooting

### Workspace Entitlements & Quotas (EFME)

The Value Engineering engine (`T-VE-000`) is enabled across all 7 RevOS roles (subject to organization subscription and Enterprise seat license allocation). Key metered entitlements:

| Entitlement | ID | Free | Paid | Super Paid | Enterprise (Base × Seats) | Strategic Partner | RevOS / Super Admin |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Monthly AI Credits** | `ENT-001` | 100 | 500 | 1,000 | 1,500 × seats | 1,000 | 1,000 |
| **VE Business Cases** *(active + archived)* | `ENT-005` | 1 | 5 | 20 | 30 × seats | 20 | 20 |
| **Gemini RPM Limit** | `ENT-008` | 1 | 3 | 6 | 6 | 6 | 15 |
| **Gemini RPD Limit** | `ENT-009` | 20 | 50 | 50 | 50 | 50 | 500 |

### Common Questions & Troubleshooting

- **Why does `VE-AI-09 Proposal · Confirmation Required` stay amber with `TBD` baselines?**  
  The amber card holds AI-proposed drafts awaiting your review. Click **Adopt KPI** or **Adopt** to move items into your active Step 9 registry. `TBD` means no verified baseline number was present in discovery data—enter the actual figure in the registry editor after adopting.
- **Why can't I approve my Business Case in Step 13?**  
  Check the **BC-VAL Validation Panel** and Step 12 stale status. If Benefit/Cost streams or financial parameters changed after the pinned calculation run, return to **Step 12**, click **Execute Calculation Run**, then compile a new Business Case version in Step 13.
- **Why does Step 7 say a Business Problem is required?**  
  `VE-AI-05` (Step 6) and `VE-AI-07` (Step 7) anchor analysis on verified problems. Add or promote at least one problem in **Step 5** first.
- **Why is a newly selected Value Driver missing from Step 14's KPI dropdown?**  
  Step 14's **Operational KPI** dropdown reads KPIs registered in **Step 9 (`Baseline vs Target KPI Registry`)**, not raw drivers directly. Adopt or create the KPI in Step 9 first so Step 14 can auto-fill its target and directionality.
- **Why is my evidence upload rejected?**  
  Confirm the file is `2 MB` or smaller and uses an allowed MIME type (`PDF`, `PNG`, `JPEG`, `WEBP`, `TXT`, `CSV`, `JSON`, `XLSX`, `DOCX`).
- **How do I move a project between accounts safely?**  
  Use **Export (`.revos-value`)** on the source account and **Import (`.revos-value`)** on the destination account. Source tenant/user IDs and CRM foreign keys are stripped automatically, and the destination account receives a clean isolated copy.
