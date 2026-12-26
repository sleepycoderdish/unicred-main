// src/hooks/useRoleSync.js
// ─────────────────────────────────────────────────────────────
// Keeps the logged-in user's role (which lives inside the JWT access token)
// in step with the authoritative role in the database.
//
// A role change made by an admin (e.g. promoting a faculty to HOD, or the
// reverse) updates the DB immediately, but an already-open session keeps its
// old role until its token is reissued. This hook periodically — and on
// window focus / navigation — reads the real role from GET /api/users/me;
// if it differs from the token's role, it silently refreshes the access
// token (which the backend re-signs with the fresh role) so the UI updates
// on the user's next render, with no logout.
//
// Mounted once in AppShell, so it runs for every authenticated page.
// ─────────────────────────────────────────────────────────────

import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { performTokenRefresh } from '@/api/client'
import useAuthStore from '@/store/auth.store'
import { fetchMyProfile } from '@/api/users.api'

const STALE_MS = 30_000       // don't re-check more than ~twice a minute
const POLL_MS = 120_000       // safety poll every 2 minutes

export function useRoleSync() {
  const tokenRole = useAuthStore((s) => s.user?.role)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const location = useLocation()

  const { data, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['auth-role-check'],
    queryFn: async () => {
      const res = await fetchMyProfile() // { success, message, data: { role, ... } }
      return res?.data ?? null
    },
    enabled: isAuthenticated,
    staleTime: STALE_MS,
    refetchOnWindowFocus: true,
    refetchInterval: POLL_MS,
  })

  // Re-check on navigation too, but throttled by STALE_MS so we don't spam.
  useEffect(() => {
    if (!isAuthenticated) return
    if (Date.now() - dataUpdatedAt > STALE_MS) refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  // When the server role and the token role disagree, reissue the token.
  const serverRole = data?.role
  useEffect(() => {
    if (!serverRole || !tokenRole || serverRole === tokenRole) return

    // Saves the new token, so user.role updates and the sidebar and route guards
    // re-render. On failure, the next poll or focus tries again.
    performTokenRefresh().catch(() => {})
  }, [serverRole, tokenRole])
}

export default useRoleSync
