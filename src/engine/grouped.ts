import { advanceRevision, planned, type Facts } from './planning.ts'
import { Fraction } from './fraction.ts'
import { certain, type Stage, type Weighted } from './probability.ts'

export type GroupSelection = Readonly<{
  policy: 'face'
  face: number
  budget: number
  count: number
  inputRevision: number
  inputKey: string
}>

export type PoolClassification = Readonly<{
  hitTarget: number
  critTarget: number
  hits: number
  misses: number
  crits: number
}>

/** Each six-element histogram is indexed by face minus one. Only originals are eligible. */
export type GroupedPool = Readonly<{
  revision: number
  originals: readonly number[]
  replacements: readonly number[]
  selection?: GroupSelection
  classification?: PoolClassification
}>

export type SelectedPool = GroupedPool & Readonly<{ selection: GroupSelection }>
export type ClassifiedPool = GroupedPool & Readonly<{ classification: PoolClassification }>

function snapshot(revision: number, originals: readonly number[], replacements: readonly number[]): GroupedPool {
  return Object.freeze({
    revision,
    originals: Object.freeze([...originals]),
    replacements: Object.freeze([...replacements]),
  })
}

export function emptyPool(): GroupedPool {
  return snapshot(0, [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0])
}

export function poolKey(state: GroupedPool): string {
  const { selection: s, classification: c } = state
  return JSON.stringify([
    state.revision, state.originals, state.replacements,
    c && [c.hitTarget, c.critTarget, c.misses, c.hits, c.crits],
    s && [s.policy, s.face, s.budget, s.count, s.inputRevision, s.inputKey],
  ])
}

function bounded(value: number, min: number, max: number, label: string) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${label} must be from ${min} to ${max}`)
  }
}

// Extensions carrying context must wrap the pool transition and retain that context in their key.
function checkFields(value: object, allowed: readonly string[]) {
  if (Reflect.ownKeys(value).some(key => typeof key !== 'string' || !allowed.includes(key))) {
    throw new Error('Wrap the pool in a separate record to retain upstream facts')
  }
}

function poolSize(state: GroupedPool, resolving = false): number {
  if (!state || typeof state !== 'object' || !Array.isArray(state.originals) || !Array.isArray(state.replacements)) {
    throw new Error('This stage requires face histograms. Retain the grouped pool or move this stage before projecting to counts.')
  }
  checkFields(state, ['revision', 'originals', 'replacements', 'selection', 'classification'])
  if (state.selection !== undefined && !resolving) throw new Error('Resolve the pending selection first')
  bounded(state.revision, 0, Number.MAX_SAFE_INTEGER - 1, 'Pool revision')
  let size = 0
  for (const counts of [state.originals, state.replacements]) {
    if (!Array.isArray(counts) || counts.length !== 6) throw new Error('Provide six face counts per group')
    for (const count of counts) {
      bounded(count, 0, 12, 'Face count')
      size += count
    }
  }
  bounded(size, 0, 12, 'Pool size')
  if (state.classification !== undefined) {
    const current = state.classification
    checkFields(current, ['hitTarget', 'critTarget', 'hits', 'misses', 'crits'])
    validateThresholds(current.hitTarget, current.critTarget)
    const expected = classify(state, current.hitTarget, current.critTarget)
    if (expected.hits !== current.hits || expected.misses !== current.misses || expected.crits !== current.crits) {
      throw new Error('Stale classification. Classify the current faces again')
    }
  }
  return size
}

function unchangedFaces(input: GroupedPool): GroupedPool {
  const next = snapshot(input.revision + 1, input.originals, input.replacements)
  if (!input.classification) return next
  return Object.freeze({ ...next, classification: Object.freeze({ ...input.classification }) })
}

const factorial = [1n]
for (let n = 1; n <= 12; n++) factorial.push(factorial[n - 1] * BigInt(n))

/** Enumerate compositions of count into six bins, never the ordered rolls. */
function histograms(count: number, makePool: (bins: readonly number[]) => GroupedPool) {
  const outcomes: Weighted<GroupedPool>[] = []
  const bins = [0, 0, 0, 0, 0, 0]
  const denominator = 6n ** BigInt(count)
  function fill(face: number, remaining: number, divisor: bigint) {
    if (face === 5) {
      bins[face] = remaining
      const multiplicity = factorial[count] / (divisor * factorial[remaining])
      outcomes.push({ value: makePool(bins), probability: new Fraction(multiplicity, denominator) })
      return
    }
    for (let n = 0; n <= remaining; n++) {
      bins[face] = n
      fill(face + 1, remaining - n, divisor * factorial[n])
    }
  }
  fill(0, count, 1n)
  return outcomes
}

function add(a: readonly number[], b: readonly number[]) {
  return a.map((n, i) => n + b[i])
}

// Stars and bars: distributing n interchangeable dice over six faces.
function histogramCount(n: number) {
  return (n + 1) * (n + 2) * (n + 3) * (n + 4) * (n + 5) / 120
}

function groupedFacts(prior: Facts | undefined, initial: unknown, replacing = false): Facts {
  if (prior && prior.kind !== 'grouped') throw new Error('Provide grouped dice before this stage')
  const pool = initial as GroupedPool | undefined
  const dice = pool === undefined ? prior?.dice : poolSize(pool, replacing)
  const selected = pool === undefined ? prior?.selected : !!pool.selection
  if (replacing && selected === false) throw new Error('Select eligible dice before rerolling')
  if (!replacing && selected) throw new Error('Resolve the pending selection first')
  return {
    kind: 'grouped', selected: false, dice, alternatives: 1,
    revision: advanceRevision(pool?.revision ?? prior?.revision),
    freshDice: prior?.freshDice, minStates: prior?.minStates,
    originals: pool?.originals ?? prior?.originals, replacementDice: prior?.replacementDice,
  }
}

export function rollPool(count: number): Stage<GroupedPool, GroupedPool> {
  bounded(count, 0, 12, 'Dice count')
  return planned(input => {
    bounded(poolSize(input) + count, 0, 12, 'Pool size')
    if (count === 0) return certain(unchangedFaces(input))
    return histograms(count, bins =>
      snapshot(input.revision + 1, add(input.originals, bins), input.replacements))
  }, (prior, initial) => {
    const facts = groupedFacts(prior, initial)
    const dice = (facts.dice ?? 0) + count
    bounded(dice, 0, 12, 'Pool size')
    const freshDice = (facts.freshDice ?? 0) + count
    return {
      ...facts, dice, alternatives: histogramCount(count), freshDice, minStates: histogramCount(freshDice) * histogramCount(facts.replacementDice ?? 0),
      originals: count === 0 ? facts.originals : undefined,
    }
  }, () => histogramCount(count))
}

/** Select at most budget originals of one face, including none when no die qualifies. */
export function selectGroup(face: number, budget: number): Stage<GroupedPool, SelectedPool> {
  bounded(face, 1, 6, 'Selected face')
  bounded(budget, 0, 12, 'Reroll budget')
  return planned(input => {
    poolSize(input)
    const selection = Object.freeze({
      policy: 'face' as const, face, budget,
      count: Math.min(budget, input.originals[face - 1]),
      inputRevision: input.revision,
      inputKey: poolKey(input),
    })
    return certain(Object.freeze({ ...unchangedFaces(input), selection }))
  }, (prior, initial) => {
    const facts = groupedFacts(prior, initial)
    const selectedCount = budget === 0 ? 0
      : facts.originals && Math.min(budget, facts.originals[face - 1])
    const choice = selectedCount === undefined ? undefined : { face, count: selectedCount }
    return { ...facts, selected: true, choice }
  })
}

function validateSelection(input: SelectedPool) {
  poolSize(input, true)
  const { selection, ...pool } = input
  if (selection) bounded(selection.inputRevision, 0, Number.MAX_SAFE_INTEGER - 1, 'Selection revision')
  if (!selection || selection.policy !== 'face' || selection.inputRevision !== input.revision - 1
    || selection.inputKey !== poolKey({ ...pool, revision: selection.inputRevision })) {
    throw new Error('Missing or stale choice. Select a face again before rerolling')
  }
  checkFields(selection, ['policy', 'face', 'budget', 'count', 'inputRevision', 'inputKey'])
  const { face, count, budget } = selection
  bounded(face, 1, 6, 'Selected face')
  bounded(budget, 0, 12, 'Reroll budget')
  if (count !== Math.min(budget, input.originals[face - 1])) {
    throw new Error('Invalid target count. Select eligible original dice within the budget')
  }
  return selection
}

function remainingOriginals(counts: readonly number[], face: number, count: number) {
  const originals = [...counts]
  originals[face - 1] -= count
  return originals
}

export function rerollGroup(): Stage<SelectedPool, GroupedPool> {
  const size = (input: SelectedPool) => histogramCount(validateSelection(input).count)
  return planned(input => {
    const { face, count } = validateSelection(input)
    const originals = remainingOriginals(input.originals, face, count)
    if (count === 0) return certain(unchangedFaces(input))
    return histograms(count, bins =>
      snapshot(input.revision + 1, originals, add(input.replacements, bins)))
  }, (prior, initial) => {
    const facts = groupedFacts(prior, initial, true)
    const choice = initial === undefined ? prior?.choice : validateSelection(initial as SelectedPool)
    if (!choice) return { kind: 'grouped', selected: false, dice: facts.dice, revision: facts.revision }
    const { face, count } = choice
    if (count === 0) return facts
    // Replacement faces vary, but the original counts change deterministically.
    // Successive replacements share a histogram rather than distinct roll paths.
    const replacementDice = (facts.replacementDice ?? 0) + count
    return {
      ...facts, originals: facts.originals && remainingOriginals(facts.originals, face, count),
      replacementDice, minStates: histogramCount(replacementDice), alternatives: histogramCount(count),
    }
  }, size)
}

function validateThresholds(hitTarget: number, critTarget: number) {
  bounded(hitTarget, 2, 6, 'Hit target')
  bounded(critTarget, 2, 6, 'Crit target')
}

function classify(input: GroupedPool, hitTarget: number, critTarget: number): PoolClassification {
  const classification = { hitTarget, critTarget, misses: 0, hits: 0, crits: 0 }
  add(input.originals, input.replacements).forEach((count, i) => {
    if (i + 1 >= critTarget) classification.crits += count
    else if (i + 1 >= hitTarget) classification.hits += count
    else classification.misses += count
  })
  return Object.freeze(classification)
}

export function classifyPool(hitTarget: number, critTarget: number): Stage<GroupedPool, ClassifiedPool> {
  validateThresholds(hitTarget, critTarget)
  return planned(input => {
    poolSize(input)
    return certain(Object.freeze({
      ...snapshot(input.revision + 1, input.originals, input.replacements),
      classification: classify(input, hitTarget, critTarget),
    }))
  }, (prior, initial) => ({ ...groupedFacts(prior, initial), classified: true }))
}
