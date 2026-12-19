import { expect, it } from 'vitest'
import { certain, defineExperiment, Fraction, uniform } from './index'

it('Given unequal parents, When outcomes converge, Then the next stage sees each state once with exact joint mass', () => {
  const visited: boolean[] = []
  const [parents, outcomes, final] = defineExperiment(null)
    .then('First face is low', () => uniform([true, false, false]), String)
    .then('Second face passes', low => low ? uniform([true, false]) : uniform([true, true, false]), String)
    .then('Count', passed => {
      visited.push(passed)
      return certain(Number(passed))
    }, String)
    .evaluate()

  // Of 36 ordered D6 pairs, first faces 1–2 permit 3 second faces and 3–6 permit 4.
  expect(parents.distribution).toHaveLength(2)
  expect(outcomes.distribution).toHaveLength(2)
  expect(outcomes.distribution.find(entry => entry.value)?.probability.toString()).toBe('11/18')
  expect(outcomes.distribution.find(entry => !entry.value)?.probability.toString()).toBe('7/18')
  expect(visited.sort()).toEqual([false, true])
  expect(final.distribution.find(entry => entry.value === 1)?.probability.toString()).toBe('11/18')
})

it('Given identical visible faces with different eligibility, When a later stage uses eligibility, Then only eligible faces change', () => {
  const [original, retained, projected] = defineExperiment(null)
    .then('Original face', () => uniform([1, 2, 3, 4, 5, 6]), String)
    .then('Record four', face => certain({ face: 4, eligible: face === 4 }),
      state => `${state.face}:${state.eligible}`)
    .then('Spend eligibility', state => state.eligible ? uniform([1, 2, 3, 4, 5, 6]) : certain(state.face), String)
    .evaluate()

  expect(original.distribution).toHaveLength(6)
  expect(retained.distribution).toHaveLength(2)
  expect(retained.distribution.find(entry => entry.value.eligible)?.probability.toString()).toBe('1/6')
  // Only an original four is eligible. Of 36 equally likely pairs, 30 stay fixed and one rerolls into four.
  expect(projected.distribution).toHaveLength(6)
  for (const { value, probability } of projected.distribution) {
    expect(probability.toString()).toBe(value === 4 ? '31/36' : '1/36')
  }
})

it('Given conditional mass errors that cancel globally, When evaluating, Then the failing stage rejects the experiment', () => {
  const plan = defineExperiment(null)
    .then('Parent', () => uniform([true, false]), String)
    .then('Unbalanced', flag => [{ value: 0, probability: new Fraction(flag ? 1 : 3, 2) }], String)
  expect(() => plan.evaluate()).toThrow(/Unbalanced/)
})

it('Given unequal parents differing below floating-point precision, When outcomes merge, Then no exact mass is lost', () => {
  const scale = 2n ** 60n
  const [, merged] = defineExperiment(null)
    .then('Seed', () => [
      { value: true, probability: new Fraction(scale + 1n, 2n * scale) },
      { value: false, probability: new Fraction(scale - 1n, 2n * scale) },
    ], String)
    .then('Pass', ready => ready ? certain(true) : uniform([true, false]), String)
    .evaluate()
  // All ready seeds and half the rest pass. Both numerators are odd.
  expect(merged.distribution.find(entry => entry.value)?.probability.toString())
    .toBe(`${3n * scale + 1n}/${4n * scale}`)
  expect(merged.distribution.find(entry => !entry.value)?.probability.toString())
    .toBe(`${scale - 1n}/${4n * scale}`)
})

it('Given symbol-keyed eligibility, When snapshotting, Then unsupported state cannot silently lose retained facts', () => {
  const eligible = Symbol('eligible')
  const plan = defineExperiment(null)
    .then('Eligibility', () => uniform([{ [eligible]: true }, { [eligible]: false }]), state => String(state[eligible]))
  expect(() => plan.evaluate()).toThrow(/Eligibility/)
})

it('Given arrays of different lengths, When a key hides that difference, Then the evaluator rejects the merge', () => {
  const plan = defineExperiment(null)
    .then('Slots', () => uniform([[], Array<number>(1)]), () => 'same')
  expect(() => plan.evaluate()).toThrow(/Slots/)
})
