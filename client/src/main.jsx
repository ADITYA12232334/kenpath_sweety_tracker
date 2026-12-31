import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, ArrowRight } from 'lucide-react'
import { api } from './api.js'
import { Brand, Dashboard } from './dashboard.jsx'
import './styles.css'

function SignIn({ onSignIn }) {
  const [signUp, setSignUp] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setPending(true)
    setError('')
    const body = Object.fromEntries(new FormData(event.currentTarget))
    try {
      onSignIn(await api(signUp ? '/auth/register' : '/auth/login', { method: 'POST', body }))
    } catch (error) {
      setError(error.message)
    } finally {
      setPending(false)
    }
  }

  return <main className="auth-wrap">
    <section className="auth-intro">
      <Brand />
      <div className="auth-intro-copy">
        <span className="eyebrow">BLOOD GLUCOSE TRACKER</span>
        <h1>A clearer view of your glucose.</h1>
        <p>Keep your daily readings together and see how they add up over time.</p>
      </div>
      <Activity aria-hidden="true" className="auth-decoration" />
    </section>
    <section className="auth-panel">
      <form className="auth-form" key={signUp} onSubmit={submit}>
        <h2>{signUp ? 'Create an account' : 'Welcome back'}</h2>
        <p>{signUp ? 'Start tracking your daily glucose readings.' : 'Sign in to see your glucose readings.'}</p>
        {signUp && <label>Name<input name="name" autoComplete="name" maxLength={100} required /></label>}
        <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Password<input name="password" type="password" autoComplete={signUp ? 'new-password' : 'current-password'} required minLength={signUp ? 8 : undefined} /></label>
        {signUp && <small>Use at least 8 characters.</small>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary auth-submit" disabled={pending}>
          {pending ? 'Please wait…' : signUp ? 'Create account' : 'Sign in'} <ArrowRight size={17} />
        </button>
        <p className="auth-switch">{signUp ? 'Already have an account?' : 'New to Sweety?'}{' '}
          <button type="button" className="text-button" disabled={pending} onClick={() => { setSignUp(!signUp); setError('') }}>
            {signUp ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </form>
    </section>
  </main>
}

function App() {
  const [session, setSession] = useState(undefined)
  const [startupError, setStartupError] = useState('')
  const clearSession = useCallback(() => setSession(null), [])

  useEffect(() => {
    const controller = new AbortController()
    api('/auth/session', { signal: controller.signal }).then(setSession).catch((error) => {
      if (error.name === 'AbortError') return
      if (error.status === 401) setSession(null)
      else setStartupError('Could not reach Sweety. Reload the page to try again.')
    })
    return () => controller.abort()
  }, [])

  if (startupError) return <main className="loading-screen" role="alert">{startupError}</main>
  if (session === undefined) return <main className="loading-screen" role="status">Loading Sweety…</main>
  if (!session) return <SignIn onSignIn={setSession} />
  return <Dashboard session={session} onSignOut={clearSession} />
}

createRoot(document.getElementById('root')).render(<App />)
