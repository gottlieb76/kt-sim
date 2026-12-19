import { expect, it } from 'vitest'
import {
  certain, classifyPool, defineExperiment, emptyPool, Fraction, poolKey,
  rerollGroup, rollPool, selectGroup, summarize,
} from './index'

it('inspects successes without losing faces needed by a later reroll', () => {
  const plan = defineExperiment(emptyPool())
    .then('Roll', rollPool(2), poolKey)
    .then('Classify', classifyPool(3, 6), poolKey)
  const [roll, classified, selected, rerolled, final] = plan
    .then('Select', selectGroup(4, 1), poolKey)
    .then('Replace', rerollGroup(), poolKey)
    .then('Reclassify', classifyPool(3, 6), poolKey)
    .evaluate()

  expect(roll.distribution).toHaveLength(21)
  const totals = summarize(classified.distribution, ({ classification: c }) => c.hits + c.crits)
  expect(totals.get(2)).toEqual(new Fraction(4, 9))
  expect(classified.distribution).toHaveLength(21)
  expect(selected.distribution.find(x => x.value.originals[3] === 2)?.value.selection.count).toBe(1)
  const fours = rerolled.distribution.find(({ value }) =>
    value.originals[3] === 1 && value.replacements[3] === 1)
  expect(fours?.probability).toEqual(new Fraction(1, 216))
  expect(fours?.value.classification).toBeUndefined()
  // Both pass initially in 16/36 cases. Seven of those include a four,
  // and a replacement fails with probability 1/3.
  expect(summarize(final.distribution, s => s.classification.misses).get(0)).toEqual(new Fraction(41, 108))
})

it('merges permutations between rolls and preserves the exact seven-dice distribution', () => {
  const [six, seven] = defineExperiment(emptyPool())
    .then('First six', rollPool(6), poolKey)
    .then('One more', rollPool(1), poolKey)
    .evaluate()
  expect(six.distribution).toHaveLength(462)
  expect(seven.distribution).toHaveLength(792)
  expect(seven.distribution.find(s => s.value.originals[5] === 7)?.probability).toEqual(new Fraction(1, 279936))
})

function incompatibleConnections() {
  const pool = defineExperiment(emptyPool())
  // @ts-expect-error Reroll requires a recorded selection.
  pool.then('Replace', rerollGroup(), poolKey)
  const counts = pool.then('Count', s => certain(s.originals[0]), String)
  // @ts-expect-error Explicit projection discarded the face histogram.
  counts.then('Select', selectGroup(1, 1), poolKey)
}
void incompatibleConnections
