---
name: jira-bug-report
description: >-
  Prepare or improve evidence-backed Jira bug descriptions for APS and platform issues,
  including reproducible behavior, expected results, technical impact, acceptance criteria,
  and an Impacts to Client assessment covering workarounds and the happy path. Use when
  asked to draft, refine, create, or update a bug report; do not use for feature requests
  or solution proposals.
---

# Jira bug report

Turn an observed defect into a concise report that another person can reproduce, prioritize,
and verify. Drafting a report does not authorize creating or changing a Jira issue. Perform a
Jira write only when the user explicitly requests it, following the applicable Jira access
instructions and duplicate-checking workflow.

Use [references/bug-description-template.md](references/bug-description-template.md) for the
report shape. Keep sections that help explain the defect; omit optional sections that would
only contain placeholders.

## Establish the evidence

Prefer direct evidence from the failing request, UI, logs, tests, deployed environment, code,
or published contract. Record the environment, date, version or commit when known. Link the
related PR, release, issue, endpoint, or documentation that establishes context.

Separate these clearly:

- **Observed:** reproduced behavior and exact responses, status codes, logs, or screenshots.
- **Expected:** the documented contract or the behavior required for the client journey.
- **Inferred:** a likely cause or scope that has not been confirmed. Label it as an inference.

Do not invent reproduction details, affected populations, frequency, severity, or a workaround.
Use `Unknown`, `Not yet verified`, or `No known workaround` when evidence is unavailable. Remove
tokens, credentials, personal information, internal cookies, and unrelated log data.

## Describe the defect

- Write a symptom-oriented title that distinguishes this bug from related issues. Do not put an
  unconfirmed root cause in the title.
- State the problem in one short paragraph before the detailed evidence.
- Give the smallest deterministic reproduction. Include prerequisites only when they affect the
  result, and use exact inputs or sanitized examples where they matter.
- Preserve the exact observed error or response in a code block when it is concise and safe.
- Explain technical impact separately from client impact. Technical impact can cover contract
  mismatch, affected components, operational risk, or downstream failures.
- Make acceptance criteria observable and testable. Require regression coverage for the failed
  behavior, but avoid prescribing an implementation unless the contract makes it necessary.

## Assess Impacts to Client

Always include an `Impacts to Client` section. It is a prioritization aid, not a restatement of
the technical impact. Address each point explicitly:

1. **Affected clients:** identify the user, consumer, team, integration, or client type and the
   action they are trying to complete.
2. **Happy path:** say `Impacted`, `Degraded`, `Not impacted`, `Conditional`, or `Unknown`, then
   name the normal journey step that is blocked or explain why the normal journey is unaffected.
   If only an alternate or administrative flow fails, say so.
3. **Workaround:** say `Verified`, `Unverified`, or `None known`. For a verified workaround,
   provide the minimum steps and its limitations. Call out when it is undocumented, requires
   privileged/internal access, risks data or configuration drift, or is unsuitable for routine
   clients; the existence of such a workaround does not make the happy path healthy.
4. **Priority signals:** include only supported evidence about reach, frequency, availability,
   data integrity, security, deadlines, or the number of blocked workflows. Do not assign a
   priority solely from speculation.

When a workaround was observed during reproduction, repeat the exact contrasting inputs and
results so another person can verify that it bypasses the failure rather than merely changing
the symptom.

## Final check

Before returning or writing the report, confirm that:

- the reproduction leads to the stated observed result;
- expected behavior has a clear basis;
- happy-path impact and workaround status are explicit;
- technical impact is not being presented as client impact;
- acceptance criteria prove the client-visible defect is resolved; and
- links, code blocks, and evidence are useful and contain no secrets.

If asked to create or update the Jira issue, preserve useful existing content and fields unless
the user asks to replace them. Read the issue back after the write and report the key, summary,
type, status, and material fields that were requested.
