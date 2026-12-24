import { certain, defineExperiment, die, emptyPool, poolKey, rollPool } from '../engine'
import type { Experiment, GroupedPool, StageResult } from '../engine'
import { validatePoolConfig, type PoolConfig, type PoolStage, type PoolState } from '../engine/pool'

type Category = 'misses' | 'hits' | 'crits'
type Selection = Readonly<{ counts: PoolState; target: Category | null }>
type Replacement = Selection & Readonly<{ face: number | null }>
type CalculatorStage = StageResult<GroupedPool | PoolState | Selection | Replacement>

const d6 = die()
const countKey = ({ misses, hits, crits, eligible, eligibleMisses }: PoolState) =>
  `${misses},${hits},${crits},${eligible},${eligibleMisses}`
const selectionKey = ({ counts, target }: Selection) => `${countKey(counts)}:${target}`
const replacementKey = (replacement: Replacement) => `${selectionKey(replacement)}:${replacement.face}`

/** Defines the named calculator stages and their explicit aggregation keys. */
export function defineCalculator(config: PoolConfig) {
  validatePoolConfig(config)
  const { dice, hitTarget, critTarget, rerolls, policy } = config
  const category = (face: number): Category => face >= critTarget ? 'crits' : face >= hitTarget ? 'hits' : 'misses'
  const twos = category(2)

  function classifyOriginals({ originals }: GroupedPool) {
    const counts = { misses: 0, hits: 0, crits: 0, eligible: 0, eligibleMisses: 0 }
    for (const [index, count] of originals.entries()) counts[category(index + 1)] += count

    // Under the face-2 policy, every eligible original belongs to the category of a 2.
    counts.eligible = policy === 'twos' ? originals[1]
      : policy === 'misses' ? counts.misses : counts.misses + counts.hits
    counts.eligibleMisses = policy === 'twos' ? (twos === 'misses' ? counts.eligible : 0) : counts.misses
    return certain<PoolState>(counts)
  }

  function select(counts: PoolState) {
    const target = counts.eligible === 0 ? null
      : policy === 'twos' ? twos : counts.eligibleMisses > 0 ? 'misses' : 'hits'
    return certain<Selection>({ counts, target })
  }

  function replace(selection: Selection) {
    return selection.target === null
      ? certain<Replacement>({ ...selection, face: null })
      : d6.map(({ value, probability }) => ({ value: { ...selection, face: value }, probability }))
  }

  function classifyReplacement({ counts, target, face }: Replacement) {
    if (target === null || face === null) return certain(counts)

    const updated = {
      ...counts,
      eligible: counts.eligible - 1,
      eligibleMisses: counts.eligibleMisses - Number(target === 'misses'),
    }
    updated[target]--
    updated[category(face)]++
    return certain<PoolState>(updated)
  }

  let plan: Experiment<PoolState, readonly CalculatorStage[]> = defineExperiment(emptyPool())
    .then('Roll dice', rollPool(dice), poolKey)
    .then('Initial roll', classifyOriginals, countKey)
  for (let slot = 1; slot <= rerolls; slot++) {
    plan = plan
      .then(`Select for reroll ${slot}`, select, selectionKey)
      .then(`Replace for reroll ${slot}`, replace, replacementKey)
      .then(`After reroll ${slot}`, classifyReplacement, countKey)
  }
  return plan
}

function isCheckpoint(stage: CalculatorStage): stage is PoolStage {
  return 'eligible' in stage.distribution[0].value
}

/** The reduced checkpoints corresponding to the fixed calculator's public results. */
export function calculateComposedPool(config: PoolConfig): readonly PoolStage[] {
  return defineCalculator(config).evaluate().filter(isCheckpoint)
}
