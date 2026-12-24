import { expect, it } from 'vitest'
import { Fraction } from '../engine'
import { type PoolConfig, type PoolStage } from '../engine/pool'
import { calculateComposedPool, defineCalculator } from './composed-calculator'
import { inspectCheckpoints } from './pool-analysis'

const settings: PoolConfig = { dice: 2, hitTarget: 3, critTarget: 6, policy: 'non-crits', rerolls: 2 }
const policies = ['misses', 'twos', 'non-crits'] as const
const thresholds = [2, 3, 4, 5, 6]
const policySettings = policies.flatMap(policy => thresholds.flatMap(hitTarget =>
  thresholds.map(critTarget => ({ policy, hitTarget, critTarget }))))

// Every path includes one replacement slot per requested reroll, even when
// there is no eligible die. Fix target IDs from the original roll.
function enumerate({ dice, hitTarget, critTarget, policy, rerolls }: PoolConfig) {
  const paths = 6 ** (dice + rerolls)
  const stages = Array.from({ length: rerolls + 1 }, () => new Map<string, number>())
  const reduced = stages.map(() => new Map<string, number>())
  const category = (face: number) => face >= critTarget ? 2 : face >= hitTarget ? 1 : 0
  for (let path = 0; path < paths; path++) {
    let digits = path
    function draw() {
      const face = digits % 6 + 1
      digits = Math.floor(digits / 6)
      return face
    }
    const faces = Array.from({ length: dice }, draw)
    const targets = faces.map((face, id) => ({ face, id, rank: category(face) }))
      .filter(({ face, rank }) => policy === 'twos' ? face === 2 : rank < (policy === 'misses' ? 1 : 2))
      .sort((a, b) => a.rank - b.rank)
    for (let stage = 0; stage <= rerolls; stage++) {
      if (stage > 0) {
        const replacement = draw()
        const target = targets[stage - 1]
        if (target) faces[target.id] = replacement
      }
      const hits = faces.filter(face => category(face) === 1).length
      const crits = faces.filter(face => category(face) === 2).length
      const misses = dice - hits - crits
      const eligible = targets.slice(stage)
      const eligibleMisses = eligible.filter(target => target.rank === 0).length
      const stateKey = `${misses},${hits},${crits},${eligible.length},${eligibleMisses}`
      const states = reduced[stage]
      states.set(stateKey, (states.get(stateKey) ?? 0) + 1)
      const key = `${hits},${crits}`
      const counts = stages[stage]
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }

  return stages.map((counts, index) => {
    const joint = new Map<string, string>()
    const successCounts = new Map<number, number>()
    let successes = 0, crits = 0, anyCrit = 0, allSuccesses = 0
    for (const [key, count] of counts) {
      const [hit, crit] = key.split(',').map(Number)
      const total = hit + crit
      joint.set(key, new Fraction(count, paths).toString())
      successCounts.set(total, (successCounts.get(total) ?? 0) + count)
      successes += total * count
      crits += crit * count
      if (crit > 0) anyCrit += count
      if (total === dice) allSuccesses += count
    }
    const ratio = (count: number) => new Fraction(count, paths).toString()
    return {
      reduced: new Map([...reduced[index]].map(([key, count]) => [key, ratio(count)])),
      joint,
      successes: new Map([...successCounts].map(([count, frequency]) => [count, ratio(frequency)])),
      summary: { successes: ratio(successes), crits: ratio(crits), anyCrit: ratio(anyCrit), allSuccesses: ratio(allSuccesses) },
    }
  })
}

const ratios = <K>(map: ReadonlyMap<K, Fraction>) =>
  new Map([...map].map(([key, p]) => [key, p.toString()]))

it.each(policySettings)('matches each calculator stage for $policy, hit $hitTarget+, crit $critTarget+', overrides => {
  const config = { ...settings, ...overrides }
  const stages = enumerate(config)
  for (const [index, expected] of stages.entries()) {
    const result = inspectCheckpoints(calculateComposedPool(config), index)
    expect(result.status).toBe('ready')
    expect(result.stages.map(stage => stage.name)).toEqual(['Initial roll', 'After reroll 1', 'After reroll 2'])
    expect(result.selectedIndex).toBe(index)
    expect(ratios(result.joint)).toEqual(expected.joint)
    expect(ratios(result.successes)).toEqual(expected.successes)
    expect(Object.fromEntries(Object.entries(result.summary).map(([key, p]) => [key, p.toString()])))
      .toEqual(expected.summary)
  }
})

it('preserves initial-only results, final-stage default and stage clamping', () => {
  const initial = inspectCheckpoints(calculateComposedPool({ ...settings, rerolls: 0 }), null)
  const final = inspectCheckpoints(calculateComposedPool(settings), null)
  const clamped = inspectCheckpoints(calculateComposedPool(settings), 99)
  expect(initial).toMatchObject({ status: 'ready', selectedIndex: 0 })
  expect(final).toMatchObject({ status: 'ready', selectedIndex: 2 })
  expect(final.summary.allSuccesses.toString()).toBe('169/324')
  expect(clamped).toEqual(final)
})

it.each([
  { dice: 0 }, { dice: 13 }, { dice: 1.5 },
  { hitTarget: 1 }, { critTarget: 7 }, { rerolls: -1 }, { rerolls: 3 }, { policy: 'all' },
])('rejects invalid calculator input %j', overrides => {
  expect(() => calculateComposedPool({ ...settings, ...overrides } as PoolConfig)).toThrow()
})

it('explains how to correct an invalid reroll budget or policy', () => {
  expect(() => calculateComposedPool({ ...settings, rerolls: 3 })).toThrow('between 0 and 2')
  expect(() => calculateComposedPool({ ...settings, policy: 'all' } as unknown as PoolConfig))
    .toThrow('Choose misses, twos, or non-crits')
})

function checkpointWeights(stages: readonly PoolStage[]) {
  return stages.map(({ name, distribution }) => {
    const weights = new Map(distribution.map(({ value, probability }) => {
      const { misses, hits, crits, eligible, eligibleMisses } = value
      return [`${misses},${hits},${crits},${eligible},${eligibleMisses}`, probability.toString()]
    }))
    expect(weights.size).toBe(distribution.length)
    return { name, weights }
  })
}

it.each(policySettings)('composes exact checkpoints for $policy, hit $hitTarget+, crit $critTarget+', overrides => {
  for (const rerolls of [0, 1, 2]) {
    const config = { ...settings, ...overrides, rerolls }
    const composed = checkpointWeights(calculateComposedPool(config))
    expect(composed.map(stage => stage.name)).toEqual([
      'Initial roll', ...Array.from({ length: rerolls }, (_, slot) => `After reroll ${slot + 1}`),
    ])
    expect(composed.map(stage => stage.weights)).toEqual(enumerate(config).map(stage => stage.reduced))
  }
})

it('keeps selection, replacement and classification separately inspectable', () => {
  const stages = defineCalculator({ ...settings, dice: 1, rerolls: 1, policy: 'twos', critTarget: 2 }).evaluate()
  expect(stages.map(stage => stage.name)).toEqual([
    'Roll dice', 'Initial roll', 'Select for reroll 1', 'Replace for reroll 1', 'After reroll 1',
  ])
  expect(stages[2].distribution).toContainEqual({
    value: { counts: { misses: 0, hits: 0, crits: 1, eligible: 1, eligibleMisses: 0 }, target: 'crits' },
    probability: new Fraction(1, 6),
  })
  expect(stages[3].distribution).toContainEqual({
    value: { counts: { misses: 1, hits: 0, crits: 0, eligible: 0, eligibleMisses: 0 }, target: null, face: null },
    probability: new Fraction(1, 6),
  })
})
