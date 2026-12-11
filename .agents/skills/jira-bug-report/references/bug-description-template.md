# Bug description template

Use the headings that are relevant to the defect. `Problem`, `Steps to reproduce`, `Observed
result`, `Expected result`, `Development reproduction`, `Technical impact`, `Impacts to Client`,
and `Acceptance criteria` should normally be present. Omit unused optional sections rather than
leaving empty placeholders.

```markdown
<One sentence linking the observation to a test, release, incident, PR, or date.>

### Problem

<A concise description of the defect and the contract or journey it violates.>

### Environment

- Environment: <DEV / TEST / PROD / local / unknown>
- Observed: <date and time, if relevant>
- Version: <release, image tag, commit, browser, or client version, if known>

### Affected component or endpoint

<Component, page, operation, route, job, or sanitized request.>

### Steps to reproduce

1. <Required setup or precondition.>
2. <Smallest action or request that triggers the defect.>
3. <Where to observe the result.>

### Observed result

<What actually happens. Include a concise exact response, status, log, or screenshot link.>

### Expected result

<What should happen, naming its basis in a contract, test, or stated user journey; include a link
or explanation when available.>

### Development reproduction

- **Status:** <Reproduced / Not reproduced / Not attempted>.
- **Environment:** <DEV environment, release, version, or commit>.
- **Result:** <Exact result from the safe DEV attempt, or why it was not attempted>.
- **Relevant differences:** <Configuration, data, permissions, traffic, or dependencies that may
  explain a different result; use None known or Unknown when appropriate>.

### Technical impact

- <Affected service, contract, downstream component, operational behavior, or engineering risk.>

### Impacts to Client

- **Impacted users or roles:** <Role and affected action, such as API provider, consumer, access
  manager, developer, or operator; use the integration/client type for a non-human flow>.
- **Happy path:** <Impacted / Degraded / Not impacted / Conditional / Unknown> — <the exact
  normal journey step that is affected, or why it is not affected>.
- **Workaround:** <Verified / Unverified / None known> — <steps and limitations, or what still
  needs verification>.
- **Priority signals:** <Supported reach, frequency, availability, data, security, or deadline
  evidence; use Unknown when it has not been established>.

### Evidence

- <Direct links to relevant logs, requests, screenshots, tests, code, contract, or documentation.>
- <Clearly labelled inference, if a likely cause is useful but not confirmed.>

### Related work

- <Related issue, incident, PR, release, or dependency; state the relationship.>

### Acceptance criteria

- <The stated expected behavior is restored for the affected request, action, or journey.>
- <The prior failure has regression coverage when appropriate to the defect and test surface.>
- <Unsupported input fails with the intended, actionable response when applicable.>
- <When a workaround exists, the normal impacted-user journey no longer depends on it.>
```

For an API contract mismatch, show the failing and working media types, parameters, or payload
shapes when they were verified. For a UI defect, identify the page, user role, initiating action,
visible result, and whether refresh, retry, or navigation changes the outcome. For an intermittent
defect, state the observation count and period rather than calling it intermittent without data.
