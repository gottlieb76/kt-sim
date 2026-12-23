# Linked backlog

See the [living roadmap](roadmap.md) for milestone outcomes, delivery order,
status, and completion examples. The issues below are evolving idea seeds.
Only Compose experiments (#4 and #5) is refined as the next deliverable.
All original acceptance criteria are retained or explicitly revised for the
code-first direction. Offline use is independently scheduled.

## M1 / Ask and explain — Ask probability questions

GitHub: [#1](https://github.com/gottlieb76/kt-sim/issues/1)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Let users ask exactly N, at least N, or at most N successes, ordinary hits,
crits, or misses, and combine count conditions with AND.

Acceptance criteria:

- [ ] Show exact fractions and rounded percentages for each query at the selected stage.
- [ ] Explain that successes include ordinary hits and crits.
- [ ] Handle impossible and certain events as 0% and 100%.
- [ ] Test boundary conditions and combined conditions against enumerated outcomes.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M1 / Compare and discover — Compare a baseline and variant

GitHub: [#2](https://github.com/gottlieb76/kt-sim/issues/2)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Compare two independently configurable setups and a shared probability question.

Acceptance criteria:

- [ ] Show expected counts and query probabilities side by side.
- [ ] Show absolute probability differences in percentage points.
- [ ] Support copying the baseline into the variant and swapping setups.
- [ ] Identical setups produce zero differences; all differences use exact arithmetic.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M1 / Ask and explain — Explain an outcome's contributing paths

GitHub: [#3](https://github.com/gottlieb76/kt-sim/issues/3)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Show why an outcome has its calculated probability, including original rolls,
reroll decisions, and conditional probabilities.

Acceptance criteria:

- [ ] Select an outcome or query and inspect its contributing probability mass.
- [ ] Distinguish aggregated states from individual paths; do not invent discarded history.
- [ ] Show conditional and cumulative probabilities for supported traced examples.
- [ ] Bound trace expansion and explain limits without freezing the page.
- [ ] Verify displayed contributions sum exactly to the selected result.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## Next / Compose experiments — Define stage and extension contracts

GitHub: [#4](https://github.com/gottlieb76/kt-sim/issues/4)

Milestone 1 — Probability Lab (#14) → Compose experiments → Story #4.

A developer can define, extend and inspect a bounded D6 experiment in TypeScript
without depending on React or game rules. Deliver this story before #5 so the
workbench can rely on one exact contract for composition and inspection.

The [existing engine](probability-engine.md) provides immutable complete-history
operations and a fixed calculator that aggregates counts. Generalize the existing
aggregation capability under [ADR 0004](adr/0004-immutable-state-and-single-purpose-stages.md)
and [ADR 0005](adr/0005-explicit-state-aggregation.md). Individual IDs are optional.
Keep identities and histories where the experiment promises them.

### Acceptance criteria for #4

- [ ] Define an immutable initial state and ordered, named stages in code. Declare inputs, outputs and required facts. Allow compatible stages to be added, omitted or reordered before evaluation.
- [ ] Reject incompatible connections in compile-time tests. Reject known configuration, information and size errors before any expansion. Check branch-dependent choices during evaluation.
- [ ] Publish immutable, ordered exact results for every stage only on success. A summary grouped by hits still permits later selection by face. An explicit projection to counts removes that capability and preserves earlier results. Failures identify the stage, reason and correction without partial results.
- [ ] Demonstrate separate grouped roll, selection, reroll and classification stages. Record policy, input revision and selected counts by group. Rerolling one of two fours into a four leaves only one eligible original. Reject stale choices and invalidate rerolled classifications.
- [ ] Generate the 792 face histograms for seven interchangeable fair D6s directly. Sum exact parent weights times conditional probabilities for equal canonical states. Keep distinct eligibility, shared budgets and required upstream values separate. Only explicit projections discard facts.
- [ ] Bound alternatives per operation per parent, distinct active states per stage, cumulative generated transitions before merging and cumulative retained outcomes across stages. Exercise each boundary and failure independently. Never truncate, approximate or silently switch retention strategies.
- [ ] Publish a runnable example and a pure deterministic extension. Show two valid orders of the same operations with different independently established outcomes. Protect earlier snapshots and nested extension data from mutation.
- [ ] Document roll, select, reroll, classify, transform/assign, resolve and query responsibilities. Explain how #18 uses retained branch counts including zero and how #8 preserves joint inputs and explicit policies. Distinguish shared dependencies from independent pools.
- [ ] Keep existing 1–12 D6 calculator behavior intact. Document the capabilities and limits of each representation. Preserve explicit failures for unsupported complete-history requests.
- [ ] Compare small grouped cases at every stage with independent ordered enumeration or known results. Check reduced bigint fractions, nonnegative normalized conditional and combined distributions, dice counts and required merges and distinctions. Complete the verification tasks below.

### Tasks within #4
See the [delivery evidence](experiment-acceptance.md) for the #26 handoff and independent review status.

These tasks contribute to one release. Start with the contract review and
coordinate composition and validation before editing shared engine files.

| Task | Responsibility and evidence |
| --- | --- |
| [#22](https://github.com/gottlieb76/kt-sim/issues/22) | Engineer and Architect map acceptance gaps, reconcile scope against ADRs 0001–0005 and review the contract before implementation. |
| [#23](https://github.com/gottlieb76/kt-sim/issues/23) | Engineer implements typed composition, explicit aggregation, grouped D6 operations and named results with focused tests. |
| [#24](https://github.com/gottlieb76/kt-sim/issues/24) | Engineer validates the plan and runtime state, sets and tests all four budgets and verifies failure handling. Security reviews inputs, key collisions, immutability and resource use. |
| [#25](https://github.com/gottlieb76/kt-sim/issues/25) | Engineer supplies public examples and independent mathematical checks from #12, including ordering, eligibility and information loss. |
| [#26](https://github.com/gottlieb76/kt-sim/issues/26) | Engineer updates engine documentation and roadmap progress and records typecheck, lint, test and build results. |
| [#27](https://github.com/gottlieb76/kt-sim/issues/27) | Independent tester challenges assumptions, exercises acceptance scenarios on the delivered revision and verifies fixes. Address material findings and explicitly record any remaining security risks for a maintainer decision before acceptance. |

## Next / Compose experiments — Compose code-first experiments and inspect stages

GitHub: [#5](https://github.com/gottlieb76/kt-sim/issues/5)

Milestone 1 — Probability Lab (#14) → Compose experiments → Story #5. Depends on #4.

A calculator user can inspect how each stage changes the odds while keeping
the current settings and exact results. A bounded example may coexist with
the fixed calculator during migration. Completion requires calculator parity
and workbench integration.

### Acceptance criteria for #5

- [ ] Express the calculator through #4's code-defined stages. Preserve configuration behavior and exact distributions at corresponding stages across 1–12 D6s, including threshold extremes, reroll policies and zero and maximum budgets.
- [ ] Let users select named stages and inspect exact distributions. Explain supported limits and retained information. Never imply grouped counts can reconstruct individual paths.
- [ ] Show actionable configuration and limit errors without stale or partial results. A valid correction restores the results.
- [ ] Verify stage selection, accessible labels, keyboard use and responsive layout. Check calculator parity against the existing pipeline and independent small cases. Run typecheck, lint, tests and build.
- [ ] Retire the specialized pipeline only after workbench integration and exact parity are verified. Update documentation and roadmap status.

Automatic inference of equivalent states, visual chain editing, browser-provided
scripts, import/export, save/share and named game rules remain outside these
stories. Dependent pools (#18), opposing resolution (#8), deep explanations
(#3) and worker execution (#11) remain separate work.

## M1 / Ask and explain — Expand statistical summaries

GitHub: [#6](https://github.com/gottlieb76/kt-sim/issues/6)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Make the calculation easier to validate through visible statistical summaries.

Acceptance criteria:

- [ ] Show expected hits, crits, misses, and successes.
- [ ] Provide variance and cumulative probabilities for a selected count.
- [ ] Distinguish expected counts from event probabilities.
- [ ] Derive summaries from the exact distribution and test against known examples.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M1 / Compare and discover — Compare reroll strategies against an objective

GitHub: [#7](https://github.com/gottlieb76/kt-sim/issues/7)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Acceptance criteria:

- [ ] Compare existing policies against maximizing expected successes or expected crits.
- [ ] State the objective, legal choices, shared budget, and once-per-die constraint.
- [ ] Report ties and distinguish an optimal strategy from a fixed heuristic.
- [ ] Check small cases by exhaustive decision enumeration.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M1 / Resolve interacting pools — Resolve interacting pools

GitHub: [#8](https://github.com/gottlieb76/kt-sim/issues/8)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Depends on: [Define stage and extension contracts](https://github.com/gottlieb76/kt-sim/issues/4).

Acceptance criteria:

- [ ] Combine independent pools with explicit resolution operations such as configured cancellation or matching; labels carry no automatic game semantics.
- [ ] Preserve shared dependencies when combining pools derived from the same upstream branch; do not assume their marginals are independent.
- [ ] Retain ordinary and critical outcomes where resolution needs them.
- [ ] Represent player decisions as an explicit policy rather than silently assuming one.
- [ ] Show final distributions and preserve total probability.
- [ ] Validate small cases with independently calculated examples.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M2 / First rules — Implement the first one or two Kill Team rules

GitHub: [#9](https://github.com/gottlieb76/kt-sim/issues/9)

Part of Milestone 2 — First useful Kill Team support (#15).

Depends on: [Resolve interacting pools](https://github.com/gottlieb76/kt-sim/issues/8); [Define stage and extension contracts](https://github.com/gottlieb76/kt-sim/issues/4).

Acceptance criteria:

- [ ] Confirm the target edition/revision and select one or two named rules before implementation.
- [ ] Document each selected rule's behavior and its place in the calculation chain.
- [ ] Implement only those selected rules, with independently checked regression examples.
- [ ] Identify unsupported rules and interactions in the interface and documentation.
- [ ] Track subsequent rules as separate, similarly bounded issues rather than expanding this issue.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M2 / Initial profiles — Add the first Kill Team operative and weapon profiles

GitHub: [#10](https://github.com/gottlieb76/kt-sim/issues/10)

Part of Milestone 2 — First useful Kill Team support (#15).

Depends on: [Implement the first one or two Kill Team rules](https://github.com/gottlieb76/kt-sim/issues/9).

Acceptance criteria:

- [ ] Select the first team and a small set of operatives/weapons before implementation; deliver a second team through a separately bounded batch for Milestone 2.
- [ ] Keep profile data separate from executable rule behavior and the React interface.
- [ ] Allow selecting the supported profiles to populate calculator inputs.
- [ ] Make unsupported profile rules explicit; do not silently present incomplete results as full combat resolution.
- [ ] Record data sources and rules revision, keeping third-party content provenance and licensing distinct from the project's MIT code.
- [ ] Track further teams and profile batches separately.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M1 / Engineering — Engineering: Keep exact evaluation responsive

GitHub: [#11](https://github.com/gottlieb76/kt-sim/issues/11)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Acceptance criteria:

- [ ] Benchmark representative and worst-supported experiments, including dependent and opposing pools.
- [ ] Establish limits for time, memory, and state expansion; introduce worker execution and cancellation before costly experiments reach the workbench.
- [ ] Move expensive evaluation off the UI thread with cancellation and stale-result protection.
- [ ] Preserve exact results through worker serialization.
- [ ] Never silently substitute approximate results or return incomplete distributions.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M1 / Engineering — Engineering: Add independent mathematical verification

GitHub: [#12](https://github.com/gottlieb76/kt-sim/issues/12)

Part of Milestone 1 — Probability Lab: the base engine (#14).

Acceptance criteria:

- [ ] Compare aggregated evaluation against a separate brute-force reference for small cases.
- [ ] Check mass conservation, nonnegative probabilities, and conserved dice counts.
- [ ] Cover threshold extremes, reroll budgets, category overlap, and stage-order cases, branch-dependent pool sizes, zero-result branches, and shared dependencies when combining pools.
- [ ] Use deterministic generated cases and retain regression cases for discovered defects.
- [ ] Run the verification suite in GitHub Actions with type checking, lint, and build.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## Independent / Offline usability — Engineering: Add offline application caching

GitHub: [#13](https://github.com/gottlieb76/kt-sim/issues/13)

Independently scheduled usability idea. Related to #14; not a Milestone 1 completion requirement.

Acceptance criteria:

- [ ] After one successful online load, reopen and use the lab without a network connection.
- [ ] Cache required application assets and bundled data without external runtime dependencies.
- [ ] Handle application updates without combining incompatible asset versions.
- [ ] Avoid clearing existing browser data during application updates.
- [ ] Verify offline reload and recovery after reconnecting.

Roadmap: `docs/roadmap.md`. D6 first; exact arithmetic. Generic experiment export/import and save/share remain deferred.

## M1 / Chain dependent pools — Chain dependent dice pools

GitHub: [#18](https://github.com/gottlieb76/kt-sim/issues/18)

Part of Probability Lab milestone #14. Depends on #4 and #5.

Use a branch's earlier outcome to determine later pool sizes: hit → wound → save. Names carry no automatic game semantics.

Acceptance criteria:
- [ ] Select a retained upstream count as a later pool's dice count, with documented bounds.
- [ ] Treat zero dice as a certain empty result and continue the chain.
- [ ] Preserve branch dependencies; do not replace a random pool size with its expectation or multiply unrelated marginals.
- [ ] Inspect exact distributions at each stage.
- [ ] Verify small chains against independent enumeration, including zero and maximum counts, and conserve total probability.

Idea seed: refine implementation after Compose experiments.

## M1 / Compare and discover — Explain sensitivity to experiment inputs

GitHub: [#19](https://github.com/gottlieb76/kt-sim/issues/19)

Part of Probability Lab milestone #14. Builds on #2 and #6.

Show what changing one raw input does to intermediate and final results—for example, a hit threshold changing from 4+ to 3+.

Acceptance criteria:
- [ ] Show the baseline, changed input, and configured bounds explicitly.
- [ ] Compare exact expected counts and event probabilities at corresponding stages and the final outcome.
- [ ] Display probability differences in percentage points.
- [ ] Keep crit classification and other inputs explicit; do not infer named game-rule behavior from '+1 to hit'.
- [ ] Test unchanged inputs, threshold boundaries, and a dependent chain where a change propagates to later rolls.

Idea seed: refine implementation after baseline comparison.
