import {
  classifyPool, defineExperiment, emptyPool, Fraction, poolKey, rerollGroup,
  rollPool, selectGroup, summarize, type GroupedPool, type StageResult,
} from './engine/index.ts'

function chance(p: Fraction) {
  return `${p} (${p.toPercentage()})`
}

function aggregation() {
  const dice = 7
  const [roll] = defineExperiment(emptyPool())
    .then('Roll', rollPool(dice), poolKey)
    .evaluate()
  const ordered = 6 ** dice
  const states = roll.distribution.length
  const mass = roll.distribution.reduce((sum, entry) => sum.add(entry.probability), new Fraction(0))
  return [
    '1. Group interchangeable dice — 7 D6',
    `${ordered.toLocaleString('en-US')} ordered rolls → ${states} states`,
    `Reduction: ${new Fraction(ordered - states, ordered).toPercentage()}`,
    `Total probability: ${chance(mass)}`,
  ]
}

function composition() {
  const classify = classifyPool(3, 6)
  const stages = defineExperiment(emptyPool())
    .then('Roll', rollPool(4), poolKey)
    .then('Classify', classify, poolKey)
    .then('Select', selectGroup(2, 1), poolKey)
    .then('Reroll', rerollGroup(), poolKey)
    .then('Reclassify', classify, poolKey)
    .evaluate()

  const lines = stages.map(({ name, distribution }) =>
    `${name.padEnd(13)} ${distribution.length} states`)
  for (const stage of [stages[1], stages[4]]) {
    const misses = summarize(stage.distribution, pool => pool.classification.misses)
    lines.push(`${stage.name} — all four succeed: ${chance(misses.get(0)!)}`)
  }
  return [
    '2. Compose stages — 4 D6, hit on 3+, crit on 6, reroll up to one 2',
    ...lines,
  ]
}

function eligibility() {
  const choose = selectGroup(4, 1)
  const [roll, , first, , second] = defineExperiment(emptyPool())
    .then('Initial roll', rollPool(2), poolKey)
    .then('Select first', choose, poolKey)
    .then('First replacement', rerollGroup(), poolKey)
    .then('Select second', choose, poolKey)
    .then('Second replacement', rerollGroup(), poolKey)
    .evaluate()

  function columns(stage: string, originals: number | string, rerolled: number | string, eligible: number | string) {
    return [stage.padEnd(20), String(originals).padStart(9), String(rerolled).padStart(9), String(eligible).padStart(8)].join(' ')
  }

  // Probe eligibility with a budget of two so the budget cannot hide an eligible die.
  function row(stage: StageResult<GroupedPool>) {
    const { value } = stage.distribution.find(({ value: pool }) =>
      pool.originals[3] + pool.replacements[3] === 2)!
    const eligible = selectGroup(4, 2)(value)[0].value.selection.count
    return columns(stage.name, value.originals[3], value.replacements[3], eligible)
  }
  return [
    '3. Track eligibility — start with two fours and follow replacements that also show four',
    columns('Stage', 'Originals', 'Rerolled', 'Eligible'),
    row(roll), row(first), row(second),
  ]
}

export function demo() {
  return [aggregation(), composition(), eligibility()].map(lines => lines.join('\n')).join('\n\n')
}
