import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  BookOpen,
  Download,
  Search,
  X
} from 'lucide-react';
import type { VEWorkspaceSection } from '../types';

export interface VEManualModalProps {
  isOpen: boolean;
  onClose: () => void;
  hasActiveProject: boolean;
  initialSectionId?: string;
  onJumpToSection?: (section: VEWorkspaceSection) => void;
}

interface ManualBlock {
  heading?: string;
  body?: string;
  bullets?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
  callout?: {
    title: string;
    text: string;
  };
}

interface ManualEntry {
  id: string;
  group: string;
  navLabel: string;
  eyebrow: string;
  title: string;
  summary: string;
  jumpSection?: VEWorkspaceSection;
  jumpLabel?: string;
  blocks: ManualBlock[];
}

const MANUAL_ENTRIES: ReadonlyArray<ManualEntry> = [
  {
    id: 'overview',
    group: 'Getting Started',
    navLabel: 'Introduction & Principles',
    eyebrow: 'Foundation',
    title: 'Value Engineering Engine Overview',
    summary:
      'An end-to-end 4-phase, 14-step workspace for building evidence-backed, financially rigorous customer business cases—from initial discovery through post-sale value realization.',
    blocks: [
      {
        heading: 'Core Methodology Principles',
        bullets: [
          'Evidence Boundary: Every claim, KPI baseline, root cause, and financial assumption is classified by provenance (verified evidence, customer reported, user confirmed, documented capability, user assumption, external benchmark, AI hypothesis, or unknown).',
          'Human-in-the-Loop Confirmation Gates: All 12 AI assistants (VE-AI-01 through VE-AI-12) produce proposals only. Users must explicitly Adopt, Accept, Edit, or Reject items before they enter active project registries.',
          'Deterministic Financial Engine: AI never calculates NPV, IRR, ROI, payback, or cash-flow totals. All math executes deterministically in Step 12 as immutable calculation runs.',
          'Full Causal Traceability: Context → Evidence → Workshops → Problems → Root Causes → VE Dimensions → Value Drivers → Hypotheses → KPIs & Assumptions → Benefit/Cost Streams → Calculation Run → Business Case → Post-Sale Telemetry.',
          'Strict Tenant & Enterprise Isolation: Projects remain isolated per authenticated user and workspace, with optional hierarchy scoping and explicit sharing in Enterprise organizations.'
        ]
      },
      {
        heading: 'The 4-Phase, 14-Step Lifecycle',
        table: {
          headers: ['Phase', 'Steps', 'Primary Focus'],
          rows: [
            ['Phase 1', 'Steps 1–2', 'Project Context & Solution Definition'],
            ['Phase 2', 'Steps 3–8', 'Customer Discovery & Value Architecture'],
            ['Phase 3', 'Steps 9–11', 'Baseline, Quantification & Financial Modeling'],
            ['Phase 4', 'Steps 12–14', 'Business Case & Value Realization']
          ]
        }
      }
    ]
  },
  {
    id: 'portfolio',
    group: 'Getting Started',
    navLabel: 'Portfolio & .revos-value',
    eyebrow: 'Workspace Management',
    title: 'Portfolio, Creation Wizard & .revos-value Archives',
    summary:
      'Create standalone or CRM-linked engagements, organize lifecycle states across Active/Archived/Trash, share inside Enterprise teams, and transfer full projects via portable .revos-value archives.',
    blocks: [
      {
        heading: 'Creating a Project',
        bullets: [
          'Click Create VE Project from the top header or dashboard.',
          'Start blank (standalone) or link to an existing opportunity from Pipeline Canvas or Lead Qualification to pre-fill customer context.',
          'Set project name, customer organization, objective, background, and analysis horizon (1–20 years, default 3).',
          'Configure 3D Classification (Business Segment, Revenue Motion SEM + CGM, Solution Category) or leave as not_yet_determined to complete in Step 1.',
          'Creation automatically seeds Context Snapshot v1, all 14 workflow steps, and discovery workshops WS-01 through WS-06.'
        ]
      },
      {
        heading: 'Lifecycle Tabs & Quota Behavior',
        table: {
          headers: ['Tab', 'Meaning', 'Available Actions'],
          rows: [
            ['Active', 'Working engagements in progress', 'Open, Export, Archive, Move to Trash'],
            ['Archived', 'Paused or completed read-only projects', 'Open, Export, Restore, Move to Trash'],
            ['All', 'Combined Active and Archived portfolio', 'All non-trashed actions'],
            ['Trash', 'Soft-deleted engagements', 'Restore to prior state or Permanently Delete']
          ]
        },
        callout: {
          title: 'ENT-005 Quota Tip',
          text: 'Both Active and Archived projects count toward your workspace VE Business Cases quota (ENT-005). Permanently deleting unused projects from Trash releases capacity.'
        }
      },
      {
        heading: 'Export & Import (.revos-value)',
        bullets: [
          'Export (.revos-value) packages all 35 Value Engineering project tables plus inline PDF/image evidence files up to 2 MB each.',
          'Tenant IDs, owner IDs, membership IDs, and internal CRM links are stripped automatically for safe cross-account sharing.',
          'Archives carry a SHA-256 checksum verified during import.',
          'Import (.revos-value) is available on the initial dashboard so new users can load a full engagement immediately with automatic title deduplication and quota pre-checks.'
        ]
      }
    ]
  },
  {
    id: 'cross_cutting',
    group: 'Cross-Cutting Tools',
    navLabel: 'Overview, Workshops & Evidence',
    eyebrow: 'Workspace Rail',
    title: 'Project Overview, Discovery Hub & Evidence Repository',
    summary:
      'Three pinned cross-cutting views accessible from the Workflow Rail throughout every phase of an active engagement.',
    jumpSection: 'overview',
    jumpLabel: 'Open Project Overview',
    blocks: [
      {
        heading: 'Project Overview',
        bullets: [
          'Displays the Next Recommended Action computed from open impact flags, incomplete classifications, missing objectives, and pending AI runs.',
          'Surfaces Upstream Impact Flags whenever Step 1 classifications or context snapshots change after downstream steps are underway.',
          'Summarizes 14-step completion progress, evidence count, workshop progress (WS-01 to WS-06), and phase status.'
        ]
      },
      {
        heading: 'Discovery Workshops Hub (WS-01 to WS-06)',
        table: {
          headers: ['ID', 'Workshop Focus'],
          rows: [
            ['WS-01', 'Business Context Discovery (linked to Step 3)'],
            ['WS-02', 'Business Problem Discovery (linked to Step 4)'],
            ['WS-03', 'Root Cause Investigation'],
            ['WS-04', 'Business Impact & Scope Discovery'],
            ['WS-05', 'Solution Fit & Capability Alignment'],
            ['WS-06', 'Baseline, KPI & Financial Inputs Discovery']
          ]
        }
      },
      {
        heading: 'Evidence Repository (ve-evidence)',
        bullets: [
          'Allowed formats: PDF, PNG, JPEG, WEBP, TXT, CSV, JSON, XLSX, DOCX.',
          'Maximum file size: 2 MB per uploaded file.',
          'Every artifact records a provenance type, validation status, and confidence tier.',
          'Link evidence items directly to capabilities, workshop answers, problems, root causes, KPIs, or financial streams.'
        ]
      }
    ]
  },
  {
    id: 'step_1',
    group: 'Phase 1 · Steps 1–2',
    navLabel: '01 · Initial Context',
    eyebrow: 'Phase 1 · Step 1 of 14',
    title: 'Initial Context & 3D Classification',
    summary:
      'Anchor the customer engagement using the 3D classification taxonomy, define the engagement objective and horizon, and run VE-AI-01 context analysis.',
    jumpSection: 'step_1',
    jumpLabel: 'Open Step 1',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Confirm Customer Organization, Project Objective, Customer Background, and Analysis Horizon (1–20 years).',
          'Set the 3D Classification: Customer Business Segment (12 sectors / 80 segments), Revenue Motion (6 SEM × 4 CGM), and Solution Category (15 domains / 66 categories).',
          'Inspect the Cross-Dimensional Intelligence preview showing relevant VE Dimensions and typical Value Drivers.',
          'Save changes to create a versioned Context Snapshot. Changing classifications later raises an Upstream Impact Flag for downstream review.',
          'Run VE-AI-01 Customer Context Analyzer to identify context gaps and review recommendations through the human confirmation gate.'
        ]
      }
    ]
  },
  {
    id: 'step_2',
    group: 'Phase 1 · Steps 1–2',
    navLabel: '02 · Solution Definition',
    eyebrow: 'Phase 1 · Step 2 of 14',
    title: 'Solution Profile & Capabilities Registry',
    summary:
      'Define the actual proposed solution separately from the generic solution category so all downstream value claims rely strictly on documented capabilities.',
    jumpSection: 'step_2',
    jumpLabel: 'Open Step 2',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Complete the Solution Profile: solution name, vendor name, description, solution form factor, and deployment model.',
          'Register individual Solution Capabilities with explicit validation statuses.',
          'Attach product specifications, architecture docs, or release notes from the Evidence Repository.',
          'Run VE-AI-06 Solution Capability Analysis to evaluate coverage, gaps, and evidence alignment without unsupported claims.'
        ]
      }
    ]
  },
  {
    id: 'step_3',
    group: 'Phase 2 · Steps 3–8',
    navLabel: '03 · WS-01 Context Discovery',
    eyebrow: 'Phase 2 · Step 3 of 14',
    title: 'Discovery Workshop WS-01 (Business Context)',
    summary:
      'Capture structured operating context, strategic priorities, constraints, and stakeholder perspectives with adaptive AI follow-up questions.',
    jumpSection: 'step_3',
    jumpLabel: 'Open Step 3',
    blocks: [
      {
        heading: 'Question Tiers & Actions',
        bullets: [
          'Level 1 Standard: Core methodology questions seeded automatically.',
          'Level 1B Contextual: Questions injected based on your Step 1 3D classification.',
          'Level 2 Follow-Ups (VE-AI-02): Targeted follow-ups proposed by AI to close missing evidence or thin answers.',
          'Custom Questions: Add customer-specific questions as needed.',
          'Run VE-AI-03 Synthesize or VE-AI-04 Gap Audit to compile a versioned Workshop Analysis Report.'
        ]
      }
    ]
  },
  {
    id: 'step_4',
    group: 'Phase 2 · Steps 3–8',
    navLabel: '04 · WS-02 Problem Discovery',
    eyebrow: 'Phase 2 · Step 4 of 14',
    title: 'Discovery Workshop WS-02 (Business Problems)',
    summary:
      'Uncover and prioritize customer business problems while distinguishing customer-reported complaints from independently verified issues.',
    jumpSection: 'step_4',
    jumpLabel: 'Open Step 4',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Document stakeholder answers across WS-02 questions and attach supporting artifacts.',
          'Run VE-AI-02 to close evidence gaps with Level 2 follow-up questions.',
          'Run VE-AI-03 Synthesize or VE-AI-04 Gap Audit to generate candidate business problems in the Reports tab.',
          'Review each candidate (Accept / Edit / Reject) and promote verified problems directly into Step 5.'
        ]
      }
    ]
  },
  {
    id: 'step_5',
    group: 'Phase 2 · Steps 3–8',
    navLabel: '05 · Problems & Root Causes',
    eyebrow: 'Phase 2 · Step 5 of 14',
    title: 'Business Problems & Root Causes Registry',
    summary:
      'Build the authoritative causal chain linking prioritized Business Problems to operational, structural, or technical Root Causes backed by evidence.',
    jumpSection: 'step_5',
    jumpLabel: 'Open Step 5',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Review problems promoted from WS-02 or add problems manually with validation status and severity.',
          'Create Root Causes linked to each Business Problem and classify cause category.',
          'Track both supporting and contradictory evidence per root cause to maintain objectivity.',
          'Run VE-AI-03 Root Cause Analyzer to propose additional root-cause drafts, then explicitly adopt, edit, or reject them.'
        ]
      },
      {
        callout: {
          title: 'Prerequisite Notice',
          text: 'At least one Business Problem must exist in Step 5 before running VE-AI-05 (Step 6) or VE-AI-07 (Step 7).'
        }
      }
    ]
  },
  {
    id: 'step_6',
    group: 'Phase 2 · Steps 3–8',
    navLabel: '06 · VE Dimensions & Impacts',
    eyebrow: 'Phase 2 · Step 6 of 14',
    title: 'VE Dimensions (VE-D01–08) & Business Impacts',
    summary:
      'Assess operational, financial, compliance, sustainability, and strategic impacts across 8 universal VE Dimensions and 65 subdimensions.',
    jumpSection: 'step_6',
    jumpLabel: 'Open Step 6',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Click Run VE-AI-05 Assessment to evaluate which dimensions and subdimensions apply to your Step 5 problems and root causes.',
          'Set applicability (relevant, potentially_relevant, not_relevant) and priority (high, medium, low) per dimension. Not all 8 dimensions apply to every project.',
          'Create or adopt Business Impacts specifying impact type, severity, and recurrence tied to root causes.'
        ]
      }
    ]
  },
  {
    id: 'step_7',
    group: 'Phase 2 · Steps 3–8',
    navLabel: '07 · Value Driver Tree',
    eyebrow: 'Phase 2 · Step 7 of 14',
    title: 'Canonical Value Driver Tree & Overlap Checks',
    summary:
      'Construct a traceable Value Driver Tree using the 29 canonical Value Drivers across 6 families and audit for double-counting overlaps.',
    jumpSection: 'step_7',
    jumpLabel: 'Open Step 7',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Select drivers from the 29 canonical Value Drivers across 6 families (OP, CO, RG, WC, RK, ST).',
          'Click Run VE-AI-07 Architect to propose recommended drivers, solution capability mappings, and causal tree edges.',
          'Adopt recommended items into your active tree: Problem → Root Cause → Capability → Value Driver.',
          'Inspect Double-Counting Overlap Checks between commonly overlapping drivers before quantifying benefits in Step 10.'
        ]
      }
    ]
  },
  {
    id: 'step_8',
    group: 'Phase 2 · Steps 3–8',
    navLabel: '08 · Value Hypotheses',
    eyebrow: 'Phase 2 · Step 8 of 14',
    title: 'Value Hypotheses',
    summary:
      'Formulate explicit, testable hypotheses connecting solution mechanisms to expected operational and economic outcomes before quantification.',
    jumpSection: 'step_8',
    jumpLabel: 'Open Step 8',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Click Run VE-AI-08 Value Hypothesis Generator or add hypotheses manually.',
          'Review every proposal through the Accept / Edit / Reject gate.',
          'Verify causal chain completeness, expected improvement range, required preconditions, confidence level, and verification criteria.'
        ]
      }
    ]
  },
  {
    id: 'step_9',
    group: 'Phase 3 · Steps 9–11',
    navLabel: '09 · Baselines & KPIs',
    eyebrow: 'Phase 3 · Step 9 of 14',
    title: 'Baselines, 3-Level KPIs & Assumptions',
    summary:
      'Establish verified current-state operational baselines, target KPIs with explicit directionality, and governed planning assumptions.',
    jumpSection: 'step_9',
    jumpLabel: 'Open Step 9',
    blocks: [
      {
        heading: 'Working with VE-AI-09 Proposals',
        callout: {
          title: 'Why the VE-AI-09 Proposal Card Is Amber & Shows "TBD"',
          text: 'The amber "VE-AI-09 Proposal · Confirmation Required" panel holds unconfirmed AI drafts. Click Adopt KPI on individual cards (or Adopt on assumptions) to copy them into your active registry. "TBD" means no verified baseline number was found in discovery notes—enter the real figure directly in the Registry editor after adopting.'
        }
      },
      {
        heading: 'Configuring KPIs & Assumptions',
        bullets: [
          'Set KPI Code, Name, Baseline Value, Target Value, Unit, Cadence (monthly, quarterly, annual), and Validation Status.',
          'Choose Directionality carefully: Increase is Better, Decrease is Better, Target Range, or Context Dependent (controls green/red variance colors in Step 14).',
          'Document Assumptions across operational, financial, technical, market, and organizational categories.',
          'Toggle Mark Step 9 Complete once baselines and assumptions are verified.'
        ]
      }
    ]
  },
  {
    id: 'step_10',
    group: 'Phase 3 · Steps 9–11',
    navLabel: '10 · Economic Benefits',
    eyebrow: 'Phase 3 · Step 10 of 14',
    title: 'Economic Benefit Streams',
    summary:
      'Convert validated Value Drivers and KPI deltas into classified, ramp-scheduled economic benefit streams.',
    jumpSection: 'step_10',
    jumpLabel: 'Open Step 10',
    blocks: [
      {
        heading: 'Step-by-Step Workflow',
        bullets: [
          'Add Benefit Streams linked to Value Drivers and KPIs.',
          'Assign a Benefit Type (BT-01 through BT-11) and Calculation Method (run_rate_ramp or FM-001 through FM-015).',
          'Configure full run-rate value, start period, duration, recurrence (recurring vs. one-time), and custom ramp profiles or explicit annual amounts.',
          'Mark overlapping or superseded streams as excluded to retain audit history while omitting them from financial totals.'
        ]
      }
    ]
  },
  {
    id: 'step_11',
    group: 'Phase 3 · Steps 9–11',
    navLabel: '11 · Investment & TCO',
    eyebrow: 'Phase 3 · Step 11 of 14',
    title: 'Investment & Total Cost of Ownership (TCO)',
    summary:
      'Set currency, analysis horizon, discount rate, and cash-flow timing, then register every initial and recurring cost stream.',
    jumpSection: 'step_11',
    jumpLabel: 'Open Step 11',
    blocks: [
      {
        heading: 'Model Parameters & Cost Categories',
        bullets: [
          'Configure Currency, Analysis Horizon (1–20 years or 1–120 months), Annual Discount Rate, and Cash Flow Timing (end_of_period or start_of_period).',
          'Initial Implementation / Capex (initial_investment): typically placed in Year 0 (start_period = 0).',
          'Recurring Subscription / Services / Opex (recurring_cost): typically starts in Period 1 with optional duration or period overrides.',
          'Use excluded status instead of deleting historical cost lines when preserving audit trails.'
        ]
      }
    ]
  },
  {
    id: 'step_12',
    group: 'Phase 4 · Steps 12–14',
    navLabel: '12 · Financial Outcomes',
    eyebrow: 'Phase 4 · Step 12 of 14',
    title: 'Deterministic Financial Evaluation & Sensitivity',
    summary:
      'Run the server-side financial engine to generate immutable ROI, NPV, IRR, payback, cash-flow, scenario, and sensitivity snapshots.',
    jumpSection: 'step_12',
    jumpLabel: 'Open Step 12',
    blocks: [
      {
        heading: 'Running & Auditing Calculations',
        bullets: [
          'Optionally set Ramp Offset (mo) (0–24) to add implementation delay before benefits start. Leave 0 if lag is already included in Step 10 Year 1 amounts.',
          'Click Execute Calculation Run to persist an immutable run snapshot containing ROI %, NPV, BCR, IRR %, Simple & Discounted Payback, Cash-Flow Trajectory, Conservative/Base/Upside scenarios, Tornado sensitivity, and VAL-FIN / REC-FIN checks.',
          'If Step 10 or Step 11 inputs change later, an amber Stale Alert appears—re-run the calculation before approving a Business Case.',
          'Click AI Narrative Interpreter (VE-AI-09) for plain-language commentary, then toggle Mark Step 12 Complete.'
        ]
      }
    ]
  },
  {
    id: 'step_13',
    group: 'Phase 4 · Steps 12–14',
    navLabel: '13 · Business Case Studio',
    eyebrow: 'Phase 4 · Step 13 of 14',
    title: 'Executive Business Case Studio & Stakeholder Briefs',
    summary:
      'Compile and edit the 13-section Business Case (BC-01–BC-13), pass 20 BC-VAL governance checks, export 7-Page PDF or JSON, and generate role-tailored executive briefs.',
    jumpSection: 'step_13',
    jumpLabel: 'Open Step 13',
    blocks: [
      {
        heading: 'Authoring, Validation & Versioning',
        bullets: [
          'Click Compile Case or VE-AI-10 Synthesize Case to create a versioned Business Case pinned to the latest Step 12 Calculation Run.',
          'Edit any of the 13 sections (BC-01 to BC-13) via the rich-text editor. Each save appends a restorable immutable version.',
          'Review the BC-VAL validation panel (BC-VAL-001 through BC-VAL-020). Approval is blocked if the pinned run is stale or blocking checks fail.'
        ]
      },
      {
        heading: 'Report Export Dropdown & VE-AI-11',
        bullets: [
          'Click Report Export and choose 7-Page PDF Studio (A4 preview, PDF download, or print outside iframes) or JSON Download.',
          'Page 1 covers Executive Summary (BC-01) plus 1.1 Business Challenge, 1.2 Business Problem, 1.3 Root Cause, and 1.4 Proposed Solution Capabilities.',
          'Page 3 adds Current vs. Future Process (Before / After); Page 5 includes Financial Evaluation (BC-10); Page 7 presents the Executive Decision Page with Opportunity, Value, Investment, Modeled Economics, and Key Decision Considerations.',
          'Use VE-AI-11 Executive Stakeholder Communication Builder to generate audience-tailored briefs for CFO, CEO, COO, CIO/CTO, Business Unit Leader, or Executive Sponsor.'
        ]
      }
    ]
  },
  {
    id: 'step_14',
    group: 'Phase 4 · Steps 12–14',
    navLabel: '14 · Value Realization',
    eyebrow: 'Phase 4 · Step 14 of 14',
    title: 'Value Realization Plan & Telemetry',
    summary:
      'Operationalize the approved Business Case across 5 delivery phases, log periodic KPI readings with auto-filled targets, inspect direction-aware variance charts, and export CSV telemetry.',
    jumpSection: 'step_14',
    jumpLabel: 'Open Step 14',
    blocks: [
      {
        heading: '5-Phase Post-Sale Plan',
        bullets: [
          'Phase 1 — Baseline: Establish verified baseline KPIs, ownership, and governance cadences.',
          'Phase 2 — Deploy: Implement core solution capabilities, integrations, and operating workflows.',
          'Phase 3 — Adopt: Scale user enablement across target business units and regions.',
          'Phase 4 — Realize: Track operational KPI improvements and capture audited economic benefits.',
          'Phase 5 — Optimize: Compare expectation vs. actual realized value and tune performance.'
        ]
      },
      {
        heading: 'Telemetry Logging & Direction-Aware Variance',
        bullets: [
          'When logging a measurement in Log Measurement, selecting an Operational KPI from Step 9 auto-fills its Target Value automatically.',
          'Use the KPI Filter on the Realization Variance chart to isolate attainment trends for a single KPI.',
          'Variance colors respect KPI directionality: for decrease_is_better metrics (e.g., Cycle Time, Error Rate), lower than target is green (favorable) and higher is red (unfavorable); for increase_is_better metrics, higher is green.',
          'Run VE-AI-12 Realization Insights for variance analysis and adoptable optimization milestones, or export readings via CSV.'
        ]
      }
    ]
  },
  {
    id: 'ref_ai',
    group: 'Reference Appendices',
    navLabel: 'AI Assistants (VE-AI-01–12)',
    eyebrow: 'Appendix A',
    title: 'AI Reasoning Components Reference',
    summary:
      'All 12 AI assistants execute strictly server-side through the value-engineering Edge Function with JWT verification, EFME entitlement checks, and Gemini quota accounting.',
    blocks: [
      {
        table: {
          headers: ['ID', 'Component', 'Step / Area'],
          rows: [
            ['VE-AI-01', 'Customer Context Analyzer', 'Step 1'],
            ['VE-AI-02', 'Contextual Discovery Question Generator', 'Workshops'],
            ['VE-AI-03', 'Workshop Synthesis & Root Cause Analyzer', 'Steps 3–5'],
            ['VE-AI-04', 'Workshop Gap Audit', 'WS-01–06'],
            ['VE-AI-05', 'Multi-Dimensional VE & Impact Analyzer', 'Step 6'],
            ['VE-AI-06', 'Solution Capability Analyzer', 'Step 2'],
            ['VE-AI-07', 'Value Driver Tree Architect', 'Step 7'],
            ['VE-AI-08', 'Value Hypothesis Proposal Generator', 'Step 8'],
            ['VE-AI-09', 'KPI Advisor & Financial Interpreter', 'Steps 9 & 12'],
            ['VE-AI-10', 'Business Case Synthesis Generator', 'Step 13'],
            ['VE-AI-11', 'Executive Stakeholder Communication Architect', 'Step 13'],
            ['VE-AI-12', 'Realization Planner & Variance Analyst', 'Step 14']
          ]
        }
      }
    ]
  },
  {
    id: 'ref_frameworks',
    group: 'Reference Appendices',
    navLabel: 'Dimensions, Drivers & Benefits',
    eyebrow: 'Appendices B–D',
    title: 'Dimensions, Value Drivers & Benefit Classification',
    summary:
      'Frozen canonical taxonomies powering cross-project consistency, double-counting checks, and deterministic benefit modeling.',
    blocks: [
      {
        heading: '8 VE Dimensions (65 Subdimensions)',
        table: {
          headers: ['ID', 'Dimension', 'Subs'],
          rows: [
            ['VE-D01', 'Operational Performance', '8'],
            ['VE-D02', 'Asset & Equipment Performance', '8'],
            ['VE-D03', 'Cost & Resource Efficiency', '8'],
            ['VE-D04', 'Revenue & Business Growth', '9'],
            ['VE-D05', 'Working Capital & Financial Performance', '8'],
            ['VE-D06', 'Risk, Compliance & Resilience', '8'],
            ['VE-D07', 'Sustainability & Environmental Performance', '8'],
            ['VE-D08', 'Strategic & Organizational Performance', '8']
          ]
        }
      },
      {
        heading: '6 Value Driver Families (29 Canonical Drivers)',
        table: {
          headers: ['Family', 'Code', 'Name', 'Drivers'],
          rows: [
            ['VD-F01', 'OP', 'Operational Efficiency', 'VD-OP-001 to VD-OP-005 (5)'],
            ['VD-F02', 'CO', 'Cost Optimization', 'VD-CO-001 to VD-CO-006 (6)'],
            ['VD-F03', 'RG', 'Revenue and Commercial Growth', 'VD-RG-001 to VD-RG-006 (6)'],
            ['VD-F04', 'WC', 'Working Capital and Financial Efficiency', 'VD-WC-001 to VD-WC-004 (4)'],
            ['VD-F05', 'RK', 'Risk Reduction and Business Resilience', 'VD-RK-001 to VD-RK-004 (4)'],
            ['VD-F06', 'ST', 'Sustainability and Strategic Performance', 'VD-ST-001 to VD-ST-004 (4)']
          ]
        }
      },
      {
        heading: '11 Benefit Types (BT-01 to BT-11)',
        bullets: [
          'BT-01 Direct Cost Reduction · BT-02 Cost Avoidance · BT-03 Operational Productivity Gain · BT-04 Cycle Time & Speed Acceleration',
          'BT-05 Revenue Expansion / Earlier Commercialization · BT-06 Revenue Retention & Churn Reduction · BT-07 Risk & Compliance Loss Prevention',
          'BT-08 Capital & Asset Utilization Efficiency · BT-09 Vendor & Tool Consolidation Savings · BT-10 Quality & Rework Reduction · BT-11 Strategic & Customer Experience Uplift'
        ]
      }
    ]
  },
  {
    id: 'ref_quotas',
    group: 'Reference Appendices',
    navLabel: 'Quotas & Troubleshooting',
    eyebrow: 'Appendix F',
    title: 'Workspace Quotas (EFME) & FAQ',
    summary:
      'Entitlement limits governing Value Engineering projects and AI runs, plus answers to common workflow questions.',
    blocks: [
      {
        heading: 'Key Entitlement Quotas',
        table: {
          headers: ['Entitlement', 'ID', 'Free', 'Paid', 'Super Paid', 'Enterprise (× Seats)'],
          rows: [
            ['Monthly AI Credits', 'ENT-001', '100', '500', '1,000', '1,500 × seats'],
            ['VE Business Cases', 'ENT-005', '1', '5', '20', '30 × seats'],
            ['Gemini RPM', 'ENT-008', '1', '3', '6', '6'],
            ['Gemini RPD', 'ENT-009', '20', '50', '50', '50']
          ]
        }
      },
      {
        heading: 'Common Questions',
        bullets: [
          'Step 14 KPI dropdown missing a Value Driver? Register or adopt the corresponding KPI in Step 9 first—Step 14 reads from the Baseline vs Target KPI Registry.',
          'Business Case approval blocked in Step 13? Check BC-VAL blocking rules and re-run Step 12 if inputs changed after the pinned calculation run.',
          'Evidence upload rejected? Files must be 2 MB or smaller in PDF, PNG, JPEG, WEBP, TXT, CSV, JSON, XLSX, or DOCX format.'
        ]
      }
    ]
  }
];

function buildManualMarkdownExport(): string {
  const lines: string[] = [
    '# RevOS Value Engineering Engine — User Manual & Documentation',
    '',
    'Complete guide covering Steps 1–14, cross-cutting modules, AI assistants, methodology frameworks, quotas, and troubleshooting.',
    ''
  ];

  for (const entry of MANUAL_ENTRIES) {
    lines.push(`## ${entry.title}`, '', entry.summary, '');
    for (const block of entry.blocks) {
      if (block.heading) {
        lines.push(`### ${block.heading}`, '');
      }
      if (block.body) {
        lines.push(block.body, '');
      }
      if (block.callout) {
        lines.push(`> **${block.callout.title}:** ${block.callout.text}`, '');
      }
      if (block.bullets && block.bullets.length > 0) {
        for (const item of block.bullets) {
          lines.push(`- ${item}`);
        }
        lines.push('');
      }
      if (block.table) {
        lines.push(`| ${block.table.headers.join(' | ')} |`);
        lines.push(`| ${block.table.headers.map(() => '---').join(' | ')} |`);
        for (const row of block.table.rows) {
          lines.push(`| ${row.join(' | ')} |`);
        }
        lines.push('');
      }
    }
  }
  return lines.join('\n');
}

export const VEManualModal: React.FC<VEManualModalProps> = ({
  isOpen,
  onClose,
  hasActiveProject,
  initialSectionId,
  onJumpToSection
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialSectionId || 'overview');
  const [query, setQuery] = useState<string>('');

  useEffect(() => {
    if (isOpen && initialSectionId) {
      const exists = MANUAL_ENTRIES.some((e) => e.id === initialSectionId);
      if (exists) setSelectedId(initialSectionId);
    }
  }, [isOpen, initialSectionId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MANUAL_ENTRIES;
    return MANUAL_ENTRIES.filter((entry) => {
      const haystack = [
        entry.title,
        entry.navLabel,
        entry.group,
        entry.summary,
        ...entry.blocks.flatMap((b) => [
          b.heading || '',
          b.body || '',
          b.callout?.title || '',
          b.callout?.text || '',
          ...(b.bullets || []),
          ...(b.table ? b.table.rows.flat() : [])
        ])
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query]);

  const groupedEntries = useMemo(() => {
    const map = new Map<string, ManualEntry[]>();
    for (const entry of filteredEntries) {
      const list = map.get(entry.group) || [];
      list.push(entry);
      map.set(entry.group, list);
    }
    return Array.from(map.entries());
  }, [filteredEntries]);

  const activeEntry = useMemo(() => {
    return (
      filteredEntries.find((e) => e.id === selectedId) ||
      filteredEntries[0] ||
      MANUAL_ENTRIES[0]
    );
  }, [filteredEntries, selectedId]);

  const handleDownloadMarkdown = () => {
    const content = buildManualMarkdownExport();
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'VALUE_ENGINEERING_USER_MANUAL.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Value Engineering Engine User Manual"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[90vh] max-h-[860px] bg-bg-surface border border-border rounded-2xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-border bg-bg-primary/60 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="h-4 w-4 text-accent shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                Documentation &amp; Guide
              </div>
              <h2 className="text-sm sm:text-base font-bold text-text-primary truncate">
                Value Engineering Engine User Manual (Steps 1–14)
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/50 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download Manual (.md)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close User Manual"
              className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-surface transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Sidebar + Content */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Navigation Sidebar */}
          <aside className="w-full md:w-64 lg:w-72 border-b md:border-b-0 md:border-r border-border bg-bg-primary/40 flex flex-col max-h-52 md:max-h-none shrink-0">
            <div className="p-3 border-b border-border/70">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-text-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search steps, AI, KPIs..."
                  aria-label="Search User Manual"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-bg-surface border border-border rounded-lg text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <nav
              aria-label="Manual Table of Contents"
              className="flex-1 overflow-y-auto p-2.5 space-y-4 custom-scrollbar-vertical"
            >
              {groupedEntries.length === 0 ? (
                <div className="px-2.5 py-6 text-center text-xs text-text-secondary">
                  No sections match &ldquo;{query}&rdquo;.
                </div>
              ) : (
                groupedEntries.map(([groupName, entries]) => (
                  <div key={groupName} className="space-y-1">
                    <div className="px-2 text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                      {groupName}
                    </div>
                    {entries.map((entry) => {
                      const active = activeEntry.id === entry.id;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => setSelectedId(entry.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors truncate cursor-pointer ${
                            active
                              ? 'bg-accent text-black font-bold'
                              : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface font-medium'
                          }`}
                        >
                          {entry.navLabel}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </nav>
          </aside>

          {/* Content Pane */}
          <article className="flex-1 overflow-y-auto p-5 sm:p-8 custom-scrollbar-vertical">
            <div className="max-w-3xl space-y-6">
              <header className="space-y-2 pb-5 border-b border-border">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                    {activeEntry.eyebrow}
                  </span>
                  {hasActiveProject && activeEntry.jumpSection && onJumpToSection && (
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToSection(activeEntry.jumpSection!);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{activeEntry.jumpLabel || 'Open Section'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
                  {activeEntry.title}
                </h1>
                <p className="text-sm text-text-secondary leading-relaxed">
                  {activeEntry.summary}
                </p>
              </header>

              <div className="space-y-6">
                {activeEntry.blocks.map((block, idx) => (
                  <section key={idx} className="space-y-3">
                    {block.heading && (
                      <h3 className="text-sm font-bold text-text-primary">
                        {block.heading}
                      </h3>
                    )}

                    {block.body && (
                      <p className="text-sm text-text-secondary leading-relaxed">
                        {block.body}
                      </p>
                    )}

                    {block.callout && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-1">
                        <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                          {block.callout.title}
                        </div>
                        <p className="text-xs text-text-primary leading-relaxed">
                          {block.callout.text}
                        </p>
                      </div>
                    )}

                    {block.bullets && block.bullets.length > 0 && (
                      <ul className="space-y-2 text-sm text-text-secondary leading-relaxed list-disc pl-5 marker:text-accent">
                        {block.bullets.map((item, bIdx) => (
                          <li key={bIdx}>{item}</li>
                        ))}
                      </ul>
                    )}

                    {block.table && (
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-bg-primary/70 border-b border-border text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                              {block.table.headers.map((header) => (
                                <th key={header} className="py-2.5 px-3.5 font-semibold whitespace-nowrap">
                                  {header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {block.table.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-bg-primary/40 transition-colors">
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={`py-2.5 px-3.5 ${
                                      cIdx === 0
                                        ? 'font-semibold text-text-primary font-mono tabular-nums whitespace-nowrap'
                                        : 'text-text-secondary'
                                    }`}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
};
