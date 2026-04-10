import React, { createContext, useContext, useState, useEffect } from 'react'
import { API } from './api'

// ─── Default monitor users (can be expanded) ───────────────
const DEFAULT_USERS = [
    { id: 1, username: 'admin', password: 'admin123', displayName: 'Admin User', role: 'admin', location: '' },
    { id: 2, username: 'monitor1', password: 'monitor123', displayName: 'Login User', role: 'monitor', location: '' },
    { id: 3, username: 'saranya', password: 'saranya123', displayName: 'Saranya MMS', role: 'monitor', location: '' },
    { id: 4, username: 'priya', password: 'priya123', displayName: 'Priya Sharma', role: 'monitor', location: '' },
]

const STORAGE_KEY = 'cm_auth_user'
const USERS_KEY = 'cm_users'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
    // Load user list (allows adding new users at runtime)
    const [users, setUsers] = useState(() => {
        try {
            const stored = localStorage.getItem(USERS_KEY)
            return stored ? JSON.parse(stored) : DEFAULT_USERS
        } catch { return DEFAULT_USERS }
    })

    // Load current session
    const [currentUser, setCurrentUser] = useState(() => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY)
            return stored ? JSON.parse(stored) : null
        } catch { return null }
    })

    const [error, setError] = useState('')

    const login = async (username, password) => {
        setError('')
        try {
            const resp = await fetch(API.login, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            })
            if (!resp.ok) {
                setError('Invalid username or password.')
                return false
            }
            const data = await resp.json()
            const session = data.user
            setCurrentUser(session)
            localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
            localStorage.setItem('cm_token', data.token)
            return true
        } catch (e) {
            setError('Network error.')
            return false
        }
    }

    const logout = () => {
        setCurrentUser(null)
        localStorage.removeItem(STORAGE_KEY)
    }

    const addUser = (newUser) => {
        const updated = [...users, { ...newUser, id: Date.now() }]
        setUsers(updated)
        localStorage.setItem(USERS_KEY, JSON.stringify(updated))
    }

    return (
        <AuthContext.Provider value={{ currentUser, login, logout, error, setError, users, addUser }}>
            {children}
        </AuthContext.Provider>
    )
}

export const useAuth = () => useContext(AuthContext)
