import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight,
  CircleCheck, ClipboardList, LayoutGrid, LogOut, Pencil, Plus, RefreshCw, Stethoscope, Trash2, X,
} from 'lucide-react'
import { api } from './api.js'
import { ReadingForm, slots } from './ReadingForm.jsx'

export function Brand() {
  return <div className="brand"><span className="brand-icon"><Activity size={22} /></span>Sweety<span>.</span></div>
}


const TrendChart = lazy(() => import('./TrendChart.jsx'))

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
      <p>Choose another date to check for readings.</p></div>)}
  </section>
}

function ReadingActions({ reading, onEdit, onDelete }) {
  const { label } = slots[reading.slot - 1]
  return <div className="row-actions">
    <button className="icon-button" title="Edit reading" aria-label={'Edit ' + label} onClick={() => onEdit(reading)}><Pencil size={16} /></button>
    <button className="icon-button delete" title="Delete reading" aria-label={'Delete ' + label} onClick={() => onDelete(reading)}><Trash2 size={16} /></button>
  </div>
}

function DailyReadings({ readings, actions }) {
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
          {reading && <div className="reading-value">{reading.value} <small>mg/dL</small></div>}
          {reading && actions && <ReadingActions reading={reading} onEdit={actions.onEdit} onDelete={actions.onDelete} />}
          {!reading && actions && <button className="add-slot" aria-label={'Add ' + label}
            onClick={() => actions.onAdd(id)}><Plus size={15} /> Add</button>}
          {!reading && !actions && <span className="missing-slot">Not logged</span>}
        </li>
      })}
    </ul>
  </section>
}

function ReadingLog({ history: { readings, hasNext }, page, onPage, onEdit, onDelete }) {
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
    <nav className="pagination" aria-label="Reading log pages">
      <button disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft size={16} /> Previous</button>
      <span aria-live="polite">Page {page}</span>
      <button disabled={!hasNext} onClick={() => onPage(page + 1)}>Next <ChevronRight size={16} /></button>
    </nav>
  </section>
}

function useData(path, revision, onAuthError) {
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ path, revision, data })
    }).catch((error) => {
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

function ReportView({ data, period, onPeriod, actions }) {
  const report = data[period]
  return <>
    <Summary report={report} period={period} onPeriod={onPeriod} />
    {period === 'daily' && <DailyReadings readings={data.daily.readings} actions={actions} />}
    {period !== 'daily' && report.count > 0 &&
      <Suspense fallback={<div className="empty" role="status">Loading chart…</div>}>
        <TrendChart report={report} />
      </Suspense>}
  </>
}

function DashboardLayout({ user, today, onSignOut, navigation, title, children }) {
  const [logoutError, setLogoutError] = useState('')

  async function signOut() {
    setLogoutError('')
    try {
      await api('/auth/logout', { method: 'POST' })
      onSignOut()
    } catch (error) {
      setLogoutError(error.message)
    }
  }

  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((name) => Array.from(name)[0]).join('').toUpperCase()
  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      {navigation}
      <div className="account">
        <span className="avatar" aria-hidden="true">{initials}</span>
        <span className="account-name" title={user.name}>{user.name}</span>
        <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={18} /></button>
      </div>
    </aside>
    <main className="dashboard">
      <header className="topbar">
        <div className="breadcrumb"><ChartNoAxesCombined size={17} /> {user.role === 'doctor' ? 'Doctor workspace' : 'Glucose tracker'} <ChevronRight size={14} />
          <strong>{title}</strong></div>
        <span className="topbar-date"><CalendarDays size={15} />{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </header>
      <div className="workspace">
        {logoutError && <p className="error" role="alert">{logoutError}</p>}
        {children}
      </div>
    </main>
  </div>
}

function PatientDashboard({ user, today, onSignOut }) {
  const [view, setView] = useState('overview')
  const [date, setDate] = useState(today)
  const [period, setPeriod] = useState('daily')
  const [editing, setEditing] = useState(null)
  const [initialSlot, setInitialSlot] = useState('')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [formVersion, setFormVersion] = useState(0)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [removing, setRemoving] = useState(false)
  const panel = useRef(null)
  const dialog = useRef(null)
  const reports = useData('/reports?date=' + date, revision, onSignOut)
  const history = useData(view === 'log' ? `/readings?page=${page}&limit=10` : null, revision, onSignOut)

  useEffect(() => {
    if (deleting && !dialog.current.open) dialog.current.showModal()
    if (!deleting && dialog.current.open) dialog.current.close()
  }, [deleting])

  useEffect(() => {
    if (page > 1 && history.data?.readings.length === 0) setPage(page - 1)
  }, [page, history.data])

  function selectDate(nextDate) {
    setInitialSlot('')
    setDate(nextDate)
    setEditing(null)
    setFormVersion((version) => version + 1)
  }

  function openEditor(reading = null, slot = '') {
    setInitialSlot(slot)
    setEditing(reading)
    setFormVersion((version) => version + 1)
    window.requestAnimationFrame(() => {
      panel.current?.scrollIntoView({ block: 'nearest' })
      panel.current?.querySelector('input[inputmode]')?.focus({ preventScroll: true })
    })
  }

  function onSave(reading, wasEdit) {
    if (!wasEdit) setPage(1)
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

  const overview = view === 'overview'
  const state = overview ? reports : history
  const daily = reports.data?.daily.readings ?? []
  const firstName = user.name.trim().split(/\s+/)[0]
  const navigation = (
    <nav aria-label="Main navigation">
      <p className="nav-label">WORKSPACE</p>
      <button aria-current={overview ? 'page' : undefined} onClick={() => setView('overview')}><LayoutGrid size={19} />Overview</button>
      <button aria-current={!overview ? 'page' : undefined} onClick={() => setView('log')}><ClipboardList size={19} />Reading log</button>
    </nav>
  )
  return <DashboardLayout user={user} today={today} onSignOut={onSignOut} navigation={navigation}
    title={overview ? 'Overview' : 'Reading log'}>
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
        {overview && reports.data && <ReportView data={reports.data} period={period} onPeriod={setPeriod}
          actions={{ onAdd: (slot) => openEditor(null, slot), onEdit: openEditor, onDelete: setDeleting }} />}
        {!overview && history.data && <ReadingLog history={history.data}
          page={page} onPage={setPage} onEdit={openEditor} onDelete={setDeleting} />}
      </div>
      <ReadingForm key={formVersion} initialSlot={initialSlot} date={date} today={today} daily={daily} editing={editing}
        onCancel={() => openEditor()} onSave={onSave} onAuthError={onSignOut} panelRef={panel} />
    </div>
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
  </DashboardLayout>
}

function DoctorDashboard({ user, today, onSignOut }) {
  const [patientId, setPatientId] = useState(null)
  const [date, setDate] = useState(today)
  const [period, setPeriod] = useState('daily')
  const [revision, setRevision] = useState(0)
  const patients = useData('/doctor/patients', revision, onSignOut)
  const selected = patients.data?.find((patient) => patient.id === patientId) ?? patients.data?.[0]
  const path = selected ? `/doctor/patients/${selected.id}/reports?date=${date}` : null
  const reports = useData(path, revision, onSignOut)
  const error = patients.error || reports.error
  const navigation = (
    <nav className="patient-list" aria-label="Assigned patients">
      <p className="nav-label">ASSIGNED PATIENTS</p>
      {patients.data?.map((patient) =>
        <button key={patient.id} aria-current={selected.id === patient.id ? 'page' : undefined}
          onClick={() => setPatientId(patient.id)}>
          <span>{patient.name}</span>
          <small>{patient.email}</small>
        </button>)}
    </nav>
  )

  return <DashboardLayout user={user} today={today} onSignOut={onSignOut} navigation={navigation} title="Patient reports">
    <div className="doctor-reports">
      <section className="welcome">
        <div>
          <p className="eyebrow"><Stethoscope size={16} /> DOCTOR VIEW · READ ONLY</p>
          <h1>{selected?.name ?? 'Patient reports'}</h1>
          {selected && <p>{selected.email}</p>}
        </div>
        <div className="doctor-controls">
          {selected && <DateSelector date={date} today={today} onChange={setDate} />}
          <button className="secondary" title="Refresh patients and reports" aria-label="Refresh patients and reports"
            disabled={patients.pending} onClick={() => setRevision((value) => value + 1)}>
            <RefreshCw size={16} />
          </button>
        </div>
      </section>
      {error && <p className="error" role="alert">{error} Refresh to check your patient list.</p>}
      {patients.data?.length === 0 && <div className="empty">
        <strong>No patients assigned yet</strong>
        <p>Assigned patients will appear here when you refresh.</p>
      </div>}
      {(patients.pending || reports.pending) && <div className="empty" role="status">Loading patient reports…</div>}
      {reports.data && <div className="main-column">
        <ReportView data={reports.data} period={period} onPeriod={setPeriod} />
      </div>}
    </div>
  </DashboardLayout>
}

export function Dashboard({ session, onSignOut }) {
  const View = session.user.role === 'doctor' ? DoctorDashboard : PatientDashboard
  return <View user={session.user} today={session.today} onSignOut={onSignOut} />
}
