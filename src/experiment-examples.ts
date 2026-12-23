import {
  assignOutcome, certain, classifyDice, classifyPool, defineExperiment, emptyExperiment,
  emptyPool, Fraction, poolKey, rerollGroup, rollDice, rollPool, selectGroup, summarize,
  type ClassifiedPool,
} from './engine/index.ts'

/** Developer extension that explicitly projects a classified pool to a count. */
function countSuccesses(pool: ClassifiedPool) {
  return certain(pool.classification.hits + pool.classification.crits)
}

export function groupedExample(dice = 2, face = 4, budget = 1) {
  return defineExperiment(emptyPool())
    .then('Roll', rollPool(dice), poolKey)
    .then('Select', selectGroup(face, budget), poolKey)
    .then('Reroll', rerollGroup(), poolKey)
    .then('Classify', classifyPool(3, 6), poolKey)
    .then('Count successes', countSuccesses, String)
    .evaluate()
}

export function orderingExample() {
  const seed = defineExperiment(emptyExperiment())
    .then('Roll', rollDice('Roll', 1), JSON.stringify)
    .then('Initial classification', classifyDice('Initial classification', 3, 6), JSON.stringify)
  const assign = assignOutcome('Assign miss', 'example override', 'die-1', 'miss')
  const classify = classifyDice('Reclassify', 3, 6)
  const first = seed.then('Assign miss', assign, JSON.stringify)
    .then('Reclassify', classify, JSON.stringify).evaluate()[3]
  const second = seed.then('Reclassify', classify, JSON.stringify)
    .then('Assign miss', assign, JSON.stringify).evaluate()[3]
  return [first, second].map(stage =>
    summarize(stage.distribution, state => state.dice[0].currentOutcome !== 'miss').get(true)
    ?? new Fraction(0))
}
