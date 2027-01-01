# RevOS Pipeline Assessment
# Competitive Intelligence Enhancement
## Data Architecture & Evidence Management Specification V1.0

**Document Type:** Data Architecture & Evidence Management Specification  
**Product:** RevOS — Revenue Operating System  
**Parent Engine:** Pipeline Assessment  
**Component:** Competitive Intelligence & Battlecard  
**Version:** 1.0  
**Status:** Design Specification

---

# 1. Executive Overview

## 1.1 Purpose

This specification defines the data architecture and evidence management requirements for the enhanced RevOS Competitive Intelligence & Battlecard tool.

The enhancement introduces three important capabilities:

1. Our Company Profile.
2. Our Solution Profile.
3. Competitive SWOT Analysis.

These capabilities require additional information to be collected, generated, reviewed, stored, and made available to the existing competitive intelligence reasoning workflows.

The purpose of this specification is to establish how these information objects should be managed within the existing RevOS architecture.

## 1.2 Architectural Objectives

The enhanced architecture must:

- Preserve existing Competitive Intelligence data and functionality.
- Reuse existing Supabase database structures wherever possible.
- Introduce only necessary data structures and fields.
- Maintain opportunity-level data ownership and isolation.
- Store Our Company Profile and Our Solution Profile.
- Support AI-generated profile content and user-approved updates.
- Preserve information provenance and evidence references.
- Store Competitive SWOT findings and their supporting evidence.
- Maintain relationships between upstream information and downstream analyses.
- Support stale-information identification and controlled regeneration.
- Preserve historical analysis and user-approved information.
- Reuse existing authentication, RLS, Edge Functions, entitlements, and AI credit accounting.
- Support reliable integration with Pipeline Assessment.

## 1.3 Fundamental Architecture Principle

The existing Competitive Intelligence architecture remains the foundation.

The enhancement should extend existing data objects and relationships rather than introduce an independent data management architecture.

The actual implementation must be based on inspection of the existing Supabase schema, Edge Functions, data access services, and current Competitive Intelligence persistence mechanisms.

This specification defines logical requirements, not a mandatory physical database schema.

---

# 2. Data Architecture Overview

## 2.1 Enhanced Logical Data Architecture

The enhanced Competitive Intelligence data architecture consists of the following logical information objects:

| No. | Logical Data Object | Purpose |
|---|---|---|
| 1 | Opportunity Context | Existing opportunity and customer information. |
| 2 | Our Company Profile | Information about the selling organization. |
| 3 | Our Solution Profile | Information about the specific solution being offered. |
| 4 | Competitive Landscape | Existing competitor and alternative-solution information. |
| 5 | Competitor Profiles | Existing competitor company and solution intelligence. |
| 6 | Competitive Comparison | Customer-priority-based comparative assessment. |
| 7 | Competitive SWOT | Opportunity-specific competitive SWOT findings. |
| 8 | Competitive Threat Assessment | Existing competitive threat information. |
| 9 | Battlecards | Existing competitive battlecard information. |
| 10 | Competitive Win Strategy | Existing competitive strategy information. |
| 11 | Evidence and Provenance | Supporting information, sources, classifications, and confidence. |
| 12 | Analysis Lifecycle and Dependencies | Review, approval, version, and staleness information. |

These are conceptual objects.

They do not necessarily require twelve separate database tables.

Existing tables, JSONB fields, relationships, or other persistence structures may already support some or all of these requirements.

## 2.2 Logical Relationship

```text
                    ORGANIZATION
                         |
                         |
                    USER CONTEXT
                         |
                         |
                 OPPORTUNITY RECORD
                         |
          +--------------+--------------+
          |                             |
          |                             |
    OUR COMPANY PROFILE          OUR SOLUTION PROFILE
          |                             |
          +--------------+--------------+
                         |
                         |
               COMPETITIVE LANDSCAPE
                         |
                         |
                COMPETITOR PROFILES
                         |
                         |
               COMPETITIVE COMPARISON
                         |
                         |
                 COMPETITIVE SWOT
                         |
                         |
           COMPETITIVE THREAT ASSESSMENT
                         |
                         |
                     BATTLECARDS
                         |
                         |
              COMPETITIVE WIN STRATEGY
                         |
                         |
               PIPELINE ASSESSMENT
                INTEGRATED REASONING
```

Evidence and provenance information should be associated with the relevant profile, competitor, comparison, SWOT finding, threat, battlecard, or strategy output.

Lifecycle and dependency information should identify when downstream analyses need to be reviewed or regenerated.

---

# 3. Data Ownership and Scope

## 3.1 Opportunity-Level Ownership

For V1, Our Company Profile and Our Solution Profile should be managed within the context of the current opportunity.

This approach avoids introducing a separate organization-wide company and product profile management system.

Each profile must be associated with the appropriate existing opportunity and organization context.

The logical ownership relationship should include:

- Organization ID.
- Opportunity ID.
- Created-by user ID.
- Last-updated-by user ID.
- Creation timestamp.
- Last-updated timestamp.

The actual field names and relationships must follow the existing RevOS conventions.

## 3.2 Organization-Level Data Isolation

All new information must follow the existing RevOS organization and hierarchy data isolation architecture.

The following requirements apply:

1. Users can access only information permitted by their organization and role.
2. Personal and enterprise organization boundaries must be respected.
3. Opportunity-level information must remain within the appropriate organization.
4. Users must not access another organization's company profiles, solution profiles, or competitive intelligence records.
5. Existing hierarchy-based visibility rules must remain effective.

Organization isolation must be enforced by backend authorization and Supabase RLS.

Frontend visibility controls alone are insufficient.

## 3.3 User Ownership and Auditability

The system should preserve information about:

- Who created the profile.
- Who generated AI content.
- Who edited the profile.
- Who approved the information.
- When the information was last updated.

The existing audit and metadata mechanisms should be reused wherever available.

A separate audit subsystem should not be introduced solely for this enhancement.

## 3.4 Future Profile Reuse

Organization-wide reusable company profiles and solution profiles are outside the mandatory V1 scope.

However, the logical data design should avoid unnecessarily preventing future reuse.

For example, the future architecture may allow a company profile or solution profile to be reused across multiple opportunities belonging to the same organization.

This future capability must not complicate the initial opportunity-level implementation.

---

# 4. Our Company Profile Data Architecture

## 4.1 Logical Data Object

Our Company Profile represents the selling organization associated with the current opportunity.

It is distinct from the customer organization and competitor companies.

## 4.2 Mandatory Initial Inputs

The profile must support the following mandatory information:

| Field | Data Requirement |
|---|---|
| Company Name | Company identity. |
| Official Company Website | Official company reference. |
| Company Overview / Business Description | Initial company description. |

These fields establish the minimum information required to enable AI Autofill.

## 4.3 Generated Profile Information

The profile must support the following logical information dimensions:

| Profile Dimension | Stored Information |
|---|---|
| Industry Positioning | Market positioning and industries served. |
| Core Business Areas | Principal business activities and offerings. |
| Industry Expertise | Relevant industry and domain expertise. |
| Core Competencies | Organizational capabilities. |
| Technology Capabilities | Relevant technology expertise. |
| Implementation & Delivery | Delivery and implementation capabilities. |
| Customer Support & Services | Support and service capabilities. |
| Commercial Positioning | Commercial positioning and business model. |
| Strategic Advantages | Potential organizational competitive advantages. |
| Limitations & Constraints | Known or identifiable limitations. |
| Relevant Experience | Supported customer experience and track record. |

## 4.4 Profile Persistence

The system must persist:

- Mandatory user inputs.
- AI-generated profile information.
- User-edited information.
- User-approved profile content.
- Relevant source references.
- Evidence classifications.
- Profile lifecycle status.
- Version or update information where supported by existing architecture.

The system should not require users to regenerate the profile every time they open the opportunity.

## 4.5 Profile Information Provenance

Each generated or edited information item should retain its provenance where practical.

For example:

| Information | Provenance |
|---|---|
| Company name | User-provided. |
| Official website | User-provided. |
| Company description | User-provided. |
| Industry expertise | AI-generated or source-supported. |
| Delivery capabilities | Source-supported or user-provided. |
| Strategic advantages | AI-generated analytical interpretation. |
| Limitations | Source-supported, user-provided, or AI-generated hypothesis. |

User approval must not automatically convert an AI-generated hypothesis into independently verified evidence.

---

# 5. Our Solution Profile Data Architecture

## 5.1 Logical Data Object

Our Solution Profile represents the specific solution being proposed to the customer in the current opportunity.

It must be associated with the appropriate opportunity and selling organization.

It must not be confused with the customer's existing solution or a competitor's product.

## 5.2 Mandatory Initial Inputs

| Field | Data Requirement |
|---|---|
| Solution / Product Name | Identity of the proposed solution. |
| Solution Category | Solution classification. |
| Solution Description | Initial solution description. |
| Target Industry / Customer Segment | Intended market and customer applicability. |

These four inputs establish the minimum information required to enable AI Autofill.

## 5.3 Generated Profile Information

| Profile Dimension | Stored Information |
|---|---|
| Core Functions & Capabilities | Functional capabilities. |
| Technical Architecture | Technical and architectural characteristics. |
| Key Features | Important product features. |
| Customer Problems Addressed | Business problems and requirements addressed. |
| Business Value Proposition | Expected business value. |
| Differentiating Capabilities | Potential differentiation. |
| Industry Applicability | Industry use cases and suitability. |
| Integration & Interoperability | Integration capabilities and considerations. |
| Implementation & Deployment | Implementation and deployment characteristics. |
| Scalability & Flexibility | Scalability and adaptability. |
| Commercial Positioning | Commercial model and positioning. |
| Known Limitations | Known constraints and limitations. |

## 5.4 Profile Persistence

The solution profile must retain:

- Initial user inputs.
- Generated profile information.
- User modifications.
- Approved content.
- Supporting evidence.
- Provenance.
- Review status.
- Update information.

The profile should remain independently manageable from Our Company Profile.

## 5.5 Solution Identity and Scope

The system must identify the actual solution being offered.

If the proposed solution includes several products or modules, the user-provided description should establish the scope of the offering.

Gemini must not automatically combine unrelated products or capabilities from the company's portfolio into the proposed solution profile.

Where the actual offering is unclear, the system should request clarification or flag the information gap.

---

# 6. AI Autofill Data and Processing Architecture

## 6.1 Functional Processing Model

Both profiles should use the existing Gemini integration architecture.

The logical processing sequence is:

```text
USER INITIAL INPUTS
        |
        |
MANDATORY FIELD VALIDATION
        |
        |
AI AUTOFILL ELIGIBILITY
        |
        |
EXISTING GEMINI INTEGRATION
        |
        |
STRUCTURED PROFILE GENERATION
        |
        |
OUTPUT VALIDATION
        |
        |
EDITABLE PROFILE PRESENTATION
        |
        |
USER REVIEW AND REFINEMENT
        |
        |
USER SAVE CONFIRMATION
        |
        |
DATABASE PERSISTENCE
```

The two profiles should operate independently.

## 6.2 Mandatory Input Validation

For Our Company Profile:

- Company Name must not be empty.
- Official Company Website must not be empty.
- Company Overview / Business Description must not be empty.

For Our Solution Profile:

- Solution / Product Name must not be empty.
- Solution Category must not be empty.
- Solution Description must not be empty.
- Target Industry / Customer Segment must not be empty.

AI Autofill must remain unavailable until the respective mandatory inputs are valid.

Validation should occur both in the frontend and backend.

## 6.3 AI Generation and Draft Handling

AI-generated information should initially be treated as proposed profile content.

It should not automatically overwrite saved information.

The system should distinguish between:

- Saved profile content.
- Newly generated draft content.
- User-edited draft content.
- User-approved saved content.

If the user cancels or abandons generation, the existing saved profile must remain unchanged.

## 6.4 Regeneration Handling

When the user requests AI regeneration of an existing profile:

1. The existing saved profile is retrieved.
2. The current mandatory inputs are included in the reasoning context.
3. Existing approved profile information may be included as context.
4. Gemini generates proposed updates.
5. New output is displayed separately for review.
6. The user decides which changes to accept.
7. Approved changes are saved.
8. Existing approved content is preserved unless explicitly changed.

The system should avoid silently replacing the complete profile when only selected information needs updating.

## 6.5 Generation Failure Handling

If AI generation fails:

- Preserve the original user inputs.
- Preserve the existing saved profile.
- Display an appropriate error.
- Do not persist incomplete generated output as approved profile content.
- Allow the user to retry according to existing AI request and credit rules.

## 6.6 AI Credit Integration

AI Autofill must use the existing RevOS AI credit accounting mechanism.

The following operations should be accounted for where applicable:

- Company Profile Autofill.
- Solution Profile Autofill.
- Profile regeneration.

The system must not introduce a separate AI credit mechanism.

Existing backend credit validation and consumption controls must remain effective.

---

# 7. Competitive Landscape Data Architecture

## 7.1 Existing Competitive Landscape

The existing competitive landscape data architecture should be retained.

It should continue to represent:

- Direct competitors.
- Indirect competitors.
- Incumbent / existing solutions.
- Alternative technologies / solutions.
- Internal development.
- Status quo / no-decision.

## 7.2 Selling Company Exclusion

The competitive landscape must identify Our Company as the focal selling organization.

Our Company and its own solutions must be excluded from generated competitor results.

The exclusion should be based on the saved company identity and relevant solution identity.

## 7.3 Exclusion Data Requirements

The reasoning context should receive the necessary identifiers and names to recognize:

- Our Company.
- Known company aliases where available.
- Our Solution.
- Known product or solution aliases where available.

The implementation should reuse existing identity and entity matching capabilities where practical.

## 7.4 Output Validation

AI Discover Landscape results should be validated before persistence or presentation.

Validation should check whether generated competitor records incorrectly include:

- Our Company.
- Our Solution.
- Known aliases or duplicate representations of our company.
- Known aliases or duplicate representations of our own solution.

Where an ambiguous name or entity match exists, the system should avoid silently deleting a potentially legitimate competitor.

Ambiguous matches should be flagged for user review.

## 7.5 Existing Data Preservation

The enhancement should not automatically delete existing competitive landscape records.

If existing records contain Our Company or its own solution as competitors, the system should identify them for appropriate review and correction.

Destructive changes must not occur without an approved migration or user-confirmed correction process.

---

# 8. Competitor Profile Data Architecture

## 8.1 Existing Data Structures

The existing competitor profile data structures should be reused.

The enhancement should only add or extend fields where necessary to support the distinction between competitor company intelligence and competitor solution intelligence.

## 8.2 Competitor Information Relationships

Competitor profiles should remain associated with the current opportunity and the corresponding competitive landscape records.

Where supported by existing structures, the profile should distinguish:

- Competitor company information.
- Competitor solution information.
- Evidence and source references.
- Analytical findings.
- User review status.

## 8.3 Information Consistency

Competitor intelligence should be available to the enhanced Competitive Comparison, Competitive SWOT, Battlecards, and Competitive Win Strategy workflows.

Existing competitor information should not be duplicated into the new company and solution profiles.

---

# 9. Competitive Comparison Data Architecture

## 9.1 Existing Comparison Data

The existing Competitive Comparison data structures and scoring mechanisms should be retained wherever possible.

The enhancement requires the comparison context to include:

- Our Company Profile.
- Our Solution Profile.
- Competitor company information.
- Competitor solution information.
- Customer requirements.
- Customer priorities.
- Existing comparison criteria and weights.

## 9.2 Comparison Assessment Records

Each comparison finding should maintain a relationship with:

- The evaluated entity.
- The evaluation criterion.
- The customer requirement or priority.
- The assessment result.
- Supporting evidence.
- Confidence.
- Calculation or scoring information where applicable.

## 9.3 Company-Level and Solution-Level Separation

The architecture must allow company-level and solution-level findings to be distinguished.

For example:

A company-level delivery advantage must not be stored or interpreted as a product-level technical advantage.

The comparison should retain the relevant assessment level.

## 9.4 Deterministic Calculations

Existing scoring calculations should be reused.

Weighted scores, comparative differences, and evidence coverage should be calculated or validated by application logic.

Gemini may provide analytical assessments and explanations but must not be the sole authority for deterministic calculations.

---

# 10. Competitive SWOT Data Architecture

## 10.1 Logical Data Object

Competitive SWOT is a new opportunity-specific analytical output.

It should be associated with the relevant opportunity and Competitive Intelligence assessment.

It must remain distinct from the existing general Pipeline Assessment SWOT.

## 10.2 SWOT Information Structure

Each Competitive SWOT finding should logically contain:

| Field | Purpose |
|---|---|
| Finding ID | Unique reference. |
| SWOT Category | Strength, Weakness, Opportunity, or Threat. |
| Finding Title | Concise finding description. |
| Finding Description | Detailed analytical explanation. |
| Assessment Level | Company, Solution, Combined, or Opportunity / Market. |
| Related Competitor | Relevant competitor where applicable. |
| Customer Priority | Related customer requirement or priority. |
| Supporting Evidence | Relevant evidence references. |
| Evidence Classification | Information provenance. |
| Confidence | Confidence in the finding. |
| Competitive Significance | Relative importance. |
| Strategic Implication | Impact on our competitive position. |
| Recommended Response | Potential strategic response. |
| Generation Metadata | Relevant analysis version and timestamp. |

The exact physical representation should follow existing persistence patterns.

## 10.3 SWOT Evidence Relationships

Each SWOT finding should be traceable to one or more supporting information sources where available.

Examples:

- A strength may reference Our Solution Profile and a comparison result.
- A weakness may reference a requirement gap.
- An opportunity may reference an incumbent limitation and an unmet customer requirement.
- A threat may reference a competitor advantage or customer relationship risk.

AI-generated hypotheses should be distinguishable from evidence-supported conclusions.

## 10.4 SWOT Persistence

Competitive SWOT findings should be stored as identifiable analytical outputs.

The system should preserve:

- Current findings.
- User-reviewed findings.
- User-approved findings where supported by the existing workflow.
- Relevant evidence references.
- Analysis version.
- Generation timestamp.
- Update status.

New SWOT generation should not silently destroy historical outputs.

The existing analysis lifecycle and versioning mechanisms should be reused.

## 10.5 Relationship with Existing Pipeline Assessment SWOT

Competitive SWOT and the existing Pipeline Assessment SWOT must remain separate logical information objects.

The system must not overwrite one with the other.

Both may be supplied independently to Pipeline Assessment reasoning.

---

# 11. Evidence and Provenance Management Architecture

## 11.1 Purpose

Evidence management ensures that competitive intelligence findings are traceable to their information sources and that the system can distinguish facts, user claims, AI hypotheses, and unknown information.

This is essential for trustworthy competitive reasoning.

## 11.2 Evidence Classification

The following existing classifications should be retained:

| Classification | Meaning |
|---|---|
| Verified Evidence | Supported by sufficiently reliable and validated information. |
| User-Provided Information | Directly supplied by the user. |
| AI-Generated Hypothesis | AI-generated interpretation without sufficient independent evidence. |
| Unverified Information | Available information that has not been sufficiently validated. |
| Unknown / Insufficient Information | Information is unavailable or inadequate. |

## 11.3 Evidence Metadata

Where applicable, evidence records or references should preserve:

- Evidence identifier.
- Source name.
- Source type.
- Source location or reference.
- Relevant description.
- Date obtained.
- Relevant information date, if known.
- Related company or solution.
- Related opportunity.
- Related analytical finding.
- Evidence classification.
- Reliability assessment.
- Confidence.
- Verification status.
- User review status.

The exact metadata requirements should be adapted to the existing evidence architecture.

## 11.4 Evidence Source Types

Potential evidence sources include:

- Official company websites.
- Official product documentation.
- Technical documentation.
- Product brochures.
- Company presentations.
- Customer-provided documents.
- Customer requirements.
- User-provided information.
- Publicly available case studies.
- Existing RevOS opportunity information.
- Existing Value Engineering business case information.
- Other relevant supporting documents.

The existence of a source does not automatically establish that every claim within it is verified.

## 11.5 Source Reliability

Evidence reliability should consider:

1. Source credibility.
2. Source authority.
3. Information relevance.
4. Information recency.
5. Directness of the evidence.
6. Consistency with other information.

Official product documentation may be strong evidence of documented product features, but it does not automatically establish superior real-world performance.

Similarly, company marketing claims should not automatically be treated as independently validated customer outcomes.

## 11.6 Evidence-to-Finding Traceability

Important analytical conclusions should maintain traceability to their supporting information.

The relationship should be available across:

- Company Profile.
- Solution Profile.
- Competitor Profiles.
- Competitive Comparison.
- Competitive SWOT.
- Threat Assessment.
- Battlecards.
- Competitive Win Strategy.

Where a finding is an AI-generated hypothesis, the system should clearly identify it as such.

## 11.7 Conflicting Evidence

When evidence sources conflict:

- Preserve the relevant source references.
- Identify the conflicting claims.
- Avoid arbitrarily selecting one as fact.
- Indicate the uncertainty.
- Recommend additional validation where necessary.

## 11.8 Evidence Recency

Information may become outdated.

The system should retain available source dates and retrieval or update timestamps.

When relevant information becomes materially outdated, affected analyses should be flagged for review.

---

# 12. Information Lifecycle and Approval Management

## 12.1 Profile Lifecycle

The profile lifecycle should distinguish:

1. Not Started.
2. Initial Information Entered.
3. AI Generated.
4. User Reviewed.
5. User Approved.
6. Requires Update.

The implementation should reuse existing status conventions where practical.

## 12.2 AI Generation Status

AI generation status should remain distinct from user review and approval.

For example:

An AI-generated company profile may be complete from a generation perspective but still require user review.

AI must not automatically mark its own output as user-reviewed or user-approved.

## 12.3 User Approval

The user should explicitly confirm the information before it is treated as approved profile content.

User approval means the information has been accepted for use in the application.

It does not necessarily mean every claim has been independently verified.

## 12.4 Profile Changes

When a profile is modified:

- Save the approved changes.
- Update relevant modification metadata.
- Preserve the previous state where supported by existing versioning mechanisms.
- Identify affected downstream analyses.
- Mark relevant analyses as requiring review or update.

The system should avoid unnecessarily invalidating unrelated information.

---

# 13. Dependency and Staleness Management

## 13.1 Purpose

The enhanced Competitive Intelligence workflow introduces additional dependencies.

Changes to company or solution information may affect downstream competitive analysis.

The system must prevent materially outdated analysis from being silently treated as current.

## 13.2 Dependency Relationships

| Changed Information | Potentially Affected Outputs |
|---|---|
| Our Company Profile | Competitive Comparison, Competitive SWOT, Battlecards, Competitive Win Strategy |
| Our Solution Profile | Competitive Comparison, Competitive SWOT, Battlecards, Competitive Win Strategy |
| Competitor Profile | Competitive Comparison, Competitive SWOT, Threat Assessment, Battlecards, Competitive Win Strategy |
| Competitive Comparison | Competitive SWOT, Battlecards, Competitive Win Strategy |
| Competitive SWOT | Battlecards where relevant, Competitive Win Strategy |
| Threat Assessment | Battlecards and Competitive Win Strategy |
| Battlecards | Competitive Win Strategy |

## 13.3 Staleness Conditions

An analytical output may require an update when:

- An upstream profile changes materially.
- A relevant competitor profile changes.
- Comparison criteria or weights change.
- Supporting evidence changes materially.
- Competitive SWOT findings are updated.
- Relevant threat assessments change.

## 13.4 Staleness Handling

The system should:

1. Identify affected downstream outputs.
2. Mark them as requiring review or update.
3. Preserve their existing results.
4. Prevent materially stale information from being silently treated as current.
5. Allow users to regenerate or review affected outputs.

The system should not automatically regenerate every downstream analysis whenever any upstream field changes.

This avoids unnecessary Gemini requests and AI credit consumption.

## 13.5 Dependency Versioning

Where supported by existing architecture, analytical outputs should retain references to the versions or timestamps of their relevant input information.

This enables the system to identify whether an output was generated using current or outdated inputs.

---

# 14. Pipeline Assessment Integration Data Architecture

## 14.1 Integration Purpose

The enhanced Competitive Intelligence outputs should become additional inputs to the existing Pipeline Assessment reasoning process when the existing activation and entitlement conditions are satisfied.

## 14.2 Eligible Information

Potential integration inputs include:

- Our Company Profile.
- Our Solution Profile.
- Competitive Landscape.
- Competitor Profiles.
- Competitive Comparison.
- Competitive SWOT.
- Competitive Threat Assessment.
- Battlecard findings.
- Competitive Win Strategy.

The system should include relevant, valid information rather than indiscriminately passing every stored record into Gemini.

## 14.3 Integration Gate

The existing integration gate must remain in force.

Competitive Intelligence may be included in new Pipeline Assessment reasoning only when:

1. The user's entitlement permits access.
2. The opportunity-level Competitive Intelligence feature is activated.
3. The user is authorized to access the relevant data.
4. The relevant outputs are available and valid.
5. The information is sufficiently current for the intended reasoning.

## 14.4 Incomplete Profiles

If Our Company Profile or Our Solution Profile is incomplete:

- Available information may still be used where appropriate.
- Missing information must be identified.
- Gemini must not invent missing company or solution capabilities.
- The resulting competitive analysis must communicate relevant limitations.

The system should distinguish between insufficient information and actual competitive weakness.

## 14.5 Deactivation

If the user deactivates Competitive Intelligence:

- Existing Competitive Intelligence records remain stored.
- Historical Pipeline Assessment results remain unchanged.
- New Pipeline Assessment reasoning excludes Competitive Intelligence inputs.
- Existing company and solution profiles are retained.

## 14.6 Entitlement Downgrade

If the user's entitlement no longer permits Competitive Intelligence:

- Existing records remain preserved.
- Access and AI processing are denied according to existing entitlement rules.
- Competitive Intelligence is excluded from new Pipeline Assessment reasoning.

The existing Backend Feature Entitlements mechanism remains the authority.

---

# 15. Security and Authorization Requirements

## 15.1 Supabase Authentication

Supabase Auth remains the sole authentication mechanism.

No additional authentication system should be introduced.

## 15.2 Row-Level Security

All new or modified data access must follow the existing Supabase RLS architecture.

Policies must enforce:

- Organization-level data isolation.
- Opportunity-level access restrictions.
- Appropriate user ownership.
- Existing enterprise hierarchy visibility.
- Existing role and permission rules.

## 15.3 Backend Enforcement

The following operations must be protected by backend authorization:

- Profile creation.
- Profile updates.
- Profile approval and persistence.
- AI Autofill requests.
- AI regeneration.
- Competitive SWOT generation.
- Competitive analysis updates.
- Pipeline Assessment integration.

Frontend controls must not be treated as sufficient authorization.

## 15.4 Data Integrity

The backend must validate:

- Organization ownership.
- Opportunity ownership.
- User permissions.
- Required profile inputs.
- Data relationships.
- AI output structure.
- Applicable entitlement.
- AI credit availability.

## 15.5 Data Preservation

Existing Competitive Intelligence records must not be deleted or destructively migrated as part of the enhancement.

Any necessary migration must be reviewed and validated before execution.

---

# 16. Existing Architecture Reuse Requirements

The implementation should prioritize reuse of the following RevOS capabilities:

| Existing RevOS Capability | Required Reuse |
|---|---|
| Supabase Auth | Authentication and user identity. |
| Supabase Database | Profile, evidence, and analysis persistence. |
| Supabase RLS | Organization and opportunity data isolation. |
| Edge Functions | Backend processing and authorization. |
| Gemini Integration | Profile Autofill and competitive reasoning. |
| Existing Prompt Architecture | Prompt management and versioning. |
| Backend Feature Entitlements | Competitive Intelligence access control. |
| AI Credit Accounting | Autofill and reasoning consumption. |
| UOAMS | Organization and hierarchy context. |
| Existing Audit / Metadata Patterns | Ownership and update traceability. |
| Existing Lifecycle Mechanisms | Review, approval, and update status. |
| Existing Competitive Intelligence Storage | Existing competitor, comparison, battlecard, and strategy data. |

No independent replacement should be created for these capabilities.

---

# 17. Data Architecture Implementation Guidance

## 17.1 Actual Schema Inspection

Before implementation, the existing codebase and Supabase database must be inspected to identify:

- Current Competitive Intelligence tables and structures.
- Existing opportunity relationships.
- Existing company and customer information structures.
- Existing competitor profile structures.
- Existing evidence management structures.
- Existing analysis result persistence.
- Existing JSONB usage.
- Existing versioning and lifecycle mechanisms.
- Existing organization and hierarchy isolation.
- Existing RLS policies.
- Existing Edge Functions and data access services.

## 17.2 Schema Modification Principle

After inspection, implementation should determine whether each requirement can be accommodated through:

1. Existing fields.
2. Existing JSONB structures.
3. Existing related data objects.
4. Minimal additions to existing tables.
5. New tables only when existing structures cannot reasonably support the requirement.

A new table should not be introduced simply because a logical data object is described separately in this specification.

## 17.3 Data Migration

If schema changes are necessary:

- Preserve existing records.
- Maintain backward compatibility where possible.
- Apply controlled migrations.
- Validate RLS policies.
- Validate existing workflows after migration.
- Avoid destructive changes.
- Confirm rollback or recovery considerations.

## 17.4 Structured AI Outputs

AI-generated company profiles, solution profiles, and Competitive SWOT findings should use structured outputs compatible with existing RevOS persistence patterns.

Output validation must occur before saving.

Malformed or incomplete outputs should not be treated as approved records.

---

# 18. Data Quality and Validation Requirements

The enhanced architecture must support the following quality controls.

### 18.1 Profile Completeness

The system should identify whether mandatory initial inputs are complete and whether generated profile dimensions remain incomplete.

### 18.2 Information Provenance

The system should retain whether information originated from users, sources, or AI reasoning.

### 18.3 Evidence Traceability

Important analytical findings should be traceable to relevant evidence or clearly marked hypotheses.

### 18.4 Entity Consistency

Our Company and Our Solution must remain identifiable as the focal selling entities and excluded from competitor discovery.

### 18.5 Analysis Consistency

Competitive SWOT, comparison, battlecards, and Competitive Win Strategy should use consistent underlying intelligence.

### 18.6 Staleness Awareness

Material upstream changes must be identifiable so that downstream analyses can be reviewed.

### 18.7 Data Isolation

No new data object may bypass existing organization or opportunity isolation.

### 18.8 Historical Preservation

Existing and previously approved information must remain preserved when new AI-generated content is created.

---

# 19. Stage 3A Completion Criteria

Stage 3A is complete when the following requirements are sufficiently defined:

1. Logical enhanced data architecture.
2. Opportunity-level data ownership.
3. Organization-level data isolation.
4. Our Company Profile data requirements.
5. Our Solution Profile data requirements.
6. AI Autofill processing and persistence.
7. Profile regeneration and preservation.
8. Competitive Landscape company-exclusion data requirements.
9. Competitor Profile data relationships.
10. Competitive Comparison data requirements.
11. Competitive SWOT data structure and persistence.
12. Evidence classification and provenance.
13. Evidence-to-finding traceability.
14. Profile lifecycle and approval management.
15. Dependency and staleness management.
16. Pipeline Assessment integration data requirements.
17. Supabase Auth, RLS, and backend authorization requirements.
18. Existing architecture reuse requirements.
19. Schema inspection and migration principles.
20. Data quality and validation requirements.

---

# 20. Transition to Stage 3B

Following completion of Stage 3A, the next development stage will establish the detailed UI/UX design for the enhanced Competitive Intelligence workspace.

The UI/UX specification must translate the data architecture and methodology into practical user interactions.

It should define:

- Placement of Our Company Profile.
- Placement of Our Solution Profile.
- Mandatory initial input presentation.
- AI Autofill interaction.
- Editable generated profile presentation.
- Save and regeneration workflows.
- Evidence and provenance indicators.
- Competitive SWOT presentation.
- Integration with existing Competitive Comparison, Battlecards, and Competitive Win Strategy pages.
- Lifecycle and stale-information indicators.

The existing five-page structure and visual design conventions must be preserved.

**Next Deliverable:**

RevOS Competitive Intelligence Enhancement — UI/UX Design Specification V1.0.