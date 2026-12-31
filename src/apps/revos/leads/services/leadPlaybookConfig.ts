export interface LeadDimensionPlaybookTip {
  key: string;
  shortCode: string;
  dimensionName: string;
  weightLabel: string;
  headline: string;
  howToImprove: [string, string, string];
  criticalGateNote?: string;
  scoreMultiplierTip: string;
}

const MQL_TIPS: Record<'fit' | 'intent' | 'engagement' | 'timing', LeadDimensionPlaybookTip> = {
  fit: {
    key: 'fit',
    shortCode: 'FIT',
    dimensionName: 'Fit Assessment',
    weightLabel: '25–35% Weight · Min 70',
    headline: 'Prove target ICP match and real buying-committee authority.',
    howToImprove: [
      'Specify exact sub-industry alignment matching the campaign ICP and referenceable customer fit.',
      'Document company scale (headcount, revenue, operational complexity) proving budget capacity.',
      'Name the contact’s buying role (C-level, VP/Director, business owner, or technical influencer).'
    ],
    criticalGateNote: 'Critical Gate CR001: Outside target industry/ICP disqualifies the lead regardless of intent.',
    scoreMultiplierTip: 'Combining ICP industry match with decision-maker or technical-champion title lifts Fit into 80–100.'
  },
  intent: {
    key: 'intent',
    shortCode: 'INTENT',
    dimensionName: 'Intent Signals',
    weightLabel: '25–30% Weight · Min 50–55',
    headline: 'Anchor high-intent buyer actions to an explicit business problem.',
    howToImprove: [
      'Prioritize Critical actions: Demo Request, Contact Sales, Free Trial usage, or formal RFP/service need.',
      'Tie every inbound request or pricing/comparison visit to a concrete operational pain or use case.',
      'Capture multi-user trial exploration, ROI calculator use, or security/API documentation reviews.'
    ],
    criticalGateNote: 'Critical Rule CR002: Intent < 30 or unconfirmed business need forces Marketing Nurture.',
    scoreMultiplierTip: 'Generic browsing, single visits, or student/research inquiries match Negative Signals and depress score.'
  },
  engagement: {
    key: 'engagement',
    shortCode: 'ENG',
    dimensionName: 'Engagement',
    weightLabel: '20–25% Weight · Min 40–50',
    headline: 'Stack two-way human and product depth over passive clicks.',
    howToImprove: [
      'Capture outcomes from direct sales discovery calls, workshops, or live technical Q&A sessions.',
      'Document multi-stakeholder involvement spanning both business owners and technical evaluators.',
      'Record active sandbox/trial depth (frequency, features tested, multiple invited users).'
    ],
    criticalGateNote: 'Passive touches alone (email opens, blog visits) carry low weight and cannot qualify an MQL.',
    scoreMultiplierTip: 'In Services & OT motions, documented executive alignment during engagement adds a +10 rule boost.'
  },
  timing: {
    key: 'timing',
    shortCode: 'TIME',
    dimensionName: 'Timing & Urgency',
    weightLabel: '15–25% Weight · Min 40–50',
    headline: 'Tie urgency to a dated contract, budget, or transformation trigger.',
    howToImprove: [
      'Name concrete commercial windows: upcoming incumbent contract renewal or fiscal budget cycle.',
      'Reference funded programs: Digital Transformation, New IT/AI/Cloud initiative, or post-funding growth.',
      'Connect new CIO/CTO leadership, M&A integration, or tender schedule to an explicit target start window.'
    ],
    criticalGateNote: 'Vague "exploratory / early concept" status incurs penalties in project-driven motions (-10 pts).',
    scoreMultiplierTip: 'Specific dates, budget-cycle status, and active RFP/renewal timelines unlock top Timing scores.'
  }
};

const SQL_TIPS: Record<string, LeadDimensionPlaybookTip> = {
  businessProblem: {
    key: 'businessProblem',
    shortCode: 'DIM1',
    dimensionName: 'Business Problem Validation',
    weightLabel: '15% Weight · Min 60 (Mandatory)',
    headline: 'Validate severe, urgent customer pain beyond technical symptoms.',
    howToImprove: [
      'State the primary strategic problem (revenue, cost, compliance, efficiency) confirmed by the buyer.',
      'Quantify severity and consequences of inaction (lost revenue, higher operating costs, SLA risk).',
      'Identify the compelling trigger/deadline ("why now?") and explicit current-process limitations.'
    ],
    criticalGateNote: 'Critical Gate CG001: Score < 60 or no validated challenge BLOCKS SQL (Max Confidence 40).',
    scoreMultiplierTip: 'Customer-confirmed facts with urgency & quantified cost score 80–100; rep guesses drop under 50.'
  },
  metricsSuccessCriteria: {
    key: 'metricsSuccessCriteria',
    shortCode: 'DIM2',
    dimensionName: 'Metrics & Success Criteria',
    weightLabel: '10% Weight · Min 50',
    headline: 'Lock down baseline metrics, numeric KPI targets, and KPI ownership.',
    howToImprove: [
      'Define measurable business KPIs (cost reduction, cycle time, ARR, retention, error reduction).',
      'Document current baseline performance vs. quantified numeric/percentage target improvement.',
      'Name the specific business stakeholder accountable for measuring and signing off on KPI success.'
    ],
    scoreMultiplierTip: 'Adding baseline + numeric target + named KPI owner separates Strong (80–100) from qualitative goals.'
  },
  businessValue: {
    key: 'businessValue',
    shortCode: 'DIM3',
    dimensionName: 'Business Value & Financial Impact',
    weightLabel: '15% Weight · Min 60 (Mandatory)',
    headline: 'Co-build customer-validated financial value, ROI, and payback horizon.',
    howToImprove: [
      'Translate expected outcomes into customer-validated dollar/currency financial impact (not seller guesses).',
      'Document target ROI ratio and payback period (e.g., 3x ROI / <12-month payback) reviewed with buyers.',
      'Tie the initiative directly to an executive-level strategic priority.'
    ],
    criticalGateNote: 'Critical Gate CG002: Seller ROI assumptions without customer confirmation block SQL (Max Conf 50).',
    scoreMultiplierTip: 'Customer-quantified financial cases earn +10 confidence adjustments and unlock 85+ scores.'
  },
  solutionAlignment: {
    key: 'solutionAlignment',
    shortCode: 'DIM4',
    dimensionName: 'Solution Alignment & Technical Fit',
    weightLabel: '10% Weight · Min 50',
    headline: 'Confirm functional, architectural, process, and security feasibility.',
    howToImprove: [
      'Map must-have functional requirements and target business workflows with stakeholder validation.',
      'Confirm technical/API/ERP compatibility and implementation feasibility within resource limits.',
      'Address mandatory security, data privacy, and compliance standards up front.'
    ],
    scoreMultiplierTip: 'Explicit architecture & InfoSec clearance converts Moderate alignment into Strong (80–100) fit.'
  },
  stakeholderAlignment: {
    key: 'stakeholderAlignment',
    shortCode: 'DIM5',
    dimensionName: 'Stakeholder Alignment & Champion',
    weightLabel: '10% Weight · Min 60 (Mandatory)',
    headline: 'Secure an Executive Sponsor, an active Champion, and committee consensus.',
    howToImprove: [
      'Identify a named Executive Sponsor with budget/business authority and active project support.',
      'Cultivate a credible internal Champion who advocates internally and provides executive access.',
      'Map Business, Technical, and Procurement/Finance players and confirm cross-team consensus.'
    ],
    criticalGateNote: 'Critical Gate CG003: Missing owner/sponsor/champion caps status at Borderline SQL (Max Conf 60).',
    scoreMultiplierTip: 'Multi-threaded Business + Technical + Executive consensus prevents late-stage veto surprises.'
  },
  decisionCriteria: {
    key: 'decisionCriteria',
    shortCode: 'DIM6',
    dimensionName: 'Decision Criteria & Evaluation Process',
    weightLabel: '10% Weight · Min 50',
    headline: 'Uncover how buyers weight technical, value, and commercial scoring.',
    howToImprove: [
      'Document weighted selection criteria across business value, architecture, security, and TCO.',
      'Verify non-negotiable technical elimination criteria and how ROI/pricing is compared.',
      'Map the formal evaluation format (POC, pilot, scoring matrix) and who recommends the winner.'
    ],
    scoreMultiplierTip: 'Knowing exact weighting criteria shifts competitive evaluations from price-only to value differentiation.'
  },
  buyingProcessGovernance: {
    key: 'buyingProcessGovernance',
    shortCode: 'DIM7',
    dimensionName: 'Buying Process & Governance',
    weightLabel: '10% Weight · Min 50',
    headline: 'Map every approval gate, procurement step, and compliance review.',
    howToImprove: [
      'Outline end-to-end buying stages, decision milestones, and target dates.',
      'Identify final budget approvers, veto holders, and multi-level escalation paths.',
      'Verify supplier onboarding, procurement steps, and legal/InfoSec/architecture reviews.'
    ],
    criticalGateNote: 'Critical Gate CG004: Unknown evaluation/procurement workflow caps status at Borderline SQL (Max Conf 60).',
    scoreMultiplierTip: 'Documented approval chain + procurement sequence eliminates late-quarter slippage.'
  },
  commercialReadiness: {
    key: 'commercialReadiness',
    shortCode: 'DIM8',
    dimensionName: 'Commercial Readiness & Budget',
    weightLabel: '5% Weight · Min 50 (Gate)',
    headline: 'Verify realistic funding ownership, pricing model fit, and contracting.',
    howToImprove: [
      'Confirm budget status (Approved/Planned), funding owner, and when funds unlock.',
      'Validate commercial model alignment (subscription/project structure, payment terms).',
      'Assess procurement & legal contracting readiness and confirm high investment priority.'
    ],
    criticalGateNote: 'Critical Gate CG005: No realistic budget or commercial pathway BLOCKS SQL (Disqualified).',
    scoreMultiplierTip: 'Named budget owner + aligned commercial terms pass CG005 cleanly and raise confidence.'
  },
  opportunityMomentum: {
    key: 'opportunityMomentum',
    shortCode: 'DIM9',
    dimensionName: 'Opportunity Momentum & Urgency',
    weightLabel: '10% Weight · Min 50',
    headline: 'Prove buyer-driven forward motion with dated, customer-owned next steps.',
    howToImprove: [
      'Show active multi-stakeholder cadence, completed discovery stages, and responsive data sharing.',
      'Lock in explicit next-step milestones with named customer owners and target dates.',
      'Anchor urgency in a business deadline where delay causes measurable cost or operational risk.'
    ],
    scoreMultiplierTip: 'Rep-only follow-ups without customer commitments or dates drag Momentum below 50.'
  },
  competitivePosition: {
    key: 'competitivePosition',
    shortCode: 'DIM10',
    dimensionName: 'Competitive Position & Differentiation',
    weightLabel: '5% Weight · Min 40',
    headline: 'Map named alternatives/incumbents and customer-recognized differentiation.',
    howToImprove: [
      'Identify all competing vendors, build-in-house options, and incumbent relationships explicitly.',
      'Capture customer preference feedback and strengths acknowledged during workshops/demos.',
      'Tie unique differentiators directly to the customer’s highest-priority decision criteria.'
    ],
    criticalGateNote: 'Claiming "no competition" without checking status quo/incumbent flags a blind-spot risk.',
    scoreMultiplierTip: 'Clear incumbent displacement logic + verified buyer preference lifts score into 80–100.'
  }
};

const OQ_TIPS: Record<string, LeadDimensionPlaybookTip> = {
  OQ01: {
    key: 'OQ01',
    shortCode: 'OQ01',
    dimensionName: 'Opportunity Definition & Business Context',
    weightLabel: '10% Weight',
    headline: 'Anchor scope and expected business outcomes to a strategic trigger.',
    howToImprove: [
      'Cite the specific customer business event or transformation initiative that triggered the opportunity.',
      'Define concrete project scope, affected business functions, and expected measurable outcome.',
      'Explain why leadership prioritizes this initiative over competing internal investments.'
    ],
    scoreMultiplierTip: 'Select Customer Stakeholder / Executive Buyer + Customer Confirmed Statement to unlock 80–100.'
  },
  OQ02: {
    key: 'OQ02',
    shortCode: 'OQ02',
    dimensionName: 'Business Problem & Impact Validation',
    weightLabel: '15% Weight · Gate >= 70',
    headline: 'Re-verify customer-confirmed pain, inaction cost, and ROI business case.',
    howToImprove: [
      'Document the confirmed operational problem and concrete consequences if nothing changes.',
      'Specify expected KPI improvements and target metrics validated directly with customer leaders.',
      'Confirm whether a financial impact calculation or ROI business case exists (avoid rep guesses).'
    ],
    criticalGateNote: 'Mandatory Gate: Must score >= 70 for QUALIFIED status (score < 50 triggers HIGH Risk RISK001).',
    scoreMultiplierTip: 'Ensure facts stay consistent with inherited SQL intelligence; verified ROI/impact drives +15 lift.'
  },
  OQ03: {
    key: 'OQ03',
    shortCode: 'OQ03',
    dimensionName: 'Solution Relevance & Customer Fit',
    weightLabel: '15% Weight · Gate >= 70',
    headline: 'Prove technical/process fit, integration constraints, and adoption plan.',
    howToImprove: [
      'Map specific customer functional/capability requirements directly to solution strengths.',
      'Document why the customer views this architecture as appropriate for their environment.',
      'Detail existing systems, integration constraints, and change-management/adoption readiness.'
    ],
    criticalGateNote: 'Mandatory Gate: Must score >= 70 for QUALIFIED status (missing adoption plan penalizes score).',
    scoreMultiplierTip: 'Verified technical/architecture fit backed by Official Documentation or Stakeholder sign-off scores 85+.'
  },
  OQ04: {
    key: 'OQ04',
    shortCode: 'OQ04',
    dimensionName: 'Customer Engagement & Commitment',
    weightLabel: '10% Weight',
    headline: 'Demonstrate multi-stakeholder participation and internal resource commitment.',
    howToImprove: [
      'Name multiple active business and technical contacts participating in evaluations/workshops.',
      'Log concrete buyer actions (sharing internal data, technical requirements, workflow reviews).',
      'Confirm the customer has assigned an internal project team or technical resources.'
    ],
    criticalGateNote: 'Risk Trigger RISK002: Score < 50 flags Weak Customer Engagement (HIGH risk).',
    scoreMultiplierTip: 'Regular multi-team cadence + assigned customer resources prove genuine investment.'
  },
  OQ05: {
    key: 'OQ05',
    shortCode: 'OQ05',
    dimensionName: 'Stakeholder Identification & Access',
    weightLabel: '10–15% Weight',
    headline: 'Verify direct access to the Economic Buyer and an active Champion.',
    howToImprove: [
      'Name the business outcome owner and every evaluation, approval, and procurement participant.',
      'Prove direct executive buyer interaction (rather than relying solely on intermediaries).',
      'Identify potential internal resisters/blockers and confirm an active Champion promoting the deal.'
    ],
    criticalGateNote: 'Risk Trigger RISK003: Score < 50 flags No Decision Maker Access (HIGH risk).',
    scoreMultiplierTip: 'Executive Sponsor briefing + Champion confirmation earn maximum stakeholder weight.'
  },
  OQ06: {
    key: 'OQ06',
    shortCode: 'OQ06',
    dimensionName: 'Buying Process Understanding',
    weightLabel: '10% Weight',
    headline: 'Map evaluation methodology, approval gates, and security/legal reviews.',
    howToImprove: [
      'Specify how the customer scores vendors, required POCs, and selection methodology.',
      'Detail every sign-off step up to final purchase authorization (Finance, Legal, Procurement).',
      'Confirm security, privacy, and technical validation requirements plus known process blockers.'
    ],
    criticalGateNote: 'Risk Trigger RISK004: Score < 50 flags Unknown Buying Process (MEDIUM risk).',
    scoreMultiplierTip: 'Using Procurement Sheet / RFP Official Doc with Verified strength lifts score and confidence.'
  },
  OQ07: {
    key: 'OQ07',
    shortCode: 'OQ07',
    dimensionName: 'Commercial Potential & Funding Path',
    weightLabel: '5–10% Weight',
    headline: 'Confirm commercial deal scope, funding source, and internal business case.',
    howToImprove: [
      'State expected commercial value/scope and align it with inherited SQL expectations.',
      'Name the exact budget source / cost center and approval status funding the initiative.',
      'Confirm investment business-case status and surface any pricing/contracting barriers early.'
    ],
    criticalGateNote: 'Risk Trigger RISK005: Score < 50 flags No Commercial Path (HIGH risk).',
    scoreMultiplierTip: 'Verified Contractual / Financial Fact with named budget owner prevents contradictory-evidence penalties.'
  },
  OQ08: {
    key: 'OQ08',
    shortCode: 'OQ08',
    dimensionName: 'Timeline & Business Urgency',
    weightLabel: '5–10% Weight',
    headline: 'Tie target dates to customer triggers, delay costs, and approval lead times.',
    howToImprove: [
      'Specify the external/internal business event forcing action now (regulation, renewal, launch).',
      'Document target decision and go-live milestones plus quantified consequences of delay.',
      'Verify the timeline realistically fits internal security, legal, and procurement cycles.'
    ],
    criticalGateNote: 'Risk Trigger RISK006: Score < 50 flags No Business Urgency (HIGH risk).',
    scoreMultiplierTip: 'Customer-confirmed milestone dates aligned with approval cycles score 80+.'
  },
  OQ09: {
    key: 'OQ09',
    shortCode: 'OQ09',
    dimensionName: 'Opportunity Advancement Evidence',
    weightLabel: '3–5% Weight',
    headline: 'Prove measurable progression via completed buyer milestones and transparency.',
    howToImprove: [
      'List completed customer milestones (workshops, technical sign-offs, executive briefings).',
      'Define the exact next milestone required to advance with named owner and date.',
      'Cite internal requirements/architecture docs shared and proof of executive prioritization.'
    ],
    criticalGateNote: 'Risk Trigger RISK007: Score < 50 flags Insufficient Advancement Evidence (MEDIUM risk).',
    scoreMultiplierTip: 'Observable buyer artifacts shared + dated next step guarantee Strong advancement scores.'
  },
  OQ10: {
    key: 'OQ10',
    shortCode: 'OQ10',
    dimensionName: 'Opportunity Qualification Risk Assessment',
    weightLabel: '2–5% Weight',
    headline: 'Surface real blockers, competitors, objections, and mitigation plans explicitly.',
    howToImprove: [
      'Name top closing risks honestly alongside concrete mitigation actions (hiding risks lowers OQ10!).',
      'Document competing vendors, incumbent or in-house alternatives, and your differentiation.',
      'List known customer objections and critical assumptions that must hold true, with validation owners.'
    ],
    scoreMultiplierTip: 'Transparent risk tracking + mitigation plans earn 80–100; "no risks / unknown competition" scores low.'
  }
};

export function getMqlDimensionPlaybookTip(
  dim: 'fit' | 'intent' | 'engagement' | 'timing',
  revenueMotion?: string
): LeadDimensionPlaybookTip {
  const base = MQL_TIPS[dim];
  const motion = (revenueMotion || '').toLowerCase();
  if (!motion) return base;

  const weightByMotion: Record<string, Record<'fit' | 'intent' | 'engagement' | 'timing', string>> = {
    digital_solution_selling: {
      fit: '35% Weight · Min 70',
      intent: '30% Weight · Min 50',
      engagement: '20% Weight · Min 40',
      timing: '15% Weight · Min 40'
    },
    professional_solution_services: {
      fit: '30% Weight · Min 70',
      intent: '30% Weight · Min 55',
      engagement: '25% Weight · Min 50',
      timing: '15% Weight · Min 40'
    },
    digital_transformation_ot: {
      fit: '30% Weight · Min 70',
      intent: '30% Weight · Min 55',
      engagement: '25% Weight · Min 50',
      timing: '15% Weight · Min 40'
    },
    engineering_project_solutions: {
      fit: '30% Weight · Min 70',
      intent: '25% Weight · Min 55',
      engagement: '25% Weight · Min 50',
      timing: '20% Weight · Min 45'
    },
    project_procurement: {
      fit: '30% Weight · Min 70',
      intent: '25% Weight · Min 55',
      engagement: '20% Weight · Min 50',
      timing: '25% Weight · Min 50'
    },
    generic_solution_selling: {
      fit: '25% Weight · Min 70',
      intent: '30% Weight · Min 55',
      engagement: '25% Weight · Min 50',
      timing: '20% Weight · Min 45'
    }
  };

  const normalized = motion.replace(/[^a-z]+/g, '_');
  const found = Object.entries(weightByMotion).find(([k]) => normalized.includes(k));
  if (!found) return base;
  return { ...base, weightLabel: found[1][dim] };
}

export function getSqlDimensionPlaybookTip(dimensionNameOrCode: string): LeadDimensionPlaybookTip {
  const s = (dimensionNameOrCode || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (s.includes('problem')) return SQL_TIPS.businessProblem;
  if (s.includes('metric') || s.includes('success')) return SQL_TIPS.metricsSuccessCriteria;
  if (s.includes('value') || s.includes('financial')) return SQL_TIPS.businessValue;
  if (s.includes('solution') || s.includes('technical')) return SQL_TIPS.solutionAlignment;
  if (s.includes('stakeholder') || s.includes('champion')) return SQL_TIPS.stakeholderAlignment;
  if (s.includes('relationship')) {
    return {
      ...SQL_TIPS.stakeholderAlignment,
      key: 'relationshipStrength',
      dimensionName: 'Relationship Strength',
      weightLabel: 'Service Motion Focus',
      headline: 'Prove executive trust, collaborative rapport, and multi-level sponsor access.'
    };
  }
  if (s.includes('criteria') || s.includes('evaluation')) return SQL_TIPS.decisionCriteria;
  if (s.includes('buying') || s.includes('governance') || s.includes('procurement')) return SQL_TIPS.buyingProcessGovernance;
  if (s.includes('commercial') || s.includes('budget')) return SQL_TIPS.commercialReadiness;
  if (s.includes('momentum') || s.includes('urgency')) return SQL_TIPS.opportunityMomentum;
  if (s.includes('competit') || s.includes('differentiat')) return SQL_TIPS.competitivePosition;
  return SQL_TIPS.businessProblem;
}

export function getOqDimensionPlaybookTip(codeOrName: string): LeadDimensionPlaybookTip {
  const upper = (codeOrName || '').toUpperCase().trim();
  if (OQ_TIPS[upper]) return OQ_TIPS[upper];

  const s = (codeOrName || '').toLowerCase();
  if (s.includes('definition') || s.includes('context')) return OQ_TIPS.OQ01;
  if (s.includes('problem') || s.includes('impact')) return OQ_TIPS.OQ02;
  if (s.includes('solution') || s.includes('fit')) return OQ_TIPS.OQ03;
  if (s.includes('engagement') || s.includes('commitment')) return OQ_TIPS.OQ04;
  if (s.includes('stakeholder') || s.includes('access')) return OQ_TIPS.OQ05;
  if (s.includes('buying') || s.includes('process')) return OQ_TIPS.OQ06;
  if (s.includes('commercial') || s.includes('funding')) return OQ_TIPS.OQ07;
  if (s.includes('timeline') || s.includes('urgency')) return OQ_TIPS.OQ08;
  if (s.includes('advancement')) return OQ_TIPS.OQ09;
  if (s.includes('risk')) return OQ_TIPS.OQ10;
  return OQ_TIPS.OQ01;
}

export function getAllLeadPlaybookTips(): {
  mql: LeadDimensionPlaybookTip[];
  sql: LeadDimensionPlaybookTip[];
  oq: LeadDimensionPlaybookTip[];
} {
  return {
    mql: Object.values(MQL_TIPS),
    sql: Object.values(SQL_TIPS),
    oq: Object.values(OQ_TIPS)
  };
}
