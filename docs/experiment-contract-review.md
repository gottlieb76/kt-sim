# Experiment contract review for #22

Milestone 1 → Compose experiments → [story #4](https://github.com/gottlieb76/kt-sim/issues/4)
→ [task #22](https://github.com/gottlieb76/kt-sim/issues/22). Reviewed 2026-12-19
at `810bab2` against [ADRs 0001–0005](adr/README.md).

The calculator already combines equal states. Developers need the same capability
in a typed experiment whose stages they can inspect without losing information
needed later. This review proposes how to apply [ADR 0005](adr/0005-explicit-state-aggregation.md)
to #4. It records gaps before implementation.

## Acceptance evidence and remaining work

Node 24.22.2 typechecked the baseline and all 31 tests under `src/engine` passed.
These checks cover existing behavior. Each row still needs evidence through
the public experiment API or its documentation.

| #4 criterion | Evidence at review | Remaining acceptance evidence |
| --- | --- | --- |
| Define and compose | [Tree](../src/engine/probability.ts) has typed but eager transitions. [Exports](../src/engine/index.ts) expose individual operations. | #23 builds an experiment without executing stages. #25 runs a public example with compatible reorderings. |
| Validate | [Snapshot tests](../src/engine/experiment.test.ts) reject invalid direct calls at compile time and malformed selections at runtime. | #23 rejects incompatible composed connections. #24 proves an invalid later configuration triggers zero earlier expansions and a stale choice fails on its branch. |
| Inspect | Tree grouping returns exact totals. [Calculator analysis](../src/application/pool-analysis.ts) provides fixed summaries. | #23 exposes all named results on success only. Group by hits for display, then successfully select by face. An explicit count projection must instead reject face selection. |
| Preserve state | [Snapshots](../src/engine/experiment.ts) protect known nested fields and invalidate rerolled interpretations. [Calculator](../src/engine/pool.ts) tracks eligible misses. | #23–25 prove immutable extension state, fixed group selections, same-face replacement ineligibility, reclassification and separation of states with different upstream values. |
| Stay exact and bounded | [Tree tests](../src/engine/probability.test.ts) cover fractions, invalid mass and branch limits. Snapshot tests cover expansion limits. | #24–25 check normalized conditional and merged distributions, exact cross-parent sums and independent failure of each budget below. |
| Demonstrate extension and order | Snapshot tests show assignment followed by reclassification changes hit probability from 0 to 1/2. | #25 compares two valid orders of the same operations through public exports, including a deterministic extension and independent expectations at each stage. |
| Explain future compatibility | [Engine notes](probability-engine.md) outline shared dependencies. | #26 explains roll, select, reroll, classify, transform/assign, resolve and query. #18 consumes a retained per-state count including zero. #8 keeps shared inputs joint and makes policy choices explicit. Only independent inputs use a product of marginals. |
| Preserve calculator | [Pool tests](../src/engine/pool.test.ts) cover small enumerations and 12-dice invariants. [Acceptance tests](../src/engine/acceptance.test.ts) check original-die eligibility. | Keep these green. #26 documents capabilities and limits. Verify full configuration and exact result parity before retiring the fixed pipeline. |
| Verify and document | Existing tests exercise primitives and the fixed calculator separately. | #25 compares small grouped stages with independent ordered enumeration, checking mass, nonnegativity and counts. #26 updates docs and roadmap and runs all project checks. #27 independently evaluates the delivered revision and reviews material findings. |

## Proposed contract for #23 and #24

- **Define.** Start with one immutable typed state of probability one. Appending
  a named stage connects its input to the preceding output without running it.
  Each stage declares required facts, output facts, configuration checks and
  a typed transition. Use one stage identity for errors, provenance and results.
  Retain the output type across each connection. A developer can supply a pure
  deterministic transform yielding one successor of weight one.
- **Evaluate.** Preflight the entire plan, then check data-dependent conditions
  per parent. Reuse exact fractions, distribution validation and compatible
  transitions. The eager tree retains a path per branch and caps branches before
  grouping. Calling its grouping method after expansion cannot implement the
  grouped limit. Accumulate exact parent weight times conditional weight directly
  into the next stage's canonical states. Validate both conditional and combined
  mass. Preserve existing limits on ungrouped operations.
- **Retain.** The output type owns its canonical representation and equality key.
  Equal keys must imply identical observable state. Only explicit projections
  discard facts. Carry required upstream values, eligibility, budgets and selected
  counts by group with the applicable revision. Protect caller-owned nested
  values at the initial, extension and result boundaries. A frozen wrapper alone
  leaves mutable references exposed.
- **Inspect.** Success exposes ordered immutable stage results with a name,
  retained facts and exact weighted outcomes. A typed summary can group those
  outcomes without feeding the summary back into execution. Keep previous results
  independently inspectable after projection. A failure exposes stage, reason
  and remedy only. For example, “Select ones requires faces. Move selection
  before the count projection.” A later failure publishes no earlier results.

### Independent limits

| Budget | Charge and enforce |
| --- | --- |
| Per operation | Count generated alternatives for one parent before merging. Preflight known sizes and check selected target counts before allocating replacements. |
| Active states | Count distinct keys across all parents in the current stage. Check before inserting a new key. Repeated keys still consume work. |
| Total work | Accumulate generated transitions across parents and stages, including duplicates. Reject an oversized expansion before generation when predictable. |
| Retained results | Count stored outcomes across all named results, including earlier stages. Check before retaining them even when each stage fits individually. |

All budgets apply together. Raising one leaves the others intact. #24 sets
concrete defaults and tests exact boundaries and one-over failures using small
overrides. Current 100,000-alternative and default 100,000-branch limits describe
the existing operations and tree. They do not establish safe cumulative budgets.

## Scope and handoff

The PM refinement reconciled #4, #5 and #22–27 with ADR 0005 in the
[linked backlog](probability-lab-backlog.md) and GitHub. #22 remains review-only.
#23 generalizes existing aggregation. A wrapper around the eager tree alone
would reject valid grouped experiments.

- **#4 and #23.** Apply amended [ADR 0004](adr/0004-immutable-state-and-single-purpose-stages.md)
  to the older stable-ID wording. Retain identity and history where promised.
  For interchangeable dice, prove that rerolling one of two fours into a four
  leaves exactly one eligible four. Use a direct fair-D6 histogram roll as
  the first grouped operation. Exercise grouped roll, selection, reroll and
  classification end to end in #4. Seven dice yield 792 states without allocating
  279,936 ordered rolls. A full-history request keeps its existing failure.
- **#24 and Security.** #23 owns composition, results and integration. #24 owns
  validation, budget checks and failure tests against that boundary. Review
  malformed counts, ambiguous keys, stale selections, aliasing, excessive work
  before merging and retained memory. Trusted TypeScript callbacks must be pure
  and bounded. Counters cannot stop arbitrary work inside a callback. Introduce
  no browser scripts, new input channel, persistence or backend.
- **#25–27.** Cover all four budgets. Verify
  both cases where permutations merge and cases where equal faces must remain
  separate. Independent acceptance follows engineering evidence.
- **#5.** The [GitHub story](https://github.com/gottlieb76/kt-sim/issues/5)
  allows a bounded example during migration. #5 owns workbench integration
  and exact 1–12 dice parity before replacement. A demo alone cannot prove parity.

No additional ADR is needed for this contract. Automatic inference of equivalence,
a second evaluator and implementation of future pool rules remain outside this review.
