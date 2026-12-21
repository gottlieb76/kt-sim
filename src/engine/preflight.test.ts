import { expect, it, vi } from 'vitest'
import {
  certain, Fraction, classifyPool, defineExperiment, emptyPool, poolKey, rerollGroup,
  rollPool, selectGroup, type SelectedPool,
} from './index'

it('rejects a later fixed roll before any transition or key computation', () => {
  const start = vi.fn(() => certain(emptyPool()))
  const plan = defineExperiment(null).then('Start', start, poolKey)
    .then('Seven', rollPool(7), poolKey)
  for (const limit of ['maxAlternatives', 'maxStates', 'maxRetained', 'maxTransitions']) {
    expect(() => plan.evaluate({ [limit]: 791 })).toThrow(new RegExp('Seven.*' + limit + '.*Reduce'))
  }
  expect(start).not.toHaveBeenCalled()
})

it('rejects a predictable pool overflow and unresolved selection before rolling', () => {
  const key = vi.fn(poolKey)
  const base = defineExperiment(emptyPool()).then('Roll', rollPool(2), key)
  expect(() => base.then('Too many', rollPool(11), key).evaluate()).toThrow(/Too many.*12/)
  expect(() => base.then('Choose', selectGroup(3, 1), key)
    .then('Interpret', classifyPool(3, 6), key).evaluate()).toThrow(/Interpret.*selection/)
  expect(key).not.toHaveBeenCalled()
})

it('labels invalid factory configuration even before evaluation', () => {
  expect(() => defineExperiment(emptyPool())
    .thenFactory('Hits', () => classifyPool(1, 6), poolKey)).toThrow(/Hits.*Hit target.*2.*6/)
})

it('checks replacement cost on the selected branch before materializing outcomes', () => {
  const choose = vi.fn((count: number): ReturnType<typeof certain<SelectedPool>> => {
    const pool = { ...emptyPool(), originals: [count, 0, 0, 0, 0, 0] }
    return selectGroup(1, 2)(pool)
  })
  const plan = defineExperiment(2).then('Pick', choose, poolKey).then('Replace', rerollGroup(), poolKey)
  expect(() => plan.evaluate({ maxAlternatives: 20 })).toThrow(/Replace.*maxAlternatives/)
  expect(choose).toHaveBeenCalledOnce()
  expect(plan.evaluate({ maxAlternatives: 21 })[1].distribution).toHaveLength(21)
})

it('rejects forged selection revisions and non-string canonical keys', () => {
  const pool = emptyPool()
  const forged = { ...pool, selection: {
    policy: 'face' as const, face: 1, count: 0, budget: 0, inputRevision: -1,
    inputKey: poolKey({ ...pool, revision: -1 }),
  } }
  expect(() => rerollGroup()(forged)).toThrow(/revision/i)
  const bad = defineExperiment(1).then('Merge', certain, () => ({}) as unknown as string)
  expect(() => bad.evaluate()).toThrow(/Merge.*string/)
})

it('preflights cumulative work and retained histograms across successive grouped rolls', () => {
  const key = vi.fn(poolKey)
  const plan = defineExperiment(emptyPool())
    .then('First', rollPool(1), key)
    .then('Second', rollPool(1), key)
  expect(() => plan.evaluate({ maxRetained: 26 })).toThrow(/Second.*maxRetained/)
  expect(key).not.toHaveBeenCalled()
  expect(plan.evaluate({ maxStates: 21, maxTransitions: 42, maxRetained: 27 })[1].distribution).toHaveLength(21)
})

it('checks predictable work once an opaque parent count becomes known', () => {
  const key = vi.fn(poolKey)
  const plan = defineExperiment(emptyPool())
    .then('Custom', (state: ReturnType<typeof emptyPool>) => rollPool(1)(state), poolKey)
    .then('Second', rollPool(1), key)
  expect(() => plan.evaluate({ maxTransitions: 41 })).toThrow(/Second.*maxTransitions/)
  expect(key).not.toHaveBeenCalled()
})

it('keeps immutable shared context shared instead of expanding a graph into a tree', () => {
  const shared = { target: 4 }
  const plan = defineExperiment({ left: shared, right: shared })
    .then('Inspect', state => certain(state.left === state.right), String)
  expect(plan.evaluate()[0].distribution[0].value).toBe(true)
})

it('rejects a non-array distribution before it can corrupt the work counter', () => {
  const plan = defineExperiment(1)
    // @ts-expect-error Invalid untyped extension result.
    .then('Bad result', () => new Set(certain(1)), String)
    .then('More', () => [1, 2, 3].map(n => ({ ...certain(n)[0], probability: new Fraction(1, 3) })), String)
  expect(() => plan.evaluate({ maxTransitions: 2 })).toThrow(/Bad result.*array/)
})

it('keeps the known state count across a zero-budget reroll', () => {
  const key = vi.fn(poolKey)
  const plan = defineExperiment(emptyPool()).then('Roll', rollPool(1), key)
    .then('Pick', selectGroup(1, 0), poolKey)
    .then('Replace', rerollGroup(), poolKey)
  expect(() => plan.evaluate({ maxRetained: 17 })).toThrow(/Replace.*maxRetained/)
  expect(key).not.toHaveBeenCalled()
  expect(plan.evaluate({ maxRetained: 18 }).map(s => s.distribution.length)).toEqual([6, 6, 6])
})

it('preflights the exact replacement count when original faces are known', () => {
  const key = vi.fn(poolKey)
  const plan = defineExperiment({ ...emptyPool(), originals: [2, 0, 0, 0, 0, 0] })
    .then('Classify', classifyPool(3, 6), key)
    .then('Pick', selectGroup(1, 2), poolKey)
    .then('Replace', rerollGroup(), poolKey)
  expect(() => plan.evaluate({ maxAlternatives: 20 })).toThrow(/Replace.*maxAlternatives/)
  expect(key).not.toHaveBeenCalled()
  expect(plan.evaluate({ maxAlternatives: 21 })[2].distribution).toHaveLength(21)
})

it('retains known original counts through successive random replacements', () => {
  const key = vi.fn(poolKey)
  const plan = defineExperiment({ ...emptyPool(), originals: [1, 2, 0, 0, 0, 0] })
    .then('Pick one', selectGroup(1, 1), key)
    .then('First', rerollGroup(), poolKey)
    .then('Pick twos', selectGroup(2, 2), poolKey)
    .then('Second', rerollGroup(), poolKey)
  expect(() => plan.evaluate({ maxAlternatives: 6 })).toThrow(/Second.*maxAlternatives/)
  expect(key).not.toHaveBeenCalled()
  expect(() => plan.evaluate({ maxStates: 55 })).toThrow(/Second.*maxStates/)
  expect(key).not.toHaveBeenCalled()
  expect(plan.evaluate({ maxStates: 56 })[3].distribution).toHaveLength(56)
})
