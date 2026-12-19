import { demo } from './demo'
import { expect, it } from 'vitest'

it('runs the three engine demonstrations without a browser', () => {
  const output = demo()
  expect(output).toContain('279,936 ordered rolls → 792 states')
  expect(output).toContain('Total probability: 1 (100.00%)')
  // 4^4 initial successes, plus exactly one two among four dice replaced by a success.
  expect(output).toContain('16/81 (19.75%)')
  expect(output).toContain('80/243 (32.92%)')
  expect(output).toMatch(/Initial roll\s+2\s+0\s+2/)
  expect(output).toMatch(/First replacement\s+1\s+1\s+1/)
  expect(output).toMatch(/Second replacement\s+0\s+2\s+0/)
})
