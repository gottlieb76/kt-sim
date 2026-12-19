import { Fraction } from './fraction.ts'
import { certain, validate } from './probability.ts'
import type { Distribution, Stage, Weighted } from './probability.ts'

export type StageResult<T> = Readonly<{
  name: string
  distribution: Distribution<T>
}>

type Key<T> = (state: T) => string

/** Copy plain state rather than freezing objects owned by the caller. */
function snapshot<T>(value: T, path = new Set<object>()): T {
  if (value instanceof Fraction || value === null) return value
  if (typeof value !== 'object') {
    if (typeof value === 'function' || typeof value === 'symbol') throw new Error('Use plain data for state')
    return value
  }
  if (path.has(value)) throw new Error('Remove cyclic references from state')
  path.add(value)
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
    Object.defineProperty(copy, field, { enumerable: true, value: snapshot(descriptor.value, path) })
  }
  path.delete(value)
  return Object.freeze(copy) as T
}

// A key is a promise of equivalence, never permission to discard retained data.
function sameState(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (a instanceof Fraction || b instanceof Fraction) {
    return a instanceof Fraction && b instanceof Fraction && a.equals(b)
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const fields = Object.keys(a)
  return fields.length === Object.keys(b).length && fields.every(field =>
    Object.hasOwn(b, field) && sameState(Reflect.get(a, field), Reflect.get(b, field)))
}

function advance<I, O>(parents: Distribution<I>, operation: Stage<I, O>, key: Key<O>): Distribution<O> {
  const merged = new Map<string, Weighted<O>>()
  for (const parent of parents) {
    const alternatives = operation(parent.value)
    validate(alternatives)
    for (const alternative of alternatives) {
      if (alternative.probability.numerator === 0n) continue
      const value = snapshot(alternative.value)
      const id = key(value)
      const previous = merged.get(id)
      if (previous && !sameState(previous.value, value)) {
        throw new Error('State key collision. Include all retained facts or project explicitly.')
      }
      const weight = parent.probability.multiply(alternative.probability)
      const probability = previous ? previous.probability.add(weight) : weight
      merged.set(id, Object.freeze({ value, probability }))
    }
  }
  const distribution = Object.freeze([...merged.values()])
  validate(distribution)
  return distribution
}

type Results = readonly StageResult<unknown>[]
type Step = Readonly<{ name: string; run: (input: Distribution<unknown>) => Distribution<unknown> }>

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
    const step: Step = { name, run: input => advance(input as Distribution<Current>, operation, key) }
    return new Experiment(this.start, [...this.steps, step])
  }

  evaluate(): History {
    const results: StageResult<unknown>[] = []
    let distribution = this.start
    for (const step of this.steps) {
      try {
        distribution = step.run(distribution)
        results.push(Object.freeze({ name: step.name, distribution }))
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        throw new Error(`${step.name}: ${reason}`, { cause: error })
      }
    }
    // Exactly one result per appended step, in declaration order.
    return Object.freeze(results) as History
  }
}

export const defineExperiment = Experiment.from
