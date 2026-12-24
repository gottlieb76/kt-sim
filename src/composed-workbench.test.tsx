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
  const stage = screen.getByRole('combobox', { name: 'Inspect stage' })
  expect(stage).toHaveProperty('value', '37')
  await user.selectOptions(stage, '0')
  expect(screen.getByText('Face counts for interchangeable dice.')).toBeTruthy()
  expect(screen.getAllByText('1/2176782336')).toHaveLength(2)
  expect(requests).toHaveLength(3)

  await user.selectOptions(screen.getByRole('combobox', { name: 'Shared reroll budget' }), '0')
  act(() => requests[3].onmessage?.({ data: {
    status: 'error', message: 'Roll dice: maxStates limit exceeded. Reduce dice.',
  } }))
  expect(screen.getByRole('alert').textContent).toContain('Reduce dice')
  expect(screen.queryByRole('combobox', { name: 'Inspect stage' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Reset example' }))
  finish(requests[4])
  expect(screen.getByRole('combobox', { name: 'Inspect stage' })).toHaveProperty('value', '4')
  expect(screen.queryByRole('alert')).toBeNull()
})
