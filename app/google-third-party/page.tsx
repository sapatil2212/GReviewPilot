import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/site/legal-page";

export const metadata: Metadata = {
  title: "Working With Third-Party Business Profile Management Providers",
  description:
    "How GReviewPilot works with Google Business Profile as an independent third-party platform: permissions, authorization, data use, disconnection and ownership.",
  alternates: { canonical: "/google-third-party" },
  openGraph: {
    title: "GReviewPilot third-party disclosure",
    description:
      "GReviewPilot is an independent platform and is not affiliated with, endorsed by or sponsored by Google LLC.",
  },
};

const ENTITY = "Brightwave Digital Products LLP";
const CONTACT_EMAIL = "contact.greviewpilot@gmail.com";

/**
 * Public third-party disclosure required by Google's Business Profile
 * third-party policy. Linked from the footer, Privacy Policy, Terms and the
 * in-app Google integration page.
 */
export default function GoogleThirdPartyPage() {
  return (
    <LegalPage
      title="Working With Third-Party Business Profile Management Providers"
      intro="What it means to manage a Google Business Profile through GReviewPilot, and the responsibilities that stay with you."
      lastUpdated="2026-12-21"
    >
      <LegalSection id="independent" heading="Our relationship with Google">
        <p>
          GReviewPilot is an independent third-party software platform that
          helps businesses manage their online business presence through
          supported integrations.
        </p>
        <p>
          GReviewPilot is <strong>not affiliated with, endorsed by or sponsored
          by Google LLC</strong>. It is not an official Google product and does
          not guarantee any particular Google ranking, rating, review count or
          business outcome.
        </p>
        <p>
          Google, Google Business Profile and related marks are trademarks of
          Google LLC. References to Google products on this website describe
          the integrations we support and do not imply a partnership or
          certification.
        </p>
        <p>
          Businesses using GReviewPilot remain responsible for ensuring that
          their use of Google services complies with applicable Google policies
          and terms.
        </p>
      </LegalSection>

      <LegalSection id="permissions" heading="Permissions we request and why">
        <p>
          When you connect a Google account, Google shows you the permissions
          before you approve them. We request:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Basic identity</strong> (<code>openid</code>, email and
            profile) — to identify the Google account you connect and show it
            in your workspace. Signing in with Google is separate from
            connecting a Business Profile.
          </li>
          <li>
            <strong>Business Profile management</strong> ({" "}
            <code>https://www.googleapis.com/auth/business.manage</code>) — to
            list the Business Profile accounts and locations you manage, read
            their reviews and performance, and make the changes you ask us to
            make, such as updating business information, publishing posts and
            publishing a response you have approved.
          </li>
        </ul>
        <p>
          We do not ask for your Google password, do not request permissions for
          products you have not chosen to use, and do not use Google data for
          advertising. The full data inventory is in our{" "}
          <Link href="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection id="authorization" heading="Authorization and ownership">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            You must own the Business Profile or have the owner&apos;s
            authorization to manage it before connecting it.
          </li>
          <li>
            Owners keep ownership of their profiles. GReviewPilot does not
            claim profiles on a business&apos;s behalf.
          </li>
          <li>
            If an agency or another third party manages your profile through
            GReviewPilot, the business owner decides whether that party has
            owner, manager or no access.
          </li>
          <li>
            You remain responsible for the accuracy of business information
            and for anything published through your account, including
            responses you approve.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="changes" heading="How connected profiles are managed">
        <p>
          GReviewPilot reads the locations, reviews and performance data
          available to your authorized account so it can show them in your
          workspace. Business information, posts and responses are changed only
          through the actions available to authorized users of your workspace.
          You should review changes made through any third-party tool.
        </p>
        <p>
          Performance reporting identifies Google Business Profile data as
          Google data and does not mix it with other platforms&apos; data in a
          way that misrepresents its source. We do not share one
          customer&apos;s Business Profile data with another customer.
        </p>
      </LegalSection>

      <LegalSection id="fees" heading="Google's service and our fees">
        <p>
          Google Business Profile is a service provided by Google. GReviewPilot
          charges for its own software and does not charge for inserting a
          business into Google or for a Google ranking. Our plan prices are
          shown on the{" "}
          <Link href="/pricing" className="text-primary underline">
            pricing page
          </Link>{" "}
          before you subscribe.
        </p>
      </LegalSection>

      <LegalSection id="disconnect" heading="Disconnecting and revoking access">
        <p>
          You can stop our access at any time:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Inside GReviewPilot:</strong> open <em>Dashboard →
            Integrations → Google</em> and choose <strong>Disconnect</strong>.
            We call Google&apos;s revocation endpoint and delete the stored
            connection and its encrypted tokens.
          </li>
          <li>
            <strong>At Google:</strong> remove GReviewPilot from{" "}
            <a
              href="https://myaccount.google.com/permissions"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              your Google Account permissions
            </a>
            . Our access stops as soon as Google withdraws it.
          </li>
          <li>
            <strong>Delete your data:</strong> follow the{" "}
            <Link href="/data-deletion" className="text-primary underline">
              data deletion instructions
            </Link>{" "}
            to request removal of synced data as well as access.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="end-relationship" heading="Ending a management relationship">
        <p>
          If you are a client of an agency or another provider using
          GReviewPilot, you can ask that provider to stop managing your profile
          and remove its access. If they cannot or will not do so, contact us at{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary underline">
            {CONTACT_EMAIL}
          </a>
          . We will help you regain exclusive control of the connected account
          and remove our access where required.
        </p>
      </LegalSection>

      <LegalSection id="api-changes" heading="Changes to Google services">
        <p>
          Google may change, restrict or discontinue its APIs and policies.
          Related features may change or become unavailable, and GReviewPilot
          cannot guarantee continued access. We will update our documentation
          when that happens.
        </p>
      </LegalSection>

      <LegalSection id="contact" heading="Questions">
        <p>
          {ENTITY}
          <br />
          Pune, Maharashtra, India
          <br />
          Email:{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary underline">
            {CONTACT_EMAIL}
          </a>
        </p>
        <p>
          See also our{" "}
          <Link href="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>
          ,{" "}
          <Link href="/terms" className="text-primary underline">
            Terms &amp; Conditions
          </Link>{" "}
          and{" "}
          <Link href="/data-deletion" className="text-primary underline">
            Data Deletion
          </Link>{" "}
          instructions.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
