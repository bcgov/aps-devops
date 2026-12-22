import { Layout } from "../components/Layout.tsx";
import {
  P2P_ALERTS_TEAMS_URL,
  P2P_DOCS_URL,
  P2P_HOWTO_TEAMS_URL,
  P2P_SUPPORT_PORTAL_URL,
} from "../lib/links.ts";
import type { SessionUser } from "../lib/auth.ts";

interface HelpPageProps {
  currentPath: string;
  user?: SessionUser | null;
}

const inlineLink =
  "text-bc-blue font-semibold underline hover:text-bc-blue-hover rounded-sm";

export function HelpPage({ currentPath, user }: HelpPageProps) {
  return (
    <Layout title="Help" currentPath={currentPath} user={user}>
      <div className="bg-bc-blue text-ink-invert">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <h1 className="text-3xl font-bold mb-2">Help</h1>
          <p className="text-ink-invert-secondary">
            Find information about the SDX Catalogue or get help with P2P.
          </p>
        </div>
      </div>
      <div className="h-1 bg-bc-gold" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 text-ink leading-relaxed">
        <h2 className="text-xl font-bold text-bc-blue mb-4">
          Using the catalogue
        </h2>
        <p className="mb-8">
          The{" "}
          <a href="/about" className={inlineLink}>About the SDX Catalogue</a>{" "}
          page explains what you can find here, including subsystems,
          organizations and trust services.
        </p>

        <h2 className="text-xl font-bold text-bc-blue mb-4">
          P2P documentation
        </h2>
        <p className="mb-8">
          The{" "}
          <a
            href={P2P_DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={inlineLink}
          >
            P2P documentation
          </a>{" "}
          explains how P2P works, how organizations get started and where to
          find technical guides.
        </p>

        <h2 className="text-xl font-bold text-bc-blue mb-4">Get support</h2>
        <div className="space-y-4">
          <p>
            <span className="font-semibold text-ink">Ask a question:</span>{" "}
            B.C. Public Service employees can use the{" "}
            <a
              href={P2P_HOWTO_TEAMS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={inlineLink}
            >
              P2P how-to Teams channel
            </a>{" "}
            for onboarding, registration and general usage questions. Log in
            with your IDIR to join.
          </p>
          <p>
            <span className="font-semibold text-ink">Submit a request:</span>{" "}
            Use the{" "}
            <a
              href={P2P_SUPPORT_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={inlineLink}
            >
              Support Portal
            </a>{" "}
            for technical issues, access requests, security concerns or
            questions that need investigation.
          </p>
          <p>
            <span className="font-semibold text-ink">Get updates:</span>{" "}
            B.C. Public Service employees can follow the{" "}
            <a
              href={P2P_ALERTS_TEAMS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={inlineLink}
            >
              P2P alerts Teams channel
            </a>{" "}
            for maintenance and service updates. Log in with your IDIR to join.
          </p>
        </div>
      </div>
    </Layout>
  );
}
