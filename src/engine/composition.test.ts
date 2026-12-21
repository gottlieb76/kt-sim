import { describe, expect, it } from 'vitest'
import { certain, defineExperiment, Fraction, uniform } from './index'

describe('typed experiments', () => {
  it('defines reusable stages before running them and exposes typed results in order', () => {
    let calls = 0
    const plan = defineExperiment(0)
      .then('Roll', () => { calls++; return uniform([1, 2, 3]) }, String)
      .then('Classify', face => certain({ success: face >= 2 }), state => String(state.success))
    expect(calls).toBe(0)
    const [roll, classify] = plan.evaluate()
    expect(calls).toBe(1)
    expect([roll.name, classify.name]).toEqual(['Roll', 'Classify'])
    expect(roll.distribution.map(entry => entry.value)).toEqual([1, 2, 3])
    expect(classify.distribution.find(entry => entry.value.success)?.probability).toEqual(new Fraction(2, 3))
    expect(plan.evaluate()).toEqual([roll, classify])
  })

  it('isolates caller-owned nested state at definition and between stages', () => {
    const initial = { faces: [1] }
    const extension = { faces: [2] }
    const plan = defineExperiment(initial)
      .then('Keep', state => certain(state), state => state.faces.join())
      .then('Extend', () => certain(extension), state => state.faces.join())
    initial.faces.push(6)
    const result = plan.evaluate()
    extension.faces.push(4)
    expect(result[0].distribution[0].value.faces).toEqual([1])
    expect(result[1].distribution[0].value.faces).toEqual([2])
    expect(() => result[0].distribution[0].value.faces.push(3)).toThrow()
    expect(Object.isFrozen(result)).toBe(true)
    expect(Object.isFrozen(result[1].distribution[0])).toBe(true)
  })

  it('rejects invalid conditional mass at the named stage without returning partial results', () => {
    const plan = defineExperiment(0)
      .then('Start', () => uniform([1, 2]), String)
      .then('Broken', n => [{ value: n, probability: new Fraction(n, 2) }], String)
    expect(() => plan.evaluate()).toThrow(/Broken.*sum to one/)
  })

  it('rejects a key that hides retained facts', () => {
    const plan = defineExperiment(0).then('Eligibility', () => uniform([
      { face: 4, eligible: true }, { face: 4, eligible: false },
    ]), state => String(state.face))
    expect(() => plan.evaluate()).toThrow(/Eligibility.*key/)
  })
})

it('rejects unsupported state shapes instead of silently dropping properties', () => {
  expect(() => defineExperiment({ [Symbol('eligibility')]: true })).toThrow(/plain/)
  expect(() => defineExperiment(new Array<number>(3))).toThrow(/dense/)
  const state: { self?: unknown } = {}
  state.self = state
  expect(() => defineExperiment(state)).toThrow(/cyclic/)
})

it('rejects keys that hide shared references in either branch order', () => {
  const part = { value: 1 }
  const shared = { left: part, right: part }
  const separate = { left: { ...part }, right: { ...part } }
  for (const pair of [[shared, separate], [separate, shared]]) {
    const plan = defineExperiment(null).then('Merge', () => uniform(pair), JSON.stringify)
      .then('Same object', state => certain(state.left === state.right), String)
    expect(() => plan.evaluate()).toThrow(/Merge.*key collision/)
  }
  const other = { ...part }
  const [merged] = defineExperiment(null).then('Merge', () =>
    uniform([shared, { left: other, right: other }]), JSON.stringify).evaluate()
  expect(merged.distribution).toHaveLength(1)
})
