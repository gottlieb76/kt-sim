import { expect, it, vi } from 'vitest'
import { defineExperiment } from './composition.ts'
import {
  assignOutcome, classifyDice, emptyExperiment, rerollSelected, rollDice, selectReroll,
  type ClassifiedSnapshot, type DiceSnapshot, type SelectedSnapshot,
} from './experiment.ts'
import { certain, type Stage } from './probability.ts'
import { emptyPool, poolKey, rollPool } from './grouped.ts'

const key = (state: DiceSnapshot) => JSON.stringify(state)

it('rejects a known oversized history roll before earlier expansion, even after an opaque callback', () => {
  const first = vi.fn(certain<DiceSnapshot>)
  const plan = defineExperiment(emptyExperiment())
    .then('First', first, key)
    .then('Seven', rollDice('Seven', 7), key)
  expect(() => plan.evaluate()).toThrow(/Seven.*limit.*fewer/i)
  expect(first).not.toHaveBeenCalled()
})

it('rejects a known history requirement after a grouped stage before invoking its key', () => {
  const inspect = vi.fn(poolKey)
  const plan = defineExperiment(emptyPool())
    .then('Grouped', rollPool(1), inspect)
    // @ts-expect-error A grouped snapshot cannot supply die histories.
    .then('Classify', classifyDice('Classify', 3, 6), key)
  expect(() => plan.evaluate()).toThrow(/Classify.*history/i)
  expect(inspect).not.toHaveBeenCalled()
})

it('preflights missing choices and interpretations before rolling', () => {
  const inspect = vi.fn(key)
  const rolled = defineExperiment(emptyExperiment()).then('Roll', rollDice('Roll', 1), inspect)
  // Type erasure models an invalid connection arriving from plain JavaScript.
  const replace = rerollSelected('Replace') as Stage<DiceSnapshot, DiceSnapshot>
  const assign = assignOutcome('Assign', 'rule', 'die-1', 'hit') as Stage<DiceSnapshot, ClassifiedSnapshot>
  expect(() => rolled.then('Replace', replace, key).evaluate()).toThrow(/Replace.*select/i)
  expect(() => rolled.then('Assign', assign, key).evaluate()).toThrow(/Assign.*classif/i)
  expect(inspect).not.toHaveBeenCalled()
})

it('includes the stage name in construction errors for each history operation', () => {
  expect(() => rollDice('My roll', 13)).toThrow(/My roll.*count/)
  expect(() => classifyDice('My threshold', 7, 6)).toThrow(/My threshold.*Threshold/)
  expect(() => selectReroll('My selection', '', 1, () => [])).toThrow(/My selection.*Policy/)
  expect(() => rerollSelected('My reroll', 0)).toThrow(/My reroll.*sides/)
  expect(() => assignOutcome('My assignment', '', 'die-1', 'miss')).toThrow(/My assignment.*reference/)
})

it('allows valid branch-selected rerolls and checks the actual number of alternatives', () => {
  const one = rollDice('Seed', 1)(emptyExperiment())[0].value
  const assign = assignOutcome('Assign', 'example', 'die-1', 'miss')
  const plan = defineExperiment(one)
    .then('Classify', classifyDice('Classify', 3, 6), key)
    .then('Assign', assign, key)
    .then('Select', selectReroll('Select', 'first', 2, state => [state.dice[0].id]), key)
    .then('Replace', rerollSelected('Replace'), key)
  expect(plan.evaluate({ maxAlternatives: 6 })[3].distribution).toHaveLength(6)
  expect(() => plan.evaluate({ maxAlternatives: 5 })).toThrow(/Replace/)
})

it('defers unknown facts after an extension to runtime checks', () => {
  const initial = rollDice('Seed', 1)(emptyExperiment())[0].value
  const choose = selectReroll('Choice', 'skip', 0, () => [])
  const opaque: Stage<DiceSnapshot, SelectedSnapshot> = state => choose(state)
  const plan = defineExperiment(initial)
    .then('Opaque', opaque, key)
    .then('Replace', rerollSelected('Replace'), key)
  expect(plan.evaluate()[1].distribution).toHaveLength(1)
})

it('rejects a pending choice returned by an opaque extension before another operation can overwrite it', () => {
  const opaque = (state: DiceSnapshot) => selectReroll('Select', 'skip', 0, () => [])(state)
  const plan = defineExperiment(emptyExperiment()).then('Opaque', opaque, key)
  expect(() => plan.then('Classify', classifyDice('Classify', 3, 6), key).evaluate()).toThrow(/Classify.*selection/i)
})

it('rejects revision overflow and missing policy callbacks explicitly', () => {
  expect(() => classifyDice('Classify', 3, 6)({ ...emptyExperiment(), revision: Number.MAX_SAFE_INTEGER }))
    .toThrow(/revision/i)
  expect(() => selectReroll('Choose', 'first', 1, null as never)).toThrow(/Choose.*function/i)
})

it('preflights the initial history and fixed replacement size before later errors can mask them', () => {
  const seed = rollDice('Seed', 1)(emptyExperiment())[0].value
  const chosen = selectReroll('Select', 'first', 1, () => ['die-1'])(seed)[0].value
  const plan = defineExperiment(chosen)
    .then('Replace first', rerollSelected('Replace first'), key)
    .then('Seven', rollDice('Seven', 7), key)
  expect(() => plan.evaluate({ maxAlternatives: 5 })).toThrow(/Replace first.*maxAlternatives/)
  const invalid = defineExperiment({ ...seed, revision: -1 })
    .then('Initial', classifyDice('Initial', 3, 6), key)
    .then('Seven', rollDice('Seven', 7), key)
  expect(() => invalid.evaluate()).toThrow(/Initial.*revision/)
})

it('rejects assignments after a known nonempty initial replacement before expanding that replacement', () => {
  const die = rollDice('Seed', 1)(emptyExperiment())[0].value
  const seed = classifyDice('Interpret', 3, 6)(die)[0].value
  const selected = selectReroll('Select', 'first', 1, () => ['die-1'])(seed)[0].value
  const inspect = vi.fn(key)
  const assign = assignOutcome('Assign', 'rule', 'die-1', 'hit') as Stage<DiceSnapshot, ClassifiedSnapshot>
  const plan = defineExperiment(selected).then('Replace', rerollSelected('Replace'), inspect)
  expect(() => plan.then('Assign', assign, key).evaluate()).toThrow(/Assign.*classif/i)
  expect(inspect).not.toHaveBeenCalled()
})

it('accounts for labeled rolls across successive stages before any history is expanded', () => {
  const inspect = vi.fn(key)
  const plan = defineExperiment(emptyExperiment())
    .then('First', rollDice('First', 1), inspect)
    .then('Second', rollDice('Second', 1), inspect)
  expect(() => plan.evaluate({ maxStates: 35 })).toThrow(/Second.*maxStates/)
  const classified = plan.then('Classify', classifyDice('Classify', 3, 6), inspect)
  expect(() => classified.evaluate({ maxRetained: 77 })).toThrow(/Classify.*maxRetained/)
  expect(inspect).not.toHaveBeenCalled()
  expect(plan.evaluate({ maxStates: 36, maxRetained: 42, maxTransitions: 42 })[1].distribution).toHaveLength(36)
})

it('rejects unknown fixed assignment targets before expanding named dice', () => {
  const inspect = vi.fn(key)
  const plan = defineExperiment(emptyExperiment())
    .then('Roll', rollDice('Roll', 2), inspect)
    .then('Interpret', classifyDice('Interpret', 3, 6), inspect)
    .then('Assign', assignOutcome('Assign', 'example', 'die-3', 'hit'), inspect)
  expect(() => plan.evaluate()).toThrow(/Assign.*die-3/)
  expect(inspect).not.toHaveBeenCalled()
})

it('rejects unsupported upstream fields before a history reroll can discard them', () => {
  const select = selectReroll('Pick', 'skip', 0, () => [])
  const plan = defineExperiment({ ...emptyExperiment(), context: 10 })
    .then('Pick', select, key).then('Replace', rerollSelected('Replace'), key)
  expect(() => plan.evaluate()).toThrow(/Pick.*wrap/i)
  const chosen = select(emptyExperiment())[0].value
  expect(() => rerollSelected('Replace')({ ...chosen, ...{ context: 10 } })).toThrow(/wrap/i)
})

it('rejects conflicting history names when defining the plan', () => {
  const plan = defineExperiment(emptyExperiment())
  expect(() => plan.then('Attack', rollDice('Defence', 1), key)).toThrow(/Attack.*Defence/)
  expect(() => plan.thenFactory('Hits', () => classifyDice('Misses', 3, 6), key)).toThrow(/Hits.*Misses/)
  const chosen = plan.then('Select', selectReroll('Select', 'skip', 0, () => []), key)
  expect(() => chosen.then('Replace', rerollSelected('Other'), key)).toThrow(/Replace.*Other/)
})

it('rejects unsupported mutable context nested in direct history operations', () => {
  const seed = rollDice('Seed', 1)(emptyExperiment())[0].value
  const die = seed.dice[0]
  const context = { budget: 1 }
  const classify = classifyDice('Hits', 3, 6)
  const extended = { ...seed, dice: [{ ...die, context }] }
  expect(() => classify(extended)).toThrow(/wrap/i)
  const rolls = [{ ...die.rolls[0], context }]
  expect(() => classify({ ...seed, dice: [{ ...die, rolls }] })).toThrow(/wrap/i)
})
