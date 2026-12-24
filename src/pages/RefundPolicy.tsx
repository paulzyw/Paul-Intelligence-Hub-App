import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Receipt,
  Calendar,
  FileText,
  ShieldCheck,
  CreditCard,
  Clock,
  CheckCircle2,
  AlertCircle,
  Scale,
  Mail,
  Globe,
  ExternalLink,
  RefreshCw,
  Ban,
  ArrowRight
} from 'lucide-react';

export function RefundPolicy() {
  useEffect(() => {
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute(
        'content',
        'Review the RevOS Refund & Cancellation Policy to understand subscription arrangements, refund eligibility, cancellation procedures, Paddle Merchant of Record processing, and statutory consumer rights.'
      );
    }
  }, []);

  const EFFECTIVE_DATE = 'December 23, 2026';
  const LAST_UPDATED = 'December 23, 2026';

  const SECTIONS = [
    { id: 'introduction', title: '1. Introduction' },
    { id: 'payment-processing', title: '2. Payment Processing & Merchant of Record' },
    { id: 'subscription-arrangements', title: '3. Subscription & License Arrangements' },
    { id: 'refund-eligibility', title: '4. Refund Eligibility' },
    { id: 'non-refundable', title: '5. Non-Refundable Circumstances' },
    { id: 'subscription-cancellation', title: '6. Subscription Cancellation' },
    { id: 'statutory-rights', title: '7. Statutory Withdrawal & Consumer Rights' },
    { id: 'how-to-request', title: '8. How to Request a Refund' },
    { id: 'refund-processing', title: '9. Refund Processing' },
    { id: 'refund-effect', title: '10. Effect of an Approved Refund' },
    { id: 'contact-information', title: '11. Contact Information' },
    { id: 'policy-changes', title: '12. Changes to This Policy' }
  ];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary transition-colors duration-300">

      {/* HERO SECTION */}
      <section className="border-b border-border bg-bg-surface/50 py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/10 border border-accent/20 text-accent text-xs font-bold uppercase tracking-wider mb-6">
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Billing &amp; Refunds</span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-text-primary mb-6 leading-tight">
            RevOS Refund &amp; Cancellation Policy
          </h1>

          <p className="text-base sm:text-lg md:text-xl text-text-secondary max-w-3xl leading-relaxed mb-6">
            This Refund &amp; Cancellation Policy explains the circumstances under which customers may request refunds, cancel subscriptions, or exercise applicable withdrawal rights when purchasing or using RevOS services.
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-text-secondary pt-2 border-t border-border/60">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>Effective Date: <strong>{EFFECTIVE_DATE}</strong></span>
            </div>
            <span className="hidden sm:inline text-border">•</span>
            <div>Last Updated: <strong>{LAST_UPDATED}</strong></div>
            <span className="hidden sm:inline text-border">•</span>
            <div>Policy Version: <strong>1.0</strong></div>
            <span className="hidden sm:inline text-border">•</span>
            <Link to="/terms-of-service" className="text-accent hover:underline font-semibold flex items-center gap-1">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Terms of Service</span>
            </Link>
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
              Contents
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
            <section id="introduction" aria-labelledby="intro-heading" className="space-y-4">
              <h2 id="intro-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                1. Introduction
              </h2>
              <p>Welcome to <strong>RevOS</strong>.</p>
              <p>
                This Refund &amp; Cancellation Policy explains the circumstances under which customers may request refunds, cancel subscriptions, or exercise applicable withdrawal rights when purchasing or using RevOS services.
              </p>
              <p>
                RevOS is an AI-native Revenue Operating System designed to help sales professionals, commercial teams, and organizations improve revenue performance through structured methodologies, business intelligence, and AI-powered reasoning.
              </p>
              <p>
                We aim to provide transparent purchasing arrangements and a fair approach to handling customer refund and cancellation requests.
              </p>
              <p>
                By purchasing a paid RevOS plan or service, you acknowledge that you have reviewed and understood this policy.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 2 */}
            <section id="payment-processing" aria-labelledby="payment-heading" className="space-y-4">
              <h2 id="payment-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                2. Payment Processing and Merchant of Record
              </h2>
              <p>
                RevOS uses <strong>Paddle</strong> as its payment processing and Merchant of Record provider.
              </p>
              <p>
                Paddle acts as the authorized reseller and Merchant of Record for purchases made through our checkout system. Accordingly, Paddle handles payment processing, applicable transaction taxes, billing documentation, and the administration of refunds.
              </p>
              <p>Purchases made through Paddle are subject to:</p>
              <ul className="list-disc pl-6 space-y-1.5">
                <li>Paddle Buyer Terms and Conditions.</li>
                <li>Paddle Refund Policy.</li>
                <li>Applicable consumer protection and digital commerce laws.</li>
              </ul>
              <p>
                RevOS provides the software platform, account access, product functionality, and customer support relating to the use of its services.
              </p>
              <p>
                For refund requests relating to purchases processed through Paddle, customers should use Paddle&apos;s designated buyer support channels.
              </p>

              <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-3 text-xs sm:text-sm">
                <div className="font-bold text-text-primary flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>Official Paddle Resources</span>
                </div>
                <ul className="space-y-2">
                  <li>
                    <a
                      href="https://www.paddle.com/legal/buyer-terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline inline-flex items-center gap-1.5 break-all"
                    >
                      <span>https://www.paddle.com/legal/buyer-terms</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://www.paddle.com/legal/refund-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline inline-flex items-center gap-1.5 break-all"
                    >
                      <span>https://www.paddle.com/legal/refund-policy</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://paddle.net"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline inline-flex items-center gap-1.5 break-all"
                    >
                      <span>https://paddle.net</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  </li>
                </ul>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 3 */}
            <section id="subscription-arrangements" aria-labelledby="subscriptions-heading" className="space-y-6">
              <h2 id="subscriptions-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                3. Subscription and License Arrangements
              </h2>
              <p>
                RevOS offers different account plans and payment arrangements, which may include:
              </p>

              <div className="space-y-4">
                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2.5">
                  <h3 className="font-bold text-text-primary text-base flex items-center gap-2">
                    <RefreshCw className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>3.1 Monthly Subscription</span>
                  </h3>
                  <p className="text-xs sm:text-sm">
                    Customers purchasing a monthly subscription authorize recurring payments at the applicable monthly subscription price.
                  </p>
                  <p className="text-xs sm:text-sm">
                    The subscription automatically renews at the end of each monthly billing period unless cancelled before the next renewal.
                  </p>
                  <p className="text-xs sm:text-sm">
                    Customers may cancel their subscription at any time through the available subscription management facilities.
                  </p>
                  <p className="text-xs sm:text-sm">
                    Cancellation prevents future automatic renewals but does not normally terminate access immediately.
                  </p>
                  <p className="text-xs sm:text-sm">
                    Customers retain access to their paid subscription features until the end of the billing period already paid for.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2.5">
                  <h3 className="font-bold text-text-primary text-base flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>3.2 12-Month Subscription</span>
                  </h3>
                  <p className="text-xs sm:text-sm">
                    Customers may purchase a 12-month subscription at a discounted price compared with the equivalent monthly subscription arrangement.
                  </p>
                  <p className="text-xs sm:text-sm">
                    Depending on the option selected during checkout, the subscription may:
                  </p>
                  <ul className="list-disc pl-6 space-y-1 text-xs sm:text-sm">
                    <li>Automatically renew for another 12-month period; or</li>
                    <li>Expire at the end of the current 12-month period without automatic renewal.</li>
                  </ul>
                  <p className="text-xs sm:text-sm">
                    For subscriptions with automatic renewal enabled, customers may cancel future renewals before the next renewal date.
                  </p>
                  <p className="text-xs sm:text-sm">
                    For subscriptions with manual renewal, customers must complete a new purchase if they wish to continue using the paid subscription after expiration.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2.5">
                  <h3 className="font-bold text-text-primary text-base flex items-center gap-2">
                    <FileText className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>3.3 Prepaid Term Licenses</span>
                  </h3>
                  <p className="text-xs sm:text-sm">
                    Where RevOS offers prepaid term licenses, customers pay in advance for access to the applicable services for the selected license period.
                  </p>
                  <p className="text-xs sm:text-sm">
                    The license expires at the end of the purchased term unless a new license is purchased.
                  </p>
                  <p className="text-xs sm:text-sm">
                    A prepaid license does not automatically renew unless the applicable purchase arrangement explicitly provides for automatic renewal.
                  </p>
                </div>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 4 */}
            <section id="refund-eligibility" aria-labelledby="eligibility-heading" className="space-y-6">
              <h2 id="eligibility-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                4. Refund Eligibility
              </h2>
              <p>
                Refund requests are handled in accordance with Paddle&apos;s Refund Policy and applicable statutory consumer protection rights.
              </p>
              <p>
                Unless otherwise required by applicable law, submitting a refund request does not automatically guarantee approval.
              </p>
              <p>
                Paddle may consider refund requests on a case-by-case basis, taking into account the applicable transaction terms, the nature of the purchased service, usage, and the reason for the request.
              </p>

              <div className="space-y-4">
                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2">
                  <h3 className="font-bold text-text-primary text-base flex items-center gap-2">
                    <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>4.1 Refund Requests Within 14 Days</span>
                  </h3>
                  <p className="text-xs sm:text-sm">
                    Customers may submit refund requests within 14 days of the relevant transaction date for consideration under Paddle&apos;s discretionary refund policy.
                  </p>
                  <p className="text-xs sm:text-sm">
                    For subscription renewals, the relevant transaction date is generally the date of the latest renewal payment.
                  </p>
                  <p className="text-xs sm:text-sm">
                    Approval is subject to Paddle&apos;s review and applicable legal requirements.
                  </p>
                  <p className="text-xs sm:text-sm">
                    This provision does not restrict any statutory withdrawal or refund rights available under applicable consumer protection laws.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2">
                  <h3 className="font-bold text-text-primary text-base flex items-center gap-2">
                    <Scale className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>4.2 Refund Requests After 14 Days</span>
                  </h3>
                  <p className="text-xs sm:text-sm">
                    Refund requests submitted after the applicable discretionary refund period may not qualify for a refund.
                  </p>
                  <p className="text-xs sm:text-sm">
                    However, customers retain any mandatory statutory rights and remedies available under applicable laws, including rights relating to services that are defective, not delivered, or materially inconsistent with their description.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2">
                  <h3 className="font-bold text-text-primary text-base flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>4.3 Technical Issues and Service Availability</span>
                  </h3>
                  <p className="text-xs sm:text-sm">
                    If a customer experiences significant technical issues that prevent access to or materially impair the use of RevOS services, we encourage the customer to contact our support team.
                  </p>
                  <p className="text-xs sm:text-sm">
                    We will make reasonable efforts to investigate and resolve the issue.
                  </p>
                  <p className="text-xs sm:text-sm">
                    Where a material service failure cannot be reasonably resolved, customers may request a refund review through Paddle, subject to applicable terms and legal requirements.
                  </p>
                </div>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 5 */}
            <section id="non-refundable" aria-labelledby="non-refundable-heading" className="space-y-4">
              <h2 id="non-refundable-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                5. Non-Refundable Circumstances
              </h2>
              <p>
                Except where required by applicable law or otherwise approved under Paddle&apos;s Refund Policy, refunds will generally not be provided in the following circumstances:
              </p>
              <ul className="list-disc pl-6 space-y-1.5">
                <li>The customer changes their mind after purchasing a service outside the applicable refund or withdrawal rights.</li>
                <li>The customer does not use the purchased services during the subscription or license period.</li>
                <li>The customer fails to cancel an automatically renewing subscription before its renewal date.</li>
                <li>The customer no longer requires the services or decides to discontinue using RevOS.</li>
                <li>The customer has not fully utilized the features, AI credits, or other usage allowances included in the purchased plan.</li>
                <li>The customer experiences dissatisfaction resulting from expectations that are inconsistent with the product descriptions and capabilities communicated before purchase.</li>
              </ul>
              <p className="text-xs sm:text-sm italic text-text-secondary">
                Nothing in this section limits mandatory consumer rights or remedies under applicable law.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 6 */}
            <section id="subscription-cancellation" aria-labelledby="cancellation-heading" className="space-y-4">
              <h2 id="cancellation-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                6. Subscription Cancellation
              </h2>
              <p>
                Customers may cancel their recurring subscriptions at any time.
              </p>
              <p>
                Cancellation requests can be submitted through the subscription management facilities provided by Paddle or through the subscription management interface made available within RevOS, where applicable.
              </p>
              <p>Upon successful cancellation:</p>
              <ul className="list-disc pl-6 space-y-1.5">
                <li>No further recurring subscription charges will be initiated for the cancelled subscription.</li>
                <li>Access to paid features will normally continue until the end of the current paid subscription period.</li>
                <li>After expiration, the account will transition to the applicable Free plan or another available account status, subject to RevOS account and entitlement rules.</li>
              </ul>
              <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                <div className="font-bold text-text-primary flex items-center gap-2">
                  <Ban className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>Important Distinction Between Cancellation and Refund</span>
                </div>
                <p>
                  Cancellation of a subscription is separate from a refund request. Cancelling a subscription does not automatically generate a refund for payments already made.
                </p>
              </div>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 7 */}
            <section id="statutory-rights" aria-labelledby="statutory-heading" className="space-y-4">
              <h2 id="statutory-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                7. Statutory Withdrawal and Consumer Protection Rights
              </h2>
              <p>
                RevOS respects applicable consumer protection laws and statutory withdrawal rights.
              </p>
              <p>
                Depending on the customer&apos;s country of residence and the nature of the purchased product or service, customers may have statutory rights to withdraw from a purchase or request a refund within a legally specified period.
              </p>
              <p>
                For example, consumers in the European Union, European Economic Area, Switzerland, and the United Kingdom may benefit from statutory withdrawal protections, subject to applicable conditions and exceptions.
              </p>
              <p>
                For digital services and digital content, certain withdrawal rights may be affected when the customer expressly requests immediate performance or access and provides the legally required acknowledgment or consent.
              </p>
              <p>
                Any such arrangements will be presented through the applicable checkout process where required.
              </p>
              <p>
                Nothing in this policy excludes, restricts, or overrides any mandatory consumer rights that cannot legally be excluded or restricted.
              </p>
              <p>
                Where applicable law provides customers with greater protection than this policy, the applicable legal requirements will prevail.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 8 */}
            <section id="how-to-request" aria-labelledby="request-heading" className="space-y-4">
              <h2 id="request-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                8. How to Request a Refund
              </h2>
              <p>
                For purchases processed through Paddle, customers should submit refund requests through Paddle&apos;s official buyer support facilities.
              </p>

              <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2 text-xs sm:text-sm">
                <div className="font-bold text-text-primary">Paddle Buyer Support</div>
                <a
                  href="https://paddle.net"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline inline-flex items-center gap-1.5 font-semibold"
                >
                  <span>https://paddle.net</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>

              <p>Customers should provide the following information when submitting a request:</p>
              <ul className="list-disc pl-6 space-y-1.5">
                <li>Email address associated with the purchase.</li>
                <li>Transaction or order reference, if available.</li>
                <li>Date of purchase or subscription renewal.</li>
                <li>RevOS account email address, if different from the purchasing email.</li>
                <li>A brief explanation of the refund request.</li>
              </ul>
              <p>
                Paddle will review and process eligible refund requests in accordance with its policies and applicable laws.
              </p>
              <p>
                Customers may also contact RevOS support if they need assistance identifying their transaction or understanding the refund process.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 9 */}
            <section id="refund-processing" aria-labelledby="processing-heading" className="space-y-4">
              <h2 id="processing-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                9. Refund Processing
              </h2>
              <p>
                Where a refund is approved, Paddle will generally return the applicable amount to the original payment method used for the transaction.
              </p>
              <p>
                The time required for the refund to appear in the customer&apos;s account may depend on the payment method, financial institution, and payment provider.
              </p>
              <p>
                Any applicable refund processing will be administered by Paddle.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 10 */}
            <section id="refund-effect" aria-labelledby="effect-heading" className="space-y-4">
              <h2 id="effect-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                10. Effect of an Approved Refund
              </h2>
              <p>Upon approval and processing of a refund for a RevOS purchase:</p>
              <ul className="list-disc pl-6 space-y-1.5">
                <li>The corresponding paid subscription or license may be cancelled.</li>
                <li>Access to the associated paid features may be suspended or terminated.</li>
                <li>Any unused entitlements associated with the refunded purchase may be withdrawn.</li>
                <li>The customer&apos;s account may be returned to the applicable Free plan, where available.</li>
              </ul>
              <p>
                Customers should be aware that refund approval may affect their access to RevOS services and associated account entitlements.
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 11 */}
            <section id="contact-information" aria-labelledby="contact-heading" className="space-y-4">
              <h2 id="contact-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                11. Contact Information
              </h2>
              <p>
                For questions concerning RevOS services, account access, product functionality, or technical support, please contact:
              </p>

              <div className="p-5 rounded-2xl border border-border bg-bg-surface space-y-2.5 text-xs sm:text-sm">
                <div className="font-bold text-text-primary">RevOS Customer Support</div>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                  <span>
                    Email:{' '}
                    <a href="mailto:support@apprevos.com" className="text-accent hover:underline font-medium">
                      support@apprevos.com
                    </a>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                  <span>
                    Website:{' '}
                    <a
                      href="https://www.apprevos.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline font-medium inline-flex items-center gap-1"
                    >
                      <span>www.apprevos.com</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </span>
                </div>
              </div>

              <p>
                For payment-related questions, transaction disputes, and refund requests, customers may also contact Paddle directly through:{' '}
                <a
                  href="https://paddle.net"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline font-semibold inline-flex items-center gap-1"
                >
                  <span>https://paddle.net</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </p>
            </section>

            <hr className="border-border/60" />

            {/* SECTION 12 */}
            <section id="policy-changes" aria-labelledby="changes-heading" className="space-y-4">
              <h2 id="changes-heading" className="text-2xl font-bold tracking-tight text-text-primary">
                12. Changes to This Policy
              </h2>
              <p>
                RevOS reserves the right to update or modify this Refund &amp; Cancellation Policy from time to time.
              </p>
              <p>
                Any updated version will be published on this page with a revised Last Updated date.
              </p>
              <p>
                The version applicable to a particular purchase will be determined in accordance with applicable law and the relevant contractual terms.
              </p>
              <p>We encourage customers to review this policy periodically.</p>

              <div className="pt-4 border-t border-border/60 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-text-primary">
                  <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>RevOS — Trust Through Methodology.</span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
                  <Link to="/terms-of-service" className="text-accent hover:underline flex items-center gap-1">
                    <span>Terms of Service</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <Link to="/privacy-policy" className="text-accent hover:underline flex items-center gap-1">
                    <span>Privacy Policy</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <Link to="/cookie-policy" className="text-accent hover:underline flex items-center gap-1">
                    <span>Cookie Policy</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </section>

          </main>
        </div>
      </div>
    </div>
  );
}
