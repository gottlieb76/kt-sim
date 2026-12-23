import { describe, expect, it } from 'vitest'
import { Fraction } from '../engine'
import { calculatePool, poolSummary } from '../engine/pool'
import type { PoolConfig, PoolState } from '../engine/pool'

const faces = [1, 2, 3, 4, 5, 6]
const policies = ['misses', 'twos', 'non-crits'] as const

function stateKey({ misses, hits, crits, eligible, eligibleMisses }: PoolState) {
  return [misses, hits, crits, eligible, eligibleMisses].join(',')
}

// Keep two labelled originals and two independent replacement draws. Decide all
// targets from the originals before looking at either replacement. The 6^4
// equiprobable paths also weight early checkpoints and unused slots correctly.
function enumerateTwoDice(config: PoolConfig) {
  const isMiss = (face: number) => face < Math.min(config.hitTarget, config.critTarget)
  const isCrit = (face: number) => face >= config.critTarget
  const canReroll = (face: number) => config.policy === 'twos' ? face === 2
    : config.policy === 'misses' ? isMiss(face) : !isCrit(face)
  const checkpoints = Array.from({ length: config.rerolls + 1 }, () => new Map<string, number>())

  for (const first of faces) for (const second of faces) {
    const originals = [first, second]
    const eligible = [0, 1].filter(index => canReroll(originals[index]))
    if (config.policy === 'non-crits') {
      eligible.sort((left, right) => Number(isMiss(originals[right])) - Number(isMiss(originals[left])))
    }

    for (const firstReplacement of faces) for (const secondReplacement of faces) {
      const replacements = [firstReplacement, secondReplacement]
      for (const [slot, counts] of checkpoints.entries()) {
        const targets = eligible.slice(0, slot)
        const current = originals.map((face, index) => {
          const replacementIndex = targets.indexOf(index)
          return replacementIndex < 0 ? face : replacements[replacementIndex]
        })
        const remaining = eligible.slice(targets.length)
        const misses = current.filter(isMiss).length
        const crits = current.filter(isCrit).length
        const key = stateKey({
          misses, hits: 2 - misses - crits, crits, eligible: remaining.length,
          eligibleMisses: remaining.filter(index => isMiss(originals[index])).length,
        })
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
  }
  return checkpoints
}

describe('calculator compatibility at named checkpoints', () => {
  it.each(policies)('Given two D6 and %s, When each budget slot is inspected, Then exact outcomes and eligibility match original-die enumeration', policy => {
    for (let hitTarget = 2; hitTarget <= 6; hitTarget++) {
      for (let critTarget = 2; critTarget <= 6; critTarget++) {
        for (const rerolls of [0, 1, 2]) {
          const config = { dice: 2, hitTarget, critTarget, rerolls, policy }
          const expected = enumerateTwoDice(config)
          const actual = calculatePool(config)
          expect(actual).toHaveLength(expected.length)

          for (const [slot, stage] of actual.entries()) {
            const name = slot === 0 ? 'Initial roll' : `After reroll ${slot}`
            expect(stage.name).toBe(name)
            const weights = new Map<string, Fraction>()
            for (const { value, probability } of stage.distribution) {
              const key = stateKey(value)
              weights.set(key, (weights.get(key) ?? new Fraction(0)).add(probability))
              expect(probability.numerator).toBeGreaterThanOrEqual(0n)
            }
            const context = `${policy}, hit ${hitTarget}, crit ${critTarget}, budget ${rerolls}, ${name}`
            expect(weights.size, context).toBe(expected[slot].size)
            for (const [key, count] of expected[slot]) {
              expect(weights.get(key)?.toString(), `${context}, state ${key}`).toBe(new Fraction(count, 6 ** 4).toString())
            }
          }
        }
      }
    }
  })

  it.each([
    { policy: 'misses', hitTarget: 3, critTarget: 6, initial: [2n, 3n], final: [8n, 9n] },
    { policy: 'twos', hitTarget: 6, critTarget: 2, initial: [5n, 6n], final: [29n, 36n] },
    { policy: 'non-crits', hitTarget: 6, critTarget: 6, initial: [1n, 6n], final: [11n, 36n] },
  ] as const)('Given $policy at each supported pool size, When the budget covers the whole pool, Then all-success probabilities match independent dice', ({ policy, hitTarget, critTarget, initial, final }) => {
    for (let dice = 1; dice <= 12; dice++) {
      const stages = calculatePool({ dice, hitTarget, critTarget, rerolls: dice, policy })
      expect(stages).toHaveLength(dice + 1)
      expect(poolSummary(stages[0].distribution).allSuccesses.toString()).toBe(
        new Fraction(initial[0] ** BigInt(dice), initial[1] ** BigInt(dice)).toString(),
      )
      expect(poolSummary(stages[dice].distribution).allSuccesses.toString()).toBe(
        new Fraction(final[0] ** BigInt(dice), final[1] ** BigInt(dice)).toString(),
      )
    }
  })
})
