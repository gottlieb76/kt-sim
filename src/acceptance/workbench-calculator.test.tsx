// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'

afterEach(cleanup)

it('Given one D6 and a face-two reroll, When stages are selected by keyboard, Then the workbench shows exact distributions for the selected checkpoint', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Dice in the pool' }), '1')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Hit on' }), '4')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Which dice?' }), 'twos')

  const initial = screen.getByRole('button', { name: 'Initial roll' })
  const after = screen.getByRole('button', { name: 'After reroll 1' })
  expect(after.getAttribute('aria-pressed')).toBe('true')

  function successRow() {
    const section = screen.getByRole('heading', { name: 'Success distribution' }).closest('section')!
    return within(within(section).getByText('1 success').parentElement!)
  }

  expect(successRow().getByText('7/12')).toBeTruthy()
  initial.focus()
  await user.keyboard('{Enter}')
  expect(initial.getAttribute('aria-pressed')).toBe('true')
  expect(after.getAttribute('aria-pressed')).toBe('false')
  expect(successRow().getByText('1/2')).toBeTruthy()

  after.focus()
  await user.keyboard(' ')
  expect(after.getAttribute('aria-pressed')).toBe('true')
  expect(successRow().getByText('7/12')).toBeTruthy()
})
