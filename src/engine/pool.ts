import { Fraction } from './fraction'
import type { Distribution } from './probability'

export type RerollPolicy = 'misses' | 'twos' | 'non-crits'
export type PoolConfig = Readonly<{
  dice: number
  hitTarget: number
  critTarget: number
  rerolls: number
  policy: RerollPolicy
}>
/** Reduced state: original eligible misses are retained, but die identities and histories are discarded. */
export type PoolState = Readonly<{
  misses: number; hits: number; crits: number; eligible: number; eligibleMisses: number
}>
export type PoolStage = Readonly<{ name: string; distribution: Distribution<PoolState> }>

export function validatePoolConfig({ dice, hitTarget, critTarget, rerolls, policy }: PoolConfig): void {
  if (!Number.isInteger(dice) || dice < 1 || dice > 12) throw new Error('Use 1–12 dice')
  if (![hitTarget, critTarget].every(value => Number.isInteger(value) && value >= 2 && value <= 6)) {
    throw new Error('Thresholds must be from 2 to 6')
  }
  if (!Number.isInteger(rerolls) || rerolls < 0 || rerolls > dice) {
    throw new Error(`Set the reroll budget to a whole number between 0 and ${dice}.`)
  }
  if (!['misses', 'twos', 'non-crits'].includes(policy)) {
    throw new Error('Choose misses, twos, or non-crits as the reroll policy.')
  }
}

export function poolSummary(distribution: Distribution<PoolState>) {
  const expected = (count: (state: PoolState) => number) => distribution.reduce(
    (sum, branch) => sum.add(branch.probability.multiply(new Fraction(count(branch.value)))), new Fraction(0))
  return {
    successes: expected(state => state.hits + state.crits),
    crits: expected(state => state.crits),
    anyCrit: expected(state => Number(state.crits > 0)),
    allSuccesses: expected(state => Number(state.misses === 0)),
  }
}
