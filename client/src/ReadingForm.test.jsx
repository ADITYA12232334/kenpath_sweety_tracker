import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ReadingForm } from './ReadingForm.jsx'
import { api } from './api.js'

vi.mock('./api.js', () => ({ api: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const date = '2026-10-15'
const fullDay = [1, 2, 3, 4].map((slot) => ({ id: slot, date, slot, value: 103 }))

function setup(props = {}) {
  const user = userEvent.setup()
  const onSave = vi.fn()
  render(<ReadingForm date={date} today={date} daily={[]} onSave={onSave} {...props} />)
  return {
    user, onSave,
    value: screen.getByRole('textbox', { name: /glucose value/i }),
    slot: screen.getByRole('combobox'),
    submit: screen.getByRole('button', { name: /save/i }),
  }
}

test.each([
  ['', 'Please enter a glucose value.'],
  ['39', 'Enter a whole number'],
  ['123.5', 'Enter a whole number'],
  ['601', 'Enter a whole number'],
  ['110', 'Please choose a time slot.'],
])('shows a validation error before sending "%s" with no slot', async (input, error) => {
  const { user, value, submit } = setup()
  if (input) await user.type(value, input)
  await user.click(submit)
  expect(screen.getByRole('alert').textContent).toContain(error)
  expect(api).not.toHaveBeenCalled()
})

test('rejects future dates', async () => {
  const { user, value, submit } = setup({ initialSlot: 3 })
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-16' } })
  await user.type(value, '142')
  await user.click(submit)
  expect(screen.getByRole('alert').textContent).toContain('Date cannot be in the future.')
  expect(api).not.toHaveBeenCalled()
})

test('preserves the value after a duplicate and allows retrying in another slot', async () => {
  const { user, value, slot, submit, onSave } = setup({ initialSlot: 3 })
  const body = { date, slot: 4, value: 40 }
  const saved = { id: 8, ...body }
  api.mockRejectedValueOnce(new Error('After lunch is already logged.')).mockResolvedValueOnce(saved)
  await user.type(value, '40')
  await user.click(submit)
  expect(screen.getByRole('alert').textContent).toContain('After lunch is already logged.')
  expect(value.value).toBe('40')
  await user.selectOptions(slot, '4')
  await user.click(submit)
  expect(api).toHaveBeenLastCalledWith('/readings', { method: 'POST', body })
  expect(onSave).toHaveBeenCalledWith(saved, false)
})

test('disables new readings on a full day and allows choosing another date', () => {
  const { submit } = setup({ daily: fullDay })
  expect(screen.getByText(/only 4 readings per day/)).toBeTruthy()
  expect(submit.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-14' } })
  expect(submit.disabled).toBe(false)
})

test('edits an existing reading on a full day', async () => {
  const { user, value, submit, onSave } = setup({ daily: fullDay, editing: fullDay[0] })
  const body = { date, slot: 1, value: 600 }
  const saved = { id: 1, ...body }
  api.mockResolvedValueOnce(saved)
  await user.clear(value)
  await user.type(value, '600')
  await user.click(submit)
  expect(api).toHaveBeenCalledWith('/readings/1', { method: 'PUT', body })
  expect(onSave).toHaveBeenCalledWith(saved, true)
})
