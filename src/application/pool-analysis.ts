import { ProbabilityTree } from '../engine'
import { poolSummary } from '../engine/pool'
import type { PoolStage } from '../engine/pool'

export function inspectCheckpoints(checkpoints: readonly PoolStage[], stageIndex: number | null) {
  if (stageIndex !== null && (!Number.isSafeInteger(stageIndex) || stageIndex < 0)) {
    throw new Error('Stage selection must be a nonnegative integer')
  }
  const stages = checkpoints.map(stage => ({ ...stage, summary: poolSummary(stage.distribution) }))
  const selectedIndex = Math.max(0, Math.min(stageIndex ?? stages.length - 1, stages.length - 1))
  const selected = stages[selectedIndex]
  const tree = ProbabilityTree.from('Results', selected.distribution)
  return {
    status: 'ready' as const, stages, selectedIndex, selected,
    summary: selected.summary, baseline: stages[0].summary,
    successes: tree.evaluate(state => state.hits + state.crits),
    joint: tree.evaluate(state => `${state.hits},${state.crits}`),
  }
}
