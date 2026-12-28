# RevOS Feature Usage Intelligence & Monitoring (FUIM)
# Stage 6 – Backend Event Tracking Architecture Specification v1.0

---

# 1. Document Purpose

## 1.1 Objective

This document defines the backend event tracking architecture for the RevOS Feature Usage Intelligence & Monitoring (FUIM) system.

The objective is to establish a standardized, reliable, secure, and scalable mechanism for recording feature usage across the RevOS platform.

The architecture will enable RevOS to collect meaningful usage information from its various functional engines and modules and make that information available to the seven FUIM dashboard pages.

The tracking architecture must support:

- Feature usage measurement.
- Feature execution monitoring.
- Operation success and failure monitoring.
- User activity analysis.
- Organization usage analysis.
- Account-type usage analysis.
- Feature adoption and engagement measurement.
- Historical usage analysis.
- Usage event investigation.

## 1.2 Architectural Context

RevOS is an AI-native Revenue Operating System developed using:

- React.
- Vite.
- TypeScript.
- Supabase PostgreSQL.
- Supabase Authentication.
- Supabase Edge Functions.
- Gemini AI integration through backend functions.

FUIM must integrate with the existing RevOS architecture, particularly:

| Existing RevOS Component | Responsibility in FUIM |
|---|---|
| Supabase Auth | User identity |
| UOAMS | User, organization, hierarchy, and administrative authorization |
| EFME | Feature registry, feature definitions, and entitlement validation |
| PMS | Account types, subscription plans, and commercial account status |
| Supabase Edge Functions | Trusted backend event tracking and processing |
| Supabase PostgreSQL | Event storage, operation records, and analytics data |
| RevOS Functional Engines | Sources of meaningful feature usage events |

FUIM must not become an independent authentication, organization management, entitlement management, or subscription management system.

It is a measurement and intelligence layer operating across existing RevOS functionality.

## 1.3 Relationship with Other FUIM Stages

| Stage | Responsibility | Relationship with Stage 6 |
|---|---|---|
| Stage 1 | Master Architecture & Functional Design | Defines overall system requirements |
| Stage 2 | Feature Usage Classification & Measurement | Defines what constitutes measurable usage |
| Stage 3 | Dashboard Information Architecture | Defines reporting requirements |
| Stage 4 | Dashboard UI/UX Design | Defines dashboard presentation |
| Stage 5 | Database Architecture & Schema Reconciliation | Defines physical database structures |
| Stage 5.2 | SQL Schema Design & Migration Preparation | Defines SQL implementation |
| Stage 6 | Backend Event Tracking Architecture | Defines how usage information is generated and recorded |
| Stage 7 | Analytics & Reporting Architecture | Defines how recorded information becomes analytics |
| Stage 8 | Implementation & Integration Specification | Defines implementation across RevOS |
| Stage 9 | Master Implementation Prompt | Coordinates the final implementation |

Stage 6 must remain consistent with the previously established Stage 2 measurement rules and the final approved Stage 5 database architecture.

---

# 2. Core Architectural Principles

## 2.1 Backend-Centered Tracking

All authoritative FUIM usage records must be generated or validated by trusted backend logic.

The frontend may initiate an action, but it must not be trusted to independently determine:

- Whether an event qualifies as meaningful usage.
- The identity of the user.
- The organization to which the user belongs.
- The user's account type.
- Whether the user is entitled to use the feature.
- The feature identifier.
- The measurement version.
- Whether an operation succeeded or failed.

These values must be established through existing RevOS backend services and authorization mechanisms.

## 2.2 One Standardized Tracking Mechanism

All RevOS functional engines should use a common event tracking service or equivalent reusable backend component.

Individual engines should not independently implement their own event storage logic.

The architecture should provide a standardized interface through which a functional engine can report:

1. A meaningful user activity.
2. The initiation of a logical operation.
3. An operation's progress or completion.
4. An operation's failure or cancellation.

The common tracking mechanism will validate the event and persist the appropriate information.

## 2.3 Separation of Business Execution and Usage Tracking

Usage tracking must not interfere with the normal execution of RevOS business functionality.

For example, if a user successfully completes a Pipeline Assessment operation, the assessment result must not be lost merely because a usage analytics recording operation encounters a temporary technical problem.

However, critical usage records must not be silently discarded.

The implementation must balance:

- Reliability of core business operations.
- Reliability of usage measurement.
- Consistency of historical records.
- Simplicity of the V1 architecture.

The preferred implementation pattern must be selected after reviewing the actual Stage 5 database architecture.

## 2.4 Historical Accuracy

Every qualifying usage record must preserve the relevant context at the time the event occurred.

This includes:

- User.
- Organization.
- Account type.
- Feature.
- Entitlement status.
- Measurement version.
- Event timestamp.

Historical usage must not be recalculated using current account status or current organizational relationships unless the reporting function explicitly requests a current-state view.

## 2.5 Measurement Consistency

The tracking architecture must follow the Stage 2 Feature Usage Classification and Measurement Specification.

It must not introduce a new interpretation of feature usage.

For example:

If Stage 2 defines a completed feature execution as the primary usage measurement, the tracking service must not count both the execution event and completion event as two independent executions.

---

# 3. Overall Backend Event Tracking Architecture

## 3.1 Logical Architecture

The target architecture consists of the following logical components:

**Layer 1 – RevOS Functional Engines**

Examples:

- GTMOS.
- Lead Qualification.
- Pipeline Assessment.
- Value Engineering.
- Revenue Intelligence.
- Other registered RevOS features.

These engines generate meaningful business activities and execution outcomes.

**Layer 2 – Backend Event Tracking Interface**

A common interface receives tracking requests from trusted backend execution paths.

Its responsibilities include:

- Receiving event information.
- Validating the requested feature.
- Identifying the user and organization context.
- Checking entitlement context.
- Resolving measurement rules.
- Managing operation identifiers.
- Applying idempotency controls.

**Layer 3 – Event and Operation Recording**

The validated information is persisted using the approved Stage 5.2 database structures.

The logical records include:

- Feature usage events.
- Feature execution operations.
- Measurement configuration references.

These are logical concepts; the final physical database object names must follow the approved SQL schema.

**Layer 4 – Analytics Data Preparation**

Recorded events and operations become the source data for Stage 7 analytics.

**Layer 5 – FUIM Dashboard**

The seven dashboard pages retrieve authorized analytics through approved backend reporting interfaces.

## 3.2 Logical Processing Flow

The standard processing flow is:

1. A user initiates an action in a RevOS functional engine.
2. The frontend calls the relevant RevOS backend function.
3. The backend authenticates the user.
4. The backend validates authorization using UOAMS.
5. The backend validates feature entitlement using EFME.
6. The backend resolves the relevant feature measurement configuration.
7. The backend creates or updates the logical execution operation, where applicable.
8. The business operation executes.
9. The backend records the appropriate usage event.
10. The backend records the operation outcome.
11. The event and operation records become available to the FUIM analytics layer.

The precise order of business execution and event persistence must follow the reliability strategy defined in Section 9.

---

# 4. Standardized Event Tracking Service

## 4.1 Functional Responsibility

RevOS should have one reusable backend event tracking service.

Its logical name is:

`FUIM Event Tracking Service`

This is a conceptual service name, not a prescribed Edge Function name.

Gemini must inspect the existing backend architecture and determine the most appropriate implementation location.

The service should provide reusable functions for:

- Creating usage events.
- Starting execution operations.
- Completing execution operations.
- Recording operation failures.
- Recording cancellations.
- Resolving measurement configuration.
- Validating attribution context.
- Applying idempotency.
- Recording internal versus customer usage scope.

## 4.2 Service Interface

The tracking service should expose a standardized logical interface.

Example conceptual interface:

```typescript
interface FeatureUsageEventInput {
  featureId: string;
  eventType: string;

  operationId?: string;

  businessObjectType?: string;
  businessObjectId?: string;

  sourceModule: string;

  eventResult?: string;

  metadata?: Record<string, unknown>;
}
```

The following information must be derived by the backend rather than trusted from the frontend:

```typescript
interface VerifiedUsageContext {
  userId: string;
  organizationId: string;
  accountType: string;

  entitlementStatus: string;

  measurementVersion: string;

  usageScope: "CUSTOMER" | "INTERNAL";
}
```

The exact TypeScript types and naming conventions must be reconciled with existing RevOS code.

The frontend must not be allowed to override verified attribution fields.

## 4.3 Service Responsibilities

The tracking service must perform the following checks.

| Validation | Requirement |
|---|---|
| Authentication | Confirm the authenticated user |
| Authorization | Validate access using UOAMS |
| Feature identification | Confirm the feature exists in EFME |
| Entitlement | Resolve the applicable entitlement status |
| Measurement configuration | Identify the active measurement version |
| Organization attribution | Resolve the correct organization context |
| Account type | Resolve the applicable account type |
| Event classification | Validate event type against measurement rules |
| Operation relationship | Validate the associated operation, if applicable |
| Idempotency | Prevent duplicate logical records |
| Metadata validation | Reject prohibited or excessive metadata |

---

# 5. Event Classification and Recording Rules

## 5.1 Event Types

The tracking service must support the event taxonomy established in Stage 2.

The following are conceptual examples and must be reconciled against the final Stage 2 specification:

| Event Type | Description | Typical Measurement Treatment |
|---|---|---|
| ACCESS | User accesses a feature | Access activity |
| VIEW | User views a feature page or interface | Engagement activity, if qualified |
| CREATE | User creates a business object | Creation activity |
| EXECUTE | User initiates a meaningful feature operation | Execution activity |
| COMPLETE | Feature operation completes | Outcome of an operation |
| UPDATE | User updates a relevant business object | Modification activity |
| EXPORT | User exports a relevant result | Export activity |

Not every event type should necessarily qualify as primary feature usage.

The measurement configuration determines which events contribute to each measurement.

## 5.2 Meaningful Usage Versus Technical Events

The tracking system must distinguish between:

**Meaningful usage events**

Events representing actual user interaction with RevOS functionality.

Examples:

- Executing a Lead Qualification assessment.
- Generating a Pipeline Assessment.
- Running a Value Engineering calculation.
- Completing a GTMOS analysis.
- Generating a Revenue Intelligence analysis.

**Technical events**

Events generated by system operations that do not necessarily represent meaningful user activity.

Examples:

- API health checks.
- Background retries.
- Internal database queries.
- Automatic page refreshes.
- Token refresh operations.
- Internal service-to-service requests.

Technical events must not automatically contribute to feature usage measurements.

## 5.3 Event Measurement Configuration

The tracking service must consult the approved measurement configuration.

For each feature, the configuration should determine:

- Supported event types.
- Primary usage event.
- Execution event.
- Completion event.
- Counting methodology.
- Measurement scope.
- Effective date.
- Measurement version.

The tracking service must not hardcode feature-specific measurement rules into a common event recording function.

## 5.4 Event Attribution

Each event must be attributed to the actual feature responsible for the activity.

For example:

If a user runs a Pipeline Assessment and the operation invokes Value Engineering data, the tracking service must not automatically record the same activity as independent usage of both features.

The actual attribution must follow the Stage 2 feature measurement rules.

Where multiple features perform distinct meaningful operations, each may be recorded independently.

---

# 6. Execution Operation Lifecycle Management

## 6.1 Purpose

Some RevOS features perform multi-step operations.

A single logical operation may generate several events.

FUIM must therefore maintain a distinction between:

- Individual usage events.
- Logical execution operations.

This is essential for accurate execution counts, success rates, failure rates, and processing-time analytics.

## 6.2 Standard Operation Lifecycle

The logical operation lifecycle is:

```text
INITIATED
    |
    +------> SUCCESS
    |
    +------> FAILED
    |
    +------> CANCELLED
    |
    +------> ABANDONED
```

An operation normally starts with INITIATED and reaches one terminal state.

The final lifecycle rules must be implemented consistently with the approved database schema.

## 6.3 Starting an Operation

When a meaningful feature execution begins:

1. Authenticate the user.
2. Validate authorization.
3. Resolve feature entitlement.
4. Resolve measurement configuration.
5. Generate a unique operation identifier.
6. Create the operation record.
7. Record the relevant initiation event if required by Stage 2.
8. Begin the business operation.

The operation identifier must be retained throughout the execution lifecycle.

## 6.4 Completing an Operation

When the business operation succeeds:

1. Identify the existing operation.
2. Validate that the operation belongs to the correct user and feature context.
3. Record the completion event if required by the measurement configuration.
4. Update the operation status to SUCCESS.
5. Record completion timestamp.
6. Calculate or validate operation duration.

The operation must not be counted twice simply because both EXECUTE and COMPLETE events exist.

## 6.5 Failing an Operation

When an operation fails:

1. Identify the operation.
2. Record the failure outcome.
3. Update operation status to FAILED.
4. Record the completion timestamp.
5. Record a safe failure classification.
6. Preserve sufficient diagnostic information for authorized investigation.

Do not store sensitive prompts, credentials, authentication tokens, or unnecessary customer data in failure metadata.

## 6.6 Cancelled Operations

Where a user or authorized process explicitly cancels an operation:

- Record the cancellation outcome.
- Update the operation status.
- Record the relevant timestamp.
- Preserve the operation history.

## 6.7 Abandoned Operations

An operation may remain INITIATED without reaching a terminal state.

For V1, define a configurable timeout policy for identifying stale operations.

An operation should only be classified as ABANDONED after the applicable timeout and validation rules have been satisfied.

Do not automatically classify every long-running operation as abandoned.

The timeout must be appropriate to the feature being executed.

---

# 7. Backend Integration Across RevOS Functional Engines

## 7.1 General Integration Principle

Every RevOS functional engine must integrate with the common FUIM tracking mechanism.

The integration should take place at the trusted backend execution boundary.

Do not rely exclusively on frontend page-loading events.

## 7.2 Functional Engine Integration Matrix

| RevOS Engine | Examples of Meaningful Activities | Suggested Tracking Point |
|---|---|---|
| GTMOS | Run assessment, generate strategic analysis, complete analysis | Backend operation execution |
| Lead Qualification | Run qualification, generate qualification result, update qualification outcome | Backend qualification execution |
| Pipeline Assessment | Run assessment, generate risk analysis, generate winning strategy | Backend assessment and strategy generation |
| Value Engineering | Create value assessment, calculate business case, generate value story | Backend VE operation |
| Revenue Intelligence | Generate intelligence analysis, complete reasoning process | Backend AI reasoning execution |
| Other registered features | Defined by their Stage 2 measurement configuration | Relevant trusted backend execution path |

These are integration examples, not a final feature instrumentation inventory.

Gemini must inspect the actual RevOS implementation and identify:

- Existing backend functions.
- Actual execution boundaries.
- Existing event recording mechanisms.
- Existing feature identifiers.
- Existing operation identifiers, if any.
- Existing error-handling conventions.

Do not invent Edge Function names or assume that every feature uses the same execution pattern.

## 7.3 Shared Tracking Integration

The preferred implementation is:

```text
RevOS Functional Engine
        |
        v
Trusted Backend Execution
        |
        v
FUIM Event Tracking Service
        |
        v
Context and Measurement Validation
        |
        v
Event / Operation Persistence
```

The common service should avoid requiring each functional engine to implement its own:

- Database insertion logic.
- User attribution logic.
- Organization attribution logic.
- Entitlement lookup.
- Measurement configuration lookup.
- Idempotency logic.

These responsibilities should be centralized wherever practical.

## 7.4 Feature Registry Integration

The tracking service must use the existing EFME feature registry.

It must not maintain an independent list of 30 features.

If a feature identifier is invalid or unavailable, the tracking service must follow a defined validation and error-handling rule.

Do not silently record events against arbitrary feature identifiers.

---

# 8. Identity, Organization, Account Type and Entitlement Context

## 8.1 User Identity

The authenticated user identity must originate from Supabase Auth.

The tracking service must validate the authenticated user context.

It must not accept arbitrary user IDs supplied by frontend requests as authoritative attribution.

## 8.2 Organization Attribution

Organization attribution must follow UOAMS.

The tracking service must identify the organization context relevant to the operation.

This is particularly important for users who may have access to multiple organizations or enterprise organizational structures.

The tracking service must not infer organizational ownership from frontend state.

## 8.3 Account Type Attribution

The tracking service must resolve the account type applicable when the usage occurs.

The supported commercial categories include:

- Free.
- Paid.
- Super Paid.
- Enterprise.

The actual values and codes must come from PMS.

Historical account-type attribution must remain preserved.

## 8.4 Entitlement Context

The tracking service must obtain entitlement context from EFME.

It should distinguish:

- ENTITLED.
- NOT_ENTITLED.
- UNKNOWN.

The final values must be reconciled with the approved database schema.

The service must not treat a frontend feature visibility decision as proof of entitlement.

Where a request is rejected because the user lacks entitlement, it should not be counted as successful feature usage.

Whether such an attempt is recorded as a separate access-denied or security event must follow the existing logging architecture and Stage 2 measurement rules.

## 8.5 Internal and Customer Usage

The tracking architecture must distinguish internal RevOS usage from customer usage.

Examples of internal activity include:

- Developer testing.
- Internal demonstrations.
- Administrative testing.
- Controlled quality assurance.

Internal testing must not contaminate customer usage analytics.

Reuse existing RevOS organizational or operational context wherever possible.

Do not introduce a new commercial account type for internal usage.

---

# 9. Reliability, Idempotency and Error Handling

## 9.1 Reliability Objective

FUIM event recording must be reliable without making the core RevOS business operation unnecessarily fragile.

The implementation must prevent:

- Duplicate usage events.
- Duplicate operation records.
- Lost completion outcomes.
- Incorrect success/failure attribution.
- Inconsistent operation lifecycle states.

## 9.2 Idempotency

The tracking service must support idempotent event recording.

An event may be submitted more than once because of:

- Network retries.
- Backend retries.
- Client request repetition.
- Function timeout and retry behavior.

The same logical event must not be counted multiple times.

Use a stable event identifier or idempotency key and the approved database uniqueness mechanism.

The idempotency strategy must be designed around the actual operation lifecycle.

For example:

A retry of the same completion request should not create a second successful execution record.

However, two genuinely separate operations by the same user must remain distinguishable.

## 9.3 Reliability Strategy

Gemini must evaluate the following implementation approaches against the existing RevOS architecture.

**Approach A – Direct backend persistence**

The trusted backend records the operation and event directly in Supabase.

Advantages:

- Simple implementation.
- Easy to understand.
- Suitable for V1.
- Minimal infrastructure.

Limitations:

- Requires careful handling of partial failures.
- Event persistence and business-operation persistence may not share one database transaction.

**Approach B – Transactional recording**

Where the business operation and FUIM records are stored in the same PostgreSQL transaction, persist the relevant records together.

Advantages:

- Stronger consistency.
- Reduced risk of partial recording.

Limitations:

- May require moving or restructuring existing business execution logic.
- Not always practical when external AI services are involved.

**Approach C – Transactional outbox**

Use an outbox record to guarantee that an event requiring later processing is not lost after a business transaction commits.

Advantages:

- Stronger delivery reliability.
- Supports asynchronous processing.

Limitations:

- Additional schema and processing complexity.
- Requires retry and reconciliation mechanisms.

### V1 Recommendation

Prefer direct trusted backend persistence or transactional recording where practical.

Introduce a transactional outbox only if the Stage 5 audit reveals a genuine reliability requirement that cannot be handled adequately through the simpler approaches.

Do not introduce a queue, message broker, or separate event-processing infrastructure merely for architectural sophistication.

## 9.4 Tracking Failure Must Not Corrupt Business Results

The implementation must define failure behavior for each operation type.

Examples:

| Situation | Expected Behavior |
|---|---|
| Business operation succeeds and tracking succeeds | Return business result |
| Business operation fails and tracking succeeds | Return business failure |
| Business operation succeeds but tracking fails | Preserve business result and activate an appropriate recovery mechanism |
| Business operation fails and tracking also fails | Preserve original business failure and log tracking failure |
| Duplicate event request | Return or recognize the existing event outcome |
| Invalid tracking context | Reject the tracking request or operation according to the security policy |

A successful business operation must not be falsely reported as failed solely because a non-critical analytics recording request failed.

However, tracking failures must be observable through technical monitoring and must not disappear silently.

## 9.5 Retry and Recovery

The tracking mechanism must define:

- Which failures are retryable.
- Which failures are permanent.
- Retry limits.
- Duplicate protection.
- Recovery logging.
- Reconciliation procedures.

Do not retry invalid authorization, invalid feature identifiers, or malformed event payloads indefinitely.

---

# 10. Event Metadata and Data Privacy

## 10.1 Metadata Purpose

Event metadata should provide sufficient contextual information for investigation and analytics.

It should not become a general-purpose storage location for customer business data.

## 10.2 Recommended Metadata Examples

Depending on the feature:

- Operation category.
- Business object type.
- Business object reference.
- Source module.
- Execution mode.
- Processing classification.
- Relevant feature-specific measurement attributes.

## 10.3 Prohibited Metadata

Do not store:

- Passwords.
- Access tokens.
- Authentication credentials.
- API keys.
- Full AI prompts unless explicitly approved for a separate purpose.
- Unnecessary customer documents.
- Sensitive personal information.
- Full business-case contents.
- Large AI response payloads.

## 10.4 Metadata Validation

The tracking service should validate:

- Allowed metadata structure.
- Maximum payload size.
- Permitted field names.
- Prohibited sensitive values.
- Data types.

Use feature-specific metadata only when there is a clear measurement or diagnostic requirement.

---

# 11. Parent and Child Feature Tracking

RevOS may contain parent features and subfeatures.

The tracking architecture must support hierarchical attribution without double counting.

Example:

```text
Pipeline Assessment
    |
    +---- Pipeline Qualification
    |
    +---- Risk Assessment
    |
    +---- Winning Strategy
    |
    +---- Business Case Integration
```

If a user runs a Risk Assessment:

- The direct usage event should be attributed to the Risk Assessment feature where that is the registered measurement unit.
- The event may contribute to consolidated Pipeline Assessment reporting.
- It must not be duplicated as an independent Pipeline Assessment execution unless Stage 2 explicitly defines such a measurement.

The analytics layer must distinguish:

1. Direct feature usage.
2. Child-feature usage.
3. Consolidated parent-feature usage.

The tracking service should record the actual feature attribution and relevant parent relationship, not generate duplicate events merely for aggregation convenience.

---

# 12. Security and Authorization

## 12.1 Trusted Backend Only

All authoritative usage event creation and modification must be controlled by trusted backend logic.

Ordinary users must not be able to submit arbitrary FUIM event records directly.

## 12.2 UOAMS Integration

Administrative reporting access must follow UOAMS.

Do not implement an independent FUIM administrative role system.

Do not rely on frontend visibility controls.

## 12.3 Database Permissions

The tracking architecture must follow the approved Stage 5.2 SQL security design.

In particular:

- RLS must be enabled where required.
- Service-role access must be explicitly controlled.
- Backend authorization must be verified.
- Historical event records must be protected.
- Ordinary customer users must not gain access to internal FUIM records.

## 12.4 Event Immutability

Historical event records should be append-only.

Corrections, if ever required, should use a controlled and auditable correction mechanism rather than silently rewriting historical usage records.

Operation lifecycle records may require controlled status updates, subject to the approved database constraints.

---

# 13. Observability and Technical Monitoring

FUIM must monitor its own tracking mechanism.

This is separate from measuring customer feature usage.

The backend should provide sufficient technical observability to identify:

- Event recording failures.
- Invalid tracking requests.
- Duplicate event submissions.
- Operation lifecycle inconsistencies.
- Missing completion records.
- Stale operations.
- Measurement configuration errors.
- Database persistence failures.

These technical records must not automatically contribute to customer feature usage.

Use existing RevOS logging and monitoring conventions where possible.

Do not create a second general-purpose technical logging platform for FUIM.

---

# 14. Backend Integration Requirements for the Seven Dashboard Pages

Stage 6 establishes the source data required by all seven FUIM pages.

| Dashboard Page | Required Tracking Information |
|---|---|
| P01 Usage Overview | Qualifying usage events, active users, active organizations, feature activity |
| P02 Feature Usage Analytics | Feature IDs, event types, operation counts, outcomes |
| P03 Organization Usage Analytics | Organization attribution, account type, feature activity |
| P04 User Usage Analytics | User attribution, feature activity, operation outcomes |
| P05 Feature Adoption & Engagement | Qualifying usage, entitlement context, eligible population references |
| P06 Usage Trends & Historical Analysis | Historical timestamps, measurement versions, historical context |
| P07 Usage Event Explorer | Event identifiers, timestamps, event types, results, feature and user attribution, operation references |

Stage 6 is responsible for producing trustworthy source records.

The aggregation logic, reporting calculations, filtering behavior, and dashboard queries will be specified in Stage 7.

---

# 15. Testing and Validation Requirements

Before Stage 6 implementation is considered complete, the following scenarios must be tested.

## 15.1 Event Recording Tests

- Valid event submission.
- Invalid feature identifier.
- Unsupported event type.
- Missing authenticated user.
- Invalid organization context.
- Invalid entitlement context.
- Invalid metadata.
- Duplicate event submission.

## 15.2 Operation Lifecycle Tests

- Operation initiation.
- Successful completion.
- Failed execution.
- Cancellation.
- Abandoned operation identification.
- Duplicate completion request.
- Invalid state transition.
- Multiple events linked to one operation.

## 15.3 Attribution Tests

- Personal account usage.
- Paid account usage.
- Super Paid account usage.
- Enterprise account usage.
- User belonging to multiple organizations.
- Organization hierarchy changes.
- Account-type changes.
- Feature entitlement changes.

## 15.4 Measurement Tests

- Primary usage event counting.
- Execution versus completion distinction.
- Parent and child feature aggregation.
- Internal versus customer usage.
- Historical measurement version preservation.
- Non-qualifying technical events excluded from usage.

## 15.5 Reliability Tests

- Tracking persistence failure.
- Business execution success with tracking failure.
- Business execution failure with tracking failure.
- Retry behavior.
- Idempotency.
- Recovery of missing tracking records where applicable.

## 15.6 Security Tests

- Unauthorized event submission.
- Unauthorized event retrieval.
- Unauthorized organization attribution.
- Direct customer access to FUIM records.
- Administrative access through UOAMS.
- Attempted modification of historical event records.

---

# 16. Stage 6 Implementation Acceptance Criteria

Stage 6 is considered technically complete when:

1. A common backend tracking mechanism has been implemented.
2. The tracking mechanism uses the existing EFME feature registry.
3. User identity is validated through Supabase Auth.
4. Organization attribution follows UOAMS.
5. Account type attribution follows PMS.
6. Entitlement context follows EFME.
7. Measurement configuration follows Stage 2.
8. Usage events are recorded using the approved Stage 5.2 schema.
9. Logical operations are tracked independently from individual events.
10. Event and operation records have reliable identifiers.
11. Idempotency prevents duplicate logical usage records.
12. Operation lifecycle transitions are validated.
13. Historical attribution is preserved.
14. Internal and customer usage can be distinguished.
15. Parent and child feature attribution does not cause double counting.
16. Tracking failures do not silently corrupt or discard core business results.
17. Technical tracking failures are observable.
18. Database access follows the approved RLS and UOAMS architecture.
19. Representative RevOS functional engines have been integrated.
20. All required testing scenarios have passed.

---

# 17. Dependencies and Implementation Restrictions

Stage 6 depends on the following preceding deliverables:

| Dependency | Required Status |
|---|---|
| Stage 1 Master Architecture | Completed |
| Stage 2 Measurement Specification | Completed |
| Stage 3 Dashboard Information Architecture | Completed |
| Stage 4 UI/UX Design | To be completed/confirmed |
| Stage 5 Database Audit | Audit report required |
| Stage 5.2 SQL Schema Design | Schema review and approval required |

**Important implementation restriction:**

Do not implement the Stage 6 tracking service until the following have been confirmed:

- Actual feature identifiers.
- Actual user and organization relationships.
- Actual entitlement lookup mechanism.
- Actual account-type lookup mechanism.
- Approved physical event and operation structures.
- Approved RLS and backend authorization approach.
- Actual backend execution boundaries.

These must be established from the Stage 5 audit and approved SQL architecture.

---

# 18. Stage 6 Deliverables

The completed Stage 6 work should produce:

1. Backend Event Tracking Architecture.
2. Standardized Event Tracking Service Design.
3. Event Recording and Operation Lifecycle Design.
4. Backend Attribution and Context Resolution Design.
5. Idempotency and Reliability Design.
6. Security and Authorization Integration Design.
7. Functional Engine Instrumentation Requirements.
8. Technical Error Handling and Observability Requirements.
9. Backend Testing and Validation Plan.
10. Stage 6 Implementation Acceptance Criteria.

The implementation details must be consolidated into the subsequent Stage 8 Implementation & Integration Specification.

---

# 19. Final Architectural Direction

RevOS FUIM should use a centralized backend event tracking architecture with consistent event classification, reliable operation lifecycle management, and trusted backend attribution.

The architecture should be simple enough to implement and maintain in the existing Supabase environment while providing a reliable historical foundation for future usage intelligence.

The most important design principle is:

**Record each meaningful RevOS feature activity accurately, attribute it to the correct user, organization, account type, and feature, preserve its historical context, and ensure that one logical business operation is never incorrectly counted as multiple independent executions.**

This principle must govern all Stage 6 implementation decisions.