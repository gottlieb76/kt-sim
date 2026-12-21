/** Per evaluation. Counts are alternatives and entries, not bytes or elapsed time. */
export const defaultLimits = Object.freeze({
  maxAlternatives: 100_000,
  maxStates: 100_000,
  maxTransitions: 250_000,
  maxRetained: 150_000,
})

type Limit = keyof typeof defaultLimits
export type EvaluationLimits = Readonly<Record<Limit, number>>

export function evaluationLimits(overrides: Partial<EvaluationLimits>): EvaluationLimits {
  if (!overrides || Object.getPrototypeOf(overrides) !== Object.prototype) {
    throw new Error('Provide evaluation limits as a plain record')
  }
  for (const key of Reflect.ownKeys(overrides)) {
    const field = Object.getOwnPropertyDescriptor(overrides, key)!
    if (!Object.hasOwn(defaultLimits, key) || !field.enumerable || !Number.isSafeInteger(field.value) || field.value < 1) {
      throw new Error(`Invalid limit ${String(key)}. Supply a positive safe integer for a supported budget.`)
    }
  }
  return { ...defaultLimits, ...overrides }
}

/** Preflight and execution each use fresh counters. Never charge a prediction twice. */
export class Budget {
  private transitions = 0
  private retained = 0
  private readonly limits: EvaluationLimits

  constructor(limits: EvaluationLimits) {
    this.limits = limits
  }

  private check(key: Limit, count: number, used = 0) {
    if (count > this.limits[key] - used) {
      throw new Error(`${key} limit (${this.limits[key]}) exceeded. Reduce dice, targets or stages.`)
    }
  }

  checkWork(count: number, parents = 1) {
    this.check('maxAlternatives', count)
    this.check('maxTransitions', count * parents, this.transitions)
  }

  checkStates(count: number) {
    this.check('maxStates', count)
    this.check('maxRetained', count, this.retained)
  }

  generate(count: number, parents = 1) {
    this.checkWork(count, parents)
    this.transitions += count * parents
  }

  retain(count: number) {
    this.checkStates(count)
    this.retained += count
  }
}
