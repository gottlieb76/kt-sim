import { expect, it } from 'vitest'
import {
  certain, defineExperiment, emptyPool, Fraction, type GroupedPool, poolKey, rerollGroup, rollPool, selectGroup, uniform,
} from './index'

// Two parents generate three alternatives each. Of the six equally likely
// paths, two end in 0 and two end in 1. Both kinds of duplicates consume work.
const plan = defineExperiment(null)
  .then('Seed', () => uniform([false, true]), String)
  .then('Expand', right => uniform(right ? [1, 2, 3] : [0, 0, 1]), String)

const exactLimits = { maxAlternatives: 3, maxStates: 4, maxTransitions: 2 + 6, maxRetained: 2 + 4 }

it.each(Object.entries(exactLimits))(
  'Given a merged experiment at all four boundaries, When %s alone is one short, Then evaluation fails without leaking results or counters',
  (name, threshold) => {
    const complete = plan.evaluate(exactLimits)
    expect(complete.map(stage => stage.distribution.length)).toEqual([2, 4])
    expect(complete[1].distribution.map(({ value, probability }) => [value, probability.toString()]).sort())
      .toEqual([[0, '1/3'], [1, '1/3'], [2, '1/6'], [3, '1/6']])
    expect(() => plan.evaluate({ ...exactLimits, [name]: threshold - 1 })).toThrow(/Expand/)
    expect(plan.evaluate(exactLimits)).toEqual(complete)
  },
)

it('Given a zero-weight alternative, When charging work, Then it counts as generated but never occupies a result slot', () => {
  const withZero = defineExperiment(1).then('Optional', value => [
    { value, probability: new Fraction(1) },
    { value: 0, probability: new Fraction(0) },
  ], String)
  expect(withZero.evaluate({ maxStates: 1, maxRetained: 1 })[0].distribution).toEqual(certain(1))
  expect(() => withZero.evaluate({ maxTransitions: 1 })).toThrow(/Optional/)
  expect(() => withZero.evaluate({ maxAlternatives: 1 })).toThrow(/Optional/)
})

it.each(Object.keys(exactLimits))(
  'Given an invalid %s, When evaluating, Then the configuration is rejected before the first callback',
  name => {
    let calls = 0
    const observed = defineExperiment(null).then('Start', value => {
      calls++
      return certain(value)
    }, String)
    for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '3', null]) {
      expect(() => observed.evaluate({ [name]: invalid })).toThrow()
      expect(calls).toBe(0)
    }
  },
)

it('Given a later fixed roll that cannot fit, When evaluating, Then the plan rejects it before earlier work', () => {
  let calls = 0
  const fixed = defineExperiment(emptyPool())
    .then('First', (pool: GroupedPool) => {
      calls++
      return certain(pool)
    }, poolKey)
    .then('Pair', rollPool(2), poolKey)
  // Six doubles and fifteen distinct unordered pairs.
  expect(() => fixed.evaluate({ maxAlternatives: 20 })).toThrow(/Pair/)
  expect(calls).toBe(0)
  expect(fixed.evaluate({ maxAlternatives: 21 })[1].distribution).toHaveLength(21)
  expect(calls).toBe(1)
})

it('Given a large reroll allowance, When few dice qualify, Then the budget charges only the chosen group', () => {
  const pool = { ...emptyPool(), originals: [0, 0, 0, 1, 0, 1] }
  const reroll = (face: number) => defineExperiment(pool)
    .then('Choose', selectGroup(face, 12), poolKey)
    .then('Replace', rerollGroup(), poolKey)
  expect(reroll(1).evaluate({ maxAlternatives: 1, maxTransitions: 2 })[1].distribution).toHaveLength(1)
  expect(reroll(4).evaluate({ maxAlternatives: 6, maxTransitions: 7 })[1].distribution).toHaveLength(6)
  expect(() => reroll(4).evaluate({ maxAlternatives: 5 })).toThrow(/Replace/)
  expect(() => reroll(4).evaluate({ maxTransitions: 6 })).toThrow(/Replace/)
})

it('Given malformed weights that sum to one after merging, When a stage returns them, Then the evaluator rejects the conditional distribution', () => {
  // Plain JavaScript can supply a negative fraction with its sign in the denominator.
  const malformed = defineExperiment(null).then('Malformed', () => [
    { value: 'same', probability: { numerator: 1n, denominator: -1n } as Fraction },
    { value: 'same', probability: new Fraction(2) },
  ], String)
  expect(() => malformed.evaluate()).toThrow(/Malformed/)
})
