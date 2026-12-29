# Probability engine

The engine in `src/engine` is independent of React and game rules. It enumerates
finite alternatives using exact, reduced bigint fractions. Decimal conversion
is for display only and may lose precision.

```ts
import { ProbabilityTree, classifyFaces, die, rerollWhen } from './src/engine'

const d6 = die()
const results = ProbabilityTree.from('Initial roll', d6)
  .then('Reroll only 2', rerollWhen(face => face === 2, d6))
  .map('Classify', classifyFaces({
    1: 'miss', 2: 'miss', 3: 'miss', 4: 'hit', 5: 'hit', 6: 'crit',
  }))

results.evaluate(outcome => outcome) // Map: miss 5/12, hit 7/18, crit 7/36
results.probabilityOf(outcome => outcome !== 'miss').toString() // "7/12"
results.branches // Each final value, exact probability, and full stage history
```

Each `then` callback supplies a normalized conditional distribution for its input.
The engine multiplies parent probabilities by conditional probabilities. `map`
is a deterministic stage. `evaluate` adds probabilities sharing a key; use stable
primitive keys for grouping, since Map compares object keys by reference.

A reroll stage replaces selected branches exactly once. A replacement 2 is kept;
another reroll requires another explicit stage. Rerolling only 2 adds 1/12 to the
original 1/2 chance of 4+. Rerolling all misses instead gives 3/4.

Stages may change the state type. To retain several dice or earlier decisions,
return objects containing that state. Keep state objects and stage callbacks
immutable and deterministic; histories retain references, not deep copies.
Use `certain` for deterministic alternatives and `uniform` for equally likely ones.
Weighted distributions can use `Fraction` directly. Negative probabilities,
empty distributions, and distributions not summing exactly to one are rejected.

The tree retains separate paths even when they reach equal values. Enumeration
grows exponentially: a default limit of 100,000 active branches throws rather
than silently approximating. `ProbabilityTree.from` accepts a custom limit as its
third argument. Use grouped stages below when dice are interchangeable.
This engine does not yet implement Kill Team combat resolution.

## Composed experiments with explicit aggregation

`defineExperiment` builds a reusable plan. Each `then` supplies a unique name,
a typed conditional operation and a string key for its output state. Only
`evaluate()` runs the stages. It returns an immutable tuple of named distributions
in declaration order. A failing transition throws with the stage name and
publishes no partial results.

```ts
import {
  classifyPool, defineExperiment, emptyPool, poolKey, rerollGroup,
  rollPool, selectGroup, summarize,
} from './src/engine'

const plan = defineExperiment(emptyPool())
  .then('Roll', rollPool(2), poolKey)
  .then('Select', selectGroup(4, 1), poolKey)
  .then('Replace', rerollGroup(), poolKey)
  .then('Classify', classifyPool(3, 6), poolKey)

const [roll, selection, replacement, final] = plan.evaluate()
const misses = summarize(final.distribution, pool => pool.classification.misses)
misses.get(0)?.toString() // "41/108"
```

Each operation sees one retained state at a time. Equal successor keys combine
across parents by adding exact parent times conditional weights. A key collision
between structurally different snapshots fails. This includes differences in
sharing within a snapshot and enumerable property order. Two fields pointing to one record are distinguishable
from two separate records with equal values. To discard facts, explicitly
return a smaller state in a separate stage. For inspection, `summarize` creates
a separate map and leaves the original distribution intact.

Use deterministic callbacks and keys based on data values. Snapshots copy and
freeze plain records with enumerable string fields, dense arrays and primitive
data, and preserve immutable fractions. Avoid cycles, accessors and class instances.
For extra context, wrap the pool in a record, carry that context through the
transition and include it in the key. Both grouped and complete-history operations
reject extra state fields. The history checks include individual dice, rolls,
interpretations and selections. For example, keep a shared budget alongside
the snapshot in a wrapper and pass only the snapshot to the built-in operation.

`rollPool` generates fair D6 face counts directly (seven dice give 792 states).
Each pool supports 0–12 dice. Separate six-entry histograms track originals
and replacements. `selectGroup(face, budget)` chooses up to the budget from
eligible originals of that face. Resolve the choice before other operations.
Even a same-face replacement loses eligibility. Reclassify after a replacement.
Prior distributions remain available, but grouped states do not retain joint paths.

### Runnable extension and ordering examples

Run `npm run demo` on Node.js 24. The [examples](../src/experiment-examples.ts)
use the public engine exports. One adds a deterministic success-count stage
after classification. That stage explicitly projects away faces. Use
`summarize` for inspection when later stages still need face information.

The ordering example starts with one classified D6. Assigning a miss and then
reclassifying at 3+ succeeds on four of six faces. Reversing those two operations
leaves every face assigned to a miss.

The [verification tests](../src/experiment-examples.test.ts) enumerate ordered
dice and replacement rolls, tally outcomes after each stage, and compare
integer counts with exact fractions by cross multiplication. The enumeration
uses neither the engine's histogram generator nor its aggregation keys.

### Validation and evaluation limits

Call `plan.evaluate()` for the defaults, or pass positive safe integer overrides,
for example `plan.evaluate({ maxTransitions: 5000, maxRetained: 2000 })`.
Each evaluation starts with fresh counters. A limit is inclusive. Raising one
does not raise the others or change the full-history operation limit.

| Option | Default | What consumes it |
| --- | ---: | --- |
| `maxAlternatives` | 100,000 | Entries generated by one operation for one parent, before merging |
| `maxStates` | 100,000 | Distinct positive-weight successor keys across all parents in one stage |
| `maxTransitions` | 250,000 | All generated entries across all stages, including duplicates and zero weights |
| `maxRetained` | 150,000 | Sum of all named result sizes after merging, excluding the initial input |

The first two defaults match the established per-operation and active-branch
ceilings. The cumulative defaults allow one full 100,000-state result plus
50,000 other retained entries, and another 100,000 transitions that merge or
carry zero mass. As a sizing check, rolling 12 D6, selecting up to one 2,
rerolling and classifying retained 6,188, 6,188, 28,028 and 28,028 entries
respectively (68,432 total). These are count limits, not guarantees of browser
responsiveness.

Before expansion, built-in stages check known facts such as pool size, retained
history, pending choices, assignment targets, revision capacity and fixed roll sizes. Two consecutive
one-die rolls generate 6 + 36 transitions. Grouped dice retain 6 + 21 outcomes,
while labeled histories retain 6 + 36. Preflight uses lower bounds where choices
are unknown. During execution, built-ins check branch-specific reroll sizes
before generating replacements. The evaluator checks actual work before merging
and checks capacity before inserting each new state. Failures throw without
returning earlier results, changing representation or approximating probabilities.

When composing a named history operation, use the same name for inspection
and provenance, for example `.then('Attack', rollDice('Attack', 1), key)`.
The plan rejects conflicting names at definition time.

A grouped selection with a zero budget cannot change any faces. Preflight
retains the known number of states through that reroll. For example, a one-die
roll, selection and no-op reroll require 6 + 6 + 6 retained entries. A limit of
17 fails before the roll. When original faces are known, preflight also checks
the actual selected count against the replacement budget. Rerolling removes
a known number of eligible originals even though replacement faces are random.
Replacing one die and then two more produces 56 final replacement histograms,
with 6 × 21 transitions in the second replacement stage.

Use `thenFactory('Hits', () => classifyPool(hit, crit), poolKey)` to label
configuration failures with the stage name. In an ordinary `then` call,
JavaScript evaluates the factory argument before the plan sees its name.

### Extension and security boundary

Only trusted, deterministic TypeScript callbacks are supported. A custom stage
resets preflight knowledge. It must bound its own work and return a standard
array of outcomes with exact `Fraction` weights. The evaluator cannot limit
allocations inside a callback, the size of one state, or elapsed time. Wrapping a
built-in inside an opaque callback also hides its size metadata. Pass built-ins
directly when possible.

Security review for #24 covered malformed weights and distributions, invalid
selection revisions, key collisions, shared nested state and cumulative work.
Regression tests cover those findings. Snapshotting preserves shared subobjects
and rejects cycles. No browser scripts or external configuration imports are
supported.

## Dice pool calculator

`defineCalculator` in `src/application/composed-calculator.ts` defines the
workbench stages for 1–12 D6s using `defineExperiment`. The initial roll
produces face histograms. The initial classification projects them to outcome
and original eligibility counts. Each reroll slot has named selection,
replacement and classification stages, including unused slots. Evaluation
merges equivalent states using explicit keys and retains exact weights.

The page configures dice count, hit and crit thresholds (2+ through 6+), a shared
reroll budget, and an eligibility policy. Crits take priority over ordinary hits.
Success counts include both hits and crits. Reroll budgets are shared across the
pool, not applied to every die. Only original dice are eligible, each at most once.
Policies are misses, only faces showing 2, or non-crits (misses first, then hits).
The face-2 policy applies even when 2 is configured as a hit or crit. Unused
rerolls are skipped. These policies are explicit choices, not an optimal combat strategy.

`poolSummary` calculates expected successes/crits and probabilities of any crit
or all dice succeeding. `Fraction.toPercentage(2)` formats rounded percentage
strings using bigint arithmetic; the exact internal distribution is unchanged.
Run `npm run dev` to see the final results and compact summaries for every
named stage in execution order. Expand any stage in place to page through its
exact states. A worker evaluates the ordered stages once per configuration.
Expanding a stage reuses the completed evaluation.

## Complete-history composition foundation

`src/engine/experiment.ts` adds the bounded snapshot contract from ADR 0004.
This API is separate from the reduced calculator above: it retains stable die IDs,
ordered rolls (face and responsible stage), interpretation history linked to each
roll revision, and recorded selection policies and target IDs. Each operation copies
and freezes its output's nested state. Caller-owned inputs are copied rather than
frozen in place; policy callbacks receive protected snapshots.

```ts
import {
  ProbabilityTree, certain, emptyExperiment, rollDice, selectReroll,
  rerollSelected, classifyDice, assignOutcome,
} from './src/engine'

const rolled = ProbabilityTree.from('Start', certain(emptyExperiment()))
  .then('Roll two', rollDice('Roll two', 2))
const selected = rolled.then('Select misses', selectReroll(
  'Select misses', 'lowest ID failing die at 3+', 1,
  state => state.dice.filter(die => die.face < 3).slice(0, 1).map(die => die.id),
))
const replaced = selected.then('Reroll', rerollSelected('Reroll'))
const classified = replaced.then('Classify', classifyDice('Classify', 3, 6))
const assigned = classified.then('Assign example', state => assignOutcome(
  'Assign example', 'illustrative assignment policy', state.dice[0].id, 'miss',
)(state))
const chance = assigned.probabilityOf(state => state.dice.every(die => die.currentOutcome !== 'miss'))
// Keep rolled/selected/replaced/classified to inspect intermediate snapshots.
```

Selection is deterministic and branch-specific; it adds no random mass. Its budget
is per selection operation, targets are chosen before replacement, and execution
rejects stale selections and already-rerolled dice. Every die can be rerolled at
most once in this foundation. `selectedFace` optionally constrains every target
to the chosen face; it does not imply any named game rule. Arbitrary TypeScript
policies are trusted developer code, not browser-provided scripts.
A configured selection face applies even when a policy returns only target IDs.
A policy that supplies a conflicting face is rejected.

Rerolling invalidates a die's current interpretation while retaining historical
interpretations. Classification and assignment are separate operations. Assignment
requires valid current classifications; it changes no face or roll provenance.
TypeScript distinguishes classified and selected snapshots, while runtime checks
reject missing or discarded information. Adding a custom deterministic stage can
use `map` and existing operations, for example reclassifying with a different
threshold. Callbacks must remain pure and preserve the retained-information contract.

Each roll/reroll operation rejects expansions above 100,000 alternatives before
allocating them, and the enclosing tree separately enforces its active branch limit.
The full-history API therefore cannot enumerate a complete seven-D6 roll under
these limits. The reduced calculator continues to support 12 dice, intentionally
without full histories. A custom tree limit does not raise the per-operation limit.
Reduce dice/targets or use the reduced calculator when its information is sufficient;
no mode silently approximates or truncates results. Full-history stages reject
count-only states rather than inventing lost facts.

The calculator count state retains `eligibleMisses` separately from total eligible
dice. This prevents replacement misses from being selected again while original
hits remain eligible under the non-crits policy. For two dice at 3+/6 with two
non-crits rerolls, the corrected all-success probability is `169/324`.

The evaluation worker reports either the complete set of stage distributions
or an actionable error. The workbench hides results while a new calculation
runs or after a failure. Correcting settings or resetting recovers evaluation.
`src/application/pool-analysis.ts` prepares exact derived views independently
of React. Dependent pools, opposing resolution and deep explanations remain
future work. A future dependent-pool stage must
read each branch's upstream state rather than its expectation. Resolution must
retain the joint state its policy needs; reducing counts cannot recover die histories.

## Composing future operations

| Operation | Responsibility |
| --- | --- |
| Roll | Generate weighted alternatives for the current pool. |
| Select | Record eligible targets and the policy's choice on the current state. |
| Reroll | Validate and consume the recorded choice, then generate replacements. |
| Classify | Interpret current faces using explicit thresholds. |
| Transform or assign | Change or project state deterministically. Declare any facts the output drops. |
| Resolve | A future stage will consume joint opposing states and apply an explicit decision policy. |
| Query | Summarize an existing exact distribution without changing execution state. |

For a dependent roll (#18), retain the count on each upstream branch and use it
as that branch's pool size. A count of zero contributes one empty outcome with
conditional weight one. For opposing resolution (#8), carry both inputs in the
same state when they share upstream randomness. Apply an explicit policy to
that joint state. A product of marginal distributions is valid for independent
pools. These are extension contracts for future work.
