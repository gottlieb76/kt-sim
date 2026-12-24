import { defineCalculator } from './composed-calculator'
import type { PoolConfig } from '../engine/pool'

export function evaluateWorkbench(config: PoolConfig) {
  try {
    const stages = defineCalculator(config).evaluate().map(({ name, distribution }) => ({
      name,
      distribution: distribution.map(({ value, probability }) => ({
        value, exact: probability.toString(),
      })),
    }))
    return { status: 'ready' as const, stages }
  } catch (error) {
    return { status: 'error' as const, message: error instanceof Error ? error.message : 'Reset the example and try again.' }
  }
}

export type WorkbenchResult = ReturnType<typeof evaluateWorkbench>
