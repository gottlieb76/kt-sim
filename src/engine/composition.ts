import { Budget, evaluationLimits, type EvaluationLimits } from './limits.ts'
import { planning, type Facts } from './planning.ts'
import { Fraction } from './fraction.ts'
import { certain, validate } from './probability.ts'
import type { Distribution, Stage, Weighted } from './probability.ts'

export type StageResult<T> = Readonly<{
  name: string
  distribution: Distribution<T>
}>

type Key<T> = (state: T) => string

/** Copy plain state rather than freezing objects owned by the caller. */
function snapshot<T>(value: T, copies = new Map<object, object | null>()): T {
  if (value instanceof Fraction || value === null) return value
  if (typeof value !== 'object') {
    if (typeof value === 'function' || typeof value === 'symbol') throw new Error('Use plain data for state')
    return value
  }
  const existing = copies.get(value)
  if (existing === null) throw new Error('Remove cyclic references from state')
  if (existing) return existing as T
  copies.set(value, null)
  const array = Array.isArray(value)
  const fields = Reflect.ownKeys(value)
  if (array) {
    if (fields.length !== value.length + 1 || fields.some((field, i) =>
      field !== (i === value.length ? 'length' : String(i)))) {
      throw new Error('Use dense arrays without extra properties')
    }
    fields.pop() // length
  } else if (Object.getPrototypeOf(value) !== Object.prototype) {
    throw new Error('Use plain records for state')
  }
  const copy: object = array ? [] : {}
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field)!
    if (typeof field !== 'string' || !descriptor.enumerable || !('value' in descriptor)) {
      throw new Error('Use plain enumerable string fields without accessors')
    }
    Object.defineProperty(copy, field, { enumerable: true, value: snapshot(descriptor.value, copies) })
  }
  copies.set(value, copy)
  return Object.freeze(copy) as T
}

// A key is a promise of equivalence, never permission to discard retained data.
function sameState(a: unknown, b: unknown, forward = new Map<object, object>(), reverse = new Map<object, object>()): boolean {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return Object.is(a, b)
  // Each object must have exactly one counterpart in both directions. Otherwise
  // a later operation could distinguish the states by comparing two fields.
  if (forward.has(a) || reverse.has(b)) return forward.get(a) === b && reverse.get(b) === a
  forward.set(a, b)
  reverse.set(b, a)
  if (a instanceof Fraction || b instanceof Fraction) {
    return a instanceof Fraction && b instanceof Fraction && a.equals(b)
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const fields = Object.keys(a)
  const otherFields = Object.keys(b)
  return fields.length === otherFields.length && fields.every((field, index) =>
    field === otherFields[index] && sameState(Reflect.get(a, field), Reflect.get(b, field), forward, reverse))
}

function advance<I, O>(parents: Distribution<I>, operation: Stage<I, O>, key: Key<O>, budget: Budget): Distribution<O> {
  const merged = new Map<string, Weighted<O>>()
  const estimate = planning(operation)?.alternatives
  for (const parent of parents) {
    const count = estimate?.(parent.value)
    budget.checkWork(count ?? 1)
    if (count !== undefined) budget.checkStates(count)
    const alternatives = operation(parent.value)
    if (!Array.isArray(alternatives) || alternatives[Symbol.iterator] !== Array.prototype[Symbol.iterator]) {
      throw new Error('Return a standard array of weighted outcomes')
    }
    budget.generate(alternatives.length)
    validate(alternatives)
    for (const alternative of alternatives) {
      if (alternative.probability.numerator === 0n) continue
      const value = snapshot(alternative.value)
      const id = key(value)
      if (typeof id !== 'string') throw new Error('Return a string key for each state')
      const previous = merged.get(id)
      if (!previous) budget.checkStates(merged.size + 1)
      if (previous && !sameState(previous.value, value)) {
        throw new Error('State key collision. Include all retained facts or project explicitly.')
      }
      const weight = parent.probability.multiply(alternative.probability)
      const probability = previous ? previous.probability.add(weight) : weight
      merged.set(id, Object.freeze({ value, probability }))
    }
  }
  budget.retain(merged.size)
  const distribution = Object.freeze([...merged.values()])
  validate(distribution)
  return distribution
}

type Results = readonly StageResult<unknown>[]
type Step = Readonly<{
  name: string
  preflight?: (prior: Facts | undefined, initial?: unknown) => Facts
  run: (input: Distribution<unknown>, budget: Budget) => Distribution<unknown>
}>

function atStage<T>(name: string, run: () => T): T {
  try {
    return run()
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(`${name}: ${reason}`, { cause: error })
  }
}

// An opaque transition may merge every parent. Assume only one positive
// successor until another built-in establishes a stronger lower bound.
function preflight(steps: readonly Step[], initial: unknown, budget: Budget) {
  let facts: Facts | undefined
  const sizes: number[] = []
  let parents = 1
  for (const [index, step] of steps.entries()) {
    atStage(step.name, () => {
      facts = step.preflight?.(facts, index === 0 ? initial : undefined)
      const count = facts?.alternatives ?? 1
      budget.generate(count, parents)
      sizes.push(count)
      parents = facts?.minStates ?? count
      budget.retain(parents)
    })
  }
  return sizes
}

export class Experiment<Current, History extends Results> {
  private readonly start: Distribution<unknown>
  private readonly steps: readonly Step[]

  private constructor(start: Distribution<unknown>, steps: readonly Step[]) {
    this.start = start
    this.steps = steps
  }

  static from<T>(initial: T): Experiment<T, readonly []> {
    return new Experiment(certain(snapshot(initial)), [])
  }

  then<Next>(name: string, operation: Stage<Current, Next>, key: Key<NoInfer<Next>>):
    Experiment<Next, readonly [...History, StageResult<Next>]> {
    if (!name.trim() || this.steps.some(step => step.name === name)) {
      throw new Error('Choose a unique, nonempty stage name')
    }
    // Only then() appends steps, so each input matches its predecessor's output.
    if (typeof operation !== 'function' || typeof key !== 'function') {
      throw new Error(`${name}: Provide a stage operation and a state key function`)
    }
    const metadata = planning(operation)
    if (metadata?.name !== undefined && metadata.name !== name) {
      throw new Error(`${name}: Use the same name as the history operation "${metadata.name}"`)
    }
    const step: Step = {
      name, preflight: metadata?.preflight,
      run: (input, budget) => advance(input as Distribution<Current>, operation, key, budget),
    }
    return new Experiment(this.start, [...this.steps, step])
  }

  /** Construct a stage inside the named boundary so invalid settings identify it. */
  thenFactory<Next>(name: string, factory: () => Stage<Current, Next>, key: Key<NoInfer<Next>>) {
    return this.then(name, atStage(name, factory), key)
  }

  evaluate(overrides: Partial<EvaluationLimits> = {}): History {
    const limits = evaluationLimits(overrides)
    const sizes = preflight(this.steps, this.start[0].value, new Budget(limits))
    const budget = new Budget(limits)
    const results: StageResult<unknown>[] = []
    let distribution = this.start
    for (const [index, step] of this.steps.entries()) {
      distribution = atStage(step.name, () => {
        budget.checkWork(sizes[index], distribution.length)
        return step.run(distribution, budget)
      })
      results.push(Object.freeze({ name: step.name, distribution }))
    }
    // Exactly one result per appended step, in declaration order.
    return Object.freeze(results) as History
  }
}

export const defineExperiment = Experiment.from
