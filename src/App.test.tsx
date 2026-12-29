// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { evaluateWorkbench } from './application/workbench-evaluation'
import type { PoolConfig } from './engine/pool'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('updates pool settings, reroll policies, inspected stages, and reset results', async () => {
  class TestWorker {
    onmessage?: (event: { data: ReturnType<typeof evaluateWorkbench> }) => void
    terminate() {}
    postMessage(config: PoolConfig) {
      queueMicrotask(() => this.onmessage?.({ data: evaluateWorkbench(config) }))
    }
  }
  vi.stubGlobal('Worker', TestWorker)
  const user = userEvent.setup()
  render(<App />)
  expect(screen.getByRole('combobox', { name: 'Dice in the pool' })).toHaveProperty('value', '4')
  expect(await screen.findByText('3.202', { selector: 'strong' })).toBeTruthy()
  expect(screen.getByText('2.667 expected successes')).toBeTruthy()
  const initialStage = screen.getByRole('button', { name: 'Initial roll', expanded: false })
  initialStage.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('button', { name: 'Initial roll', expanded: true })).toBe(initialStage)
  expect(screen.getByText('Classified counts and eligibility of original dice.')).toBeTruthy()
  expect(screen.getByText('3.202', { selector: 'strong' })).toBeTruthy()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Dice in the pool' }), '1')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Hit on' }), '4')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Which dice?' }), 'twos')
  expect(await screen.findByText('0.583', { selector: 'strong' })).toBeTruthy()
  const successes = screen.getByRole('heading', { name: 'Success distribution' }).closest('section')!
  expect(within(successes).getByText('58.33%')).toBeTruthy()
  expect(within(successes).getByText('7/12')).toBeTruthy()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Shared reroll budget' }), '0')
  expect(await screen.findByText('0.500', { selector: 'strong' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'After reroll 1' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Reset example' }))
  expect(await screen.findByText('3.202', { selector: 'strong' })).toBeTruthy()
})
