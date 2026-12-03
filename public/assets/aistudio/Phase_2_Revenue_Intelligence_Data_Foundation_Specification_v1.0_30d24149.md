RevOS Revenue Intelligence
Data Foundation Specification v1.0
Document control
Version 1.0
Attribute	Definition
Product	RevOS
Component	Revenue Intelligence Layer
Phase	Phase 2 of 7
Document type	Data Foundation Specification
Status	Baseline specification
Database foundation	Supabase PostgreSQL
Backend processing	Supabase Edge Functions
AI integration	Gemini API
Source engines	GTMOS, Lead Qualification, Pipeline Assessment
Access	Super Paid and above
1. Document Purpose
1.1 Objective
This specification defines the data foundation required to implement Revenue Intelligence within RevOS.
Its purpose is to establish a unified and reliable information architecture through which Revenue Intelligence can access, connect, consolidate, analyze and learn from information generated across the three finalized core engines.
The Data Foundation must enable Revenue Intelligence to understand the complete revenue lifecycle, including:
1.	Business strategies and GTM plans.
2.	Target customers and market segments.
3.	Leads and qualification decisions.
4.	Qualified opportunities.
5.	Pipeline assessments and historical evolution.
6.	Recommended strategies and execution activities.
7.	Closed Won and Closed Lost outcomes.
8.	User feedback and validated improvement results.
The foundation must support both individual sales professionals and enterprise customers.
1.2 Fundamental Design Principle
Revenue Intelligence must build a unified intelligence view of RevOS without replacing or duplicating the authoritative data structures of the three existing engines.
The three engines remain the owners of their operational data.
Revenue Intelligence consumes their information through controlled data access, integration, normalization and analytical processing.
It maintains its own analytical records, intelligence outputs and historical learning information.
1.3 Scope
This specification covers:
•	Existing engine data source identification.
•	Data ownership and integration boundaries.
•	Cross-engine entity relationships.
•	Canonical identification and traceability.
•	Historical data and event requirements.
•	Revenue Intelligence analytical data models.
•	Commercial outcome data.
•	Data quality and completeness.
•	Evidence provenance.
•	Supabase integration principles.
•	Data access and security.
•	Data readiness and acceptance criteria.
It does not yet define the final physical Supabase table structures, SQL migrations, Edge Function implementations, Gemini prompts or UI components. Those will be developed in subsequent phases.
2. Existing RevOS Data Architecture Baseline
2.1 GTMOS — Strategic Data Source
GTMOS is the strategic intelligence foundation of RevOS.
Its established methodology consists of nine strategic pillars:
1.	Segmentation.
2.	Ideal Customer Profile.
3.	Customer Personas.
4.	Value Proposition.
5.	Messaging and Positioning.
6.	Revenue Motion.
7.	Demand Generation.
8.	Sales Enablement.
9.	Metrics.
The engine uses structured evidence answers and Gemini reasoning to develop GTM strategies.
Revenue Intelligence must be able to access the following logical information:
Data category	Information required
Business context	Business profile, objectives and operating context
Market segmentation	Selected markets and customer segments
ICP	Target customer characteristics and selection criteria
Personas	Target stakeholder profiles
Value proposition	Customer value propositions and differentiation
Positioning	Market positioning and messaging
Revenue motion	Selected revenue motions and selling approaches
Demand generation	Demand generation strategies and plans
Enablement	Sales enablement strategies
Metrics	Strategic KPIs, targets and success criteria
Evidence	Original evidence answers supporting strategic decisions
AI outputs	Generated GTM strategies, reasoning and recommendations
Revenue Intelligence requirement: It must preserve the relationship between the original strategic assumptions, the resulting GTM strategy, the targeted customer population and subsequent commercial performance.
The existence of a GTM strategy must not be interpreted as evidence that the strategy was implemented or achieved its objectives.
2.2 Lead Qualification — Qualification Data Source
Lead Qualification provides two important stages of intelligence.
MQL Qualification
The MQL framework uses four primary dimensions:
•	Fit.
•	Intent.
•	Engagement.
•	Timing.
Its data foundation includes:
•	Lead identity and profile.
•	Industry and customer context.
•	Evidence answers.
•	Qualification dimensions.
•	Assessment results.
•	Qualification decisions.
•	Qualification history.
SQL Qualification
The SQL framework uses ten dimensions:
1.	Business Problem.
2.	Metrics.
3.	Value.
4.	Solution Alignment.
5.	Stakeholder.
6.	Decision Criteria.
7.	Buying Process.
8.	Commercial Readiness.
9.	Momentum.
10.	Competitive Position.
The qualification architecture also uses industry configurations, UREKB, and Qualification Rules across 16 industries and six revenue-motion families.
Revenue Intelligence must be able to analyze:
•	MQL assessment history.
•	MQL-to-SQL conversion.
•	SQL assessment history.
•	Qualification evidence and evidence gaps.
•	Qualification results and confidence.
•	Qualification decisions.
•	Opportunity creation.
•	Inherited qualification information.
•	Subsequent opportunity outcomes.
Revenue Intelligence requirement: It must be possible to investigate not only whether a lead was qualified, but also whether that qualification decision was subsequently validated by actual commercial progress.
Opportunity Creation and Data Inheritance
An important distinction must be preserved in the data model.
Pipeline Assessment supports opportunities originating through Opportunity Qualification as well as opportunities created directly within its workflow.
The system must preserve the opportunity's origin.
For example:
•	Source = Opportunity Qualification: retain the original qualification record and its inherited intelligence.
•	Source = Created: retain the initial opportunity context supplied during direct creation, without inventing an upstream lead or qualification relationship.
This distinction is essential for accurate conversion analytics.
2.3 Pipeline Assessment — Opportunity and Outcome Data Source
Pipeline Assessment is the most developed source of historical opportunity intelligence in the retrieved technical materials.
Its architecture defines logical entities including:
Logical entity	Information
Pipeline	Customer, industry, revenue motion, stage, value, close date and status
Assessment	Assessment timestamp, version, winability and confidence
Evidence	Evidence content, source, category, quality and impact
Dimension Assessment	PADF dimension, condition, score, evidence and recommendation
Risk	Risk category, severity, trigger, impact and mitigation
Strategy	Strategic objective, actions, priority and expected impact
Historical Assessment	Previous state, current state, changes and timestamps
These are established logical entities from the Pipeline Assessment technical design, not verified production Supabase table names. 
Pipeline_technical_design_specification.md
The Pipeline Assessment workflow also explicitly includes:
•	Opportunity Qualification inheritance.
•	Initial context generation.
•	Historical assessments.
•	Evidence collection.
•	Risk identification.
•	Winning Strategy generation.
•	Action execution monitoring.
•	Opportunity evolution.
•	Closed Won / Closed Lost learning.
Pipeline_Assessment_module_master_workflow.md
The PADF framework contains eight dimensions, which must remain unchanged within Revenue Intelligence:
1.	Customer Value and Urgency.
2.	Buying Center and Influence.
3.	Buying Process and Decision Control.
4.	Solution and Value Proposition.
5.	Competitive Position.
6.	Commercial and Deal Structure.
7.	Sales Execution and Deal Readiness.
8.	Deal Momentum, Risk and Closeability.
The Pipeline Assessment architecture also distinguishes deterministic calculations and rules from Gemini's interpretation and strategic reasoning. Revenue Intelligence must preserve this distinction. 
Pipeline_technical_design_specification.md
2.4 Existing Architecture Audit Findings
The retrieved materials establish the following baseline:
Area	Audit finding
GTMOS methodology	Nine strategic pillars established; exact production data schema not verified.
MQL methodology	Four qualification dimensions established; exact production data schema not verified.
SQL methodology	Ten qualification dimensions established; exact production data schema not verified.
Lead Qualification configuration	16 industries and six revenue motions established; exact runtime storage mapping not verified.
Opportunity inheritance	Existing logical inheritance workflow established.
Pipeline Assessment	Detailed logical data entities and lifecycle documented.
Historical assessment	Historical snapshots and assessment evolution are established requirements.
Outcome learning	Closed Won / Closed Lost learning is established in the workflow.
Supabase schema	Exact production tables, columns, constraints and migrations not verified.
RLS	Existing security implementation requires source-code and database inspection.
The Pipeline Assessment evidence configuration has an established validation baseline: 48 evidence objects, 96 configured SWOT factors, 373 unique mapping identifiers, and eight PADF aliases. The validation report confirms that these are configuration and mapping structures, not live opportunity assessment records. 
Pipeline_evidence_knowledge_base_v1.1_Validation_Report.md
Conclusion: We have enough architectural information to define the Revenue Intelligence logical data foundation, but not enough to claim that the proposed logical entities already exist in production.
3. Revenue Intelligence Data Architecture
3.1 Overall Architecture
I recommend establishing five logical data layers.
Layer 5 — Intelligence Outputs
Insights · Findings · Recommendations · Validation · Intelligence History
Layer 4 — Analytical Data Layer
Metrics · Trends · Performance Indicators · Cross-Engine Relationships
Layer 3 — Unified Revenue Data Layer
Normalized Records · Entity Relationships · Historical Snapshots · Provenance
Layer 2 — Integration and Data Processing
Retrieval · Mapping · Normalization · Validation · Aggregation
GTMOS
Strategy data
Lead Qualification
Lead data
Pipeline Assessment
Opportunity data
Layer 1 — Authoritative Operational Data Sources
Layer 1 — Authoritative Operational Data
The three core engines own their existing business records.
Revenue Intelligence must read and analyze those records without independently changing their operational meaning.
Layer 2 — Integration and Data Processing
This layer retrieves and normalizes information from the engines.
Its responsibilities include:
•	Data extraction.
•	Field mapping.
•	Identifier resolution.
•	Cross-engine relationship resolution.
•	Data completeness checks.
•	Historical record retrieval.
•	Data normalization.
•	Analytical context preparation.
Layer 3 — Unified Revenue Data
This layer establishes a consolidated logical representation of the revenue operation.
It connects strategic, qualification, pipeline and outcome information.
It should preserve original source identifiers and source-record relationships.
Layer 4 — Analytical Data
This layer organizes information for performance calculations and historical analysis.
It provides the quantitative foundation for Gemini.
Layer 5 — Intelligence Outputs
This layer stores and manages Revenue Intelligence results.
It includes findings, insights, recommendations, validation decisions and historical intelligence records.
3.2 Source Ownership and Data Flow
Information	Source owner	Revenue Intelligence responsibility
GTM strategy	GTMOS	Analyze strategy and effectiveness
ICP	GTMOS	Analyze segment and customer performance
MQL records	Lead Qualification	Analyze lead conversion
SQL records	Lead Qualification	Analyze qualification effectiveness
Opportunity	Existing opportunity workflow	Analyze lifecycle and progression
Pipeline assessments	Pipeline Assessment	Analyze assessment and performance
Risks	Pipeline Assessment	Analyze recurring risk patterns
Winning strategies	Pipeline Assessment	Evaluate strategy effectiveness
Actions	Originating engine/workflow	Analyze execution and completion
Commercial outcomes	Authoritative opportunity records	Evaluate actual results
Insights	Revenue Intelligence	Create and manage
Recommendations	Revenue Intelligence	Create and manage
Validated feedback	Revenue Intelligence	Retain and reuse as learning context
The distinction between an originating record and its analytical representation must remain explicit.
4. Unified Revenue Entity and Relationship Model
This is the most important section of Phase 2.
The objective is to establish how Revenue Intelligence connects the different entities across the three engines.
4.1 Canonical Revenue Lifecycle
The target relationship model is:
                    GTMOS
                      |
               GTM Strategy
                      |
                ICP / Segment
                      |
                Target Market
                      |
                      v
                    Lead
                      |
                MQL Assessment
                      |
                MQL Decision
                      |
                SQL Assessment
                      |
                SQL Decision
                      |
             Opportunity Creation
                      |
             +--------+--------+
             |                 |
       Qualification       Direct Creation
         Inherited            (Created)
             |                 |
             +--------+--------+
                      |
                Opportunity
                      |
              Pipeline Assessment
                      |
             Risk & Winability
                      |
              Winning Strategy
                      |
              Recommended Actions
                      |
              Execution Tracking
                      |
             +--------+--------+
             |                 |
         Closed Won        Closed Lost
             |                 |
             +--------+--------+
                      |
              Revenue Intelligence
                      |
           Cross-Engine Analysis
                      |
             Insights & Learning
This is a logical relationship model, not an assertion that every user or opportunity must follow this exact sequence.
4.2 Core Business Entities
Revenue Intelligence must recognize the following logical entities.
ID	Entity	Source	Purpose
RE-01	GTM Strategy	GTMOS	Represents a strategy and its versions
RE-02	Strategic Objective	GTMOS	Represents intended business results
RE-03	Target Segment / ICP	GTMOS	Represents intended customer populations
RE-04	Lead	Lead Qualification	Represents a potential customer
RE-05	MQL Assessment	Lead Qualification	Represents an MQL evaluation
RE-06	SQL Assessment	Lead Qualification	Represents an SQL evaluation
RE-07	Opportunity	Opportunity workflow	Represents a commercial opportunity
RE-08	Pipeline Assessment	Pipeline Assessment	Represents an assessment execution
RE-09	Evidence Record	Originating engine	Represents supporting business evidence
RE-10	Risk Record	Pipeline Assessment	Represents an identified opportunity risk
RE-11	Strategy Record	Pipeline Assessment	Represents a winning strategy
RE-12	Action Record	Originating workflow	Represents an action and execution status
RE-13	Outcome Record	Opportunity workflow	Represents the final commercial result
RE-14	Revenue Intelligence Analysis	Revenue Intelligence	Represents an analytical execution
RE-15	Revenue Insight	Revenue Intelligence	Represents a validated or generated insight
RE-16	Improvement Recommendation	Revenue Intelligence	Represents a proposed improvement
These are canonical logical entity definitions. They do not mandate creating 16 new Supabase tables.
4.3 Relationship Cardinality
The following relationships should be supported:
Relationship	Cardinality	Explanation
GTM Strategy → Strategic Objective	1:N	A strategy can contain multiple objectives.
GTM Strategy → ICP / Segment	M:N	Strategies may address multiple segments and ICPs.
ICP / Segment → Lead	1:N	A target segment may contain multiple leads.
Lead → MQL Assessment	1:N	A lead may be assessed multiple times.
Lead → SQL Assessment	1:N	Qualification can evolve through repeated assessment.
Lead → Opportunity	1:N	A lead may produce multiple opportunities where business rules permit.
Opportunity → Pipeline Assessment	1:N	An opportunity can have multiple assessments.
Opportunity → Outcome	1:N over time	Status changes and outcome history must be retained, while only one authoritative final outcome should exist for a completed opportunity.
Pipeline Assessment → Risk	1:N	An assessment may identify multiple risks.
Pipeline Assessment → Strategy	1:N	An assessment may produce multiple strategic responses.
Strategy → Action	1:N	A strategy may contain multiple actions.
Action → Execution Event	1:N	An action may have multiple status changes and execution events.
Outcome → Revenue Insight	M:N	Outcomes can support multiple insights.
Revenue Insight → Evidence	M:N	An insight can rely on multiple source records.
Revenue Insight → Recommendation	1:N	An insight may generate multiple recommendations.
Relationships must be implemented using existing source IDs or an explicit mapping mechanism.
No new one-to-one relationship should be imposed merely to simplify analytical queries.
4.4 Common Identity and Ownership
All Revenue Intelligence data must preserve its ownership scope.
The logical ownership model must support:
•	Individual professional accounts.
•	Enterprise organizations.
•	Enterprise users.
•	Organization-level data.
•	User-level data.
•	Authorized sharing within an organization.
Every source record must remain attributable to its owning user or organization.
Revenue Intelligence must not combine records belonging to unrelated users or organizations.
For individual accounts, the relevant user scope is the analytical boundary.
For enterprise accounts, the organization is the primary analytical boundary, subject to role-based access and record-level permissions.
5. Cross-Engine Identification and Traceability
5.1 Objective
Revenue Intelligence must be able to follow a business entity throughout its lifecycle.
For example, when analyzing a Closed Lost opportunity, the system should be able to identify:
•	The original GTM strategy.
•	The intended ICP.
•	The originating lead.
•	Its MQL assessment history.
•	Its SQL assessment history.
•	Its opportunity creation origin.
•	Its Pipeline Assessment history.
•	The risks identified.
•	The strategies recommended.
•	The actions implemented.
•	The final loss reason.
Without this traceability, cross-engine reasoning will be incomplete.
5.2 Canonical Identification Principles
The following identifiers must be available logically:
Identifier	Purpose
owner_scope_id	Identifies the individual or organization boundary
gtm_strategy_id	Identifies the originating GTM strategy
strategy_version_id	Identifies the relevant strategy version
segment_id	Identifies the target segment
icp_id	Identifies the applicable ICP
lead_id	Identifies the lead
mql_assessment_id	Identifies an MQL assessment
sql_assessment_id	Identifies an SQL assessment
opportunity_id	Identifies the commercial opportunity
pipeline_assessment_id	Identifies an assessment execution
evidence_id	Identifies supporting evidence
action_id	Identifies a recommended or tracked action
outcome_id	Identifies the commercial outcome
analysis_id	Identifies a Revenue Intelligence analysis
insight_id	Identifies a generated insight
These are canonical semantic identifiers, not prescribed replacements for existing primary keys.
Where the existing engines use different identifiers, Revenue Intelligence must maintain an explicit cross-reference.
5.3 Relationship Registry
I recommend establishing a logical Relationship Registry.
Its purpose is to map relationships across records without requiring all existing engines to adopt identical internal data structures.
Each relationship should contain:
•	Relationship identifier.
•	Source entity type.
•	Source record identifier.
•	Target entity type.
•	Target record identifier.
•	Relationship type.
•	Source engine.
•	Relationship provenance.
•	Creation timestamp.
•	Validity status.
Examples of relationship types:
•	DERIVED_FROM.
•	GENERATED_BY.
•	TARGETS.
•	QUALIFIED_FROM.
•	INHERITED_FROM.
•	ASSESSED_BY.
•	SUPPORTED_BY.
•	RESULTED_IN.
•	EXECUTED_THROUGH.
•	CLOSED_AS.
•	VALIDATED_BY.
The relationship registry must support many-to-many relationships.
It must not infer a relationship merely because two records share a customer name or industry.
5.4 Opportunity Origin and Inheritance
The opportunity origin must be preserved as an important dimension of Revenue Intelligence.
At minimum, the logical origin classification should distinguish:
•	Qualification-originated opportunity.
•	Directly created opportunity.
For qualification-originated opportunities, the system should preserve the qualification record references and inherited context.
For directly created opportunities, the system should preserve the original creation context and clearly identify unavailable upstream relationships.
This allows Revenue Intelligence to calculate SQL-to-opportunity conversion accurately without incorrectly including directly created opportunities in that denominator.
6. Historical Data and Event Architecture
6.1 Why Historical Data Matters
Revenue Intelligence cannot understand how revenue performance evolves if it only retrieves the latest state of each record.
For example:
A current SQL assessment might show that a lead is qualified.
But without historical information, Revenue Intelligence cannot determine:
•	How the lead was originally qualified.
•	Which dimensions improved.
•	Whether qualification confidence changed.
•	Whether new evidence validated the initial assumptions.
•	Whether the lead subsequently became an opportunity.
The same applies to Pipeline Assessment.
6.2 Historical Data Requirements
The following information must be retained.
Data category	Historical requirement
GTMOS	Strategy versions and changes
Strategic objectives	Original targets and revised targets
ICP	Versioned selection criteria and applicability
MQL	Assessment history and decisions
SQL	Assessment history and decisions
Opportunity	Stage and status transitions
Pipeline Assessment	Immutable assessment snapshots
Evidence	Evidence changes, source and timestamps
Risks	Risk creation, changes and resolution
Strategies	Generated and revised strategies
Actions	Status and execution history
Outcomes	Closure event and final commercial result
Revenue Intelligence	Analysis runs, insights and recommendations
6.3 Event Architecture
I recommend that Revenue Intelligence consume standardized business events.
These events should represent meaningful changes in the source engines.
GTMOS events
•	GTM strategy created.
•	GTM strategy updated.
•	GTM strategy published or activated.
•	Strategic objective defined or revised.
•	ICP or target segment changed.
Lead Qualification events
•	Lead created.
•	MQL assessment completed.
•	MQL decision changed.
•	SQL assessment completed.
•	SQL qualification result changed.
•	Opportunity created.
•	Qualification context inherited.
Pipeline Assessment events
•	Pipeline initialized.
•	Assessment completed.
•	Evidence added or updated.
•	Risk identified.
•	Risk status changed.
•	Winning strategy generated.
•	Recommended action created.
•	Action status changed.
•	Assessment snapshot recorded.
Commercial outcome events
•	Opportunity stage changed.
•	Opportunity close date changed.
•	Opportunity closed won.
•	Opportunity closed lost.
•	Final deal value recorded.
•	Win/loss reason recorded.
•	Outcome subsequently corrected or reopened.
Revenue Intelligence events
•	Analysis initiated.
•	Analysis completed.
•	Insight generated.
•	Insight validated.
•	Recommendation accepted.
•	Recommendation rejected.
•	Recommendation implemented.
•	Improvement outcome evaluated.
6.4 Event Record Structure
Every event should follow a common logical envelope.
Field	Purpose
event_id	Unique event identifier
event_type	Type of business event
source_engine	Originating engine
source_record_id	Original source record
owner_scope_id	Data ownership boundary
actor_type	User, system or AI
actor_id	Identity of the actor, where applicable
event_timestamp	When the event occurred
recorded_timestamp	When RevOS recorded it
schema_version	Event contract version
correlation_id	Links related processing activities
causation_id	Identifies the event that caused this event, when applicable
payload	Structured event information
The event envelope is a proposed integration contract. It does not imply that the current engines already publish these events.
6.5 Immutable Historical Snapshots
Historical assessments must preserve the context in which they were generated.
For Pipeline Assessment, that includes:
•	Assessment inputs.
•	Assessment timestamp.
•	Applicable configuration version.
•	Assessment rules version.
•	Evidence references.
•	Deterministic results.
•	Gemini-generated assessment.
•	User modifications and overrides.
This follows the existing Pipeline Assessment governance requirements. 
Pipeline_Assessment_implementation_master_prompt.md
Revenue Intelligence should preserve its own analysis snapshots as well.
A previously generated insight must not silently change when a source record is updated.
If new information materially changes an earlier conclusion, the system should generate a new analysis or an explicitly versioned update.
7. Commercial Outcome Data Foundation
This section deserves special attention because actual commercial outcomes are the most important source of learning for Revenue Intelligence.
7.1 Outcome Data Model
Each completed opportunity should have an authoritative outcome record or equivalent source representation.
The logical information should include:
Field	Purpose
outcome_id	Outcome identifier
opportunity_id	Related opportunity
final_status	Closed Won / Closed Lost
closure_date	Actual closure date
final_deal_value	Final commercial value
currency	Transaction currency
original_expected_value	Original opportunity value, where available
original_expected_close_date	Original expected close date
final_close_date	Actual close date
win_loss_reason	Primary outcome explanation
contributing_factors	Relevant success or failure factors
outcome_source	User, integrated system or other source
validation_status	Whether the outcome is confirmed
recorded_timestamp	Record creation time
The final data contract should also accommodate reopened opportunities, corrections and partial or multi-contract outcomes where applicable.
7.2 Closed Won Learning
Revenue Intelligence should investigate:
•	Which ICP and segments generated successful opportunities?
•	Which GTM strategies were associated with successful deals?
•	Which MQL and SQL qualification characteristics were present?
•	Which PADF dimensions were strongest?
•	Which identified risks were successfully mitigated?
•	Which winning strategies were implemented?
•	Which actions contributed to successful progression?
•	Which factors repeatedly appeared in successful outcomes?
7.3 Closed Lost Learning
Revenue Intelligence should investigate:
•	Which segments produced repeated losses?
•	Which qualification dimensions were insufficient?
•	Which business assumptions were invalidated?
•	Which pipeline risks were not identified early enough?
•	Which risks were identified but not mitigated?
•	Which strategies were ineffective?
•	Which commercial or competitive factors contributed to losses?
•	Which recurring weaknesses require operational improvement?
7.4 Outcome Validation
An important governance rule:
Closed Won and Closed Lost status alone does not explain why an opportunity succeeded or failed.
Revenue Intelligence should distinguish:
•	Confirmed loss reasons.
•	User-reported contributing factors.
•	Evidence-supported interpretations.
•	AI-generated hypotheses.
•	Unknown or unverified explanations.
The system must not invent win/loss reasons based on generic patterns.
7.5 Attribution Boundaries
Revenue Intelligence should initially focus on identifying associations and evidence-supported explanations.
It must not automatically claim that a particular GTM strategy, qualification decision or recommended action caused a commercial outcome.
Stronger causal conclusions require appropriate measurement designs and sufficient evidence.
8. Analytical Data Foundation
8.1 Purpose
The Analytical Data Layer converts operational records into structured information suitable for deterministic calculations and Gemini reasoning.
I recommend maintaining a logical separation between source records and analytical facts.
The analytical layer should not become another editable operational database.
8.2 Core Analytical Models
The following analytical models are proposed.
Model	Primary purpose
GTM Performance Model	Analyze strategy, objectives, segments and outcomes
Lead Qualification Performance Model	Analyze MQL and SQL decisions and conversions
Opportunity Performance Model	Analyze opportunity volume, progression and outcomes
Pipeline Assessment Performance Model	Analyze assessment evolution, risk and winability
Action Execution Model	Analyze recommended action implementation
Commercial Outcome Model	Analyze Closed Won and Closed Lost
Cross-Engine Relationship Model	Connect strategic, qualification and pipeline performance
These are logical analytical models. Their physical implementation may use SQL views, queries, derived datasets or materialized structures.
8.3 Analytical Fact Categories
A. GTM Performance Facts
•	Strategy objective.
•	Target segment.
•	ICP.
•	Strategy version.
•	Measurement period.
•	Actual result.
•	Target result.
•	Supporting evidence.
B. Qualification Performance Facts
•	Lead.
•	MQL assessment.
•	SQL assessment.
•	Qualification decision.
•	Assessment date.
•	Conversion date.
•	Qualification dimensions.
•	Subsequent opportunity reference.
C. Opportunity Performance Facts
•	Opportunity.
•	Origin.
•	Segment.
•	Industry.
•	Revenue motion.
•	Creation date.
•	Stage transitions.
•	Expected close date.
•	Actual close date.
•	Final outcome.
D. Pipeline Assessment Facts
•	Assessment identifier.
•	Assessment timestamp.
•	PADF results.
•	Pipeline health.
•	Winability result.
•	Confidence.
•	Risk records.
•	Strategy records.
•	Historical changes.
E. Action Execution Facts
•	Action identifier.
•	Originating assessment.
•	Related strategy.
•	Owner.
•	Priority.
•	Creation date.
•	Completion date.
•	Execution status.
•	Validation result.
F. Commercial Outcome Facts
•	Final status.
•	Deal value.
•	Currency.
•	Closure date.
•	Win/loss reason.
•	Supporting evidence.
•	Outcome validation.
8.4 KPI and Metric Governance
Revenue Intelligence must use consistent metric definitions.
The following initial metrics are recommended:
Metric	Definition
MQL-to-SQL conversion	SQL-converted MQLs divided by eligible MQLs in the defined cohort
SQL-to-opportunity conversion	SQL-originated opportunities divided by eligible SQLs in the defined cohort
Opportunity win rate	Closed Won opportunities divided by Closed Won plus Closed Lost opportunities
Value-based win rate	Closed Won value divided by total value of Closed Won and Closed Lost opportunities
Average sales cycle	Average elapsed time between the defined opportunity start event and actual closure
Revenue achievement	Actual revenue divided by the applicable revenue target
Pipeline progression	Opportunities progressing between defined stages during the measurement period
Action completion rate	Completed actions divided by actions due or otherwise eligible in the period
Assessment evolution	Changes in authoritative assessment outputs over time
Mandatory metric rules
Every metric must define:
1.	Formula.
2.	Numerator.
3.	Denominator.
4.	Population.
5.	Measurement period.
6.	Cohort basis.
7.	Source records.
8.	Exclusions.
9.	Data completeness requirements.
For example, MQL-to-SQL conversion should use an explicitly defined MQL cohort and conversion window. It should not simply divide all SQL records created this month by all MQL records created this month.
Similarly, opportunity win rate should not include open opportunities in its denominator.
Winability and forecast distinction
Pipeline Assessment already distinguishes pipeline health, winability and confidence-related assessment outputs.
Revenue Intelligence must preserve these distinctions.
It must not automatically treat an assessment category or confidence level as a calibrated statistical probability.
If numeric predicted probabilities and timestamped predictions are available, Revenue Intelligence may subsequently evaluate prediction calibration against actual outcomes.
Otherwise, it should evaluate assessment evolution and directional accuracy without claiming statistical calibration.
9. Evidence Provenance and Data Quality
9.1 Evidence Provenance
Every important analytical conclusion must be traceable to its underlying information.
Revenue Intelligence should preserve:
•	Original source engine.
•	Original source record.
•	Evidence identifier.
•	Evidence creation date.
•	Evidence update date.
•	Evidence author or origin.
•	Evidence classification.
•	Validation status.
•	Relevant assessment.
•	Analytical usage.
9.2 Evidence Classification
I recommend distinguishing the following categories:
Classification	Meaning
User-provided	Information entered by a user
Customer-reported	Information attributed to a customer
System-recorded	Information recorded through a RevOS workflow
Externally supported	Information obtained from an identified external source
AI-inferred	An interpretation generated through AI reasoning
Outcome-measured	An actual measured business result
AI-inferred information must never be silently converted into verified customer evidence.
The existing evidence-governance principles in Pipeline Assessment should remain authoritative within that engine. 
Pipeline_reasoning_strategy_specification.md
9.3 Data Quality Dimensions
Revenue Intelligence must evaluate:
•	Completeness.
•	Accuracy.
•	Consistency.
•	Timeliness.
•	Traceability.
•	Reliability.
•	Relationship integrity.
The system should identify missing or conflicting records before using them in analytical reasoning.
9.4 Data Quality Status
Each analytical dataset should have a readiness assessment.
Proposed classifications:
•	Complete.
•	Sufficient with limitations.
•	Incomplete.
•	Inconsistent.
•	Unavailable.
Revenue Intelligence should only generate conclusions appropriate to the corresponding data quality.
10. Revenue Intelligence Data Storage Architecture
10.1 Storage Philosophy
I recommend using the existing Supabase PostgreSQL foundation rather than introducing a separate database or data warehouse at this stage.
The initial architecture should use:
1.	Existing operational tables.
2.	Controlled analytical queries and database views.
3.	Dedicated Revenue Intelligence records.
4.	Historical analysis snapshots.
5.	Structured evidence and provenance references.
This minimizes architectural duplication and avoids unnecessary infrastructure complexity.
10.2 Logical Storage Domains
The proposed logical storage domains are:
Storage domain	Information
Source references	Original engine record identifiers
Relationship registry	Cross-engine entity relationships
Event history	Business lifecycle events
Analytical projections	Normalized analytical representations
Metric observations	Calculated performance indicators
Analysis runs	Revenue Intelligence processing records
Intelligence outputs	Facts, findings, insights and hypotheses
Recommendation records	Suggested improvements
Feedback records	User validation and decisions
Audit records	Processing, access and governance history
These are logical domains, not approved physical table names.
10.3 Data Processing Strategy
I recommend a hybrid approach.
On-demand retrieval
For analytical requests requiring current operational information, retrieve the latest authorized source records.
Historical snapshots
Use preserved historical snapshots for trend analysis and comparisons.
Derived analytical data
Calculate reusable metrics and aggregated information where doing so improves performance and consistency.
Intelligence snapshots
Preserve the exact analytical context used to generate important intelligence outputs.
This ensures that Revenue Intelligence can explain what information was available when an insight was generated.
10.4 Avoid Premature Data Duplication
Revenue Intelligence should not copy every record from all three engines into new tables.
Instead:
•	Preserve source records in their existing authoritative locations.
•	Use source identifiers and relationship references.
•	Store only necessary analytical projections.
•	Store derived metrics where appropriate.
•	Preserve intelligence-specific outputs and snapshots.
A future materialized analytical layer can be introduced if actual performance or scale requires it.
11. Supabase Integration Architecture
11.1 Existing Technology Foundation
The Revenue Intelligence implementation must retain the existing RevOS technology architecture:
Component	Technology
Frontend	React + Vite + TypeScript
Authentication	Supabase Auth
Database	Supabase PostgreSQL
Backend processing	Supabase Edge Functions
File storage	Supabase Storage
AI reasoning	Gemini API
Database security	PostgreSQL RLS
Source control	GitHub
There is no requirement to replace the current backend with FastAPI, introduce Next.js, or migrate to another database.
The existing frontend authentication and Supabase architecture should remain intact.
11.2 Integration Services
The following logical services should be introduced or implemented within the existing backend architecture.
Service	Responsibility
Revenue Data Retrieval	Retrieve authorized data from the three engines
Data Normalization	Normalize information into Revenue Intelligence analytical structures
Relationship Resolution	Resolve cross-engine relationships
Historical Data Service	Retrieve and preserve historical records
Outcome Processing	Process Closed Won / Closed Lost information
Analytics Service	Calculate revenue performance metrics
Intelligence Data Service	Store and retrieve intelligence records
Data Validation Service	Validate completeness and consistency
These are logical service responsibilities. They do not necessarily require one Edge Function per service.
11.3 Data Processing Flow
Frontend
   |
   v
Supabase Authentication
   |
   v
Revenue Intelligence API
   |
   v
Authorization & Entitlement Validation
   |
   v
Revenue Data Retrieval
   |
   v
Data Normalization
   |
   v
Relationship Resolution
   |
   v
Historical Data Retrieval
   |
   v
Analytical Data Preparation
   |
   v
Revenue Intelligence Processing
   |
   v
Revenue Intelligence Storage
Gemini processing will be addressed in Phase 4.
11.4 Backend Security
All sensitive processing must occur on the backend.
The implementation must:
•	Validate the authenticated user.
•	Determine the authorized data scope.
•	Verify subscription entitlement.
•	Apply existing RLS policies.
•	Prevent unauthorized cross-organization retrieval.
•	Protect Gemini API credentials.
•	Validate all returned data before storage.
Service-role database access should be reserved for explicitly authorized administrative or background processing.
Ordinary user-facing requests should retain user-context authorization and RLS enforcement.
12. Revenue Intelligence Data Access and Entitlement
12.1 Subscription Architecture
Revenue Intelligence is a Super Paid and above capability.
However, operational data collection must remain independent of Revenue Intelligence subscription status.
The architecture should separate:
Operational Data Availability
The three engines continue maintaining their own records and histories.
Revenue Intelligence Entitlement
Only eligible subscriptions can access Revenue Intelligence analysis and outputs.
This prevents subscription changes from disrupting the underlying operational records.
12.2 Access Levels
Subscription	Source data capture	Revenue Intelligence
Free	According to existing engine permissions	No access
Standard Paid	According to existing engine permissions	No access
Super Paid	According to existing engine permissions	Core access
Higher Enterprise	According to existing engine permissions	Advanced access
The exact feature and usage limits will be defined in the technical design and entitlement configuration.
12.3 Data Scope
Revenue Intelligence must support two primary analytical scopes:
Individual Scope
Analyze the records belonging to an individual professional.
Enterprise Scope
Analyze authorized records across the organization.
Enterprise-level analysis must respect user roles and access permissions.
A manager should not automatically gain access to all information merely because they belong to the same organization.
13. Data Maturity and Analytical Readiness
Revenue Intelligence must be capable of working with incomplete operational histories.
A user who has completed GTMOS but has not yet generated opportunities should still be able to receive strategic analysis.
However, the system must not claim to evaluate commercial effectiveness without commercial results.
13.1 Data Maturity Matrix
Maturity	Available information	Permitted intelligence
M0	Insufficient operational information	Data readiness assessment
M1	GTMOS strategy and evidence	Strategic structure and assumption analysis
M2	MQL and SQL records	Qualification and conversion analysis
M3	Opportunity and pipeline assessments	Pipeline health and assessment evolution
M4	Closed Won / Closed Lost	Commercial outcome and cross-engine analysis
M5	Historical outcomes and execution feedback	Longitudinal learning and improvement effectiveness
These maturity levels are analytical capabilities, not mandatory user onboarding stages.
13.2 Domain-Level Readiness
Each intelligence domain should have its own readiness status.
For example:
•	Strategic Intelligence: Sufficient.
•	Qualification Intelligence: Sufficient with limitations.
•	Pipeline Intelligence: Insufficient.
•	Cross-Engine Intelligence: Insufficient.
•	Continuous Improvement Intelligence: Insufficient.
This is preferable to a single overall maturity score because users may have substantially different levels of information across the three engines.
13.3 Minimum Evidence Requirements
The detailed minimum sample sizes and analytical thresholds will be established in Phase 3.
For now, the following rules apply:
1.	No conversion rate without a valid denominator.
2.	No win rate without a defined closed-opportunity population.
3.	No trend analysis without comparable historical periods.
4.	No strategy effectiveness conclusion without execution or outcome evidence.
5.	No recommendation effectiveness conclusion without post-implementation observations.
6.	No cross-engine causal claim based solely on correlation.
14. Data Governance and Lifecycle Management
14.1 Data Ownership
The original engines retain ownership of their records.
Revenue Intelligence owns only its own analytical and intelligence records.
14.2 Version Management
The following versions must be identifiable:
•	Source data version or snapshot.
•	GTMOS strategy version.
•	Qualification configuration version.
•	Pipeline Assessment configuration version.
•	Pipeline Assessment rules version.
•	Revenue Intelligence analysis version.
•	Analytical metric definition version.
This ensures that historical analysis remains interpretable.
14.3 Data Corrections
When source data changes:
•	Preserve the original source history where required.
•	Record the correction.
•	Update applicable analytical projections.
•	Identify affected intelligence outputs.
•	Reanalyze when material changes warrant it.
An updated source record must not silently rewrite the historical context of a previous analysis.
14.4 Deletion and Retention
Revenue Intelligence must respect the existing RevOS data retention and deletion policies.
Where a source record is deleted or access is revoked:
•	Related analytical access must be reassessed.
•	Derived records must follow the applicable retention policy.
•	Historical references must not expose unauthorized information.
•	Cached analytical information must not bypass deletion or access controls.
The specific retention periods will be established in the technical design.
14.5 Auditability
The system must record:
•	Who initiated an analysis.
•	Which data sources were used.
•	Which records were accessed.
•	When analysis occurred.
•	Which analytical definitions were applied.
•	Which results were generated.
•	Which recommendations were accepted or rejected.
•	Which improvements were implemented.
15. Revenue Intelligence Data Contracts
This section defines the logical interfaces that the three engines must expose to Revenue Intelligence.
These are requirements for integration, not instructions to redesign existing engine implementations.
15.1 GTMOS Data Contract
GTMOS must make available:
Data object	Required information
Strategy	Strategy identifier, status and version
Business context	Relevant business profile and objectives
Segmentation	Target segments and criteria
ICP	ICP definition and attributes
Persona	Target stakeholder definitions
Value proposition	Customer value and differentiation
Revenue motion	Selected motion and approach
Demand strategy	Demand generation plans
Strategic KPI	KPI definition, baseline, target and period
Evidence	Original evidence and provenance
AI output	Generated strategy and recommendations
15.2 Lead Qualification Data Contract
Lead Qualification must make available:
Data object	Required information
Lead	Lead identity and relevant customer attributes
MQL assessment	Assessment identifier, timestamp and results
MQL dimensions	Fit, Intent, Engagement, Timing
SQL assessment	Assessment identifier, timestamp and results
SQL dimensions	All ten SQL qualification dimensions
Evidence	Original evidence and source
Qualification decision	Result, status and timestamp
Evidence gaps	Identified gaps
Configuration	Relevant industry and revenue-motion configuration versions
Opportunity creation	Opportunity identifier and origin
Inheritance	Source assessment references and inherited context
15.3 Pipeline Assessment Data Contract
Pipeline Assessment must make available:
Data object	Required information
Opportunity	Identity, customer, industry and revenue motion
Origin	Qualification-originated or directly created
Initial context	Original opportunity context
Inheritance	Qualification references and inherited data
Assessment	Assessment identifier, timestamp and version
PADF	Eight dimension assessment results
Winability	Authoritative winability result and confidence
Risks	Risk records and changes
Strategy	Winning strategy and versions
Actions	Recommended actions and execution states
History	Historical assessment snapshots
Outcome	Closed Won / Closed Lost and associated information
15.4 Data Contract Compatibility
Each source contract must preserve:
•	Original identifiers.
•	Original field semantics.
•	Source timestamps.
•	Configuration versions.
•	Evidence references.
•	Record ownership.
•	Historical versions.
Revenue Intelligence may normalize data for analysis but must not overwrite source meanings.
16. Proposed Revenue Intelligence Logical Data Model
The following is the target logical data model for subsequent technical design.
It deliberately avoids assigning final Supabase table names before the production schema audit.
Logical domain	Entity group	Main information
Identity	Scope and ownership	User, organization and permissions
Source Registry	Source records	Engine, record type, record ID and version
Relationships	Entity links	Cross-engine relationships
Event History	Business events	Lifecycle and state transitions
Analytical Data	Metrics and facts	Performance calculations and observations
Intelligence Processing	Analysis runs	Scope, status, period and processing metadata
Intelligence Outputs	Insights	Facts, findings, hypotheses and insights
Recommendations	Improvement proposals	Priority, impact and implementation status
Validation	Feedback	User review and validation decisions
Governance	Audit	Access, processing and version history
16.1 Revenue Intelligence Analysis Record
Each analysis execution should logically preserve:
•	Analysis ID.
•	Owner scope.
•	Analysis type.
•	Intelligence domain.
•	Analysis period.
•	Source engines.
•	Source record references.
•	Data snapshot reference.
•	Metric definition versions.
•	Analysis status.
•	Creation timestamp.
•	Completion timestamp.
•	Processing metadata.
•	Error information, where applicable.
16.2 Revenue Insight Record
Each insight should preserve:
•	Insight ID.
•	Analysis ID.
•	Intelligence domain.
•	Insight category.
•	Title.
•	Summary.
•	Supporting findings.
•	Business implications.
•	Evidence references.
•	Metric references.
•	Evidence strength.
•	Confidence or uncertainty assessment.
•	Analytical limitations.
•	Validation status.
•	Creation timestamp.
•	Version.
16.3 Recommendation Record
Each recommendation should preserve:
•	Recommendation ID.
•	Related insight.
•	Target engine.
•	Business challenge.
•	Recommended action.
•	Supporting evidence.
•	Expected impact.
•	Priority.
•	Status.
•	User decision.
•	Implementation reference.
•	Post-implementation outcome.
16.4 Intelligence-to-Source Traceability
A user should be able to move from:
Revenue Insight
→ Analytical Finding
→ Supporting Metric
→ Source Evidence
→ Original Engine Record
→ Relevant Historical Assessment or Business Event.
This should be treated as a fundamental data-model requirement, not merely a UI feature.
17. Data Foundation Implementation Constraints
The following constraints are mandatory.
ID	Constraint
DF-001	Do not replace existing operational engine databases.
DF-002	Do not duplicate source records unnecessarily.
DF-003	Preserve existing primary keys and source identifiers.
DF-004	Support individual and enterprise ownership scopes.
DF-005	Preserve the original opportunity creation source.
DF-006	Preserve qualification inheritance relationships.
DF-007	Preserve historical assessment snapshots.
DF-008	Preserve evidence provenance and source references.
DF-009	Separate facts, metrics, findings, insights and hypotheses.
DF-010	Preserve Closed Won and Closed Lost outcomes.
DF-011	Support many-to-many cross-engine relationships.
DF-012	Do not infer missing business relationships.
DF-013	Do not automatically modify engine methodologies.
DF-014	Enforce existing authentication and RLS boundaries.
DF-015	Keep Revenue Intelligence entitlement separate from operational data capture.
DF-016	Maintain analysis reproducibility through source and version references.
DF-017	Preserve source data ownership and lifecycle governance.
18. Data Foundation Acceptance Criteria
Phase 2 will be considered implementation-ready when the following conditions are satisfied.
ID	Acceptance criterion
DF-AC01	The three engine data sources are identified.
DF-AC02	Existing operational data ownership is documented.
DF-AC03	Cross-engine logical entities are defined.
DF-AC04	Relationship cardinalities are established.
DF-AC05	Canonical identifiers and source crosswalks are defined.
DF-AC06	Opportunity origin and inheritance are preserved.
DF-AC07	Historical data requirements are established.
DF-AC08	Business event contracts are defined.
DF-AC09	Closed Won / Closed Lost outcome information is addressed.
DF-AC10	Analytical fact models are established.
DF-AC11	KPI definition governance is established.
DF-AC12	Evidence provenance and data quality requirements are defined.
DF-AC13	Revenue Intelligence storage domains are established.
DF-AC14	Supabase integration and security requirements are defined.
DF-AC15	Subscription entitlement boundaries are defined.
DF-AC16	Data maturity requirements are established.
DF-AC17	Source-to-insight traceability is established.
DF-AC18	Physical schema mappings are verified against the actual implementation.
19. Outstanding Technical Verification
The following audit activities must be completed before physical database design and implementation.
Audit item	Required inspection	Status
GTMOS database	Existing tables, JSONB structures, IDs and relationships	Pending
GTMOS history	Strategy versioning and historical records	Pending
Lead Qualification database	Lead, MQL and SQL records	Pending
Qualification history	Assessment versions and evidence history	Pending
Opportunity creation	Created versus qualification-originated records	Pending
Data inheritance	Actual source-to-opportunity mapping	Pending
Pipeline Assessment database	Pipeline, assessment, evidence and action storage	Pending
Outcome tracking	Actual Closed Won / Closed Lost fields and workflows	Pending
Cross-engine relationships	Existing foreign keys and references	Pending
Supabase security	RLS, roles, permissions and Edge Functions	Pending
Existing migrations	Current schema and migration history	Pending
Required source material for this audit
The definitive audit should examine:
1.	Supabase database schema or SQL schema export.
2.	Existing migration files.
3.	GTMOS data model and relevant JSON configurations.
4.	Lead Qualification data model and relevant JSON configurations.
5.	Pipeline Assessment database structures.
6.	Relevant Supabase Edge Function code.
7.	Existing RLS policies.
8.	Relevant frontend data-access services.
The audit should use the deployed implementation and repository as the authority, not old conceptual implementation prompts.
20. Phase 2 Final Architecture Statement
The Revenue Intelligence Data Foundation establishes the unified information architecture necessary for RevOS to understand its complete revenue operation.
It connects GTMOS strategic intelligence, Lead Qualification decisions, Pipeline Assessment evolution, execution activities and actual commercial outcomes.
It preserves the authoritative ownership of existing engine data while providing a common analytical representation through which Revenue Intelligence can perform cross-engine analysis.
Its most important responsibility is to maintain the traceability of business information from its original source through subsequent decisions, activities and commercial results.
The Data Foundation must therefore support a complete analytical chain:
Strategy → Target Customer → Lead → Qualification → Opportunity → Assessment → Strategy Execution → Commercial Outcome → Revenue Intelligence.
The resulting architecture provides the data foundation for Gemini to understand not only individual operational events, but also their relationships and cumulative implications for revenue performance.
The ultimate data architecture objective is to make the entire RevOS revenue lifecycle analytically connected, historically traceable and continuously learnable.
End of Data Foundation Specification v1.0
:::

There are three particularly important decisions established by this specification:
1.	We will not rebuild the three engines' databases. Revenue Intelligence will build on their existing authoritative data.
2.	We will introduce a unified relationship and analytical architecture so Gemini can follow the entire revenue lifecycle.
3.	We will preserve historical information and actual commercial outcomes as first-class data, rather than treating Revenue Intelligence as an analysis of current-state records only.
These decisions are particularly important given the existing Pipeline Assessment architecture, which already incorporates historical assessments, evidence traceability and Closed Won / Closed Lost learning. 
Pipeline_Assessment_module_master_workflow.md
Pipeline_technical_design_specification.md
The MQL/SQL qualification frameworks and GTMOS methodology also provide the necessary foundations for the strategic and qualification dimensions of this unified architecture.