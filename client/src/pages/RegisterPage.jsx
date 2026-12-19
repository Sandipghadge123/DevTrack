import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Command, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { getErrorMessage } from '../api/client'
import { useAuth } from '../context/useAuth'

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (form.password.length < 8) {
      setError('Your password must be at least 8 characters.')
      return
    }
    if (form.password !== form.confirmPassword) {
      setError('Those passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), password: form.password })
      navigate('/dashboard', { replace: true })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not create your account. Please try again.'))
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
            <span className="eyebrow">GET STARTED</span>
            <h1>Build good<br />momentum.</h1>
            <p className="auth-intro">Create your workspace and make progress feel simple.</p>
            {error && <div className="form-alert" role="alert">{error}</div>}
            <form className="auth-form" onSubmit={handleSubmit}>
              <label htmlFor="name">Your name</label>
              <div className="input-wrap"><UserRound size={18} /><input id="name" autoComplete="name" placeholder="Alex Morgan" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required maxLength={100} /></div>
              <label htmlFor="email">Email address</label>
              <div className="input-wrap"><Mail size={18} /><input id="email" type="email" autoComplete="email" placeholder="you@company.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required maxLength={254} /></div>
              <label htmlFor="password">Password</label>
              <div className="input-wrap"><LockKeyhole size={18} /><input id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required minLength={8} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
              <label htmlFor="confirm-password">Confirm password</label>
              <div className="input-wrap"><LockKeyhole size={18} /><input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Enter your password again" value={form.confirmPassword} onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })} required minLength={8} /></div>
              <button className="button button-primary auth-submit" type="submit" disabled={submitting}>{submitting ? 'Creating account…' : <>Create account <ArrowRight size={17} /></>}</button>
            </form>
            <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
            <p className="auth-legal">By continuing, you agree to our <a href="#terms" onClick={(event) => event.preventDefault()}>Terms</a> and <a href="#privacy" onClick={(event) => event.preventDefault()}>Privacy Policy</a>.</p>
          </div>
        </section>
        <aside className="auth-visual">
          <div className="auth-visual-grid" />
          <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
          <div className="visual-content">
            <span className="visual-kicker"><span />A CLEARER WAY TO WORK</span>
            <h2>Small steps.<br />Meaningful<br /><span>progress.</span></h2>
            <p>Bring your projects and daily priorities together in one thoughtful space.</p>
          </div>
          <div className="visual-note"><div className="note-dot" /><span>A fresh start, made simple</span><strong>↗</strong></div>
          <span className="visual-index">02 — 03</span>
        </aside>
      </div>
    </div>
  )
}
