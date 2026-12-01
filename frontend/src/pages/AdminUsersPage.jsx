import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Search, ShieldCheck, Users } from 'lucide-react'
import { api, getErrorMessage } from '../api'
import { useAuth } from '../auth/authStore'
import { Card, EmptyState, ErrorBanner, LoadingState, PageHeading, StatCard } from '../components/ui'

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [workingId, setWorkingId] = useState('')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/admin/users')
      setUsers(data.users)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(loadUsers, 0)
    return () => window.clearTimeout(timer)
  }, [loadUsers])

  const adminCount = users.filter((account) => account.role === 'admin').length
  const regularUserCount = users.length - adminCount
  const filteredUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    if (!normalizedQuery) return users
    return users.filter((account) => (
      account.name.toLocaleLowerCase().includes(normalizedQuery)
      || account.email.toLocaleLowerCase().includes(normalizedQuery)
    ))
  }, [query, users])

  async function toggleRole(account) {
    const role = account.role === 'admin' ? 'user' : 'admin'
    setWorkingId(account.id)
    setError('')
    try {
      const { data } = await api.patch(`/admin/users/${account.id}/role`, { role })
      setUsers((previous) => previous.map((item) => item.id === account.id ? data.user : item))
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setWorkingId('')
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow="Administration"
        title="User management"
        description="Search accounts, review scan activity, and manage administrator access."
        action={
          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg border border-teal-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh users
          </button>
        }
      />

      <ErrorBanner className="mb-5">{error}</ErrorBanner>

      <section className="mb-6 grid gap-3 sm:grid-cols-2">
        <StatCard
          label="Admins"
          value={loading ? '—' : adminCount.toLocaleString()}
          note="Accounts with administrator access"
          icon={ShieldCheck}
          tone="teal"
        />
        <StatCard
          label="Regular users"
          value={loading ? '—' : regularUserCount.toLocaleString()}
          note="Accounts with standard access"
          icon={Users}
          tone="teal"
        />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Registered accounts</h2>
            <p className="mt-1 text-xs text-slate-500">
              {loading ? 'Loading account list…' : `${filteredUsers.length} of ${users.length} accounts`}
            </p>
          </div>
          <label className="relative block w-full sm:max-w-sm">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name or email"
              aria-label="Search users by name or email"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
            />
          </label>
        </div>

        {loading && !users.length ? (
          <LoadingState label="Loading users…" />
        ) : users.length === 0 ? (
          <EmptyState title="No registered accounts" />
        ) : filteredUsers.length === 0 ? (
          <EmptyState title="No matching accounts" description="Try another name or email address." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="bg-slate-50">
                <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Account</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3 text-right">Total scans</th>
                  <th className="px-5 py-3 text-right">Manage role</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((account) => {
                  const isCurrentAdmin = account.id === currentUser?.id
                  return (
                    <tr key={account.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-5 py-3.5">
                        <p className="text-xs font-bold text-slate-800">{account.name}</p>
                        <p className="mt-1 text-[11px] text-slate-500">{account.email}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${account.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                          {account.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${account.role === 'admin' ? 'text-teal-800' : 'text-slate-600'}`}>
                          {account.role === 'admin' ? <ShieldCheck size={14} /> : <Users size={14} />}
                          {account.role === 'admin' ? 'Admin' : 'Regular User'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs font-semibold tabular-nums text-slate-700">
                        {Number(account.totalScans || 0).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isCurrentAdmin || workingId === account.id}
                          onClick={() => toggleRole(account)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {workingId === account.id ? 'Saving…' : account.role === 'admin' ? 'Demote to User' : 'Promote to Admin'}
                        </button>
                        {isCurrentAdmin && <span className="ml-2 hidden text-[10px] text-slate-400 sm:inline">Current account protected</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
