import { expect, it } from 'vitest'
import {
  certain, classifyPool, defineExperiment, emptyPool, poolKey, rerollGroup, selectGroup, summarize, uniform,
} from './index'
import { poolSummary } from './pool'
import { calculateComposedPool } from '../application/composed-calculator'

it('Given two fours, When each is replaced separately, Then only the original can be selected on the second pass', () => {
  const plan = defineExperiment({ ...emptyPool(), originals: [0, 0, 0, 2, 0, 0] })
    .then('First choice', selectGroup(4, 1), poolKey)
    .then('First replacement', rerollGroup(), poolKey)
    .then('Interpret', classifyPool(3, 6), poolKey)
    .then('Second choice', selectGroup(4, 2), poolKey)
    .then('Second replacement', rerollGroup(), poolKey)
    .then('Reinterpret', classifyPool(3, 6), poolKey)

  // Each of the six first replacements has six continuations. The second
  // replacement yields six doubles and fifteen pairs of different faces.
  const limits = { maxAlternatives: 6, maxStates: 21, maxTransitions: 76, maxRetained: 61 }
  const results = plan.evaluate(limits)
  expect(results.map(stage => stage.distribution.length)).toEqual([1, 6, 6, 6, 21, 21])
  const [, , before, selected, replaced, final] = results
  const summary = summarize(before.distribution, pool => pool.classification.misses)
  expect(summary.get(0)?.toString()).toBe('2/3')
  for (const { value } of selected.distribution) {
    expect(value.selection).toMatchObject({ policy: 'face', face: 4, budget: 2, count: 1, inputRevision: 3 })
    expect(value.originals[3]).toBe(1)
  }
  for (const { value, probability } of replaced.distribution) {
    expect(value.classification).toBeUndefined()
    expect(value.originals).toEqual([0, 0, 0, 0, 0, 0])
    expect(value.replacements.reduce((a, b) => a + b)).toBe(2)
    expect(probability.toString()).toBe(value.replacements.includes(2) ? '1/36' : '1/18')
  }
  const misses = summarize(final.distribution, pool => pool.classification.misses)
  expect([0, 1, 2].map(n => misses.get(n)?.toString())).toEqual(['4/9', '4/9', '1/9'])
  for (const [name, threshold] of Object.entries(limits)) {
    expect(() => plan.evaluate({ ...limits, [name]: threshold - 1 })).toThrow(new RegExp(name))
  }
  expect(plan.evaluate(limits)).toEqual(results)
})

it('Given one shared choice, When equal visible outcomes are inspected, Then later stages still see their own budget', () => {
  const plan = defineExperiment(null)
    .then('Already spent from one shared reroll', () => uniform([0, 0, 1]), String)
    .then('Observe', spent => certain({ face: 4, spent }), JSON.stringify)
  const [, observations] = plan.evaluate()
  const byFace = summarize(observations.distribution, state => state.face)
  expect(byFace.get(4)?.toString()).toBe('1')
  const [, , spend, result] = plan
    .then('Spend', state => certain({ spent: state.spent, left: 1 - state.spent }), JSON.stringify)
    .then('Total', state => certain(state.spent + state.left), String)
    .evaluate()
  expect(spend.distribution.find(entry => entry.value.spent === 1)?.probability.toString()).toBe('1/3')
  expect(result.distribution).toEqual(certain(1))
  expect(observations.distribution).toHaveLength(2)
})

it('Given all supported pool sizes, When every original miss can be rerolled, Then all-success probabilities follow independent dice', () => {
  // At 4+, a die fails twice with probability 1/4. Full budget removes competition.
  for (let dice = 1; dice <= 12; dice++) {
    const stages = calculateComposedPool({ dice, hitTarget: 4, critTarget: 6, rerolls: dice, policy: 'misses' })
    expect(stages).toHaveLength(dice + 1)
    const { allSuccesses } = poolSummary(stages[dice].distribution)
    expect(allSuccesses.numerator).toBe(3n ** BigInt(dice))
    expect(allSuccesses.denominator).toBe(4n ** BigInt(dice))
  }
})

it('Given a count projection, When an untyped caller tries face selection, Then the error names the stage and explains how to retain faces', () => {
  for (const count of [2, { successes: 2 }]) {
    const plan = defineExperiment(null)
      .then('Count', () => certain(count), JSON.stringify)
      // @ts-expect-error An explicit projection has discarded the grouped faces.
      .then('Choose twos', selectGroup(2, 1), poolKey)
    expect(() => plan.evaluate()).toThrow(/Choose twos:.*(face|histogram).*(retain|before|project|keep)/i)
  }
})
