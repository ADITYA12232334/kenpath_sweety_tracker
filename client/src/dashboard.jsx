import { useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight,
  CircleCheck, ClipboardList, Coffee, Droplet, LayoutGrid, LogOut, Moon, Pencil, Plus, Sun, Trash2, Utensils, X,
} from 'lucide-react'
import { api } from './api.js'

export function Brand() {
  return <div className="brand"><span className="brand-icon"><Activity size={22} /></span>Sweety<span>.</span></div>
}


const slots = [
  { id: 1, label: 'Morning (fasting)', Icon: Sun },
  { id: 2, label: 'After breakfast', Icon: Coffee },
  { id: 3, label: 'After lunch', Icon: Utensils },
  { id: 4, label: 'After dinner', Icon: Moon },
]
const periods = [
  { key: 'daily', label: 'Daily' },
  { key: 'monthToDate', label: 'Month-to-date' },
  { key: 'monthly', label: 'Previous month' },
]
const formatDate = (date, options) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
  .format(new Date(date + 'T00:00:00Z'))
const longDate = (date) => formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })

function stepDate(value, amount) {
  const date = new Date(value + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

function rangeLabel({ startDate, endDate }) {
  if (startDate === endDate) return longDate(endDate)
  return formatDate(startDate, { day: 'numeric', month: 'short' }) + ' – ' + longDate(endDate)
}

function DateSelector({ date, today, onChange }) {
  const previous = stepDate(date, -1)
  return <div className="date-selector">
    <button className="date-arrow" aria-label="Previous day" disabled={previous < '0002-01-01'}
      onClick={() => onChange(previous)}><ChevronLeft size={18} /></button>
    <label className="date-picker">
      <CalendarDays size={17} aria-hidden="true" />
      <span aria-hidden="true">{longDate(date)}</span>
      <input type="date" aria-label="Report date" value={date} min="0002-01-01" max={today}
        onChange={(event) => {
          if (event.target.value && event.target.validity.valid) onChange(event.target.value)
        }} />
    </label>
    <button className="date-arrow" aria-label="Next day" disabled={date >= today}
      onClick={() => onChange(stepDate(date, 1))}><ChevronRight size={18} /></button>
  </div>
}

function Summary({ report, period, onPeriod }) {
  const stats = report && [
    { label: 'Highest', value: report.highest, Icon: ArrowUpRight, style: 'amber' },
    { label: 'Lowest', value: report.lowest, Icon: ArrowDownRight, style: 'blue' },
    { label: 'Average', value: report.average?.toFixed(1), Icon: Activity, style: 'mint' },
    { label: 'Readings', value: report.count, Icon: ClipboardList, style: 'lilac' },
  ]
  return <section className="report" aria-labelledby="report-title">
    <div className="section-heading"><h2 id="report-title">Glucose summary</h2>{report && <span>{rangeLabel(report)}</span>}</div>
    <div className="periods" role="group" aria-label="Report period">
      {periods.map(({ key, label }) => <button key={key} className={period === key ? 'active' : ''}
        aria-pressed={period === key} onClick={() => onPeriod(key)}>{label}</button>)}
    </div>
    {report && (report.count ? <div className="stats">
      {stats.map(({ label, value, Icon, style }) => <article className="stat" key={label}>
        <span className={'tile-icon ' + style}><Icon size={19} /></span>
        <p>{label}</p>
        <div className="stat-value">{value} {label !== 'Readings' && <small>mg/dL</small>}</div>
      </article>)}
    </div> : <div className="empty"><Activity size={22} /><strong>No readings for this period</strong>
      <p>Log a glucose reading to see it here.</p></div>)}
  </section>
}

function ReadingActions({ reading, onEdit, onDelete }) {
  const { label } = slots[reading.slot - 1]
  return <div className="row-actions">
    <button className="icon-button" title="Edit reading" aria-label={'Edit ' + label} onClick={() => onEdit(reading)}><Pencil size={16} /></button>
    <button className="icon-button delete" title="Delete reading" aria-label={'Delete ' + label} onClick={() => onDelete(reading)}><Trash2 size={16} /></button>
  </div>
}

function DailyReadings({ readings, onEdit, onDelete }) {
  return <section className="panel daily-panel" aria-labelledby="daily-title">
    <div className="panel-heading">
      <div><h2 id="daily-title">Daily readings</h2><p>Glucose readings by time slot</p></div>
      <span className="count-pill">{readings.length} of 4 logged</span>
    </div>
    <ul className="daily-list">
      {slots.map(({ id, label, Icon }) => {
        const reading = readings.find(({ slot }) => slot === id)
        return <li key={id}>
          <div className="reading-label"><span className="slot-icon"><Icon size={18} /></span><span>{label}</span></div>
          {reading ? <><div className="reading-value">{reading.value} <small>mg/dL</small></div>
            <ReadingActions reading={reading} onEdit={onEdit} onDelete={onDelete} /></>
            : <span className="unlogged">Not logged</span>}
        </li>
      })}
    </ul>
  </section>
}

function ReadingLog({ readings, onEdit, onDelete }) {
  if (!readings.length) return <div className="empty"><ClipboardList size={22} /><strong>Your reading log is empty</strong>
    <p>Add a glucose reading to get started.</p></div>
  return <section aria-label="Reading history" className="panel log-panel">
    <table>
      <thead><tr><th scope="col">Date</th><th scope="col">Time slot</th><th scope="col">Glucose</th><th scope="col">Actions</th></tr></thead>
      <tbody>{readings.map((reading) => <tr key={reading.id}>
        <td>{formatDate(reading.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
        <td>{slots[reading.slot - 1].label}</td>
        <td className="reading-value">{reading.value} <small>mg/dL</small></td>
        <td><ReadingActions reading={reading} onEdit={onEdit} onDelete={onDelete} /></td>
      </tr>)}</tbody>
    </table>
  </section>
}

function ReadingForm({ date, today, daily, editing, onCancel, onSave, onAuthError, panelRef }) {
  const [day, setDay] = useState(editing?.date || date)
  const [slot, setSlot] = useState(editing?.slot || '')
  const [value, setValue] = useState(editing?.value ?? '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const atCapacity = day === date && daily.length === 4 && !editing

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
        {slots.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
      </select></label>
      <label>Glucose value
        <div className="value-input"><input type="text" inputMode="numeric" value={value}
          placeholder="e.g. 110" required onChange={(event) => { setValue(event.target.value); setError('') }} />
          <span>mg/dL</span></div>
      </label>
      {(error || atCapacity) && <p className="error" role={error ? 'alert' : undefined}>{error || 'You can add only 4 readings per day.'}</p>}
      <button className="primary save-button" disabled={pending}><Plus size={18} />
        {pending ? 'Saving…' : editing ? 'Save changes' : 'Save reading'}</button>
    </form>
  </section>
}

function useData(path, revision, onAuthError) {
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then((data) => setResult({ path, revision, data })).catch((error) => {
      if (controller.signal.aborted) return
      if (error.status === 401) onAuthError()
      else setResult({ path, revision, error: error.message })
    })
    return () => controller.abort()
  }, [path, revision, onAuthError])
  if (!path) return {}
  if (result.path !== path || result.revision !== revision) return { pending: true }
  return result
}

export function Dashboard({ session: { user, today }, onSignOut }) {
  const [view, setView] = useState('overview')
  const [date, setDate] = useState(today)
  const [period, setPeriod] = useState('daily')
  const [editing, setEditing] = useState(null)
  const [revision, setRevision] = useState(0)
  const [formVersion, setFormVersion] = useState(0)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [removing, setRemoving] = useState(false)
  const panel = useRef(null)
  const dialog = useRef(null)
  const reports = useData('/reports?date=' + date, revision, onSignOut)
  const history = useData(view === 'log' ? '/readings' : null, revision, onSignOut)

  useEffect(() => {
    if (deleting && !dialog.current.open) dialog.current.showModal()
    if (!deleting && dialog.current.open) dialog.current.close()
  }, [deleting])

  function selectDate(nextDate) {
    setDate(nextDate)
    setEditing(null)
    setFormVersion((version) => version + 1)
  }

  function openEditor(reading = null) {
    setEditing(reading)
    setFormVersion((version) => version + 1)
    window.requestAnimationFrame(() => {
      panel.current?.scrollIntoView({ block: 'nearest' })
      panel.current?.querySelector('input[inputmode]')?.focus({ preventScroll: true })
    })
  }

  function onSave(reading, wasEdit) {
    selectDate(reading.date)
    setPeriod('daily')
    setRevision((current) => current + 1)
    setActionError('')
    setNotice(wasEdit ? 'Reading updated.' : 'Reading saved.')
  }

  async function remove() {
    setRemoving(true)
    setActionError('')
    try {
      await api('/readings/' + deleting.id, { method: 'DELETE' })
      if (editing?.id === deleting.id) {
        setEditing(null)
        setFormVersion((version) => version + 1)
      }
      setRevision((current) => current + 1)
      setNotice('Reading deleted.')
      setDeleting(null)
    } catch (error) {
      if (error.status === 401) onSignOut()
      else setActionError(error.message)
    } finally {
      setRemoving(false)
    }
  }

  async function signOut() {
    setActionError('')
    try {
      await api('/auth/logout', { method: 'POST' })
      onSignOut()
    } catch (error) {
      setActionError(error.message)
    }
  }

  const overview = view === 'overview'
  const state = overview ? reports : history
  const daily = reports.data?.daily.readings ?? []
  const firstName = user.name.trim().split(/\s+/)[0]
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((name) => Array.from(name)[0]).join('').toUpperCase()
  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Main navigation">
        <p className="nav-label">WORKSPACE</p>
        <button aria-current={overview ? 'page' : undefined} onClick={() => setView('overview')}><LayoutGrid size={19} />Overview</button>
        <button aria-current={!overview ? 'page' : undefined} onClick={() => setView('log')}><ClipboardList size={19} />Reading log</button>
      </nav>
      <div className="account">
        <span className="avatar" aria-hidden="true">{initials}</span>
        <span className="account-name" title={user.name}>{user.name}</span>
        <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={18} /></button>
      </div>
    </aside>
    <main className="dashboard">
      <header className="topbar">
        <div className="breadcrumb"><ChartNoAxesCombined size={17} /> Glucose tracker <ChevronRight size={14} />
          <strong>{overview ? 'Overview' : 'Reading log'}</strong></div>
        <span className="topbar-date"><CalendarDays size={15} />{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </header>
      <div className="workspace">
        <section className="welcome">
          <div><p className="eyebrow"><span /> BLOOD GLUCOSE TRACKER</p>
            <h1>{overview ? `Hi, ${firstName}` : 'Reading log'}</h1>
            <p>{overview ? 'Here’s a look at your glucose readings.' : 'Browse, edit, or delete your previous readings.'}</p></div>
          {overview ? <DateSelector date={date} today={today} onChange={selectDate} />
            : <button className="primary" onClick={() => openEditor()}><Plus size={18} />Add reading</button>}
        </section>
        {notice && <div className="notice" role="status"><CircleCheck size={18} />{notice}
          <button className="icon-button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={16} /></button></div>}
        {actionError && !deleting && <p className="error" role="alert">{actionError}</p>}
        <div className="columns">
          <div className="main-column">
            {state.error && <div className="empty" role="alert"><strong>{state.error}</strong>
              <button className="text-button" onClick={() => setRevision((current) => current + 1)}>Try again</button></div>}
            {state.pending && <div className="empty" role="status">Loading readings…</div>}
            {overview && reports.data && <>
              <Summary report={reports.data[period]} period={period} onPeriod={setPeriod} />
              {period === 'daily' && <DailyReadings readings={daily} onEdit={openEditor} onDelete={setDeleting} />}
            </>}
            {!overview && history.data && <ReadingLog readings={history.data} onEdit={openEditor} onDelete={setDeleting} />}
          </div>
          <ReadingForm key={formVersion} date={date} today={today} daily={daily} editing={editing}
            onCancel={() => openEditor()} onSave={onSave} onAuthError={onSignOut} panelRef={panel} />
        </div>
      </div>
    </main>
    <dialog ref={dialog} aria-labelledby="delete-title" onCancel={(event) => {
      event.preventDefault()
      if (!removing) { setDeleting(null); setActionError('') }
    }}>
      <h2 id="delete-title">Delete this reading?</h2>
      <p>This entry will be removed from your log and reports.</p>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      <div className="dialog-actions">
        <button className="secondary" autoFocus disabled={removing} onClick={() => { setDeleting(null); setActionError('') }}>Cancel</button>
        <button className="danger" disabled={removing} onClick={remove}>{removing ? 'Deleting…' : 'Delete reading'}</button>
      </div>
    </dialog>
  </div>
}
