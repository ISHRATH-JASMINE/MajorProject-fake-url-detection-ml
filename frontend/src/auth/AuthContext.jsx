import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { AuthContext } from './authStore'

function storedUser() {
  try {
    const value = localStorage.getItem('user')
    return value ? JSON.parse(value) : null
  } catch {
    localStorage.removeItem('user')
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(storedUser)
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('token')))

  useEffect(() => {
    const handleExpired = () => {
      setUser(null)
      setLoading(false)
    }
    window.addEventListener('auth:expired', handleExpired)

    const token = localStorage.getItem('token')
    if (!token) {
      return () => window.removeEventListener('auth:expired', handleExpired)
    }

    api.get('/auth/me')
      .then(({ data }) => {
        setUser(data.user)
        localStorage.setItem('user', JSON.stringify(data.user))
      })
      .catch((error) => {
        if (error.response?.status === 401) {
          localStorage.removeItem('token')
          localStorage.removeItem('user')
          setUser(null)
        }
      })
      .finally(() => setLoading(false))

    return () => window.removeEventListener('auth:expired', handleExpired)
  }, [])

  const value = useMemo(() => ({
    user,
    loading,
    signIn({ token, user: signedInUser }) {
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(signedInUser))
      setUser(signedInUser)
    },
    signOut() {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      setUser(null)
    },
  }), [user, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
