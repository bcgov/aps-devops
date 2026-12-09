---
name: solution-proposal
description: Create or revise a one-page PDF solution proposal for a ticket, describing the problem, proposed changes by applicable system component, and deployment approach.
---

# Solution proposal

Produce a concise solution proposal (SP) as an exactly one-page PDF. Write it as a prospective design, even when reconstructing the solution from completed work.

## Inputs and research

- Obtain the primary ticket number and URL, and read its description and relevant discussion. Review linked subtasks, PRs and code as evidence when available.
- Read [the component list](references/components.md). Prefer a more authoritative component inventory supplied by the user or maintained in the project; use its names and boundaries consistently.
- Keep the shared component inventory current as research confirms additions, ownership, paths or responsibility changes. Preserve existing identities; update the shared list rather than a ticket-local copy. Record the evidence and review date, and label proposed components as planned until implementation is verified. Do not invent components from implementation details.
- Map the proposed behavior to each applicable component. Distinguish code changes, configuration changes, migration/reconciliation, and compatibility validation. Do not invent changes simply to fill a component row.
- Resolve conflicting evidence using the latest confirmed design. Briefly identify material unresolved decisions or assumptions; disclose access limitations that affect confidence.

## Required one-page structure

1. **Title and ticket:** a descriptive solution title, primary ticket number with a clickable link, and proposal date.
2. **Solution diagram:** place a compact, readable diagram at the top, immediately below the title/ticket and before the prose. Show the key components and labeled relationships or flow that explain the proposed solution; use the same names as the component table.
3. **Problem and outcome:** the current problem, who or what it affects, and the intended result.
4. **Proposed design:** the key approach, contracts, identity/data flow, and boundaries needed to understand the solution.
5. **Component impacts:** a compact table with component name and proposed changes in point form for every applicable component. Use short, action-oriented bullets, one distinct change per bullet; do not use paragraph summaries in the proposed-changes column. Use separate rows for Portal / provisioner-api, Portal / feeder and Portal / portal when applicable. Include a validation-only or no-change component only when its compatibility matters, and label that impact explicitly.
6. **Deployment and release:** prerequisites, dependency order, configuration, any data migration or reprovisioning, validation gates, cutover and rollback. Tailor these to the actual change.
7. **Scope or decisions:** material exclusions and unresolved decisions, only as needed.
8. **Model attribution:** a small footer or metadata line identifying the AI provider/model used to prepare the SP, the preparation date, and reasoning effort or model version when actually available. Use the runtime's reported identity; never infer a precise model/version or setting. If unavailable, state "Model identifier not exposed" and include the known assistant/provider identity. Attribute additional contributing models only if used and known.

Treat the component table as the organizing framework, not the ticket breakdown. Subtasks and PRs are research inputs: omit their identifiers, links, merge status, CI history and implementation chronology from the proposal. Keep the primary ticket reference. Describe what each component will do, rather than which work item implements it. Do not present a proposal as proof of deployment.

## PDF delivery and verification

- Use the available PDF creation workflow. Save the deliverable as `output/pdf/<TICKET>-solution-proposal.pdf` unless the user specifies another destination; revise the same file for follow-up edits.
- Use readable typography, clear hierarchy and a compact component table. Edit for brevity before reducing font size; keep the document genuinely readable as a one-pager.
- Verify that the PDF contains exactly one page, render it, and visually inspect the final rendering for clipping, overlap and legibility. Confirm the diagram is at the top below the title/ticket, its labels and arrows are legible, and it agrees with the prose and component table. Check the ticket hyperlink and required model attribution.
- Deliver a link to the final PDF with a brief description. Creating the proposal does not authorize posting it to the ticket or publishing it elsewhere.
