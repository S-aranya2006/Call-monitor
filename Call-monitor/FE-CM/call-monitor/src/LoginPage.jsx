import React, { useState } from 'react'
import { useAuth } from './AuthContext'
import './LoginPage.css'
import logo from './assets/logo.webp'
export default function LoginPage() {
    const { login, error, setError } = useAuth()
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [showPwd, setShowPwd] = useState(false)
    const [loading, setLoading] = useState(false)
    const [shake, setShake] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!username.trim() || !password) { setError('Please fill in all fields.'); return }
        setLoading(true)
        setError('')
        const ok = await login(username, password)
        setLoading(false)
        if (!ok) {
            setShake(true)
            setTimeout(() => setShake(false), 500)
        }
    }

    return (
        <div className="login-root">
            {/* Background blobs */}
            <div className="login-blob blob-1" />
            <div className="login-blob blob-2" />
            <div className="login-blob blob-3" />

            <div className={`login-card ${shake ? 'shake' : ''}`}>
                {/* Logo / Brand */}
                <div className="login-brand" style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}>
                    <img
                        src={logo}
                        alt="Mediamatic Studio"
                        style={{ maxWidth: '89%', height: 'auto', maxHeight: '140px', objectFit: 'contain' }}
                    />
                </div>

                <div className="login-divider" />

                {/* <h2 className="login-title">Sign in to your account</h2>
                <p className="login-subtitle">Enter your credentials to continue</p> */}

                <form className="login-form" onSubmit={handleSubmit} noValidate>
                    {/* Username */}
                    <div className="login-field">
                        <label htmlFor="lp-username">Username</label>
                        <div className="login-input-wrap">
                            <span className="login-input-icon">
                                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                    <circle cx="12" cy="7" r="4" />
                                </svg>
                            </span>
                            <input
                                id="lp-username"
                                type="text"
                                className="login-input"
                                placeholder="e.g. John Doe"
                                value={username}
                                onChange={e => { setUsername(e.target.value); setError('') }}
                                autoComplete="username"
                                autoFocus
                            />
                        </div>
                    </div>

                    {/* Password */}
                    <div className="login-field">
                        <label htmlFor="lp-password">Password</label>
                        <div className="login-input-wrap">
                            <span className="login-input-icon">
                                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                </svg>
                            </span>
                            <input
                                id="lp-password"
                                type={showPwd ? 'text' : 'password'}
                                className="login-input"
                                placeholder="Enter your password"
                                value={password}
                                onChange={e => { setPassword(e.target.value); setError('') }}
                                autoComplete="current-password"
                            />
                            <button type="button" className="login-eye" onClick={() => setShowPwd(s => !s)} tabIndex={-1}>
                                {showPwd ? (
                                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                                        <line x1="1" y1="1" x2="23" y2="23" />
                                    </svg>
                                ) : (
                                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                        <circle cx="12" cy="12" r="3" />
                                    </svg>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Error */}
                    {error && (
                        <div className="login-error">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                            </svg>
                            {error}
                        </div>
                    )}

                    {/* Submit */}
                    <button type="submit" className="login-btn" disabled={loading}>
                        {loading ? (
                            <span className="login-spinner" />
                        ) : (
                            <>
                                Sign In
                                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                    <line x1="5" y1="12" x2="19" y2="12" />
                                    <polyline points="12 5 19 12 12 19" />
                                </svg>
                            </>
                        )}
                    </button>
                </form>
            </div>
        </div>
    )
}
