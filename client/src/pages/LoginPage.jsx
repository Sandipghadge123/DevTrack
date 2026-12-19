import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Command, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { getErrorMessage } from '../api/client'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login({ email: form.email.trim(), password: form.password })
      navigate('/dashboard', { replace: true })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not sign in. Check your details and try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-brand"><span className="brand-mark"><Command size={18} /></span><strong>devtrack<span className="brand-period">.</span></strong></div>
      <div className="auth-layout">
        <section className="auth-form-side">
          <div className="auth-form-wrap">
            <span className="eyebrow">WELCOME BACK</span>
            <h1>Good to see you<br />again.</h1>
            <p className="auth-intro">Sign in to pick up right where you left off.</p>
            {error && <div className="form-alert" role="alert">{error}</div>}
            <form className="auth-form" onSubmit={handleSubmit}>
              <label htmlFor="email">Email address</label>
              <div className="input-wrap"><Mail size={18} /><input id="email" type="email" autoComplete="email" placeholder="you@company.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></div>
              <div className="label-row"><label htmlFor="password">Password</label><a href="#password" onClick={(event) => event.preventDefault()}>Forgot password?</a></div>
              <div className="input-wrap"><LockKeyhole size={18} /><input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
              <button className="button button-primary auth-submit" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : <>Sign in <ArrowRight size={17} /></>}</button>
            </form>
            <p className="auth-switch">New to DevTrack? <Link to="/register">Create an account</Link></p>
            <p className="auth-legal">By continuing, you agree to our <a href="#terms" onClick={(event) => event.preventDefault()}>Terms</a> and <a href="#privacy" onClick={(event) => event.preventDefault()}>Privacy Policy</a>.</p>
          </div>
        </section>
        <aside className="auth-visual">
          <div className="auth-visual-grid" />
          <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
          <div className="visual-content">
            <span className="visual-kicker"><span />YOUR WORK, IN FLOW</span>
            <h2>Make room<br />for your best<br /><span>work.</span></h2>
            <p>A calmer way to plan projects, focus your team, and ship what matters.</p>
          </div>
          <div className="visual-note"><div className="note-dot" /><span>Everything is moving forward</span><strong>↗</strong></div>
          <span className="visual-index">01 — 03</span>
        </aside>
      </div>
    </div>
  )
}
