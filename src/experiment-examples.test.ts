import { expect, it } from 'vitest'
import { groupedExample, orderingExample } from './experiment-examples'
import { defineExperiment, emptyPool, poolKey, rollPool, type GroupedPool } from './engine'

function faces(bins: readonly number[]) {
  return bins.flatMap((count, index) => Array<number>(count).fill(index + 1)).join(',')
}

function observed(pool: GroupedPool) {
  return JSON.stringify([
    faces(pool.originals), faces(pool.replacements), pool.selection?.count,
    pool.classification?.misses, pool.classification?.hits, pool.classification?.crits,
  ])
}

it.each([1, 2, 3].flatMap(dice => [1, 2, 3, 4, 5, 6].flatMap(target =>
  Array.from({ length: dice + 1 }, (_, budget) => ({ dice, target, budget })))))(
  'matches each named stage with $dice ordered dice, face $target and budget $budget',
  ({ dice, target, budget }) => {
    const [roll, select, reroll, classify, count] = groupedExample(dice, target, budget)
    expect([roll.name, select.name, reroll.name, classify.name, count.name])
      .toEqual(['Roll', 'Select', 'Reroll', 'Classify', 'Count successes'])
    const expected = Array.from({ length: 5 }, () => new Map<string, number>())
    function record(stage: number, ...fields: unknown[]) {
      const key = JSON.stringify(fields)
      const table = expected[stage]
      table.set(key, (table.get(key) ?? 0) + 1)
    }
    // Enumerate labeled dice and a fixed reserve of replacement rolls. Unused
    // replacements still count as equally likely paths. No engine stages or keys.
    const paths = 6 ** (dice + budget)
    for (let path = 0; path < paths; path++) {
      let remaining = path
      function draw() {
        const face = remaining % 6 + 1
        remaining = Math.floor(remaining / 6)
        return face
      }
      const initial = Array.from({ length: dice }, draw).sort()
      const originals: number[] = []
      const replacements: number[] = []
      for (const face of initial) {
        if (face === target && replacements.length < budget) replacements.push(draw())
        else originals.push(face)
      }
      replacements.sort()
      const final = [...originals, ...replacements]
      const misses = final.filter(face => face < 3).length
      const crits = final.filter(face => face === 6).length
      record(0, initial.join(','), '', undefined, undefined, undefined, undefined)
      record(1, initial.join(','), '', replacements.length, undefined, undefined, undefined)
      record(2, originals.join(','), replacements.join(','), undefined, undefined, undefined, undefined)
      record(3, originals.join(','), replacements.join(','), undefined, misses, dice - misses - crits, crits)
      record(4, dice - misses)
    }

    const distributions = [roll, select, reroll, classify].map(stage =>
      stage.distribution.map(entry => ({ key: observed(entry.value), probability: entry.probability })))
    distributions.push(count.distribution.map(entry => ({ key: JSON.stringify([entry.value]), probability: entry.probability })))
    for (const [index, distribution] of distributions.entries()) {
      const table = expected[index]
      expect(distribution).toHaveLength(table.size)
      let matchedPaths = 0
      for (const { key, probability } of distribution) {
        const frequency = table.get(key)
        expect(frequency).toBeGreaterThan(0)
        expect(probability.numerator * BigInt(paths)).toBe(probability.denominator * BigInt(frequency!))
        matchedPaths += frequency!
        table.delete(key)
      }
      expect(matchedPaths).toBe(paths)
    }
  },
)

it('changes exact success probability when two compatible operations trade places', () => {
  // First classification sets a baseline. Assignment forces a miss, while
  // reclassification restores four successful faces out of six.
  expect(orderingExample().map(p => p.toString())).toEqual(['2/3', '0'])
})

it('matches all 792 seven-dice histogram weights against ordered enumeration', () => {
  const paths = 6 ** 7
  const counts = new Map<string, number>()
  for (let path = 0; path < paths; path++) {
    let remaining = path
    const bins = [0, 0, 0, 0, 0, 0]
    for (let die = 0; die < 7; die++) {
      bins[remaining % 6]++
      remaining = Math.floor(remaining / 6)
    }
    const key = bins.join(',')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  const [roll] = defineExperiment(emptyPool()).then('Roll', rollPool(7), poolKey).evaluate()
  expect(roll.distribution).toHaveLength(792)
  for (const { value, probability } of roll.distribution) {
    const key = value.originals.join(',')
    expect(probability.numerator * BigInt(paths)).toBe(probability.denominator * BigInt(counts.get(key)!))
    counts.delete(key)
  }
  expect(counts.size).toBe(0)
})
