import { expect, it, vi } from 'vitest'
import {
  classifyDice, classifyPool, defineExperiment, emptyExperiment, emptyPool, poolKey,
  rollDice, rollPool, selectReroll, uniform,
} from './index'

it('enforces the configured face even when the policy returns a choice object', () => {
  const [one, two] = rollDice('Seed', 1)(emptyExperiment())
  const choose = selectReroll('Pick', 'twos', 1, () => ({ targets: ['die-1'] }), 2)
  expect(() => choose(one.value)).toThrow(/face 2/)
  expect(choose(two.value)[0].value.selection.selectedFace).toBe(2)
  const conflict = selectReroll('Pick', 'twos', 1, () => ({ targets: ['die-1'], selectedFace: 1 }), 2)
  expect(() => conflict(one.value)).toThrow(/configured face/)
})

it('rejects a shared key for records with observable differences in property order', () => {
  const states = [{ a: 1, b: 2 }, { b: 2, a: 1 }]
  for (const pair of [states, [...states].reverse()]) {
    const plan = defineExperiment(null).then('Merge', () => uniform(pair), () => 'same')
    expect(() => plan.evaluate()).toThrow(/Merge.*key collision/)
  }
})

it('checks revision capacity before expanding grouped or labeled rolls', () => {
  const revision = Number.MAX_SAFE_INTEGER - 1
  const groupedKey = vi.fn(poolKey)
  const historyKey = vi.fn(JSON.stringify)
  const grouped = defineExperiment({ ...emptyPool(), revision })
    .then('Roll', rollPool(1), groupedKey).then('Classify', classifyPool(3, 6), poolKey)
  const history = defineExperiment({ ...emptyExperiment(), revision })
    .then('Roll', rollDice('Roll', 1), historyKey).then('Classify', classifyDice('Classify', 3, 6), JSON.stringify)
  expect(() => grouped.evaluate()).toThrow(/Classify.*revision/i)
  expect(() => history.evaluate()).toThrow(/Classify.*revision/i)
  expect(groupedKey).not.toHaveBeenCalled()
  expect(historyKey).not.toHaveBeenCalled()
})
