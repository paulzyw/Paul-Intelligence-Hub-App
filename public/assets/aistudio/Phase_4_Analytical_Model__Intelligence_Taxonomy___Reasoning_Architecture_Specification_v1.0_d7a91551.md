# RevOS Revenue Intelligence
## Analytical Model, Intelligence Taxonomy & Reasoning Architecture Specification v1.0

**Phase 4 of the RevOS Revenue Intelligence 7-Phase Development Program**

| Document Attribute | Definition |
|---|---|
| Product | RevOS — Revenue Operating System |
| Capability | Revenue Intelligence |
| Document | Analytical Model, Intelligence Taxonomy & Reasoning Architecture Specification |
| Version | 1.0 |
| Phase | Phase 4 of 7 |
| Status | Proposed baseline for review and approval |
| Prerequisites | Phase 1 — Master Architecture Specification v1.0; Phase 2 — Data Foundation Specification v1.0; Phase 3 — Framework Specification v1.0 |
| AI reasoning model | Gemini, orchestrated through RevOS backend services |
| Operational data sources | GTMOS, Lead Qualification and Pipeline Assessment |
| Primary objective | Define how Revenue Intelligence transforms operational evidence into structured analytical findings, insights and recommendations |

---

# 1. Executive Summary

## 1.1 Purpose

Phase 4 translates the Revenue Intelligence analytical framework into a detailed model that can be implemented consistently across RevOS.

Phase 3 established five intelligence domains:

1. Strategic Intelligence.
2. Qualification Intelligence.
3. Pipeline Intelligence.
4. Revenue Outcome Intelligence.
5. Cross-Engine Learning Intelligence.

Phase 4 defines the analytical structure and reasoning mechanisms behind those domains.

It answers six fundamental questions:

1. What exactly should Revenue Intelligence analyze?
2. Which analytical dimensions and sub-dimensions should it evaluate?
3. What questions should it ask when analyzing each dimension?
4. What evidence and calculations are required to answer those questions?
5. How should the analytical system reason from evidence to findings and recommendations?
6. How should analytical results be structured, classified and delivered to the RevOS application?

## 1.2 Design objective

Revenue Intelligence should not operate as a general-purpose chatbot that receives a large amount of revenue data and generates an unstructured report.

It should operate as a structured analytical system.

The intended process is:

<pre>
Revenue Operational Data
         │
         ▼
Data Retrieval and Validation
         │
         ▼
Analytical Dataset Preparation
         │
         ▼
Deterministic Analysis
         │
         ▼
Analytical Evidence Package
         │
         ▼
Gemini Reasoning
         │
         ▼
Findings and Insights
         │
         ▼
Evidence and Confidence Evaluation
         │
         ▼
Recommendations and Prioritization
         │
         ▼
Structured Intelligence Outputs
         │
         ▼
RevOS Revenue Intelligence Experience
</pre>

The system must maintain a clear distinction between:

- Operational facts.
- Deterministically calculated results.
- AI interpretations.
- AI-generated hypotheses.
- Recommendations.
- User-validated findings.
- Outcome-validated learning.

## 1.3 Governing architecture principle

**RevOS determines what happened. Gemini helps explain what it may mean and what should be considered next.**

Gemini must not independently reconstruct operational facts, calculate critical business KPIs from raw narrative descriptions or invent missing data.

The backend should provide validated evidence packages containing the relevant facts, calculations, relationships, historical context and analytical limitations.

---

# 2. Analytical Architecture

## 2.1 Five-domain analytical model

The five domains remain the governing analytical architecture.

| Domain ID | Intelligence domain | Primary analytical responsibility |
|---|---|---|
| RI-D01 | Strategic Intelligence | Evaluate GTM strategic assumptions and their relationship with actual execution and results |
| RI-D02 | Qualification Intelligence | Evaluate lead qualification effectiveness and the quality of progression into opportunities |
| RI-D03 | Pipeline Intelligence | Evaluate opportunity quality, pipeline condition, risk, execution and winability |
| RI-D04 | Revenue Outcome Intelligence | Evaluate commercial performance and actual revenue outcomes |
| RI-D05 | Cross-Engine Learning Intelligence | Identify patterns and learning across the complete revenue lifecycle |

Each domain contains:

- Analytical dimensions.
- Analytical sub-dimensions.
- Standard analytical questions.
- Required evidence.
- Analytical methods.
- Expected findings.
- Applicable KPIs.
- Recommendation categories.

## 2.2 Three analytical layers

To make the architecture manageable, analytical processing should be organized into three layers.

| Layer | Name | Responsibility |
|---|---|---|
| Layer A | Foundational Analytics | Data validation, cohort construction, deterministic calculations, trend and distribution analysis |
| Layer B | Domain Intelligence | Interpretation of findings within each of the five intelligence domains |
| Layer C | Cross-Engine Intelligence | Integration of domain findings, lifecycle relationships and broader revenue learning |

### Layer A — Foundational Analytics

This layer prepares reliable analytical inputs.

It includes:

- Source data retrieval.
- Entity relationship resolution.
- Historical snapshot retrieval.
- Cohort construction.
- Data quality assessment.
- KPI calculations.
- Trend calculations.
- Distribution analysis.
- Comparison-group construction.
- Evidence provenance.

It should rely primarily on deterministic application logic and database operations.

### Layer B — Domain Intelligence

This layer interprets analytical evidence within each domain.

For example:

- Strategic Intelligence interprets ICP alignment and segment effectiveness.
- Qualification Intelligence interprets MQL and SQL effectiveness.
- Pipeline Intelligence interprets opportunity quality and risk.
- Revenue Outcome Intelligence interprets commercial performance.

Gemini is primarily responsible for contextual interpretation and insight generation at this layer.

### Layer C — Cross-Engine Intelligence

This layer integrates results from multiple domains.

For example:

- Whether ICP characteristics are reflected in successful opportunities.
- Whether qualification weaknesses are reflected in pipeline risks.
- Whether pipeline risk patterns are associated with Closed Lost outcomes.
- Whether GTMOS strategic assumptions remain supported by actual revenue results.

Cross-engine reasoning should use structured domain findings and selected supporting evidence rather than indiscriminately repeating all raw data.

## 2.3 Analytical processing hierarchy

Every analytical result should be traceable through the following hierarchy:

<pre>
Intelligence Domain
    │
    ▼
Analytical Dimension
    │
    ▼
Analytical Sub-Dimension
    │
    ▼
Analytical Question
    │
    ▼
Required Evidence
    │
    ▼
Analytical Method
    │
    ▼
Analytical Finding
    │
    ▼
Insight
    │
    ▼
Recommendation
    │
    ▼
Validation and Learning
</pre>

This hierarchy is the central organizational structure of the Revenue Intelligence analytical model.

---

# 3. Intelligence Taxonomy and Identifier Convention

## 3.1 Taxonomy structure

Every analytical component should have a stable identifier.

The recommended convention is:

`RI-[DOMAIN]-[DIMENSION]-[SUBDIMENSION]`

For example:

- `RI-SI-02` — Strategic Intelligence, ICP Effectiveness.
- `RI-SI-02-01` — Strategic Intelligence, ICP Effectiveness, ICP Alignment.
- `RI-QI-05-02` — Qualification Intelligence, MQL-to-SQL Conversion, Conversion by Segment.
- `RI-PI-04-03` — Pipeline Intelligence, Risk Identification, Risk Persistence.
- `RI-ROI-03-01` — Revenue Outcome Intelligence, Win/Loss Effectiveness, Win Rate.
- `RI-CE-05-02` — Cross-Engine Intelligence, Pipeline-to-Outcome Relationship, Assessment-to-Outcome Alignment.

The identifiers should remain stable even when descriptive labels are revised.

## 3.2 Taxonomy governance

Each analytical dimension should have the following metadata:

| Attribute | Purpose |
|---|---|
| Dimension ID | Stable identifier |
| Domain ID | Parent intelligence domain |
| Dimension name | Business-facing name |
| Definition | Scope and analytical meaning |
| Analytical objective | What the dimension evaluates |
| Sub-dimensions | Detailed analytical components |
| Analytical questions | Questions the system should answer |
| Evidence requirements | Required source information |
| KPI references | Applicable deterministic metrics |
| Analytical methods | Calculation or reasoning methods |
| Output types | Expected findings and insight categories |
| Applicability | Conditions under which the dimension can be analyzed |
| Version | Taxonomy version |

The taxonomy must be version-controlled. Changes to dimension definitions or analytical rules must not silently alter the interpretation of previously generated intelligence.

---

# 4. RI-D01 — Strategic Intelligence Analytical Model

## 4.1 Domain objective

Strategic Intelligence evaluates the effectiveness of the GTM strategy defined through GTMOS.

It examines whether the intended market, customer, value proposition and revenue approach are reflected in actual lead generation, qualification, opportunity development and commercial outcomes.

## 4.2 Strategic Intelligence taxonomy

### SI-01 — Market Segmentation Effectiveness

**Objective:** Determine whether the selected market segments represent commercially attractive and actionable opportunities.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-01-01 | Segment Engagement | Level of observed engagement by segment |
| SI-01-02 | Segment Qualification | Quality and volume of qualified leads by segment |
| SI-01-03 | Segment Conversion | Conversion through qualification and opportunity stages |
| SI-01-04 | Segment Revenue Contribution | Commercial contribution by segment |
| SI-01-05 | Segment Opportunity Quality | Quality of opportunities generated by segment |
| SI-01-06 | Segment Prioritization | Alignment between segment priority and observed commercial potential |

**Standard analytical questions**

- Which segments generate the highest volume of qualified leads?
- Which segments produce the strongest SQL-to-opportunity progression?
- Which segments demonstrate stronger observed win rates?
- Which segments contribute the greatest commercial value?
- Are the current strategic segment priorities consistent with actual results?
- Are some segments receiving substantial effort without corresponding commercial progress?

**Required evidence**

- GTMOS segmentation outputs.
- Lead records and qualification assessments.
- Opportunity records.
- Closed Won/Lost outcomes.
- Deal value and revenue classification, where available.
- Segment classification history.

**Expected outputs**

- Segment effectiveness findings.
- Segment performance comparisons.
- Segment prioritization recommendations.
- Potential segment expansion or refinement opportunities.

### SI-02 — ICP Effectiveness

**Objective:** Determine whether the ICP definition reflects the characteristics of commercially attractive customers and opportunities.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-02-01 | ICP Alignment | Alignment of leads and opportunities with the defined ICP |
| SI-02-02 | ICP Qualification Effectiveness | Relationship between ICP fit and qualification progression |
| SI-02-03 | ICP Opportunity Quality | Relationship between ICP characteristics and opportunity quality |
| SI-02-04 | ICP Outcome Relationship | Observed commercial outcomes across ICP profiles |
| SI-02-05 | ICP Coverage and Gaps | Potential missing or overly restrictive ICP characteristics |
| SI-02-06 | ICP Refinement Opportunity | Evidence-supported opportunities to refine the ICP |

**Standard analytical questions**

- What proportion of leads and opportunities align with the defined ICP?
- Which ICP characteristics appear most frequently in qualified opportunities?
- Which ICP profiles demonstrate stronger opportunity progression?
- Are opportunities outside the ICP producing meaningful commercial results?
- Are some ICP criteria excluding potentially attractive customers?
- Which ICP assumptions are supported or challenged by historical outcomes?

**Required evidence**

- GTMOS ICP definition and version.
- Lead and opportunity customer attributes.
- MQL and SQL assessments.
- Pipeline Assessment outputs.
- Commercial outcomes.
- Historical ICP configuration where available.

**Expected outputs**

- ICP alignment findings.
- ICP effectiveness comparisons.
- Potential ICP refinement hypotheses.
- ICP validation recommendations.

### SI-03 — Persona Effectiveness

**Objective:** Evaluate whether targeted buyer personas correspond to the actual stakeholders involved in customer engagement and buying decisions.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-03-01 | Persona Engagement | Engagement with intended personas |
| SI-03-02 | Stakeholder Coverage | Coverage of relevant buying stakeholders |
| SI-03-03 | Decision-Maker Access | Access to economic buyers and decision-makers |
| SI-03-04 | Persona Influence | Observed stakeholder influence in opportunity progression |
| SI-03-05 | Persona Outcome Relationship | Relationship between stakeholder profiles and outcomes |

**Standard analytical questions**

- Are the intended personas represented in actual opportunities?
- Are economic buyers being identified and engaged?
- Which stakeholder roles are frequently missing?
- Are opportunities with broader stakeholder coverage progressing more consistently?
- Are the persona assumptions in GTMOS reflected in actual buying processes?

### SI-04 — Value Proposition Effectiveness

**Objective:** Evaluate whether the intended value proposition is relevant, understood and commercially supported by customer evidence.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-04-01 | Value Proposition Alignment | Alignment between GTMOS value proposition and customer problems |
| SI-04-02 | Business Value Evidence | Availability of measurable customer value evidence |
| SI-04-03 | Value Recognition | Evidence of customer acknowledgment of proposed value |
| SI-04-04 | Value Differentiation | Evidence of differentiation against alternatives |
| SI-04-05 | Value-to-Outcome Relationship | Relationship between value validation and commercial outcomes |

**Standard analytical questions**

- Are customer problems consistent with the problems addressed by the value proposition?
- Are measurable business impacts being established?
- Are customers recognizing the intended value?
- Which value themes appear repeatedly in successful opportunities?
- Are value-related objections contributing to stalled or lost deals?

### SI-05 — Messaging and Positioning Effectiveness

**Objective:** Evaluate the relevance and effectiveness of the messages and positioning used in customer engagement.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-05-01 | Messaging Alignment | Consistency between GTMOS messaging and customer engagement |
| SI-05-02 | Message Engagement | Observed customer response to different message themes |
| SI-05-03 | Differentiation Effectiveness | Evidence that positioning distinguishes the offering |
| SI-05-04 | Objection Alignment | Relationship between messaging and recurring customer objections |
| SI-05-05 | Messaging Improvement | Opportunities to refine messages based on observed evidence |

Messaging effectiveness should not be inferred from closed outcomes alone. The system needs actual messaging or engagement evidence to evaluate specific message performance.

### SI-06 — Revenue Motion Effectiveness

**Objective:** Evaluate the commercial effectiveness of the revenue motion defined in GTMOS.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-06-01 | Revenue Motion Adoption | Whether actual selling activities follow the defined motion |
| SI-06-02 | Revenue Motion Conversion | Conversion through relevant lifecycle stages |
| SI-06-03 | Revenue Motion Efficiency | Time and effort associated with progression |
| SI-06-04 | Revenue Motion Economics | Deal value and margin associated with the motion |
| SI-06-05 | Revenue Motion Outcome | Observed win/loss and revenue outcomes |

### SI-07 — Demand Generation Effectiveness

**Objective:** Evaluate the contribution of demand-generation sources and activities to qualified revenue opportunities.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-07-01 | Lead Source Distribution | Distribution of leads by source |
| SI-07-02 | Source Qualification Quality | Qualification quality by source |
| SI-07-03 | Source Conversion | Conversion by source |
| SI-07-04 | Source Revenue Contribution | Revenue contribution by source |
| SI-07-05 | Source Efficiency | Cost and resource efficiency, where available |

### SI-08 — Sales Enablement Effectiveness

**Objective:** Evaluate whether the sales organization has the knowledge, evidence and resources required to execute the GTM strategy.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-08-01 | Enablement Adoption | Use of available enablement resources |
| SI-08-02 | Value Communication | Quality of value communication evidence |
| SI-08-03 | Qualification Consistency | Consistency of qualification execution |
| SI-08-04 | Execution Capability Gaps | Recurring weaknesses in sales execution |
| SI-08-05 | Enablement Improvement | Potential improvements to enablement priorities |

This dimension requires actual enablement and execution evidence. It must not infer sales-team competence solely from win/loss results.

### SI-09 — Strategic Metrics Effectiveness

**Objective:** Evaluate whether the GTMOS metrics and targets adequately reflect business priorities and observed results.

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| SI-09-01 | KPI Definition Quality | Clarity and consistency of strategic KPIs |
| SI-09-02 | KPI Achievement | Performance against defined targets |
| SI-09-03 | KPI Relevance | Alignment between selected KPIs and commercial outcomes |
| SI-09-04 | KPI Coverage | Coverage of important strategic outcomes |
| SI-09-05 | Strategic Measurement Gaps | Missing or insufficient performance measures |

## 4.3 Strategic Intelligence domain outputs

Strategic Intelligence should produce:

- Strategic alignment assessment.
- Segment effectiveness analysis.
- ICP effectiveness assessment.
- Persona and stakeholder findings.
- Value proposition findings.
- Revenue motion comparison.
- Strategic execution gaps.
- Strategic adaptation recommendations.

---

# 5. RI-D02 — Qualification Intelligence Analytical Model

## 5.1 Domain objective

Qualification Intelligence evaluates how effectively leads are assessed, prioritized and advanced through MQL and SQL qualification.

It should use the existing Lead Qualification engine's assessment outputs and lifecycle history rather than introducing a separate qualification methodology.

## 5.2 Qualification Intelligence taxonomy

### QI-01 — Lead Fit Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| QI-01-01 | Fit Distribution | Distribution of fit assessments |
| QI-01-02 | Fit-to-Progression Relationship | Relationship between fit and subsequent progression |
| QI-01-03 | ICP Fit Alignment | Alignment between fit assessments and GTMOS ICP |
| QI-01-04 | Fit Evidence Quality | Completeness and reliability of fit evidence |
| QI-01-05 | Fit Assessment Stability | Changes in fit assessments over time |

**Questions**

- Are high-fit leads more likely to become SQLs?
- Are certain fit characteristics associated with stronger progression?
- Are fit assessments consistent with the defined ICP?
- Are fit assessments frequently revised after new evidence is introduced?

### QI-02 — Intent Identification Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| QI-02-01 | Intent Signal Distribution | Distribution of identified intent signals |
| QI-02-02 | Intent-to-Progression Relationship | Relationship between intent and qualification progression |
| QI-02-03 | Intent Signal Reliability | Consistency of signals with subsequent buying behavior |
| QI-02-04 | Intent Evidence Coverage | Availability of supporting intent evidence |
| QI-02-05 | False Positive Patterns | High-intent assessments without subsequent progression |

A false positive in this context means an assessment that did not lead to the expected progression within the defined observation window. It does not necessarily mean the original assessment was incorrect.

### QI-03 — Engagement Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| QI-03-01 | Engagement Distribution | Observed engagement levels |
| QI-03-02 | Engagement-to-Progression Relationship | Relationship between engagement and qualification progression |
| QI-03-03 | Engagement Quality | Distinction between superficial and meaningful engagement |
| QI-03-04 | Engagement Momentum | Changes in engagement over time |
| QI-03-05 | Engagement Evidence Gaps | Missing or insufficient engagement evidence |

### QI-04 — Timing Assessment Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| QI-04-01 | Timing Distribution | Distribution of timing assessments |
| QI-04-02 | Timing-to-Progression Relationship | Relationship between timing and actual progression |
| QI-04-03 | Buying Readiness Alignment | Alignment between timing assessments and buying milestones |
| QI-04-04 | Timing Assessment Stability | Changes in timing assessments |
| QI-04-05 | Timing Misalignment Patterns | Recurring gaps between expected and observed buying readiness |

### QI-05 — MQL-to-SQL Conversion

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| QI-05-01 | MQL-to-SQL Conversion Rate | Conversion within defined cohorts |
| QI-05-02 | Conversion by Segment | Conversion differences by segment |
| QI-05-03 | Conversion by Industry | Conversion differences by industry |
| QI-05-04 | Conversion by Revenue Motion | Conversion differences by revenue motion |
| QI-05-05 | Conversion Cycle Time | Time between MQL and SQL milestones |
| QI-05-06 | MQL Rejection and Reversal | Rejection and downgrade patterns |

### QI-06 — SQL Quality and Readiness

This dimension evaluates the ten existing SQL qualification dimensions.

| Sub-dimension ID | SQL dimension | Analytical focus |
|---|---|---|
| QI-06-01 | Business Problem | Clarity and validation of the customer's business problem |
| QI-06-02 | Metrics | Availability of measurable business impact |
| QI-06-03 | Value | Evidence supporting customer value |
| QI-06-04 | Solution Alignment | Alignment between customer needs and proposed solution |
| QI-06-05 | Stakeholder | Stakeholder identification and engagement |
| QI-06-06 | Decision Criteria | Understanding of customer evaluation criteria |
| QI-06-07 | Buying Process | Understanding of customer buying process |
| QI-06-08 | Commercial Readiness | Budget and commercial readiness |
| QI-06-09 | Momentum | Evidence of active buying progression |
| QI-06-10 | Competitive Position | Understanding of competitive conditions |

For each SQL dimension, the system should evaluate:

- Assessment distribution.
- Evidence completeness.
- Relationship with opportunity creation.
- Relationship with subsequent pipeline condition.
- Relationship with final outcome, where available.
- Recurring weaknesses.

### QI-07 — Qualification Decision Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| QI-07-01 | Qualification Decision Consistency | Consistency between assessment and decision |
| QI-07-02 | Decision-to-Progression Relationship | Relationship between qualification decisions and progression |
| QI-07-03 | Qualification Reversal | Frequency of subsequent decision reversal |
| QI-07-04 | Decision Evidence Adequacy | Supporting evidence behind qualification decisions |
| QI-07-05 | Decision Improvement Opportunity | Opportunities to refine decision criteria |

### QI-08 — Qualification Process Efficiency

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| QI-08-01 | Qualification Cycle Time | Time spent in qualification |
| QI-08-02 | Qualification Bottlenecks | Repeated delays or stalled records |
| QI-08-03 | Reassessment Frequency | Frequency of repeated assessments |
| QI-08-04 | Handoff Effectiveness | Quality and timeliness of qualification handoffs |
| QI-08-05 | Qualification Resource Efficiency | Resource effort relative to qualification results, where available |

## 5.3 Qualification Intelligence outputs

- MQL effectiveness assessment.
- SQL readiness assessment.
- Qualification conversion analysis.
- Qualification dimension effectiveness.
- Qualification bottleneck analysis.
- Lead source quality findings.
- Qualification methodology improvement recommendations.

---

# 6. RI-D03 — Pipeline Intelligence Analytical Model

## 6.1 Domain objective

Pipeline Intelligence evaluates the quality, health, progression, risk and execution of opportunities.

It consumes the existing Pipeline Assessment outputs and historical snapshots.

It must not introduce a competing opportunity-scoring methodology or replace the existing PADF and assessment logic.

## 6.2 Pipeline Intelligence taxonomy

### PI-01 — Opportunity Quality

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-01-01 | Business Problem Quality | Clarity and importance of the business problem |
| PI-01-02 | Business Value Quality | Evidence and quantification of value |
| PI-01-03 | Solution Alignment | Alignment between requirements and proposed solution |
| PI-01-04 | Stakeholder Quality | Coverage and influence of stakeholders |
| PI-01-05 | Decision Readiness | Clarity of decision criteria and buying process |
| PI-01-06 | Commercial Readiness | Budget and commercial readiness |
| PI-01-07 | Competitive Position | Strength of competitive positioning |
| PI-01-08 | Evidence Completeness | Completeness of supporting opportunity evidence |

### PI-02 — Pipeline Health

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-02-01 | Pipeline Volume and Value | Distribution of open opportunity volume and value |
| PI-02-02 | Pipeline Distribution | Distribution by stage, segment and other relevant categories |
| PI-02-03 | Pipeline Coverage | Pipeline value relative to defined revenue targets |
| PI-02-04 | Opportunity Age | Age and duration of open opportunities |
| PI-02-05 | Opportunity Inactivity | Time since meaningful progression |
| PI-02-06 | Pipeline Concentration | Dependence on a limited number of opportunities |
| PI-02-07 | Pipeline Risk Exposure | Distribution and severity of recorded risks |
| PI-02-08 | Assessment Freshness | Age and relevance of latest assessments |

### PI-03 — Winability Assessment

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-03-01 | Initial Winability | Initial assessment state |
| PI-03-02 | Winability Evolution | Changes across historical assessments |
| PI-03-03 | Positive Assessment Movement | Improvements in assessment dimensions |
| PI-03-04 | Negative Assessment Movement | Deterioration in assessment dimensions |
| PI-03-05 | Winability and Outcome Relationship | Relationship between assessment history and final outcomes |
| PI-03-06 | Assessment Stability | Frequency and magnitude of assessment changes |

Existing Base, Confidence-Adjusted and Risk-Adjusted Winability outputs must be consumed according to their authoritative definitions.

Revenue Intelligence should analyze historical behavior without silently changing the underlying calculations.

### PI-04 — Risk Identification Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-04-01 | Risk Distribution | Frequency and severity of recorded risks |
| PI-04-02 | Risk Identification Timing | When risks are first identified |
| PI-04-03 | Risk Persistence | Whether risks remain unresolved across assessments |
| PI-04-04 | Risk Resolution | Evidence of mitigation or resolution |
| PI-04-05 | Risk Co-occurrence | Risks that appear together |
| PI-04-06 | Risk-to-Outcome Relationship | Relationship between risks and commercial outcomes |
| PI-04-07 | Risk Coverage Gaps | Potentially under-assessed risk areas |

### PI-05 — Winning Strategy Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-05-01 | Strategy Relevance | Alignment between recommended strategy and identified opportunity condition |
| PI-05-02 | Strategy Adoption | Whether recommended strategies are adopted |
| PI-05-03 | Strategy Execution | Evidence of execution |
| PI-05-04 | Strategy Progression | Observable opportunity changes following execution |
| PI-05-05 | Strategy Outcome Relationship | Relationship between strategy execution and final outcomes |

### PI-06 — Action Execution Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-06-01 | Action Adoption | Whether recommended actions are accepted |
| PI-06-02 | Action Completion | Whether actions are completed |
| PI-06-03 | Action Timeliness | Whether actions are completed within expected timeframes |
| PI-06-04 | Action Evidence | Availability of execution evidence |
| PI-06-05 | Action-to-Assessment Movement | Changes in assessment following action execution |
| PI-06-06 | Action-to-Outcome Relationship | Relationship between action execution and commercial outcomes |

### PI-07 — Opportunity Progression

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-07-01 | Progression Velocity | Speed of opportunity progression |
| PI-07-02 | Stage Conversion | Conversion between defined stages |
| PI-07-03 | Opportunity Stagnation | Opportunities without meaningful progress |
| PI-07-04 | Opportunity Regression | Movement backwards or deterioration |
| PI-07-05 | Progression Bottlenecks | Repeated points of delay |
| PI-07-06 | Progression-to-Outcome Relationship | Relationship between progression patterns and outcomes |

### PI-08 — Competitive Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-08-01 | Competitive Presence | Frequency of competitive involvement |
| PI-08-02 | Competitive Position | Recorded competitive strengths and weaknesses |
| PI-08-03 | Competitive Objections | Recurring competitive objections |
| PI-08-04 | Competitive Response | Evidence of responses to competitive threats |
| PI-08-05 | Competitive Outcome | Competitive conditions associated with wins and losses |

### PI-09 — Forecast and Commercial Reliability

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| PI-09-01 | Forecast-to-Actual Alignment | Difference between historical forecast and actual result |
| PI-09-02 | Forecast Revision | Changes in forecast over time |
| PI-09-03 | Close-Date Slippage | Changes in expected close dates |
| PI-09-04 | Assessment-to-Forecast Alignment | Relationship between assessments and forecast categories |
| PI-09-05 | Pipeline Value Reliability | Reliability of recorded opportunity values |
| PI-09-06 | Forecast Data Quality | Completeness and consistency of forecast information |

## 6.3 Pipeline Intelligence outputs

- Pipeline health assessment.
- Opportunity quality findings.
- Winability evolution analysis.
- Risk pattern analysis.
- Winning Strategy effectiveness findings.
- Action execution effectiveness.
- Opportunity progression analysis.
- Competitive intelligence findings.
- Forecast reliability analysis.

---

# 7. RI-D04 — Revenue Outcome Intelligence Analytical Model

## 7.1 Domain objective

Revenue Outcome Intelligence evaluates the commercial results of revenue operations.

It must distinguish operational milestones, commercial commitments and recognized financial results.

## 7.2 Revenue Outcome Intelligence taxonomy

### ROI-01 — Revenue Achievement

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-01-01 | Revenue versus Target | Actual revenue relative to defined target |
| ROI-01-02 | New Business Revenue | Revenue from new customers |
| ROI-01-03 | Expansion Revenue | Revenue from existing customer expansion |
| ROI-01-04 | Revenue Growth | Revenue change over comparable periods |
| ROI-01-05 | Revenue Contribution | Contribution by industry, segment and revenue motion |
| ROI-01-06 | Revenue Concentration | Dependence on major customers or opportunities |

### ROI-02 — Revenue Conversion

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-02-01 | Lead-to-MQL Conversion | Conversion into MQL |
| ROI-02-02 | MQL-to-SQL Conversion | Conversion into SQL |
| ROI-02-03 | SQL-to-Opportunity Conversion | Conversion into opportunity |
| ROI-02-04 | Opportunity-to-Win Conversion | Conversion into Closed Won |
| ROI-02-05 | End-to-End Conversion | Conversion across the defined lifecycle |
| ROI-02-06 | Conversion by Cohort | Differences across comparable populations |

### ROI-03 — Win/Loss Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-03-01 | Win Rate | Count-based and value-based win rate |
| ROI-03-02 | Loss Rate | Count-based and value-based loss rate |
| ROI-03-03 | Win/Loss Reasons | Recorded and validated reasons |
| ROI-03-04 | Competitive Outcomes | Outcomes involving competitors |
| ROI-03-05 | Win/Loss by Segment | Outcomes by customer segment |
| ROI-03-06 | Win/Loss by Industry | Outcomes by industry |
| ROI-03-07 | Win/Loss by Revenue Motion | Outcomes by revenue motion |
| ROI-03-08 | Win/Loss Evidence Quality | Completeness and reliability of outcome explanations |

### ROI-04 — Deal Economics

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-04-01 | Deal Value | Deal value distribution |
| ROI-04-02 | Average Deal Value | Average and median deal value |
| ROI-04-03 | Price Realization | Difference between proposed and realized commercial price |
| ROI-04-04 | Discounting | Discount patterns |
| ROI-04-05 | Margin Performance | Gross margin where available |
| ROI-04-06 | Deal Economics by Segment | Commercial economics across customer groups |

### ROI-05 — Sales Cycle Performance

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-05-01 | Lead Qualification Cycle | Time through qualification milestones |
| ROI-05-02 | Opportunity Sales Cycle | Opportunity creation to closure |
| ROI-05-03 | Stage Duration | Time spent in pipeline stages |
| ROI-05-04 | Cycle-Time by Outcome | Sales cycle differences between wins and losses |
| ROI-05-05 | Cycle-Time by Segment | Sales cycle differences by segment |
| ROI-05-06 | Cycle-Time Bottlenecks | Repeated delays and bottlenecks |

### ROI-06 — Forecast Reliability

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-06-01 | Forecast Accuracy | Accuracy against actual results |
| ROI-06-02 | Forecast Bias | Systematic optimism or conservatism |
| ROI-06-03 | Forecast Revision | Forecast changes over time |
| ROI-06-04 | Timing Accuracy | Accuracy of expected closure timing |
| ROI-06-05 | Forecast Coverage | Completeness of forecast information |

### ROI-07 — Revenue Source and Mix

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-07-01 | Revenue by Source | Commercial contribution by lead or opportunity source |
| ROI-07-02 | Revenue by Segment | Commercial contribution by segment |
| ROI-07-03 | Revenue by Industry | Commercial contribution by industry |
| ROI-07-04 | Revenue by Motion | Commercial contribution by revenue motion |
| ROI-07-05 | Revenue by Offering | Commercial contribution by product or solution category |

### ROI-08 — Revenue Concentration and Exposure

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-08-01 | Customer Concentration | Revenue dependence on major customers |
| ROI-08-02 | Segment Concentration | Revenue dependence on specific segments |
| ROI-08-03 | Industry Concentration | Revenue dependence on specific industries |
| ROI-08-04 | Pipeline Concentration | Dependence on a limited number of open opportunities |
| ROI-08-05 | Commercial Exposure | Potential revenue exposure from concentrated or at-risk opportunities |

### ROI-09 — Outcome Quality

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| ROI-09-01 | Outcome Evidence Completeness | Completeness of final outcome records |
| ROI-09-02 | Customer-Validated Outcomes | Availability of customer-confirmed outcome information |
| ROI-09-03 | Commercial Objective Achievement | Achievement against defined deal objectives |
| ROI-09-04 | Outcome Classification Quality | Consistency of outcome classifications |
| ROI-09-05 | Outcome Learning Readiness | Suitability of outcome information for future learning |

## 7.3 Revenue Outcome Intelligence outputs

- Revenue achievement analysis.
- Conversion funnel analysis.
- Win/loss analysis.
- Deal economics analysis.
- Sales cycle analysis.
- Forecast reliability analysis.
- Revenue mix and concentration analysis.
- Outcome data quality findings.

---

# 8. RI-D05 — Cross-Engine Learning Intelligence Analytical Model

## 8.1 Domain objective

Cross-Engine Learning Intelligence connects the analytical outputs of the first four domains to understand the full revenue lifecycle.

It is the primary mechanism through which Revenue Intelligence develops insights that would not be visible from an isolated analysis of one engine.

## 8.2 Cross-Engine Intelligence taxonomy

### CE-01 — Strategy-to-Qualification Alignment

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-01-01 | ICP-to-Lead Alignment | Alignment between GTMOS ICP and actual leads |
| CE-01-02 | Segment-to-Lead Alignment | Alignment between target segments and lead distribution |
| CE-01-03 | Persona-to-Stakeholder Alignment | Alignment between intended personas and observed stakeholders |
| CE-01-04 | Strategy-to-MQL Alignment | Relationship between GTM priorities and MQL results |
| CE-01-05 | Strategic Qualification Gaps | Gaps between intended targeting and actual qualification |

### CE-02 — Qualification-to-Pipeline Alignment

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-02-01 | SQL-to-Opportunity Alignment | Consistency between SQL assessment and opportunity creation |
| CE-02-02 | SQL-to-Pipeline Quality | Relationship between SQL characteristics and opportunity quality |
| CE-02-03 | Qualification-to-Risk Alignment | Relationship between SQL weaknesses and subsequent pipeline risks |
| CE-02-04 | Qualification-to-Winability Alignment | Relationship between SQL assessments and pipeline assessments |
| CE-02-05 | Qualification-to-Pipeline Gaps | Differences between qualification expectations and observed opportunity conditions |

### CE-03 — Strategy-to-Opportunity Alignment

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-03-01 | ICP-to-Opportunity Alignment | Alignment between strategic ICP and actual opportunities |
| CE-03-02 | Segment-to-Pipeline Alignment | Distribution of pipeline against strategic segments |
| CE-03-03 | Value Proposition-to-Opportunity Alignment | Alignment between strategic value proposition and opportunity needs |
| CE-03-04 | Revenue Motion-to-Opportunity Alignment | Alignment between strategic motion and actual opportunity execution |
| CE-03-05 | Strategic Execution Gaps | Material differences between strategy and opportunity reality |

### CE-04 — Qualification-to-Outcome Relationship

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-04-01 | MQL-to-Outcome Relationship | Relationship between MQL characteristics and final outcomes |
| CE-04-02 | SQL-to-Outcome Relationship | Relationship between SQL characteristics and final outcomes |
| CE-04-03 | Qualification Dimension-to-Outcome Relationship | Relationships between individual qualification dimensions and outcomes |
| CE-04-04 | Qualification Cohort Comparison | Outcome differences across qualification cohorts |
| CE-04-05 | Qualification Learning Opportunities | Potential improvements to qualification methodology |

### CE-05 — Pipeline-to-Outcome Relationship

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-05-01 | Opportunity Quality-to-Outcome Relationship | Relationship between opportunity quality and outcomes |
| CE-05-02 | Assessment-to-Outcome Alignment | Relationship between assessment history and final outcomes |
| CE-05-03 | Winability-to-Outcome Alignment | Historical relationship between winability assessments and outcomes |
| CE-05-04 | Risk-to-Outcome Relationship | Relationship between identified risks and outcomes |
| CE-05-05 | Action-to-Outcome Relationship | Relationship between action execution and outcomes |
| CE-05-06 | Strategy-to-Outcome Relationship | Relationship between winning strategies and outcomes |

### CE-06 — Risk-to-Outcome Relationship

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-06-01 | Recurring Loss Risks | Risks frequently observed in lost opportunities |
| CE-06-02 | Unresolved Risk Patterns | Risks remaining unresolved at closure |
| CE-06-03 | Early Risk Signals | Risks identifiable at earlier lifecycle stages |
| CE-06-04 | Risk Co-occurrence Patterns | Combinations of risks associated with weaker outcomes |
| CE-06-05 | Risk Mitigation Learning | Evidence about mitigation approaches and subsequent outcomes |

### CE-07 — Action-to-Outcome Relationship

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-07-01 | Action Adoption Patterns | Which recommendations are accepted |
| CE-07-02 | Action Execution Patterns | Which recommendations are executed |
| CE-07-03 | Action-to-Progression Relationship | Changes following action execution |
| CE-07-04 | Action-to-Risk Resolution | Relationship between actions and risk changes |
| CE-07-05 | Action-to-Outcome Learning | Lessons from completed actions and commercial results |

### CE-08 — Revenue Motion Effectiveness

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-08-01 | Motion-to-Qualification Effectiveness | Qualification results by revenue motion |
| CE-08-02 | Motion-to-Pipeline Effectiveness | Pipeline quality by revenue motion |
| CE-08-03 | Motion-to-Conversion Effectiveness | Lifecycle conversion by revenue motion |
| CE-08-04 | Motion-to-Revenue Effectiveness | Commercial contribution by revenue motion |
| CE-08-05 | Motion-to-Cycle-Time Effectiveness | Sales cycle differences by revenue motion |

### CE-09 — Strategic Learning and Adaptation

| Sub-dimension ID | Sub-dimension | Analytical focus |
|---|---|---|
| CE-09-01 | Strategic Assumption Validation | Assumptions supported by observed outcomes |
| CE-09-02 | Strategic Assumption Challenges | Assumptions contradicted by observed evidence |
| CE-09-03 | Qualification Methodology Learning | Potential improvements to qualification practices |
| CE-09-04 | Pipeline Methodology Learning | Potential improvements to pipeline assessment practices |
| CE-09-05 | Reusable Revenue Patterns | Validated patterns suitable for future analytical use |
| CE-09-06 | Continuous Improvement Opportunities | Cross-engine improvements supported by accumulated evidence |

## 8.3 Cross-engine analysis prerequisites

Before executing a cross-engine analysis, the backend must determine:

- Whether the relevant source records exist.
- Whether their relationships are verified.
- Whether the opportunity originated from Lead Qualification or direct creation.
- Whether historical snapshots are available.
- Whether the relevant final outcomes exist.
- Whether the selected records belong to the same authorized analytical scope.

A missing upstream relationship must be classified as unavailable or not applicable, not as a failed qualification or execution result.

## 8.4 Cross-engine outputs

- Strategy-to-execution alignment.
- Lifecycle conversion patterns.
- Qualification-to-outcome findings.
- Pipeline-to-outcome findings.
- Recurring revenue risks.
- Action effectiveness findings.
- Revenue motion effectiveness.
- Strategic adaptation recommendations.
- Validated revenue learning.

---

# 9. Standard Analytical Question Library

## 9.1 Purpose

The analytical question library translates the taxonomy into executable analytical use cases.

Each question should have:

- Question ID.
- Parent dimension.
- Analytical objective.
- Required population.
- Required evidence.
- KPI or analytical method.
- Expected output.
- Applicability conditions.
- Known limitations.

Questions should be reusable rather than embedded independently in multiple Gemini prompts.

## 9.2 Question categories

| Category | Description | Example |
|---|---|---|
| Distribution | Understand the composition of a population | How are MQLs distributed by industry? |
| Trend | Understand change over time | Has MQL-to-SQL conversion improved? |
| Comparison | Compare groups or periods | Which segment has stronger conversion? |
| Alignment | Compare intended and actual conditions | Are opportunities aligned with the ICP? |
| Effectiveness | Evaluate the relationship between an approach and results | Which qualification signals are associated with progression? |
| Diagnosis | Identify potential explanations | Why are opportunities repeatedly stalling? |
| Risk | Identify emerging or recurring exposure | Which risks remain unresolved? |
| Forecast | Evaluate expected versus actual results | How reliable were historical forecasts? |
| Recommendation | Identify improvement opportunities | What should be changed in the qualification process? |
| Learning | Capture reusable evidence-supported findings | Which patterns have been validated across completed deals? |

## 9.3 Initial priority question library

The following questions should form the initial priority library.

| Question ID | Domain | Analytical question |
|---|---|---|
| AQ-001 | Strategic | Are actual opportunities aligned with the defined ICP? |
| AQ-002 | Strategic | Which segments generate the strongest qualified opportunity pipeline? |
| AQ-003 | Strategic | Which ICP characteristics are associated with stronger commercial outcomes? |
| AQ-004 | Strategic | Are actual customer problems consistent with the GTMOS value proposition? |
| AQ-005 | Strategic | Which revenue motions demonstrate stronger observed performance? |
| AQ-006 | Qualification | Which MQL dimensions are most strongly associated with SQL progression? |
| AQ-007 | Qualification | Where does the MQL-to-SQL process lose the most momentum? |
| AQ-008 | Qualification | Which SQL dimensions most frequently show evidence gaps? |
| AQ-009 | Qualification | Which qualification weaknesses recur in unsuccessful opportunities? |
| AQ-010 | Qualification | Which lead sources produce the strongest qualified opportunities? |
| AQ-011 | Pipeline | What are the largest current pipeline health concerns? |
| AQ-012 | Pipeline | Which opportunity dimensions most frequently deteriorate? |
| AQ-013 | Pipeline | Which risks remain unresolved across historical assessments? |
| AQ-014 | Pipeline | Which recommended actions are followed by observable improvement? |
| AQ-015 | Pipeline | How do historical assessments relate to final outcomes? |
| AQ-016 | Revenue Outcome | What is the actual win rate for the selected cohort? |
| AQ-017 | Revenue Outcome | Which segments contribute the greatest won revenue? |
| AQ-018 | Revenue Outcome | What are the most frequently recorded loss reasons? |
| AQ-019 | Revenue Outcome | Where are the largest conversion bottlenecks? |
| AQ-020 | Revenue Outcome | How reliable were historical forecasts? |
| AQ-021 | Cross-Engine | Are GTMOS ICP assumptions supported by actual Closed Won outcomes? |
| AQ-022 | Cross-Engine | How do SQL assessment weaknesses relate to pipeline risks? |
| AQ-023 | Cross-Engine | Which qualification characteristics are associated with stronger opportunity outcomes? |
| AQ-024 | Cross-Engine | Which opportunity risks recur across unsuccessful deals? |
| AQ-025 | Cross-Engine | Which revenue motions demonstrate stronger end-to-end conversion? |
| AQ-026 | Cross-Engine | Which GTMOS assumptions are contradicted by commercial outcomes? |
| AQ-027 | Cross-Engine | What lifecycle bottlenecks have the greatest observed commercial impact? |
| AQ-028 | Cross-Engine | Which learning findings are sufficiently validated for reuse? |

This initial library should be expanded through version-controlled taxonomy updates rather than by adding unstructured questions directly to prompts.

---

# 10. Evidence Requirements and Analytical Input Model

## 10.1 Evidence package concept

Gemini should receive an analytical evidence package rather than unrestricted access to the operational database.

The package should contain:

1. Analysis metadata.
2. Scope definition.
3. Source record references.
4. Validated aggregate metrics.
5. Relevant historical comparisons.
6. Evidence excerpts or structured evidence.
7. Data quality assessment.
8. Known limitations.
9. Relevant engine configuration and version context.

## 10.2 Evidence input categories

| Evidence category | Description | Source |
|---|---|---|
| Strategy Evidence | GTMOS strategy and configuration outputs | GTMOS |
| Qualification Evidence | MQL and SQL assessments, qualification decisions and lifecycle history | Lead Qualification |
| Opportunity Evidence | Opportunity records and business context | Lead Qualification / Pipeline Assessment |
| Pipeline Evidence | PADF assessments, evidence, risks, strategies and actions | Pipeline Assessment |
| Historical Evidence | Previous assessment and configuration snapshots | All relevant engines |
| Outcome Evidence | Closed Won/Lost and associated commercial information | Relevant operational records |
| Contextual Evidence | Industry, segment and revenue-motion context | Existing RevOS configuration and approved sources |
| User Validation Evidence | User-reviewed explanations and confirmed findings | Revenue Intelligence feedback records |

## 10.3 Evidence provenance

Every material finding must retain its supporting source references.

A source reference should logically identify:

- Source engine.
- Source entity type.
- Source entity identifier.
- Source record version or snapshot, when applicable.
- Relevant field or evidence item.
- Record timestamp or assessment timestamp.
- Relationship to the analytical finding.

Where evidence is aggregated, the analytical package should preserve the underlying record population or a traceable reference to it.

## 10.4 Evidence availability states

Each required evidence item should have an availability state.

| State | Meaning |
|---|---|
| Available | Evidence exists and is usable |
| Partially Available | Some required evidence exists, but coverage is incomplete |
| Missing | Evidence is not available |
| Not Applicable | Evidence does not apply to the selected analysis |
| Unverified | Evidence exists but its reliability or relationship has not been established |
| Restricted | Evidence exists but the requesting user is not authorized to access it |

The system must not confuse Missing, Not Applicable and Restricted.

Restricted data must not be exposed through summaries or AI prompts in a way that leaks protected information.

---

# 11. Deterministic KPI and Calculation Architecture

## 11.1 Governing rule

All numerical metrics that can be calculated deterministically should be calculated by backend application logic or database queries.

Gemini may interpret the resulting metrics but must not be the authoritative calculator.

## 11.2 KPI calculation specification

Every KPI should have a formal definition containing:

| Attribute | Description |
|---|---|
| KPI ID | Stable identifier |
| KPI name | Business-facing name |
| Formula | Exact calculation |
| Numerator | Numerator definition |
| Denominator | Denominator definition |
| Population | Eligible records |
| Exclusions | Records excluded from the calculation |
| Time basis | Event date, creation date, closure date or snapshot date |
| Cohort rule | How the analytical population is constructed |
| Aggregation | Count, sum, average, median, ratio or other method |
| Unit | Currency, percentage, duration or count |
| Refresh rule | When the metric should be recalculated |
| Limitations | Known interpretation constraints |

## 11.3 Core calculation definitions

### A. Conversion rate

\[
\text{Conversion Rate} =
\frac{\text{Eligible Records Reaching Target Milestone}}
{\text{Eligible Records Entering Starting Milestone}}
\times 100
\]

The starting cohort and observation window must be defined before calculation.

### B. Count-based win rate

\[
\text{Win Rate} =
\frac{\text{Eligible Closed Won Opportunities}}
{\text{Eligible Closed Won Opportunities}+\text{Eligible Closed Lost Opportunities}}
\times 100
\]

Open opportunities are excluded from the denominator.

### C. Value-weighted win rate

\[
\text{Value-Weighted Win Rate} =
\frac{\text{Won Opportunity Value}}
{\text{Won Opportunity Value}+\text{Lost Opportunity Value}}
\times 100
\]

This calculation is valid only when won and lost values are comparable and use consistent value definitions.

### D. Average deal value

\[
\text{Average Deal Value} =
\frac{\text{Total Eligible Won Deal Value}}
{\text{Number of Eligible Closed Won Deals}}
\]

The median should also be available because a small number of large deals can distort the average.

### E. Pipeline coverage

\[
\text{Pipeline Coverage} =
\frac{\text{Eligible Open Pipeline Value}}
{\text{Defined Revenue Target}}
\]

The system must identify the target period and ensure the numerator and denominator represent compatible periods and value definitions.

### F. Forecast variance

\[
\text{Forecast Variance} =
\text{Actual Result} - \text{Forecast Result}
\]

Forecast bias should use a documented sign convention.

### G. Sales cycle duration

\[
\text{Sales Cycle Duration} =
\text{Closure Timestamp} - \text{Defined Start Timestamp}
\]

The start event must be explicitly defined, such as opportunity creation. Different lifecycle durations must not be combined under one ambiguous sales-cycle label.

### H. Action completion rate

\[
\text{Action Completion Rate} =
\frac{\text{Eligible Completed Actions}}
{\text{Eligible Actions Due or Selected for Measurement}}
\times 100
\]

The system must distinguish completed, overdue, cancelled and not-yet-due actions.

## 11.4 Cohort rules

A cohort should be defined using explicit event dates and eligibility conditions.

Examples:

- MQL cohort by MQL creation date.
- SQL cohort by SQL qualification date.
- Opportunity cohort by opportunity creation date.
- Closed Won cohort by closure date.
- Forecast cohort by forecast snapshot date.

The system must not mix creation-date cohorts with closure-date cohorts without explicitly explaining the different populations.

## 11.5 Time-window treatment

For every time-based analysis, the system should specify:

- Start date.
- End date.
- Timezone convention.
- Event date used.
- Observation window.
- Whether the period is complete.
- Whether records are still in progress.

Open opportunities and leads that have not yet had sufficient time to progress should not be classified as failed conversions.

## 11.6 Small-sample treatment

The framework should avoid presenting unstable ratios as meaningful trends.

Initial proposed safeguards:

- Show the underlying sample count beside every rate.
- Flag comparisons with small populations.
- Avoid strong conclusions from very small cohorts.
- Use medians and distributions where averages are distorted.
- Avoid industry-wide generalizations from one organization's limited data.

A minimum sample threshold should be configurable by analytical method and use case. It should not be assumed that one universal sample size is appropriate for every KPI or comparison.

---

# 12. Pattern Detection and Comparative Analysis Architecture

## 12.1 Pattern categories

The foundational analytical layer should support the following pattern types.

| Pattern ID | Pattern type | Description |
|---|---|---|
| PAT-01 | Distribution Pattern | Concentration or distribution across categories |
| PAT-02 | Trend Pattern | Directional change over time |
| PAT-03 | Variance Pattern | Difference between actual and expected performance |
| PAT-04 | Conversion Pattern | Progression or drop-off between lifecycle milestones |
| PAT-05 | Cohort Pattern | Differences between defined populations |
| PAT-06 | Correlation Pattern | Statistical association between variables, when suitable |
| PAT-07 | Co-occurrence Pattern | Conditions that frequently appear together |
| PAT-08 | Persistence Pattern | Conditions that remain across repeated observations |
| PAT-09 | Regression Pattern | Deterioration or backward movement |
| PAT-10 | Improvement Pattern | Positive movement across repeated observations |
| PAT-11 | Concentration Pattern | Dependence on a small number of records or categories |
| PAT-12 | Outlier Pattern | Unusual observations requiring investigation |
| PAT-13 | Lifecycle Bottleneck | Repeated delays or loss of progression |
| PAT-14 | Outcome Association | Relationship between operational characteristics and final outcomes |

## 12.2 Deterministic pattern detection

The backend should calculate measurable patterns where possible.

Examples:

- Conversion rate by segment.
- Median sales cycle by revenue motion.
- Risk frequency by opportunity stage.
- Assessment dimension movement.
- Action completion rate.
- Revenue concentration.
- Forecast variance.
- Repeated qualification reversals.

Gemini should receive these patterns with the relevant sample sizes, cohort definitions and limitations.

## 12.3 AI-assisted pattern interpretation

Gemini should be responsible for:

- Interpreting why patterns may matter.
- Identifying plausible explanations.
- Connecting multiple patterns.
- Highlighting contradictions.
- Identifying missing evidence.
- Suggesting additional analysis.
- Generating actionable recommendations.

Gemini should not be asked to invent statistical significance or claim that a relationship is statistically meaningful without a suitable calculation.

## 12.4 Comparative analysis safeguards

Before comparing groups, the analytical layer should evaluate:

1. Whether the groups are defined consistently.
2. Whether the observation periods are comparable.
3. Whether the relevant lifecycle stages are equivalent.
4. Whether sample sizes are adequate.
5. Whether material context differences exist.
6. Whether the metric definitions are identical.

If groups are not comparable, the system should either adjust the comparison method or explicitly state the limitation.

---

# 13. Evidence Strength and Analytical Confidence Engine

## 13.1 Purpose

The system needs a repeatable way to assess how much trust should be placed in an analytical finding.

Evidence strength and analytical confidence remain separate outputs.

## 13.2 Evidence strength evaluation

Evidence strength should be determined using:

- Evidence relevance.
- Evidence completeness.
- Source reliability.
- Recency.
- Consistency.
- Traceability.

The initial qualitative classification remains:

| Level | Name | Interpretation |
|---|---|---|
| ES-1 | Preliminary | Exploratory finding with limited supporting evidence |
| ES-2 | Supported | Relevant evidence supports the finding, but limitations remain |
| ES-3 | Strong | Multiple consistent and relevant evidence sources support the finding |
| ES-4 | Validated | Appropriate outcome evidence or user validation supports the finding |

## 13.3 Analytical confidence evaluation

Analytical confidence should consider:

| Factor | Meaning |
|---|---|
| AC-01 | Data completeness | Whether the necessary data is available |
| AC-02 | Sample adequacy | Whether the population is sufficient for the method |
| AC-03 | Evidence consistency | Whether supporting evidence is coherent |
| AC-04 | Context comparability | Whether the selected records are comparable |
| AC-05 | Temporal relevance | Whether the evidence is sufficiently current |
| AC-06 | Alternative explanations | Whether other explanations remain plausible |
| AC-07 | Method suitability | Whether the analytical method supports the conclusion |

The resulting qualitative confidence levels are:

- Low.
- Moderate.
- High.

The system should preserve the reasons for the assigned confidence level.

## 13.4 Confidence restrictions

The following combinations should be permitted:

- Strong evidence with moderate confidence, where alternative explanations remain.
- Preliminary evidence with low confidence.
- Validated findings with high confidence, where the validation method is appropriate.

The system should not automatically translate evidence strength into confidence.

It should also distinguish confidence in a descriptive fact from confidence in a diagnostic interpretation.

For example:

- High confidence: The recorded win rate for a defined cohort is 28%.
- Moderate confidence: Weak economic-buyer engagement may be associated with the lower win rate.
- Low confidence: The lack of economic-buyer engagement caused the losses.

These are different types of statements and require different levels of support.

---

# 14. Revenue Intelligence Reasoning Architecture

## 14.1 Reasoning responsibility model

The reasoning architecture separates five responsibilities.

| Component | Responsibility |
|---|---|
| Data and Access Layer | Retrieve authorized source records |
| Analytical Processing Layer | Prepare cohorts, calculate KPIs and identify measurable patterns |
| Intelligence Reasoning Layer | Interpret analytical evidence and generate findings |
| Validation and Governance Layer | Evaluate output quality, evidence references and compliance with reasoning rules |
| Intelligence Delivery Layer | Store and present findings, insights and recommendations |

Gemini should operate inside the Intelligence Reasoning Layer, with controlled access to prepared evidence.

## 14.2 Reasoning pipeline

<pre>
1. Analysis Request
        │
        ▼
2. Scope and Entitlement Validation
        │
        ▼
3. Source Data Retrieval
        │
        ▼
4. Data Quality and Relationship Validation
        │
        ▼
5. Cohort and Evidence Preparation
        │
        ▼
6. Deterministic KPI and Pattern Calculation
        │
        ▼
7. Domain-Level Gemini Reasoning
        │
        ▼
8. Cross-Engine Reasoning (when applicable)
        │
        ▼
9. Insight Classification and Evidence Evaluation
        │
        ▼
10. Recommendation Generation
        │
        ▼
11. Output Validation
        │
        ▼
12. Persist and Deliver Intelligence
</pre>

Not every analysis needs to execute every stage. For example, a single-domain snapshot analysis may not require cross-engine reasoning.

## 14.3 Stage 1 — Analysis request interpretation

The system receives an analysis request.

The request should define:

- Analytical objective.
- Intelligence domain or domains.
- Analysis mode.
- Time period.
- Relevant population.
- Requested depth.
- Optional filters.

Examples:

- "Analyze the current pipeline health."
- "Evaluate MQL-to-SQL conversion over the last two quarters."
- "Identify patterns across Closed Won and Closed Lost opportunities."
- "Evaluate whether our ICP assumptions are supported by actual commercial results."

Gemini may help interpret ambiguous natural-language requests, but the backend must convert the final request into a validated structured analysis specification.

## 14.4 Stage 2 — Scope and entitlement validation

The backend must validate:

- User identity.
- Organization or tenant.
- Data access permissions.
- Revenue Intelligence entitlement.
- Requested analytical scope.
- Available source engines.
- Usage limits, where applicable.

The frontend must never be treated as the authority for access or entitlement.

## 14.5 Stage 3 — Source retrieval

The backend retrieves only the records required for the analysis.

The retrieval process should:

- Respect tenant boundaries.
- Preserve source references.
- Use existing engine data as authoritative.
- Retrieve historical snapshots where necessary.
- Avoid unnecessary duplication.
- Exclude inaccessible records.

## 14.6 Stage 4 — Data quality and relationship validation

Before analysis, the system should evaluate:

- Missing fields.
- Invalid values.
- Duplicate records.
- Unverified relationships.
- Missing lifecycle milestones.
- Inconsistent classifications.
- Outdated assessments.
- Incomplete outcomes.

The output should contain a data-readiness summary.

If the data is insufficient, the system should either:

1. Continue with a clearly limited analysis; or
2. Stop and explain what information is missing.

## 14.7 Stage 5 — Evidence preparation

The backend creates a structured evidence package.

The package should contain:

- Analysis context.
- Selected records or traceable references.
- Aggregate metrics.
- Historical comparisons.
- Detected patterns.
- Evidence excerpts.
- Data quality information.
- Known limitations.

The evidence package should be sized to the analytical question, not simply to the maximum context window available to Gemini.

## 14.8 Stage 6 — Deterministic analysis

The backend calculates all relevant metrics and measurable patterns.

Examples:

- Conversion rates.
- Win rates.
- Deal value.
- Sales cycle duration.
- Risk distributions.
- Assessment changes.
- Cohort comparisons.
- Revenue contribution.
- Forecast variance.

Numerical results should be passed to Gemini as validated analytical inputs.

## 14.9 Stage 7 — Domain-level reasoning

Gemini receives:

- Analytical question.
- Domain taxonomy.
- Relevant dimension definitions.
- Evidence package.
- Deterministic results.
- Data limitations.
- Reasoning instructions.

It generates:

- Findings.
- Interpretations.
- Potential explanations.
- Alternative explanations.
- Evidence requirements for unresolved questions.

## 14.10 Stage 8 — Cross-engine reasoning

This stage is invoked only when the analytical question requires multiple domains or lifecycle relationships.

The system should use:

- Relevant domain-level findings.
- Verified entity relationships.
- Supporting evidence.
- Historical outcomes.
- Relevant contextual information.

The cross-engine reasoning process should identify:

- Alignment patterns.
- Conversion patterns.
- Quality patterns.
- Risk patterns.
- Outcome-feedback patterns.
- Strategic learning opportunities.

## 14.11 Stage 9 — Insight evaluation

Each candidate insight should be checked for:

- Evidence traceability.
- Correct analytical scope.
- Appropriate confidence.
- Supported business interpretation.
- Contradictory evidence.
- Duplicate or overlapping insights.
- Unsupported causal language.
- Relevance to the user.

Insights that fail validation should be revised, downgraded or withheld.

## 14.12 Stage 10 — Recommendation generation

Recommendations should be generated only when a clear business implication and plausible action exist.

The recommendation must link to the insight and its supporting evidence.

Where evidence is insufficient, the system may recommend an investigation or additional data collection instead of a business-process change.

## 14.13 Stage 11 — Output validation

Before persistence, the system should validate:

- Required fields.
- Valid taxonomy identifiers.
- Valid source references.
- Permitted classifications.
- Correct output structure.
- No unsupported numerical claims.
- No inaccessible source information.
- No invalid cross-engine relationship claims.

Invalid outputs should not be published as authoritative intelligence.

## 14.14 Stage 12 — Persistence and delivery

The system should preserve:

- Analysis request.
- Scope.
- Evidence references.
- Deterministic results.
- Reasoning version.
- Generated findings.
- Insights.
- Recommendations.
- Validation results.
- User feedback.

The UI should present the result at the appropriate level of detail.

---

# 15. Gemini Reasoning Design

## 15.1 Reasoning modules

The initial design should use a small number of reusable reasoning modules rather than building one independent Gemini prompt for every analytical sub-dimension.

| Module ID | Reasoning module | Responsibility |
|---|---|---|
| GR-01 | Analysis Interpretation | Understand the analytical request and its scope |
| GR-02 | Domain Analysis | Interpret evidence within a selected intelligence domain |
| GR-03 | Cross-Engine Analysis | Connect findings across domains |
| GR-04 | Evidence Evaluation | Evaluate whether claims are supported by evidence |
| GR-05 | Insight Synthesis | Convert findings into structured insights |
| GR-06 | Recommendation Generation | Generate actionable recommendations |
| GR-07 | Learning Validation | Evaluate whether findings are suitable for reuse |

These are logical reasoning responsibilities. They do not necessarily require seven separate Edge Functions or seven separate Gemini API calls.

Implementation should combine modules where appropriate to control latency, token usage and complexity.

## 15.2 GR-01 — Analysis Interpretation

Inputs:

- User's analysis request.
- Available domains.
- Taxonomy.
- User permissions.
- Available data context.

Outputs:

- Analysis objective.
- Domain selection.
- Dimension selection.
- Analysis mode.
- Time scope.
- Required evidence categories.

The backend must validate the interpreted scope before retrieving data.

## 15.3 GR-02 — Domain Analysis

Inputs:

- Domain definition.
- Selected dimensions.
- Analytical questions.
- Evidence package.
- Deterministic metrics.
- Historical context.

Outputs:

- Descriptive findings.
- Diagnostic interpretations.
- Comparative findings.
- Potential hypotheses.
- Evidence gaps.
- Alternative explanations.

## 15.4 GR-03 — Cross-Engine Analysis

Inputs:

- Selected domain findings.
- Verified cross-engine relationships.
- Relevant source evidence.
- Lifecycle milestones.
- Commercial outcomes.

Outputs:

- Cross-engine patterns.
- Alignment gaps.
- Lifecycle bottlenecks.
- Outcome relationships.
- Strategic learning hypotheses.

It must not infer missing relationships or assume every opportunity originated from Lead Qualification.

## 15.5 GR-04 — Evidence Evaluation

Inputs:

- Candidate findings.
- Supporting evidence references.
- Contradicting evidence.
- Data quality summary.
- Analytical methodology.

Outputs:

- Evidence strength.
- Analytical confidence.
- Limitations.
- Unresolved questions.
- Validation requirements.

This module evaluates the support for a claim. It does not independently create evidence.

## 15.6 GR-05 — Insight Synthesis

Inputs:

- Validated findings.
- Business context.
- Evidence evaluation.
- Domain taxonomy.

Outputs:

- Insight title.
- Executive summary.
- Finding.
- Interpretation.
- Business implication.
- Priority recommendation.
- Supporting evidence references.

The module should avoid creating multiple insights that express the same underlying issue in slightly different language.

## 15.7 GR-06 — Recommendation Generation

Inputs:

- Validated insights.
- Business implications.
- Evidence limitations.
- Available actions and capabilities.

Outputs:

- Proposed action.
- Expected benefit.
- Suggested owner or role.
- Suggested timeframe.
- Success measure.
- Validation method.

Recommendations should be realistic and proportionate to the available evidence.

## 15.8 GR-07 — Learning Validation

Inputs:

- Existing learning candidate.
- Historical evidence.
- User feedback.
- Subsequent outcomes.
- Prior validation history.

Outputs:

- Learning status.
- Supporting and contradictory evidence.
- Reuse eligibility.
- Context limitations.
- Recommended next validation step.

The module must not promote a hypothesis into validated learning solely because a user accepted an AI-generated recommendation.

---

# 16. Reasoning Controls and Anti-Hallucination Rules

## 16.1 Fact versus interpretation

Gemini must explicitly distinguish:

| Output type | Meaning |
|---|---|
| Fact | Directly recorded or deterministically calculated information |
| Finding | An analytical observation supported by evidence |
| Interpretation | Explanation of what a finding may mean |
| Hypothesis | A possible explanation requiring further validation |
| Recommendation | Proposed action based on a finding or hypothesis |
| Validated Learning | A finding that has met the defined validation criteria |

## 16.2 Prohibited reasoning behaviors

Gemini must not:

1. Invent missing customer information.
2. Invent commercial outcomes.
3. Assume a lead-to-opportunity relationship that does not exist.
4. Treat an unrecorded activity as proof that it did not occur.
5. Treat correlation as causation.
6. Infer statistical significance without an appropriate statistical method.
7. Invent industry benchmarks.
8. Recalculate authoritative engine scores using undocumented formulas.
9. Present qualitative winability as calibrated win probability.
10. Convert a user hypothesis into a verified fact.
11. Generalize from insufficient samples.
12. Recommend a methodology change without explaining its supporting evidence.

## 16.3 Contradictory evidence

Where supporting and contradicting evidence coexist, Gemini should:

- Identify the contradiction.
- Describe the competing interpretations.
- Explain which evidence is more relevant or reliable.
- Reduce confidence when appropriate.
- Identify what additional evidence could resolve the issue.

It should not selectively ignore contradictory evidence to produce a more persuasive narrative.

## 16.4 Insufficient evidence behavior

When evidence is insufficient, the system should return one of three outcomes:

| Outcome | Meaning |
|---|---|
| Limited Finding | A qualified observation is possible, but limitations must be disclosed |
| Data Gap Insight | The missing information itself is relevant to the analytical process |
| Analysis Not Available | The requested conclusion cannot responsibly be produced |

The system should never fill evidence gaps with fabricated explanations.

---

# 17. Insight and Recommendation Output Contracts

## 17.1 Insight object

The following is the proposed logical structure for an insight.

```json
{
  "insight_id": "string",
  "analysis_id": "string",
  "domain_id": "RI-D01",
  "dimension_id": "RI-SI-02",
  "sub_dimension_id": "RI-SI-02-01",
  "question_id": "AQ-001",
  "insight_type": "gap",
  "title": "string",
  "executive_summary": "string",
  "finding": "string",
  "interpretation": "string",
  "business_implication": "string",
  "priority": "high",
  "evidence_strength": "strong",
  "analytical_confidence": "moderate",
  "supporting_evidence_ids": [],
  "contradicting_evidence_ids": [],
  "related_kpi_ids": [],
  "limitations": [],
  "alternative_explanations": [],
  "validation_status": "unreviewed",
  "framework_version": "1.0",
  "taxonomy_version": "1.0",
  "generated_at": "timestamp"
}
```

## 17.2 Recommendation object

```json
{
  "recommendation_id": "string",
  "related_insight_id": "string",
  "recommendation_type": "process_improvement",
  "title": "string",
  "problem_addressed": "string",
  "recommended_action": "string",
  "expected_business_benefit": "string",
  "suggested_owner_role": "string",
  "suggested_timeframe": "string",
  "success_measure": "string",
  "validation_method": "string",
  "assumptions": [],
  "limitations": [],
  "status": "proposed"
}
```

## 17.3 Finding object

```json
{
  "finding_id": "string",
  "question_id": "AQ-001",
  "finding_type": "comparative",
  "statement": "string",
  "scope": {},
  "metric_references": [],
  "evidence_references": [],
  "supporting_observations": [],
  "contradicting_observations": [],
  "interpretation": "string",
  "limitations": [],
  "evidence_strength": "supported",
  "analytical_confidence": "moderate"
}
```

## 17.4 Analytical run object

```json
{
  "analysis_id": "string",
  "request_type": "snapshot",
  "objective": "string",
  "domains": [],
  "dimensions": [],
  "scope": {
    "tenant_id": "string",
    "time_range": {},
    "industry": [],
    "segments": [],
    "revenue_motions": [],
    "entity_scope": {}
  },
  "data_readiness": {},
  "kpi_results": [],
  "pattern_results": [],
  "findings": [],
  "insights": [],
  "recommendations": [],
  "analysis_status": "completed",
  "framework_version": "1.0",
  "taxonomy_version": "1.0",
  "reasoning_version": "1.0",
  "generated_at": "timestamp"
}
```

These are logical contracts for subsequent technical design. They are not final Supabase table definitions, and the final schema should be reconciled with the actual production repository and database.

---

# 18. Insight Prioritization and Recommendation Mapping

## 18.1 Priority dimensions

Each insight should be evaluated across:

- Business impact.
- Urgency.
- Scope.
- Evidence strength.
- Actionability.

The framework should keep priority separate from confidence.

## 18.2 Priority decision matrix

| Business impact | Urgency | Evidence condition | Suggested treatment |
|---|---|---|---|
| High | High | Strong or validated | Critical or High priority |
| High | High | Preliminary | High-impact investigation; disclose uncertainty |
| High | Low | Strong | Strategic improvement opportunity |
| Medium | High | Strong | Operational corrective action |
| Medium | Medium | Supported | Improvement recommendation |
| Low | Low | Preliminary | Monitor or defer |

The final priority classification should be produced through controlled rules, with Gemini providing contextual explanation.

## 18.3 Recommendation categories

| Category | Purpose |
|---|---|
| RC-01 | Strategic Refinement |
| RC-02 | Segment or ICP Adjustment |
| RC-03 | Qualification Improvement |
| RC-04 | Opportunity Development |
| RC-05 | Risk Mitigation |
| RC-06 | Sales Execution Improvement |
| RC-07 | Revenue Motion Optimization |
| RC-08 | Forecast and Pipeline Management |
| RC-09 | Data Quality Improvement |
| RC-10 | Further Investigation |
| RC-11 | Learning and Methodology Review |

## 18.4 Recommendation-to-engine mapping

| Recommendation category | Potential destination |
|---|---|
| Strategic Refinement | GTMOS |
| Segment or ICP Adjustment | GTMOS |
| Qualification Improvement | Lead Qualification |
| Opportunity Development | Pipeline Assessment |
| Risk Mitigation | Pipeline Assessment |
| Sales Execution Improvement | Pipeline Assessment or user-defined workflow |
| Revenue Motion Optimization | GTMOS |
| Forecast and Pipeline Management | Pipeline Assessment |
| Data Quality Improvement | Relevant source engine |
| Further Investigation | Revenue Intelligence |
| Learning and Methodology Review | Controlled engine governance process |

A recommendation should not directly change an existing engine's rules or configurations.

It may provide a structured proposal for user review.

---

# 19. Learning and Validation Model

## 19.1 Learning lifecycle

The learning process should follow:

<pre>
Candidate Pattern
      │
      ▼
Evidence-Supported Finding
      │
      ▼
User Review or Outcome Observation
      │
      ▼
Validation Assessment
      │
      ├── Insufficient Evidence
      │       │
      │       ▼
      │   Retain as Hypothesis
      │
      ├── Contradicted
      │       │
      │       ▼
      │   Reject or Revise
      │
      └── Supported
              │
              ▼
        Validated Learning
              │
              ▼
       Controlled Reuse
</pre>

## 19.2 Learning status taxonomy

| Status | Meaning |
|---|---|
| LRN-01 Candidate | Newly generated hypothesis |
| LRN-02 Supported | Evidence supports the pattern |
| LRN-03 User Reviewed | Authorized user reviewed the finding |
| LRN-04 Outcome Supported | Subsequent outcomes provide supporting evidence |
| LRN-05 Validated | Meets defined validation requirements |
| LRN-06 Contradicted | Evidence challenges the original finding |
| LRN-07 Superseded | Replaced by a newer or more relevant finding |
| LRN-08 Expired | No longer appropriate for reuse |

## 19.3 Reuse conditions

Before a learning item is reused, the system should check:

- Original industry and segment context.
- Revenue motion.
- Evidence strength.
- Validation method.
- Age of evidence.
- Relevant engine versions.
- Whether the new analytical context is comparable.

A finding validated in one context must not automatically become a universal recommendation.

## 19.4 Engine feedback governance

Revenue Intelligence may propose improvements to:

- GTMOS strategic assumptions.
- Lead Qualification evidence requirements.
- Lead Qualification decision rules.
- Pipeline Assessment evidence coverage.
- Pipeline Assessment risk guidance.
- Winning Strategy recommendations.

Any actual methodology change requires:

1. A documented proposal.
2. Supporting evidence.
3. Expected impact.
4. Review and approval.
5. Versioned implementation.
6. Subsequent validation.

---

# 20. Analytical Execution Modes and Orchestration

## 20.1 Four supported analysis modes

| Mode | Purpose | Typical output |
|---|---|---|
| Snapshot | Understand current conditions | Current performance and risk insights |
| Historical | Understand changes over time | Trends and evolving patterns |
| Comparative | Compare defined cohorts or groups | Relative effectiveness findings |
| Lifecycle | Analyze connected revenue stages | Cross-engine insights and learning |

## 20.2 Domain selection

The system should support:

- Single-domain analysis.
- Multi-domain analysis.
- Full lifecycle analysis.

A user should not be forced to run all five domains for every analytical question.

## 20.3 Recommended orchestration behavior

**Single-domain analysis**

1. Prepare relevant evidence.
2. Calculate metrics.
3. Run domain reasoning.
4. Evaluate evidence.
5. Generate insights and recommendations.

**Multi-domain analysis**

1. Prepare evidence for selected domains.
2. Run domain analysis.
3. Consolidate findings.
4. Identify overlapping or contradictory findings.
5. Run cross-domain reasoning where appropriate.
6. Generate consolidated intelligence.

**Full lifecycle analysis**

1. Validate lifecycle relationships.
2. Construct the eligible lifecycle population.
3. Analyze each relevant stage.
4. Identify conversion and quality patterns.
5. Analyze Closed Won/Lost outcomes.
6. Run cross-engine reasoning.
7. Generate validated and unvalidated learning candidates separately.

## 20.4 Avoiding redundant AI processing

The system should avoid sending repeated, overlapping evidence to Gemini.

Recommended controls:

- Reuse deterministic KPI results.
- Reuse valid domain findings when their source scope and version remain applicable.
- Avoid repeating the same analysis for identical requests.
- Separate reusable analytical facts from contextual interpretation.
- Apply controlled cache invalidation when source data changes.
- Record the source-data and framework versions used by each analytical run.

Reusing an earlier AI conclusion without checking whether its underlying evidence is still current is not acceptable.

---

# 21. Reasoning Versioning and Reproducibility

## 21.1 Version-controlled components

Revenue Intelligence should independently version:

| Component | Versioning requirement |
|---|---|
| Framework | Overall analytical methodology |
| Taxonomy | Domain, dimension and sub-dimension definitions |
| Question Library | Standard analytical questions |
| KPI Definitions | Metric formulas and cohort rules |
| Pattern Rules | Deterministic pattern-detection logic |
| Reasoning Instructions | Gemini reasoning instructions and prompt templates |
| Output Contracts | Structured response formats |
| Recommendation Rules | Recommendation classification and mapping |
| Validation Rules | Evidence and confidence evaluation rules |

## 21.2 Analytical run reproducibility

Each analytical run should preserve enough context to explain how its output was produced.

At minimum:

- Framework version.
- Taxonomy version.
- Question library version.
- KPI definition version.
- Pattern rule version.
- Reasoning instruction version.
- Model identifier, where available.
- Evidence references.
- Data preparation timestamp.
- Source snapshot references.
- Final structured output.

The objective is to support auditability and meaningful comparison between different analytical runs.

---

# 22. Technical Architecture Alignment

## 22.1 Alignment with existing RevOS technology

The analytical architecture should be implemented within the existing RevOS technology foundation.

| Component | Intended responsibility |
|---|---|
| React / TypeScript frontend | Revenue Intelligence user experience |
| Supabase Auth | User authentication |
| Supabase PostgreSQL | Operational and analytical data storage |
| Supabase RLS | Data access enforcement |
| Supabase Edge Functions | Backend orchestration, data preparation and AI reasoning |
| Gemini API | Analytical interpretation and reasoning |
| Existing engine services | Authoritative GTMOS, Lead Qualification and Pipeline Assessment operations |

The specification does not require replacing the current architecture.

## 22.2 Edge Function responsibility

The backend orchestration layer should be responsible for:

- Authentication and authorization.
- Entitlement validation.
- Analytical request validation.
- Source data retrieval.
- Cohort preparation.
- Deterministic calculations.
- Evidence package construction.
- Gemini invocation.
- Output validation.
- Persistence of analytical results.
- Usage controls and audit logging.

Whether these responsibilities are implemented through one main Edge Function with internal modules or multiple specialized functions should be decided during the technical design phase.

The logical reasoning modules in this document do not imply a mandatory one-function-per-module architecture.

## 22.3 Security requirements

- All Revenue Intelligence requests must be authorized on the backend.
- User and tenant boundaries must be preserved.
- Source-engine permissions must be respected.
- Service-role access must be restricted to appropriate backend operations.
- Gemini should receive only the evidence required for the analytical task.
- Sensitive information should be minimized in AI input packages.
- AI output must not expose unauthorized source information.

## 22.4 Data architecture boundary

Revenue Intelligence should use the Phase 2 logical data foundation.

It should not create duplicate operational versions of GTMOS, Lead Qualification or Pipeline Assessment data.

It may maintain derived analytical outputs, snapshots and intelligence records, subject to the detailed data design in the next phase.

Actual production table names, relationships, migrations and indexes must be confirmed through repository and database inspection before implementation.

---

# 23. Implementation Readiness and Scope Prioritization

## 23.1 Initial implementation priority

Not every taxonomy dimension needs to be activated in the first release.

The initial implementation should focus on a manageable set of high-value analytical capabilities.

| Priority | Analytical capability | Primary domains |
|---|---|---|
| P0 | Current pipeline health and risk analysis | Pipeline |
| P0 | MQL and SQL effectiveness analysis | Qualification |
| P0 | Closed Won/Lost analysis | Revenue Outcome |
| P0 | Evidence traceability and confidence evaluation | All domains |
| P0 | Structured insights and recommendations | All domains |
| P1 | ICP and segment effectiveness | Strategic |
| P1 | Qualification-to-pipeline relationship | Cross-Engine |
| P1 | Pipeline-to-outcome relationship | Cross-Engine |
| P1 | Revenue conversion and sales cycle analysis | Revenue Outcome |
| P1 | Risk and action effectiveness | Pipeline / Cross-Engine |
| P2 | Full strategy-to-outcome analysis | Cross-Engine |
| P2 | Outcome-validated reusable learning | Cross-Engine |
| P2 | Advanced statistical and predictive analysis | Multiple domains |

## 23.2 Minimum viable analytical capability

The first implementation should demonstrate that RevOS can:

1. Retrieve authorized data from existing engines.
2. Prepare a defined analytical population.
3. Calculate deterministic KPIs.
4. Identify measurable patterns.
5. Provide structured evidence to Gemini.
6. Generate explainable findings.
7. Evaluate evidence strength and confidence.
8. Produce prioritized recommendations.
9. Preserve source references and analytical versions.
10. Present the results in a consistent Revenue Intelligence experience.

## 23.3 Capabilities deferred

The following should remain outside the initial implementation unless a later decision explicitly includes them:

- Autonomous changes to engine configurations.
- Automated sales execution.
- Unvalidated statistical win-probability prediction.
- Uncontrolled cross-tenant benchmarking.
- Complex causal inference.
- Automatic external benchmark ingestion.
- A separate data warehouse or vector database as a mandatory dependency.
- Unsupervised model training on customer operational data.

---

# 24. Phase 4 Acceptance Criteria

Phase 4 should be considered complete when the following requirements are satisfied.

| ID | Acceptance criterion | Expected result |
|---|---|---|
| RI-AM-AC01 | Analytical architecture | Three analytical layers are defined |
| RI-AM-AC02 | Intelligence taxonomy | Five domains have a stable hierarchical taxonomy |
| RI-AM-AC03 | Strategic model | Nine strategic dimensions and their sub-dimensions are defined |
| RI-AM-AC04 | Qualification model | Eight qualification dimensions and their sub-dimensions are defined |
| RI-AM-AC05 | Pipeline model | Nine pipeline dimensions and their sub-dimensions are defined |
| RI-AM-AC06 | Revenue outcome model | Nine outcome dimensions and their sub-dimensions are defined |
| RI-AM-AC07 | Cross-engine model | Nine cross-engine dimensions and their sub-dimensions are defined |
| RI-AM-AC08 | Question library | Initial analytical question library is defined |
| RI-AM-AC09 | Evidence requirements | Analytical evidence categories and provenance are defined |
| RI-AM-AC10 | KPI architecture | Deterministic KPI specification and calculation principles are defined |
| RI-AM-AC11 | Cohort architecture | Cohort and observation-window rules are defined |
| RI-AM-AC12 | Pattern detection | Pattern categories and analytical methods are defined |
| RI-AM-AC13 | Evidence evaluation | Evidence-strength and confidence mechanisms are defined |
| RI-AM-AC14 | Reasoning architecture | Twelve-stage analytical reasoning pipeline is defined |
| RI-AM-AC15 | Gemini modules | Seven logical reasoning modules are defined |
| RI-AM-AC16 | Reasoning safeguards | Hallucination, evidence and causality safeguards are defined |
| RI-AM-AC17 | Output contracts | Analytical run, finding, insight and recommendation structures are defined |
| RI-AM-AC18 | Learning architecture | Learning validation and reuse conditions are defined |
| RI-AM-AC19 | Orchestration | Single-domain, multi-domain and lifecycle execution are defined |
| RI-AM-AC20 | Technical alignment | Architecture is aligned with existing RevOS technology |
| RI-AM-AC21 | Versioning | Analytical methodology and reasoning versioning are defined |
| RI-AM-AC22 | Implementation priorities | Initial analytical capabilities and deferred scope are defined |

---

# 25. Governing Design Decisions

The following decisions should be preserved in subsequent phases.

| ID | Design decision | Rationale |
|---|---|---|
| AM-D01 | Use the five-domain analytical architecture established in Phase 3 | Preserves consistency |
| AM-D02 | Use a stable hierarchical taxonomy | Makes analysis reusable and governable |
| AM-D03 | Use common analytical processing across domains | Reduces duplicated logic |
| AM-D04 | Separate foundational analytics from Gemini reasoning | Ensures numerical consistency |
| AM-D05 | Use structured evidence packages for Gemini | Improves reasoning quality and traceability |
| AM-D06 | Maintain explicit cohort and observation-window definitions | Prevents misleading conversion analysis |
| AM-D07 | Preserve evidence provenance at finding level | Enables auditability |
| AM-D08 | Keep evidence strength separate from analytical confidence | Prevents false certainty |
| AM-D09 | Distinguish facts, findings, interpretations and hypotheses | Improves trust |
| AM-D10 | Run cross-engine reasoning only when verified relationships exist | Prevents fabricated lifecycle connections |
| AM-D11 | Preserve direct-created opportunity origin | Avoids false qualification history |
| AM-D12 | Use controlled learning validation | Prevents unverified hypotheses from becoming methodology |
| AM-D13 | Keep Gemini reasoning modular but not necessarily deployed as separate functions | Balances maintainability and execution efficiency |
| AM-D14 | Version taxonomy, KPIs, patterns, prompts and outputs independently | Supports reproducibility |
| AM-D15 | Keep existing engines authoritative for operational data and calculations | Protects existing functionality |
| AM-D16 | Enforce premium entitlement and data authorization on the backend | Protects commercial and security boundaries |

---

# 26. Phase 4 Final Architecture Statement

The RevOS Revenue Intelligence Analytical Model is a structured, evidence-informed analytical system built on five intelligence domains and a hierarchical taxonomy of dimensions, sub-dimensions and analytical questions.

Its reasoning architecture separates deterministic analytical processing from AI interpretation.

The backend retrieves and validates operational evidence, constructs cohorts, calculates KPIs and identifies measurable patterns. Gemini then interprets the prepared evidence, identifies potential explanations, generates structured findings and proposes actionable recommendations.

The system evaluates evidence strength and analytical confidence independently, preserves source provenance and maintains a controlled learning lifecycle.

Its defining analytical capability is the integration of strategic intent, qualification quality, opportunity execution and commercial outcomes into one coherent revenue-learning process.

**Revenue Intelligence should not simply tell users what the data says. It should help them understand what the evidence means, what may be causing the observed conditions, what deserves attention and what they should improve next — without claiming more than the evidence can support.**

---

# 27. Phase 5 Recommendation

Phase 4 establishes the analytical model, taxonomy and reasoning architecture.

The next phase should define the actual data structures and technical contracts required to implement it.

## RevOS Revenue Intelligence — Technical Architecture & Data Model Specification v1.0

**Phase 5 of the RevOS Revenue Intelligence 7-Phase Development Program**

Recommended scope:

1. Physical data architecture aligned with the Phase 2 logical data foundation.
2. Mapping of existing GTMOS, Lead Qualification and Pipeline Assessment production schemas.
3. Revenue Intelligence data entities and relationships.
4. Analytical run and evidence package data models.
5. Finding, insight, recommendation and learning data models.
6. KPI and pattern result storage.
7. Historical snapshot and versioning requirements.
8. Supabase table, view, index and RLS design.
9. Edge Function orchestration architecture.
10. Gemini request and response contracts.
11. Entitlement, usage and authorization integration.
12. Error handling, retry, audit and observability design.
13. Data migration and backward-compatibility considerations.
14. Technical acceptance criteria.

**Important prerequisite for Phase 5:** The actual RevOS production schema and repository implementation must be inspected before defining physical table names, columns, foreign keys, migrations or RLS policies. The Phase 2 and Phase 4 specifications provide the logical foundation, but they do not establish that the proposed logical entities already exist as production tables.

**Phase 4 v1.0 establishes the governing analytical taxonomy and reasoning architecture. It should be preserved as the baseline for Phase 5.**