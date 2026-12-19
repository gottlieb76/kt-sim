import { expect, it } from 'vitest'
import { Fraction } from './fraction'
import { classifyPool, emptyPool, poolKey, rerollGroup, rollPool, selectGroup } from './grouped'

it('generates exactly 792 weighted seven-D6 histograms with the correct multinomial weights', () => {
  const outcomes = rollPool(7)(emptyPool())
  expect(outcomes).toHaveLength(792)
  expect(new Set(outcomes.map(({ value }) => poolKey(value))).size).toBe(792)
  let total = new Fraction(0)
  for (const { value, probability } of outcomes) {
    expect(value.originals.reduce((a, b) => a + b)).toBe(7)
    expect(probability.numerator).toBeGreaterThan(0n)
    total = total.add(probability)
  }
  expect(total).toEqual(new Fraction(1))
  const mixed = outcomes.find(({ value }) => value.originals.join() === '2,1,1,1,1,1')
  expect(mixed?.probability).toEqual(new Fraction(2520, 279936))
})

it('preserves the empty outcome and adds rolls to the existing pool without mutation', () => {
  const initial = emptyPool()
  const none = rollPool(0)(initial)
  expect(none).toHaveLength(1)
  expect(none[0].probability).toEqual(new Fraction(1))
  const rolled = rollPool(1)(initial)[0].value
  const next = rollPool(1)(rolled)[0].value
  expect(rolled.originals.reduce((a, b) => a + b)).toBe(1)
  expect(next.originals.reduce((a, b) => a + b)).toBe(2)
  expect(Object.isFrozen(next)).toBe(true)
  expect(Object.isFrozen(next.originals)).toBe(true)
  expect(Object.isFrozen(next.replacements)).toBe(true)
})

const fours = () => rollPool(2)(emptyPool()).find(({ value }) => value.originals[3] === 2)!.value

it('given two fours, rerolling one into a four invalidates classification and leaves one original', () => {
  const prior = classifyPool(3, 6)(fours())[0].value
  expect(prior.classification).toMatchObject({ misses: 0, hits: 2, crits: 0 })
  const chosen = selectGroup(4, 1)(prior)
  expect(chosen).toHaveLength(1)
  expect(chosen[0].probability).toEqual(new Fraction(1))
  const selected = chosen[0].value
  expect(selected.selection).toMatchObject({ face: 4, count: 1, budget: 1, inputRevision: prior.revision })
  expect(selected.classification).toEqual(prior.classification)
  expect(Object.isFrozen(selected.selection)).toBe(true)
  const outcomes = rerollGroup()(selected)
  expect(outcomes).toHaveLength(6)
  const same = outcomes.find(({ value }) => value.replacements[3] === 1)!.value
  expect(same.originals[3]).toBe(1)
  expect(same.classification).toBeUndefined()
  expect(same.selection).toBeUndefined()
  expect(prior.originals[3]).toBe(2)
  expect(poolKey(same)).not.toEqual(poolKey({ ...fours(), revision: same.revision }))
  const again = selectGroup(4, 2)(same)[0].value
  expect(again.selection.count).toBe(1)
  const final = rerollGroup()(again).find(({ value }) => value.replacements[3] === 2)!.value
  const none = selectGroup(4, 2)(final)[0].value
  expect(none.selection.count).toBe(0)
  expect(rerollGroup()(none)).toHaveLength(1)
  expect(classifyPool(6, 4)(final)[0].value.classification.crits).toBe(2)
})

it('rejects stale choices and distinguishes policies even with identical target counts', () => {
  const prior = fours()
  const selected = selectGroup(4, 2)(prior)[0].value
  const other = selectGroup(4, 3)(prior)[0].value
  expect(poolKey(selected)).not.toBe(poolKey(other))
  expect(() => rerollGroup()({ ...selected, revision: selected.revision + 1 })).toThrow(/stale/i)
  expect(() => rerollGroup()({ ...selected, originals: [0, 0, 1, 1, 0, 0] })).toThrow(/stale/i)
  expect(() => rerollGroup()({ ...selected, selection: { ...selected.selection, count: 3 } })).toThrow()
})

it('bounds malformed inputs before expansion and protects caller-owned state', () => {
  expect(() => rollPool(13)).toThrow()
  expect(() => selectGroup(7, 1)).toThrow()
  expect(() => selectGroup(4, -1)).toThrow()
  expect(() => classifyPool(3, 1)).toThrow()
  expect(() => rollPool(12)(fours())).toThrow()
  expect(() => rollPool(1)({ ...emptyPool(), originals: [0, 0, 0, 0, 0, -1] })).toThrow()
  const originals = [0, 0, 0, 2, 0, 0]
  const selected = selectGroup(4, 1)({ ...emptyPool(), originals })[0].value
  originals[3] = 0
  expect(selected.originals[3]).toBe(2)
})

it('requires a pending choice to be resolved before rolling, classifying or selecting again', () => {
  const selected = selectGroup(4, 1)(fours())[0].value
  expect(() => rollPool(0)(selected)).toThrow(/selection/i)
  expect(() => classifyPool(3, 6)(selected)).toThrow(/selection/i)
  expect(() => selectGroup(3, 1)(selected)).toThrow(/selection/i)
})

it('preserves a valid classification when no new die is rolled and rejects a stale interpretation', () => {
  const prior = classifyPool(3, 6)(fours())[0].value
  const none = selectGroup(2, 1)(prior)[0].value
  expect(rerollGroup()(none)[0].value.classification).toEqual(prior.classification)
  expect(rollPool(0)(prior)[0].value.classification).toEqual(prior.classification)
  const stale = { ...prior, originals: [0, 0, 0, 0, 0, 2] }
  expect(() => selectGroup(6, 1)(stale)).toThrow(/classification/i)
})

it('rejects extended pool records rather than silently discarding upstream facts', () => {
  const extended = { ...fours(), sharedBudget: 1 }
  expect(() => classifyPool(3, 6)(extended)).toThrow(/upstream/i)
})
