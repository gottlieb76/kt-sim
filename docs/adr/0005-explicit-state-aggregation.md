# 0005: Exact evaluation with explicit state aggregation

Status: Accepted
Date: 2026-12-18

## Context and goal

In Milestone 1, [Compose experiments](../roadmap.md#next-deliverable--compose-experiments)
needs developer-defined stages with exact, inspectable results. The current
complete-history roll exceeds its 100,000-alternative limit at seven D6s.
The [count calculator](../../src/engine/pool.ts) already uses the probability
tree and merges equivalent states between rolls. It supports 12 dice but discards
individual histories. We want to generalize this capability so both kinds of
experiment use the same composition and evaluation contracts.

This decision changes the scope assumed by [task #22](https://github.com/gottlieb76/kt-sim/issues/22)
and [story #4](https://github.com/gottlieb76/kt-sim/issues/4). It describes
a target architecture. See the [engine documentation](../probability-engine.md)
for current behavior and limits.

## Decision

### Define the experiment before running it

Developers supply an immutable initial state and an ordered sequence of named,
typed stages in TypeScript. Each stage declares its required information, its
output state and one operation. Developers can add, omit or reorder compatible
stages. The evaluator imposes no fixed dice workflow.

Check connections through types and validate known requirements, configuration
and predictable size violations before expansion. Check branch-specific conditions
during execution. Use the same stage identity for provenance, inspection and errors.

### Make equivalence explicit

Each state type defines which facts it retains and how to identify equal states
within a stage. A canonical key must distinguish every observable difference.
For example, a face histogram uses counts in face order. A pool with different
eligibility groups must also distinguish those groups. Keep shared budgets,
recorded choices and upstream values in the key whenever retained.

After each stage, multiply each parent's exact probability by each conditional
successor probability. Sum those products across all parents with the same
successor key. Validate each conditional distribution and the combined result
under [ADR 0003](0003-exact-deterministic-probability-evaluation.md).
A deterministic stage gives its sole successor conditional probability one.

The engine merges equal states using the declared key. Only an explicit operation
may discard distinctions, such as projecting faces to success counts. Its output
type exposes only the retained facts. Reject a subsequent request to reroll ones
if the faces have been discarded. Never keep an arbitrary representative whose
hidden details could influence a later callback. Inferring which facts future
stages can ignore is deferred.

### Group interchangeable dice

For independent fair D6s with interchangeable dice, generate face counts
`c1 … c6` summing to `n` directly. Each histogram has exact probability
`n! / (c1! × … × c6! × 6^n)`. Seven dice have 792 histograms covering
279,936 ordered rolls. Generating every permutation first would defeat the
purpose of this operation.

Apply [ADR 0004](0004-immutable-state-and-single-purpose-stages.md) by including
relevant changes in the group key. For example, an original four and a replacement
four belong to different groups under a once-per-die reroll rule. Selection
records the input revision, policy and target counts by group. Choosing one of
three interchangeable dice deterministically adds no probability factor. Verify
that a same-face replacement changes eligibility even though the face histogram
is unchanged.

### Inspect without changing execution

Expose ordered, named exact distributions for every stage after the whole
experiment succeeds. A summary can group states for display without changing
the next stage's input. Earlier distributions remain inspectable after a
projection, but marginal distributions alone cannot explain which paths led
to a later outcome. Path inspection requires explicitly retained joint history.

Bound generated alternatives per operation, distinct active states per stage,
and total work and retained results across the experiment. Many transitions
can merge into a small result. Check limits before large allocations and during
accumulation. On failure report the stage, reason and corrective action without
partial results, approximation or a silent switch of representation. Set and
test concrete budgets during implementation.

## Alternatives and tradeoffs

- Keeping aggregation inside the fixed calculator avoids migration work but
  leaves other experiments to implement their own merging and validation.
- Always retaining labeled histories simplifies tracing but exceeds current
  limits even for modest pools.
- Automatic analysis of later stages could reduce state further. It would
  require reasoning about arbitrary developer callbacks. Explicit projections
  keep information loss visible and testable.

## Consequences and verification

1. Reconcile #4, #22 and [#5](https://github.com/gottlieb76/kt-sim/issues/5)
   with the accepted scope before implementation. Introduce composition and
   aggregation alongside the working calculator, reusing exact arithmetic and
   existing stage operations where compatible.
2. Verify small grouped experiments against independent ordered enumeration
   at every stage. Check exact mass, nonnegative weights, count invariants,
   stage ordering and immutable earlier results. Test permutations that must
   merge and states differing only in eligibility or shared upstream values
   that must stay separate. Exercise missing facts, stale choices and each limit.
3. Reproduce the calculator through composed stages. Compare exact distributions
   and configuration behavior across its supported 1–12 dice range, including
   reroll policies and boundary cases. Retire the specialized calculator pipeline
   only after parity and workbench integration are verified.
