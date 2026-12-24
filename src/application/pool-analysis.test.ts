import { expect, it } from 'vitest'
import { inspectCheckpoints } from './pool-analysis'
import { calculateComposedPool } from './composed-calculator'
import { evaluateWorkbench } from './workbench-evaluation'

const config = { dice: 4, hitTarget: 3, critTarget: 6, rerolls: 1, policy: 'misses' as const }

it('prepares exact stage summaries and clamps selection after the budget shrinks', () => {
  const result = inspectCheckpoints(calculateComposedPool({ ...config, rerolls: 0 }), 12)
  expect(result.status).toBe('ready')
  expect(result.selectedIndex).toBe(0)
  expect(result.summary.successes.toString()).toBe('8/3')
  expect(result.successes.get(4)?.toString()).toBe('16/81')
})

it('returns an actionable configuration error without partial results', () => {
  const result = evaluateWorkbench({ ...config, dice: 13 })
  expect(result).toEqual({ status: 'error', message: 'Use 1–12 dice' })
})

it('rejects invalid stage selections with an actionable error', () => {
  for (const index of [NaN, 1.5, -1, Infinity]) {
    expect(() => inspectCheckpoints(calculateComposedPool(config), index)).toThrow('Stage selection must be a nonnegative integer')
  }
})
