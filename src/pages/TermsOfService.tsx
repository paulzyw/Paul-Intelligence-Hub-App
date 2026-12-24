import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  FileText, 
  ShieldCheck, 
  Lock, 
  SlidersHorizontal, 
  Cookie, 
  CheckCircle2, 
  AlertTriangle,
  Scale, 
  Calendar, 
  Users, 
  Bot, 
  Server, 
  Database,
  ArrowRight
} from 'lucide-react';
import { useCookieConsent } from '../context/CookieConsentContext';

export function TermsOfService() {
  const { openPreferences } = useCookieConsent();

  useEffect(() => {
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute(
        'content',
        'Read the RevOS Terms of Service to understand the conditions governing platform access, user responsibilities, subscriptions, intellectual property, AI-assisted services and contractual obligations.'
      );
    }
  }, []);

  const EFFECTIVE_DATE = 'October 30, 2026';
  const LAST_UPDATED = 'October 30, 2026';

  const SECTIONS = [
    { id: 'acceptance', title: '1. Introduction & Acceptance' },
    { id: 'definitions', title: '2. Definitions' },
    { id: 'eligibility', title: '3. Eligibility & Authority' },
    { id: 'account-security', title: '4. Account Registration & Security' },
    { id: 'services-scope', title: '5. RevOS Services & Features' },
    { id: 'fees-billing', title: '6. Subscription Plans, Account Types, Billing Arrangements, and Fees and Payments' },
    { id: 'acceptable-use', title: '7. Acceptable Use & Restrictions' },
    { id: 'customer-content', title: '8. Customer Content & Responsibilities' },
    { id: 'intellectual-property', title: '9. Intellectual Property Rights' },
    { id: 'ai-limitations', title: '10. AI Outputs & Decision-Support Limitations' },
    { id: 'confidentiality', title: '11. Confidential Information' },
    { id: 'privacy-protection', title: '12. Privacy & Data Protection' },
    { id: 'availability-changes', title: '13. Availability, Maintenance & Changes' },
    { id: 'third-party-services', title: '14. Third-Party Services' },
    { id: 'suspension-termination', title: '15. Suspension & Termination' },
    { id: 'disclaimers-liability', title: '16. Disclaimers & Limitation of Liability' },
    { id: 'governing-law', title: '17. Governing Law & Dispute Resolution' },
    { id: 'general-terms', title: '18. General Provisions' }
  ];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary transition-colors duration-300">
      
      {/* HERO SECTION */}
      <section className="border-b border-border bg-bg-surface/50 py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/10 border border-accent/20 text-accent text-xs font-bold uppercase tracking-wider mb-6">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Legal &amp; Agreements</span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-text-primary mb-6 leading-tight">
            Terms Governing Your Use of RevOS
          </h1>

          <p className="text-base sm:text-lg md:text-xl text-text-secondary max-w-3xl leading-relaxed mb-6">
            These Terms of Service constitute a legally binding agreement between you and RevOS ("Apprevos Technology") governing your access to and use of our platform, applications, and AI-native revenue operating tools.
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-text-secondary pt-2 border-t border-border/60">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>Effective Date: <strong>{EFFECTIVE_DATE}</strong></span>
            </div>
            <span className="hidden sm:inline text-border">•</span>
            <div>Last Updated: <strong>{LAST_UPDATED}</strong></div>
            <span className="hidden sm:inline text-border">•</span>
            <div>Version: <strong>1.0</strong></div>
            <span className="hidden sm:inline text-border">•</span>
            <Link to="/privacy-policy" className="text-accent hover:underline font-semibold flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Privacy Policy</span>
            </Link>
          </div>
        </div>
      </section>

      {/* MAIN TWO-COLUMN CONTENT WITH STICKY TOC */}
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-12 items-start">
          
          {/* STICKY TABLE OF CONTENTS (DESKTOP) */}
          <aside className="hidden lg:block sticky top-24 space-y-4 p-5 rounded-2xl border border-border bg-bg-surface/80 max-h-[80vh] overflow-y-auto text-xs">
            <div className="font-bold uppercase tracking-wider text-accent text-[11px] mb-2">
              Contract Sections
            </div>
            <nav className="space-y-1.5">
              {SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block text-text-secondary hover:text-accent transition-colors py-1 leading-snug"
                >
                  {sec.title}
                </a>
              ))}
            </nav>
          </aside>

          {/* EDITORIAL ARTICLES */}
          <main className="space-y-16 text-sm sm:text-base text-text-secondary leading-relaxed">

            {/* SECTION 1 */}
            <section id="acceptance" aria-labelledby="acceptance-heading" className="space-y-4">
              <h2 id="acceptance-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                1. Introduction and Acceptance
              </h2>
              <p>
                Welcome to <strong>RevOS</strong>. These Terms of Service ("<strong>Terms</strong>") govern your access to and use of the RevOS website, web application, software, and commercial intelligence services (collectively, the "<strong>Services</strong>"), operated by <strong>Apprevos Technology</strong> ("<strong>RevOS</strong>", "<strong>we</strong>", "<strong>us</strong>", or "<strong>our</strong>").
              </p>
              <p>
                By creating an account, checking the acceptance box during registration, or accessing the Services, you agree to be bound by these Terms and our <Link to="/privacy-policy" className="text-accent hover:underline font-medium">Privacy Policy</Link>. If you do not agree to these Terms, you must not access or use the Services.
              </p>
              <p>
                If you are accessing the Services on behalf of a company, organization, or other legal entity, you represent and warrant that you have the legal authority to bind that entity to these Terms. In that case, "<strong>Customer</strong>", "<strong>you</strong>", and "<strong>your</strong>" refer to that entity.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 2 */}
            <section id="definitions" aria-labelledby="definitions-heading" className="space-y-4">
              <h2 id="definitions-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                2. Definitions
              </h2>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>"Account"</strong> means a registered user profile created to access the RevOS platform.</li>
                <li><strong>"Customer Content"</strong> means all text, business metrics, pipeline data, deal qualification records, customer information, and materials uploaded or entered into the Services by you.</li>
                <li><strong>"AI Inputs"</strong> means any data, criteria, prompts, or context you submit to our AI reasoning features.</li>
                <li><strong>"AI Outputs"</strong> means the assessments, deal scores, SWOT analyses, executive critiques, and recommendations generated by our AI models based on your AI Inputs.</li>
                <li><strong>"Services"</strong> means the RevOS commercial revenue operating system, including GTMOS, Lead Qualification, Pipeline Assessment, and related modules.</li>
                <li><strong>"Workspace"</strong> means a digital organizational container within RevOS where your team accesses shared data, intelligence graphs, and revenue modules.</li>
              </ul>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 3 */}
            <section id="eligibility" aria-labelledby="eligibility-heading" className="space-y-4">
              <h2 id="eligibility-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                3. Eligibility and Authority
              </h2>
              <p>
                RevOS is a professional B2B software platform intended for business users, commercial revenue executives, sales managers, and revenue operations teams. You must be at least 18 years of age (or the legal age of majority in your jurisdiction) to register for and use the Services.
              </p>
              <p>
                You represent and warrant that you are not barred from receiving the Services under the laws of applicable jurisdictions (including international trade sanctions and export control regulations) and that your use of the Services complies with all applicable business regulations.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 4 */}
            <section id="account-security" aria-labelledby="account-heading" className="space-y-4">
              <h2 id="account-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                4. Account Registration and Security
              </h2>
              <p>
                To access the commercial intelligence modules, you must register for an Account by providing your full name, business email address, and a secure password. You agree to:
              </p>
              <ul className="list-disc pl-6 space-y-1.5">
                <li>Provide accurate, current, and complete registration information.</li>
                <li>Maintain the confidentiality and security of your login credentials.</li>
                <li>Promptly notify RevOS if you discover or suspect unauthorized access to your Account.</li>
                <li>Remain responsible for all activities conducted under your Account credentials, except where unauthorized access results from our proven failure to implement required technical security controls.</li>
              </ul>
              <p>
                Account sharing across multiple individuals is prohibited. Each user accessing the platform must possess their own unique commercial identity.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 5 */}
            <section id="services-scope" aria-labelledby="services-heading" className="space-y-4">
              <h2 id="services-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                5. RevOS Services and Platform Features
              </h2>
              <p>
                RevOS delivers structured methodologies combined with AI reasoning to assist business users in evaluating commercial revenue operations. Active platform modules include:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2">
                  <div className="font-bold text-text-primary text-base">GTMOS (Go-to-Market OS)</div>
                  <p className="text-xs sm:text-sm">
                    Structured examination of ideal customer profiles (ICP), market segments, value propositions, competitive positioning, and revenue target models.
                  </p>
                </div>
                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2">
                  <div className="font-bold text-text-primary text-base">Lead &amp; Pipeline Qualification</div>
                  <p className="text-xs sm:text-sm">
                    Structured evaluation of Marketing-Qualified Leads (MQL), Sales-Qualified Leads (SQL), and enterprise deal opportunities under proven methodologies including MEDDPICC.
                  </p>
                </div>
                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2">
                  <div className="font-bold text-text-primary text-base">Pipeline Risk Assessment</div>
                  <p className="text-xs sm:text-sm">
                    Identification of opportunity qualification gaps, deal stall indicators, decision authority deficits, and recommended next best sales actions.
                  </p>
                </div>
                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2">
                  <div className="font-bold text-text-primary text-base">AI Reasoning &amp; Syntheses</div>
                  <p className="text-xs sm:text-sm">
                    Contextual AI-generated assessment scores, executive summaries, and SWOT insights to enhance human strategic decision-making.
                  </p>
                </div>
              </div>
              <p className="text-xs sm:text-sm italic">
                RevOS is a continuously evolving cloud platform. We reserve the right to deploy updates, enhance analytical features, optimize data models, or modify non-essential platform interfaces in accordance with these Terms.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 6 */}
            <section id="fees-billing" aria-labelledby="fees-heading" className="space-y-6">
              <h2 id="fees-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                6. Subscription Plans, Account Types, Billing Arrangements, and Fees and Payments
              </h2>

              {/* 6.1 */}
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-text-primary">
                  6.1 Account Categories
                </h3>
                <p>
                  RevOS offers different account categories designed to accommodate individual users, sales professionals, commercial teams, and enterprise organizations.
                </p>
                <p>
                  Depending on the account category, users may access different product functionalities, AI-powered capabilities, usage allowances, data storage facilities, and other services.
                </p>
                <p>RevOS currently provides the following account categories:</p>

                <div className="space-y-4 pt-1">
                  <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                    <h4 className="font-bold text-text-primary text-base">(a) Free Account</h4>
                    <p>
                      A Free Account provides access to selected RevOS functionalities at no subscription charge. It is intended to allow individuals to explore and use the platform&apos;s basic capabilities.
                    </p>
                    <p>
                      Free Accounts are subject to the applicable feature availability, usage quotas, AI consumption allowances, data retention periods, and other limitations established by RevOS.
                    </p>
                    <p>
                      A Free Account does not require a paid subscription or recurring payment. However, access to certain functionalities may require an upgrade to a Paid or Super Paid Account.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                    <h4 className="font-bold text-text-primary text-base">(b) Paid Account</h4>
                    <p>
                      A Paid Account provides access to an enhanced range of RevOS functionalities, tools, and AI-powered capabilities beyond those available under the Free Account.
                    </p>
                    <p>
                      Paid Accounts are intended primarily for individual sales professionals and business users who require additional functionality and usage capacity to support their revenue management and commercial activities.
                    </p>
                    <p>
                      Paid Account subscriptions are available through the payment arrangements described in Section 6.2.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                    <h4 className="font-bold text-text-primary text-base">(c) Super Paid Account</h4>
                    <p>
                      A Super Paid Account provides access to an extended range of RevOS functionalities, advanced analytical capabilities, and premium AI-powered features.
                    </p>
                    <p>
                      It is designed for professional users and commercial leaders who require more extensive capabilities, higher usage allowances, and access to advanced revenue intelligence and business analysis functionalities.
                    </p>
                    <p>
                      Super Paid Account subscriptions are available through the payment arrangements described in Section 6.2.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                    <h4 className="font-bold text-text-primary text-base">(d) Enterprise Account</h4>
                    <p>
                      An Enterprise Account is designed for organizations that intend to deploy RevOS across multiple users, teams, departments, or organizational entities.
                    </p>
                    <p>
                      Enterprise Accounts may include organization-level account administration, centralized user management, organizational data management, hierarchical access controls, enterprise-level usage entitlements, and other capabilities made available under the applicable Enterprise arrangement.
                    </p>
                    <p>
                      Enterprise subscriptions are established through a separate commercial agreement, quotation, order form, or other written arrangement agreed between RevOS and the relevant customer organization.
                    </p>
                    <p>
                      The organization purchasing an Enterprise subscription is responsible for administering its authorized users and ensuring that their access and use of RevOS comply with these Terms of Service and the applicable Enterprise agreement.
                    </p>
                  </div>
                </div>
              </div>

              {/* 6.2 */}
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-text-primary">
                  6.2 Subscription and Payment Arrangements
                </h3>
                <p>
                  Paid and Super Paid Accounts may be purchased through the following payment arrangements, subject to availability and the applicable pricing displayed at the time of purchase.
                </p>

                <div className="space-y-4 pt-1">
                  <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                    <h4 className="font-bold text-text-primary text-base">(a) Monthly Subscription</h4>
                    <p>
                      Customers may purchase a monthly subscription for either a Paid Account or a Super Paid Account.
                    </p>
                    <p>
                      Monthly subscriptions are billed in advance for each monthly billing period and automatically renew at the end of each billing period unless cancelled before the next renewal.
                    </p>
                    <p>
                      The applicable monthly subscription price will be displayed during the purchase process.
                    </p>
                    <p>
                      By completing a monthly subscription purchase, the customer authorizes recurring payments at the applicable subscription price until the subscription is cancelled.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                    <h4 className="font-bold text-text-primary text-base">(b) 12-Month Subscription with Automatic Renewal</h4>
                    <p>
                      Customers may purchase a 12-month subscription at a discounted price compared with the equivalent monthly subscription arrangement.
                    </p>
                    <p>
                      Under this option, the subscription automatically renews for successive 12-month periods at the applicable renewal price unless cancelled before the next renewal date.
                    </p>
                    <p>
                      The applicable 12-month subscription price and renewal conditions will be disclosed during the purchase process.
                    </p>
                    <p>
                      By selecting this arrangement, the customer authorizes recurring payments at the applicable 12-month renewal price until the subscription is cancelled.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                    <h4 className="font-bold text-text-primary text-base">(c) 12-Month Prepaid Subscription with Manual Renewal</h4>
                    <p>
                      Customers may alternatively purchase a 12-month prepaid subscription at a discounted price compared with the equivalent monthly subscription arrangement.
                    </p>
                    <p>
                      Under this option, the customer pays in advance for access to the applicable account category and its associated functionalities for a 12-month period.
                    </p>
                    <p>
                      The prepaid subscription does not automatically renew.
                    </p>
                    <p>
                      Upon expiration, the subscription and associated paid entitlements will expire unless the customer manually purchases a new subscription.
                    </p>
                    <p>
                      Customers wishing to continue using the relevant paid functionalities must complete the renewal purchase before or after expiration, subject to the applicable account and entitlement arrangements.
                    </p>
                  </div>
                </div>
              </div>

              {/* 6.3 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.3 Enterprise Subscription Arrangements
                </h3>
                <p>
                  Enterprise Accounts are subject to separately agreed commercial and subscription arrangements.
                </p>
                <p>
                  Depending on the commercial agreement, Enterprise subscriptions may be structured on a monthly, annual, multi-year, or other mutually agreed contractual basis.
                </p>
                <p>
                  The applicable subscription fees, billing frequency, payment terms, subscription duration, renewal arrangements, authorized user capacity, usage allowances, and included functionalities will be specified in the relevant Enterprise agreement or order form.
                </p>
                <p>
                  Unless otherwise agreed in writing, Enterprise subscriptions will not automatically renew unless the applicable Enterprise agreement expressly provides for automatic renewal.
                </p>
                <p>
                  Enterprise customers are responsible for ensuring that payments are made in accordance with the agreed commercial terms.
                </p>
                <p>
                  Where an Enterprise agreement contains provisions that differ from these general subscription terms, the specific provisions of the applicable Enterprise agreement will prevail to the extent of the inconsistency.
                </p>
              </div>

              {/* 6.4 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.4 Account Registration and Subscription Activation
                </h3>
                <p>
                  Users must register for a RevOS account and complete the applicable account verification procedures before accessing the platform.
                </p>
                <p>
                  Free Account registration and authentication are subject to the registration and verification procedures established by RevOS.
                </p>
                <p>
                  For Paid and Super Paid Accounts, paid subscription entitlements will be activated following confirmation of the applicable payment transaction.
                </p>
                <p>
                  For Enterprise Accounts, account activation and organizational access will be established in accordance with the applicable Enterprise agreement and organizational onboarding procedures.
                </p>
                <p>
                  RevOS reserves the right to verify payment status and account eligibility before activating, upgrading, or continuing access to paid functionalities.
                </p>
              </div>

              {/* 6.5 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.5 Subscription Renewal and Cancellation
                </h3>
                <p>
                  Customers with automatically renewing monthly or 12-month subscriptions may cancel their subscriptions at any time through the available subscription management facilities.
                </p>
                <p>
                  Unless otherwise required by applicable law or expressly agreed otherwise, cancellation will take effect at the end of the current paid subscription period.
                </p>
                <p>Following cancellation:</p>
                <ul className="list-disc pl-6 space-y-1.5">
                  <li>No further recurring subscription payments will be initiated for the cancelled subscription.</li>
                  <li>The customer will normally retain access to the applicable paid functionalities until the end of the current paid subscription period.</li>
                  <li>Upon expiration, the customer&apos;s account will be transitioned to the applicable Free Account status, where available, unless another paid subscription or account arrangement has been activated.</li>
                </ul>
                <p>
                  For 12-month prepaid subscriptions with manual renewal, the subscription will expire automatically at the end of the purchased term unless a new subscription is purchased.
                </p>
                <p>
                  Enterprise subscription cancellation, termination, and renewal will be governed by the applicable Enterprise agreement.
                </p>
              </div>

              {/* 6.6 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.6 Account Upgrades and Downgrades
                </h3>
                <p>
                  Customers may upgrade or change their account category, subject to the availability of the relevant subscription options and the applicable payment arrangements.
                </p>
                <p>
                  An upgrade from Free to Paid or Super Paid, or from Paid to Super Paid, may require payment of the applicable subscription fee.
                </p>
                <p>
                  Changes to subscription categories and billing arrangements will be subject to the applicable checkout process and payment confirmation requirements.
                </p>
                <p>
                  The effective date of an upgrade or downgrade, together with any applicable payment adjustments, will be determined by the relevant subscription management arrangements disclosed to the customer.
                </p>
                <p>
                  For Enterprise Accounts, changes to account scope, authorized users, organizational structure, or subscription entitlements will be subject to the applicable Enterprise agreement and administrative procedures.
                </p>
              </div>

              {/* 6.7 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.7 Subscription Expiration and Account Entitlements
                </h3>
                <p>
                  Access to RevOS functionalities is determined by the account category, active subscription status, and applicable feature entitlements assigned to the account.
                </p>
                <p>
                  Upon expiration, cancellation, non-renewal, or termination of a paid subscription, the customer&apos;s access to paid functionalities and associated usage allowances may be reduced, suspended, or withdrawn.
                </p>
                <p>
                  Where available, the customer&apos;s account may revert to the Free Account category, subject to the applicable Free Account limitations.
                </p>
                <p>
                  For Enterprise Accounts, the continued availability of organizational data, user access, and associated services following subscription expiration or termination will be governed by the applicable Enterprise agreement and RevOS data retention policies.
                </p>
                <p>
                  Customers acknowledge that different account categories may have different limitations regarding AI consumption, usage quotas, data retention, storage capacity, and access to specific functionalities.
                </p>
                <p>
                  The applicable entitlements and usage limitations will be communicated through the RevOS platform, subscription descriptions, or relevant commercial agreements.
                </p>
              </div>

              {/* 6.8 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.8 Changes to Subscription Plans and Pricing
                </h3>
                <p>
                  RevOS reserves the right to introduce new account categories, modify existing subscription plans, adjust feature availability, establish new usage limits, or revise subscription pricing from time to time.
                </p>
                <p>
                  Any changes to subscription pricing will not retrospectively alter payments already completed.
                </p>
                <p>
                  For existing automatically renewing subscriptions, changes to applicable renewal prices will be communicated in advance where required by applicable law or contractual arrangements.
                </p>
                <p>
                  Customers may cancel their subscriptions before the effective date of a revised renewal price if they do not wish to continue under the revised pricing arrangements.
                </p>
                <p>
                  Enterprise subscription pricing and contractual adjustments will be governed by the applicable Enterprise agreement.
                </p>
              </div>

              {/* 6.9 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.9 Payment Processing
                </h3>
                <p>
                  Payments for Paid and Super Paid subscriptions purchased through the RevOS online checkout system are processed by Paddle.com, which acts as the Merchant of Record for applicable transactions.
                </p>
                <p>
                  Paddle is responsible for processing payments, handling applicable transaction taxes, issuing relevant payment documentation, and administering payment-related matters in accordance with its applicable terms and policies.
                </p>
                <p>
                  Enterprise payments may be handled through Paddle or another mutually agreed payment arrangement, as specified in the applicable Enterprise agreement.
                </p>
                <p>
                  Customers agree to comply with the applicable payment terms and conditions associated with their purchases.
                </p>
              </div>

              {/* 6.10 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.10 Account Suspension and Termination
                </h3>
                <p>
                  RevOS reserves the right to suspend or terminate account access in accordance with these Terms of Service where a customer breaches applicable terms, engages in prohibited activities, fails to meet payment obligations, or otherwise creates a material risk to the platform or its users.
                </p>
                <p>
                  For Enterprise Accounts, suspension and termination rights will also be governed by the applicable Enterprise agreement.
                </p>
                <p>
                  Any suspension or termination will be handled in accordance with applicable law and the relevant contractual provisions.
                </p>
              </div>

              {/* 6.11 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.11 Relationship with Other Policies
                </h3>
                <p>
                  All subscriptions, account categories, and payment arrangements are subject to these Terms of Service, the{' '}
                  <Link to="/privacy-policy" className="text-accent hover:underline font-semibold">
                    RevOS Privacy Policy
                  </Link>
                  , the{' '}
                  <Link to="/refund-policy" className="text-accent hover:underline font-semibold">
                    RevOS Refund &amp; Cancellation Policy
                  </Link>
                  , and any additional applicable commercial agreements.
                </p>
                <p>
                  In the event of any inconsistency, mandatory applicable laws will prevail. Specific Enterprise contractual provisions will prevail over these general subscription provisions to the extent expressly agreed and legally permissible.
                </p>
              </div>

              {/* 6.12 */}
              <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                <h3 className="font-bold text-text-primary text-base">
                  6.12 Payment Processing &amp; Merchant of Record
                </h3>
                <p>
                  Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns.
                </p>
              </div>

              {/* 6.13 */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-text-primary">
                  6.13 Usage Quotas and Consumption Limits
                </h3>
                <p>
                  RevOS provides different levels of platform usage capacity, AI processing allowances, and resource entitlements according to the applicable account category, including Free, Paid, Super Paid, and Enterprise Accounts. Each account is subject to specific usage quotas and consumption limits, which may include limits on the number of GTM initiatives or campaigns, leads, opportunities, AI credits, AI requests, data storage, and retention periods. These quotas are established and administered through RevOS&apos;s entitlement management system and may vary depending on the customer&apos;s subscription plan, organizational arrangements, and applicable commercial agreement. Customers are responsible for monitoring their usage and ensuring that their consumption remains within the applicable limits. Where an account reaches its permitted usage limits, RevOS may restrict the relevant functionality or resource consumption until the applicable allowance is reset, additional capacity is authorized, or the account is upgraded. The applicable usage quotas and entitlements are communicated through the RevOS platform, Pricing page, or relevant Enterprise agreement and may be updated from time to time in accordance with these Terms of Service.
                </p>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 7 */}
            <section id="acceptable-use" aria-labelledby="acceptable-heading" className="space-y-4">
              <h2 id="acceptable-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                7. Acceptable Use and Prohibited Activities
              </h2>
              <p>
                You agree to use the Services only for lawful business purposes in compliance with these Terms. You agree <strong>not</strong> to:
              </p>
              <ul className="list-disc pl-6 space-y-2 text-xs sm:text-sm">
                <li>Access or attempt to access non-public areas of the platform, computer systems, or database infrastructure.</li>
                <li>Bypass, disable, or tamper with security controls, authentication mechanisms, or Row Level Security (RLS) policies.</li>
                <li>Reverse engineer, decompile, disassemble, or extract the source code or underlying proprietary algorithms of RevOS.</li>
                <li>Conduct unauthorized automated scraping, systematic data extraction, or bulk query flooding against our edge APIs.</li>
                <li>Resell, sublicense, lease, or distribute the Services to third parties without prior written commercial authorization.</li>
                <li>Upload malicious code, viruses, worms, or software designed to damage or disrupt platform operations.</li>
                <li>Submit misleading, fraudulent, defamatory, or unlawful business records, or violate third-party confidentiality rights.</li>
                <li>Interfere with or disrupt the access of any user, host, or network connected to the Services.</li>
              </ul>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 8 */}
            <section id="customer-content" aria-labelledby="content-heading" className="space-y-4">
              <h2 id="content-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                8. Customer Content and User Responsibilities
              </h2>
              <p>
                <strong>Ownership:</strong> As between you and RevOS, you retain all rights, title, and ownership in and to your Customer Content. RevOS claims no ownership over your proprietary pipeline data, sales notes, or strategic plans.
              </p>
              <p>
                <strong>Limited License to RevOS:</strong> You grant RevOS a worldwide, non-exclusive, royalty-free, limited license to host, store, transfer, display, and process your Customer Content solely as necessary to provide, secure, support, and maintain the Services for you and your authorized team members.
              </p>
              <p>
                <strong>Customer Warranties:</strong> You represent and warrant that you possess all necessary rights, licenses, and statutory authority to submit your Customer Content (including any contact details of prospects or colleagues) to RevOS without violating any third-party privacy, intellectual property, or contractual rights.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 9 */}
            <section id="intellectual-property" aria-labelledby="ip-heading" className="space-y-4">
              <h2 id="ip-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                9. Intellectual Property Rights
              </h2>
              <div className="space-y-3">
                <p>
                  <strong>RevOS Platform IP:</strong> The Services, including the software, source code, user interfaces, branding, logos, proprietary qualification scoring engines, structured frameworks, and documentation, are the exclusive property of Apprevos Technology and its licensors, protected by intellectual property laws.
                </p>
                <p>
                  <strong>Feedback:</strong> If you provide feedback, ideas, or suggestions regarding the platform, RevOS may use that feedback without restriction or obligation of compensation to you.
                </p>
                <p>
                  <strong>AI Outputs:</strong> Subject to your compliance with these Terms, RevOS grants you the right to use, copy, export, and internally distribute the AI Outputs generated for your Account for your internal business and commercial revenue operations.
                </p>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 10 */}
            <section id="ai-limitations" aria-labelledby="ai-lim-heading" className="space-y-4">
              <h2 id="ai-lim-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                10. AI Features, Outputs and Decision-Support Limitations
              </h2>
              <div className="p-5 rounded-2xl border border-accent/30 bg-accent/5 space-y-3">
                <div className="flex items-center gap-2 text-accent font-bold text-base">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                  <span>Important Contractual Disclaimers Regarding AI Analysis</span>
                </div>
                <p className="text-xs sm:text-sm">
                  RevOS utilizes generative artificial intelligence models to assist commercial revenue teams. By using our AI reasoning modules, you acknowledge and agree to the following contractual terms:
                </p>
                <ul className="list-disc pl-6 space-y-2 text-xs sm:text-sm">
                  <li><strong>Probabilistic Nature:</strong> AI outputs are probabilistic assessments. While designed to adhere strictly to enterprise qualification frameworks (e.g. MEDDPICC), outputs may occasionally contain inaccuracies, incomplete conclusions, or assumptions that do not reflect your real-world customer situation.</li>
                  <li><strong>Input Dependency:</strong> The accuracy and validity of deal scores and recommendations depend entirely on the completeness and truthfulness of the evidence and criteria you provide.</li>
                  <li><strong>Human-in-the-Loop Required:</strong> RevOS is an executive decision-support tool. It is not an automated replacement for human commercial discernment. You are responsible for reviewing, testing, and validating all recommendations before making sales, pricing, or strategic investments.</li>
                  <li><strong>No Commercial Guarantees:</strong> RevOS does not guarantee closed sales, win rates, quota attainment, revenue growth, or specific financial results. Commercial success depends on market factors beyond the control of any software platform.</li>
                  <li><strong>No Professional Advisory:</strong> RevOS outputs do not constitute formal legal, accounting, tax, or regulatory advice.</li>
                </ul>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 11 */}
            <section id="confidentiality" aria-labelledby="confidentiality-heading" className="space-y-4">
              <h2 id="confidentiality-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                11. Confidential Information
              </h2>
              <p>
                "<strong>Confidential Information</strong>" means any non-public technical, business, commercial, or strategic data disclosed by one party to the other that is marked as confidential or should reasonably be understood to be confidential.
              </p>
              <p>
                Each party agrees to: (a) protect the other party's Confidential Information with the same degree of care it uses for its own confidential data (and no less than reasonable care); (b) not disclose Confidential Information to any third party except to authorized employees, contractors, and cloud sub-processors who need to know it; and (c) use Confidential Information solely to exercise rights and perform obligations under these Terms.
              </p>
              <p className="text-xs sm:text-sm">
                Confidentiality obligations do not apply to information that is or becomes publicly known without breach, was already known prior to disclosure, or is independently developed without reference to the other party's Confidential Information.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 12 */}
            <section id="privacy-protection" aria-labelledby="privacy-heading" className="space-y-4">
              <h2 id="privacy-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                12. Privacy and Data Protection
              </h2>
              <p>
                We process personal information in accordance with our <Link to="/privacy-policy" className="text-accent hover:underline font-semibold">Privacy Policy</Link> and <Link to="/cookie-policy" className="text-accent hover:underline font-semibold">Cookie Policy</Link>.
              </p>
              <p>
                Where RevOS processes personal data on behalf of an enterprise Customer as a data processor (such as prospect records entered by your sales team), the parties agree to enter into an appropriate Data Processing Agreement (DPA) incorporating standard contractual clauses where required by applicable data protection law.
              </p>
              <p>
                You may review and adjust your browser storage and tracking preferences at any time using our <button type="button" onClick={openPreferences} className="text-accent hover:underline font-semibold inline-flex items-center gap-1"><SlidersHorizontal className="h-3 w-3" />Cookie Settings</button>.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 13 */}
            <section id="availability-changes" aria-labelledby="avail-heading" className="space-y-4">
              <h2 id="avail-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                13. Platform Availability, Maintenance and Changes
              </h2>
              <p>
                RevOS strives to maintain reliable service delivery. However, the Services are provided over cloud infrastructure, and access may occasionally be suspended or restricted for emergency maintenance, software upgrades, or technical issues.
              </p>
              <p>
                Unless explicitly agreed in a separate signed Enterprise Service Level Agreement (SLA), RevOS does not guarantee uninterrupted or error-free platform uptime. We recommend that customers maintain independent backups of critical strategic business information.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 14 */}
            <section id="third-party-services" aria-labelledby="third-heading" className="space-y-4">
              <h2 id="third-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                14. Third-Party Services
              </h2>
              <p>
                RevOS relies on select enterprise infrastructure sub-processors to power its platform, including Supabase Inc. (cloud database &amp; auth), Google Cloud (Cloud Run container delivery &amp; Gemini AI models), and EmailJS (inquiry delivery).
              </p>
              <p>
                Your use of features that interact with third-party providers is subject to the technical availability of those services. While RevOS maintains responsibility for its own software architecture, we are not liable for outages caused by independent upstream telecommunication or third-party cloud failures outside our reasonable control.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 15 */}
            <section id="suspension-termination" aria-labelledby="term-heading" className="space-y-4">
              <h2 id="term-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                15. Suspension and Termination
              </h2>
              <p>
                <strong>Termination by You:</strong> You may terminate these Terms at any time by discontinuing use of the Services and requesting closure of your Account through our <Link to="/about/contact" className="text-accent hover:underline">Contact Portal</Link>.
              </p>
              <p>
                <strong>Suspension or Termination by RevOS:</strong> We may suspend or terminate your access to the Services immediately if: (a) you materially breach these Terms (including acceptable use rules); (b) your use poses a security risk to the platform or other users; (c) required by statutory law or court order; or (d) you fail to cure a non-material breach within thirty (30) days of written notice.
              </p>
              <p>
                <strong>Effect of Termination:</strong> Upon termination, your right to access the Services ceases. We will handle your Customer Content in accordance with our data retention schedule outlined in our Privacy Policy.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 16 */}
            <section id="disclaimers-liability" aria-labelledby="liability-heading" className="space-y-4">
              <h2 id="liability-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                16. Disclaimers and Limitation of Liability
              </h2>
              <div className="space-y-3">
                <p>
                  <strong>Disclaimer of Warranties:</strong> TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SERVICES AND AI OUTPUTS ARE PROVIDED ON AN "AS IS" AND "AS AVAILABLE" BASIS, WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, STATUTORY, OR OTHERWISE, INCLUDING WITHOUT LIMITATION WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT.
                </p>
                <p>
                  <strong>Limitation of Indirect Damages:</strong> IN NO EVENT SHALL REVOS, ITS AFFILIATES, OFFICERS, DIRECTORS, OR LICENSORS BE LIABLE FOR ANY INDIRECT, PUNITIVE, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR EXEMPLARY DAMAGES, INCLUDING LOSS OF PROFITS, LOSS OF REVENUE, GOODWILL, OR BUSINESS INTERRUPTION, ARISING OUT OF OR IN CONNECTION WITH THE SERVICES OR AI OUTPUTS.
                </p>
                <p>
                  <strong>Mandatory Statutory Rights Preserved:</strong> NOTHING IN THESE TERMS SHALL EXCLUDE OR LIMIT LIABILITY FOR: (A) DEATH OR PERSONAL INJURY CAUSED BY NEGLIGENCE; (B) INTENTIONAL MISCONDUCT (VORSATZ) OR GROSS NEGLIGENCE (GROBE FAHRLÄSSIGKEIT); (C) FRAUD OR FRAUDULENT MISREPRESENTATION; OR (D) ANY OTHER LIABILITY THAT CANNOT LAWFULLY BE EXCLUDED OR LIMITED UNDER APPLICABLE MANDATORY STATUTORY LAW.
                </p>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 17 */}
            <section id="governing-law" aria-labelledby="law-heading" className="space-y-4">
              <h2 id="law-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                17. Governing Law and Dispute Resolution
              </h2>
              <p>
                These Terms and any dispute or claim arising out of or in connection with them or their subject matter shall be governed by and construed in accordance with the laws of the jurisdiction of Apprevos Technology’s registered establishment, without giving effect to conflict of law principles.
              </p>
              <p>
                Before initiating formal legal proceedings, the parties agree to make good-faith efforts to resolve any dispute through informal executive consultation by <Link to="/about/contact" className="text-accent hover:underline">online contacting</Link>. If the dispute is not resolved within forty-five (45) days, either party may seek resolution before the competent courts of the platform operator's registered seat.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 18 */}
            <section id="general-terms" aria-labelledby="general-heading" className="space-y-4">
              <h2 id="general-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                18. General Provisions
              </h2>
              <ul className="list-disc pl-6 space-y-2 text-xs sm:text-sm">
                <li><strong>Modifications to Terms:</strong> We may revise these Terms from time to time. When material changes are made, we will update the "Last Updated" date and provide notice through the platform. Your continued use of the Services after updated Terms become effective constitutes agreement.</li>
                <li><strong>Severability:</strong> If any provision of these Terms is found to be invalid or unenforceable, that provision will be enforced to the maximum extent permissible, and the remaining provisions will remain in full force and effect.</li>
                <li><strong>Waiver:</strong> No failure or delay by either party in exercising any right under these Terms shall constitute a waiver of that right.</li>
                <li><strong>Assignment:</strong> You may not assign or transfer these Terms without our prior written consent. RevOS may assign its rights and obligations in connection with a corporate reorganization, merger, or asset sale.</li>
                <li><strong>Entire Agreement:</strong> These Terms, together with the Privacy Policy, Cookie Policy, and any signed Enterprise Order Form, constitute the entire agreement between you and RevOS regarding the Services.</li>
                <li><strong>Contact Information:</strong> For contractual notices or inquiries regarding these Terms, contact us at:
                  <div className="mt-2 p-3.5 rounded-xl border border-border bg-bg-surface font-mono text-xs">
                    Apprevos Technology (RevOS)<br />
                    Attn: Commercial Legal &amp; Compliance<br />
                    {/*Email: paul.zy.wang@hotmail.com<br />*/}
                    Online: /about/contact
                  </div>
                </li>
              </ul>
            </section>

          </main>
        </div>
      </div>
    </div>
  );
}
