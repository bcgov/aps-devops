// Client-only rendering of the real B.C. Design System Footer. The library's
// defaults already provide the correct gov.bc.ca territorial acknowledgment
// and B.C. logo, so only the contact/links content is app-specific. See
// client/AppChrome.tsx for the bundling constraints (no lib/ or pages/
// imports here).
import { Footer, FooterLinks } from "@bcgov/design-system-react-components";

const links = (docsUrl: string) => [
  <a href="https://www.gov.bc.ca/gov/content/home" target="_blank" rel="noopener noreferrer">
    Home
  </a>,
  <a
    href="https://www.gov.bc.ca/gov/content/about-gov-bc-ca"
    target="_blank"
    rel="noopener noreferrer"
  >
    About gov.bc.ca
  </a>,
  <a
    href="https://www.gov.bc.ca/gov/content/home/disclaimer"
    target="_blank"
    rel="noopener noreferrer"
  >
    Disclaimer
  </a>,
  <a href="https://www.gov.bc.ca/gov/content/home/privacy" target="_blank" rel="noopener noreferrer">
    Privacy
  </a>,
  <a
    href="https://www.gov.bc.ca/gov/content/home/accessible-government"
    target="_blank"
    rel="noopener noreferrer"
  >
    Accessibility
  </a>,
  <a
    href={docsUrl}
    target="_blank"
    rel="noopener noreferrer"
  >
    Instructions &amp; Support
  </a>,
];

// buildLabel comes from the server (lib/build-info.ts) through the island's
// data-bcds-props, since this bundle can't read the server's env.
export function AppFooter({ buildLabel, docsUrl }: { buildLabel?: string; docsUrl: string }) {
  return (
    <Footer
      contact={
        <div>
          <p style={{ fontWeight: 700, margin: 0 }}>
            BC Government Peer-to-Peer (P2P)
          </p>
          <p style={{ margin: 0 }}>API Program Services · Connected Services BC</p>
          {buildLabel && (
            <p
              style={{ margin: "0.5rem 0 0", fontSize: "0.75rem" }}
              data-testid="footer-version"
            >
              {buildLabel}
            </p>
          )}
        </div>
      }
      links={<FooterLinks title="More info" links={links(docsUrl)} />}
    />
  );
}
