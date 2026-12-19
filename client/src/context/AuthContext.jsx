import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../api/client'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  const logout = useCallback(() => {
    window.localStorage.removeItem('devtrack_token')
    setUser(null)
  }, [])

  useEffect(() => {
    let active = true
    const token = window.localStorage.getItem('devtrack_token')
    const restoreSession = async () => {
      if (!token) {
        setIsLoading(false)
        return
      }

      try {
        const { data } = await api.get('/auth/me')
        if (active) setUser(data.data.user)
      } catch {
        if (active) logout()
      } finally {
        if (active) setIsLoading(false)
      }
    }

    restoreSession()
    const handleUnauthorized = () => logout()
    window.addEventListener('devtrack:unauthorized', handleUnauthorized)

    return () => {
      active = false
      window.removeEventListener('devtrack:unauthorized', handleUnauthorized)
    }
  }, [logout])

  const authenticate = useCallback(async (path, credentials) => {
    const { data } = await api.post(path, credentials)
    window.localStorage.setItem('devtrack_token', data.data.token)
    setUser(data.data.user)
    return data.data.user
  }, [])

  const value = useMemo(() => ({
    user,
    isLoading,
    isAuthenticated: Boolean(user),
    login: (credentials) => authenticate('/auth/login', credentials),
    register: (credentials) => authenticate('/auth/register', credentials),
    logout,
  }), [authenticate, isLoading, logout, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
