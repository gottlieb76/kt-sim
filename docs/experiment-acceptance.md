# Story #4 delivery evidence

[Contract review](experiment-contract-review.md) · [Acceptance criteria](probability-lab-backlog.md#acceptance-criteria-for-4) · [Engine guide](probability-engine.md)

## Engineering evidence

| Criterion | Evidence |
| --- | --- |
| Define and compose | [Composition tests](../src/engine/composition.test.ts) exercise deferred execution and typed results. [Public examples](../src/experiment-examples.ts) reorder compatible operations. |
| Validate | [Grouped composition](../src/engine/grouped-composition.test.ts) checks incompatible types. [Preflight](../src/engine/preflight.test.ts) and [history validation](../src/engine/history-preflight.test.ts) distinguish predictable and runtime failures. |
| Inspect | [Composition tests](../src/engine/composition.test.ts) check immutable named results and late failure. [Grouped composition](../src/engine/grouped-composition.test.ts) distinguishes display grouping from projection. |
| Preserve state | [Grouped operations](../src/engine/grouped.test.ts) check provenance of selections, stale choices and replacement eligibility. [Review regressions](../src/engine/review-regressions.test.ts) check configured faces and observable property order. |
| Stay exact and bounded | [Budget acceptance tests](../src/engine/limits.acceptance.test.ts) check each limit at capacity and one short, including work before merging. [Composition acceptance tests](../src/engine/composition.acceptance.test.ts) check conditional weights and cross-parent merges. |
| Demonstrate extension and order | The [demo](../scripts/demo.ts) runs a pure count projection and two compatible orders yielding 2/3 and 0. [Example tests](../src/experiment-examples.test.ts) check those results independently. |
| Explain future compatibility | The [engine guide](probability-engine.md#composing-future-operations) describes operation responsibilities, zero-size dependent pools and joint inputs. |
| Preserve the calculator | [Calculator regressions](../src/engine/pool.test.ts) include 12-dice coverage. The legacy calculator stays in place until workbench integration and exact parity in #5. |
| Verify and document | [Example tests](../src/experiment-examples.test.ts) compare all five stages in 54 small cases and every seven-dice histogram weight against ordered enumeration. The oracle uses independent counts and bigint cross multiplication. |

Architecture review for #24 verified the fixes for shared references, history
fields, stage identity and successive reroll preflight. Security review found no
material issues within the trusted TypeScript boundary after fixes. Outcome
budgets leave callback execution time and state size to trusted developers.
Tester follow-up verified reroll face constraints, property order and revision
preflight. These reviews cover the merged #24 work. Final story acceptance
depends on independent evaluation of this branch.

Node 24.22.2 passed typecheck, lint, all 157 tests, production build and the
terminal demo on the #26 handoff. The PR workflow runs Vitest. Type-only
connection assertions were verified separately through local typecheck.

## Independent #27 evaluation

The independent tester recommends accepting #4 on this branch. The
[story acceptance tests](../src/engine/story-acceptance.test.ts) exercise
successive replacements, branch-specific budgets, the existing calculator
and runtime rejection after a projection.

| Criterion | Independent evaluation |
| --- | --- |
| Define and compose | Ran the public plan and demo. An independent count recurrence matched all 792 seven-dice weights. |
| Validate | Verified negative type checks, predictable preflight, stale choices and classifications, and runtime projection errors. |
| Inspect | Verified ordered immutable results, independent summaries and late failure behavior. |
| Preserve state | Checked selection counts and revisions, two same-face targets across successive rerolls, and retained upstream budgets. |
| Stay exact and bounded | Exercised all four limits at capacity and one short, including 4,096 transitions merging into one state. Two replacement dice had miss-count probabilities 4/9, 4/9 and 1/9. |
| Demonstrate extension and order | Verified the deterministic projection and 2/3 versus 0 ordering. Checked full rerolls of twos against a binomial model for one through four dice. |
| Explain future compatibility | Verified coverage of operation responsibilities, zero-sized dependent pools and joint inputs. |
| Preserve the calculator | Verified all pool sizes from 1 to 12 against the independent all-success probability (3/4)^n for full miss rerolls at 4+. |
| Verify and document | Reran typecheck, lint, all 161 tests, build, demo and whitespace checks after the fix. |

The tester reproduced a medium-severity diagnostic gap where selecting by face
after a scalar or record count projection gave a misleading error. The regression
failed before the fix. The grouped operation now explains that it needs face
histograms and how to reorder the plan. The tester independently verified both
inputs after the fix and found no remaining material issues.
