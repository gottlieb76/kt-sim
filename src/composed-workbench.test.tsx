// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import { evaluateWorkbench } from './application/workbench-evaluation'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('cancels superseded calculations and inspects exact stages without another evaluation', async () => {
  const requests: FakeWorker[] = []
  class FakeWorker {
    onmessage?: (event: { data: ReturnType<typeof evaluateWorkbench> }) => void
    terminate = vi.fn()
    postMessage = vi.fn()
    constructor() { requests.push(this) }
  }
  vi.stubGlobal('Worker', FakeWorker)
  const user = userEvent.setup()
  render(<App />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Dice in the pool' }), '12')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Shared reroll budget' }), '12')
  expect(requests[0].terminate).toHaveBeenCalled()
  expect(requests[1].terminate).toHaveBeenCalled()
  const finish = (worker: FakeWorker) => act(() => worker.onmessage?.({
    data: evaluateWorkbench(worker.postMessage.mock.calls[0][0]),
  }))
  finish(requests[0])
  expect(screen.getByRole('status').textContent).toContain('Calculating')
  finish(requests[2])
  const stages = screen.getAllByRole('button', { expanded: false })
  expect(stages.map(stage => stage.textContent)).toEqual([
    'Roll dice', 'Initial roll',
    ...Array.from({ length: 12 }, (_, slot) => [
      `Select for reroll ${slot + 1}`, `Replace for reroll ${slot + 1}`, `After reroll ${slot + 1}`,
    ]).flat(),
  ])
  expect(screen.queryByText('Exact probability')).toBeNull()
  const finalResults = screen.getByRole('heading', { name: 'Final results' })
  await user.click(stages[0])
  expect(stages[0].getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText('Face counts for interchangeable dice.')).toBeTruthy()
  expect(screen.getAllByText('1/2176782336')).toHaveLength(2)
  expect(screen.getByRole('heading', { name: 'Final results' })).toBe(finalResults)
  await user.click(stages[1])
  expect(stages[0].getAttribute('aria-expanded')).toBe('true')
  expect(stages[1].getAttribute('aria-expanded')).toBe('true')
  await user.click(stages[0])
  expect(screen.queryByText('Face counts for interchangeable dice.')).toBeNull()
  expect(requests).toHaveLength(3)

  await user.selectOptions(screen.getByRole('combobox', { name: 'Shared reroll budget' }), '0')
  act(() => requests[3].onmessage?.({ data: {
    status: 'error', message: 'Roll dice: maxStates limit exceeded. Reduce dice.',
  } }))
  expect(screen.getByRole('alert').textContent).toContain('Reduce dice')
  expect(screen.queryByRole('button', { name: 'Roll dice' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Final results' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Reset example' }))
  finish(requests[4])
  expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(5)
  expect(screen.queryByRole('alert')).toBeNull()
})
