import { useState } from 'react'
import { Check, Coffee, Droplet, Moon, Plus, Sun, Utensils, X } from 'lucide-react'
import { api } from './api.js'

export const slots = [
  { id: 1, label: 'Morning (fasting)', Icon: Sun },
  { id: 2, label: 'After breakfast', Icon: Coffee },
  { id: 3, label: 'After lunch', Icon: Utensils },
  { id: 4, label: 'After dinner', Icon: Moon },
]

export function ReadingForm({ date, today, daily, editing, initialSlot, onCancel, onSave, onAuthError, panelRef }) {
  const [day, setDay] = useState(editing?.date || date)
  const [slot, setSlot] = useState(editing?.slot ?? initialSlot ?? '')
  const [value, setValue] = useState(editing?.value ?? '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const loggedSlots = day === date
    ? daily.filter((entry) => entry.id !== editing?.id).map((entry) => entry.slot)
    : []
  const atCapacity = loggedSlots.length === 4

  async function submit(event) {
    event.preventDefault()
    if (!String(value).trim()) return setError('Please enter a glucose value.')
    if (!/^\d+$/.test(String(value).trim()) || Number(value) < 40 || Number(value) > 600) {
      return setError('Enter a whole number between 40 and 600 mg/dl.')
    }
    if (!day) return setError('Please enter a valid date.')
    if (day > today) return setError('Date cannot be in the future.')
    if (atCapacity) return setError('You can add only 4 readings per day.')
    if (!slot) return setError('Please choose a time slot.')
    setError('')
    setPending(true)
    try {
      const saved = await api(editing ? '/readings/' + editing.id : '/readings', {
        method: editing ? 'PUT' : 'POST', body: { date: day, slot: Number(slot), value: Number(value) },
      })
      onSave(saved, Boolean(editing))
    } catch (error) {
      if (error.status === 401) onAuthError()
      else setError(error.message)
    } finally {
      setPending(false)
    }
  }

  return <section className="panel editor" ref={panelRef} aria-labelledby="form-title">
    <div className="editor-icon"><Droplet size={21} /></div>
    <div className="editor-heading">
      <div><h2 id="form-title">{editing ? 'Edit reading' : 'Log a reading'}</h2>
        <p>{editing ? 'Update this glucose entry.' : 'Add a blood glucose measurement.'}</p></div>
      {editing && <button className="icon-button" type="button" aria-label="Cancel edit" disabled={pending}
        onClick={onCancel}><X size={19} /></button>}
    </div>
    <form onSubmit={submit} noValidate>
      <label>Date<input type="date" min="0002-01-01" max={today} value={day} required
        onChange={(event) => { setDay(event.target.value); setError('') }} /></label>
      <label>Time slot<select value={slot} required onChange={(event) => { setSlot(event.target.value); setError('') }}>
        <option value="">Choose a time slot</option>
        {slots.map(({ id, label }) =>
          <option value={id} key={id}>{label}{loggedSlots.includes(id) ? ' (logged)' : ''}</option>)}
      </select></label>
      <label>Glucose value
        <span className="value-input"><input type="text" inputMode="numeric" value={value}
          placeholder="e.g. 110" required onChange={(event) => { setValue(event.target.value); setError('') }} />
          <span>mg/dL</span></span>
      </label>
      {(error || atCapacity) && <p className="error" role={error ? 'alert' : undefined}>{error || 'You can add only 4 readings per day.'}</p>}
      <button className="primary save-button" disabled={pending || atCapacity}>{editing ? <Check size={18} /> : <Plus size={18} />}
        {pending ? 'Saving…' : editing ? 'Save changes' : 'Save reading'}</button>
    </form>
  </section>
}
