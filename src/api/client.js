// src/api/client.js
// ─────────────────────────────────────────────────────────────
// Central Axios instance.
//
// Request interceptor:
//   Attaches the Bearer access token to every outgoing request
//   (unless the request is to an auth endpoint — those don't need it).
//
// Response interceptor:
//   On 401 Unauthorized: attempts a silent token refresh using the
//   HttpOnly refresh-token cookie (sent automatically by the browser).
//   If refresh succeeds → retries the original request with the new token.
//   If refresh fails    → clears auth state and redirects to login.
//
// Token refresh queue:
//   If multiple requests fail simultaneously with 401, only ONE refresh
//   call is made. All other requests wait for it to finish, then retry.
//   This prevents the "refresh storm" anti-pattern.
// ─────────────────────────────────────────────────────────────

import axios from 'axios'
import { AUTH_ENDPOINTS, API_BASE_URL } from '@/config/constants'
import useAuthStore from '@/store/auth.store'
import useSubscriptionStore from '@/store/subscription.store'

// ── Create instance ──────────────────────────────────────────
const apiClient = axios.create({
  // API_BASE_URL comes from src/config/constants.js — the ONE place in
  // this app that reads the VITE_API_URL environment variable. Every
  // request made through this axios instance is prefixed with it.
  baseURL: API_BASE_URL,
  timeout: 15000, // 15s — fail fast rather than hang
  headers: { 'Content-Type': 'application/json' },

  // withCredentials = true is REQUIRED for the browser to:
  //   (a) send the HttpOnly refresh-token cookie on requests
  //   (b) accept Set-Cookie headers from the backend
  // Without this, cookie-based refresh token auth DOES NOT WORK.
  withCredentials: true,
})

// ── Shared refresh (dedupe) ──────────────────────────────────
// A single in-flight refresh promise, shared by BOTH the response interceptor
// and ProtectedRoute's on-load refresh. Refresh tokens rotate on every use and
// the backend has reuse detection, so two concurrent refreshes with the same
// token would revoke the whole session. Deduping to ONE call at a time prevents
// that — and also absorbs React StrictMode's double effect invocation in dev.
let refreshPromise = null

/**
 * performTokenRefresh — refreshes the access token, at most once at a time.
 * Callers in this tab share one promise. Other tabs wait on a browser lock,
 * then use the newest refresh token: sending an already-used one makes the
 * backend end the whole session.
 * @returns {Promise<string>} the new access token
 */
export function performTokenRefresh() {
  if (refreshPromise) return refreshPromise

  // navigator.locks only exists on HTTPS and localhost.
  const run = navigator.locks
    ? navigator.locks.request('unicred-token-refresh', requestNewTokens)
    : requestNewTokens()

  refreshPromise = run.finally(() => {
    refreshPromise = null
  })
  return refreshPromise
}

async function requestNewTokens() {
  // Another tab may have saved a newer refresh token since this one loaded.
  await useAuthStore.persist.rehydrate()
  const { refreshToken, setTokens } = useAuthStore.getState()

  // Sent in the body too, because the cookie isn't delivered when the frontend
  // and backend are on different sites.
  const res = await apiClient.post(AUTH_ENDPOINTS.REFRESH_TOKEN, refreshToken ? { refreshToken } : {})
  const tokenData = res.data?.data ?? res.data
  setTokens(tokenData.accessToken, tokenData.refreshToken)
  return tokenData.accessToken
}

/**
 * isSessionRejected — true if the backend refused the refresh token, as opposed
 * to being unreachable or busy, when the session may still be good.
 */
export function isSessionRejected(err) {
  return [400, 401, 403].includes(err?.response?.status)
}

/**
 * isAuthEndpoint — returns true if the URL is an auth route.
 * These endpoints don't require a Bearer token and should not
 * trigger a token refresh loop if they return 401.
 */
function isAuthEndpoint(url = '') {
  const authPaths = [
    AUTH_ENDPOINTS.LOGIN,
    AUTH_ENDPOINTS.REGISTER,
    AUTH_ENDPOINTS.REFRESH_TOKEN,
    AUTH_ENDPOINTS.FORGOT_PASSWORD,
    AUTH_ENDPOINTS.RESET_PASSWORD,
    AUTH_ENDPOINTS.VERIFY_OTP,
    AUTH_ENDPOINTS.RESEND_OTP,
  ]
  return authPaths.some((path) => url.includes(path))
}

// ── Request interceptor ──────────────────────────────────────
// Runs before every outgoing request.
apiClient.interceptors.request.use(
  (config) => {
    const { accessToken } = useAuthStore.getState()

    // Attach Bearer token if we have one and it's not an auth endpoint
    if (accessToken && !isAuthEndpoint(config.url)) {
      config.headers.Authorization = `Bearer ${accessToken}`
    }

    return config
  },
  (error) => Promise.reject(error)
)

// ── Response interceptor ─────────────────────────────────────
// Runs after every response (success or failure).
apiClient.interceptors.response.use(
  // Pass through successful responses unchanged
  (response) => response,

  async (error) => {
    const originalRequest = error.config

    // ── Subscription-expired detection (admin routes only) ─────
    // The backend returns 403 with either a machine code or a message
    // mentioning "subscription" + "expired" once a school's plan lapses.
    // Flip a small global flag so AppShell can swap in the full-page
    // "renew to restore access" screen, no matter which admin page
    // triggered the request.
    if (error.response?.status === 403 && originalRequest?.url?.startsWith('/api/admin/')) {
      const data = error.response.data || {}
      const msg  = (data.message || '').toLowerCase()
      const code = (data.code || '').toUpperCase()
      const isSubscriptionExpired =
        code.includes('SUBSCRIPTION_EXPIRED') ||
        (msg.includes('subscription') && msg.includes('expired'))

      if (isSubscriptionExpired) {
        useSubscriptionStore.getState().setExpired()
      }
    }

    // Only handle 401 for non-auth endpoints, and don't retry infinitely
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isAuthEndpoint(originalRequest.url)
    ) {
      // Mark this request so it doesn't loop
      originalRequest._retry = true

      try {
        // Shared, deduped refresh — one network call (and one token rotation)
        // even if many requests 401 at once, or ProtectedRoute is refreshing
        // on load at the same time.
        const newAccessToken = await performTokenRefresh()

        // Retry the original failed request with the new access token
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        return apiClient(originalRequest)
      } catch (refreshError) {
        // Only force-logout if the access token is ACTUALLY expired.
        // If the token is still valid, this 401 was caused by a role/permission
        // issue on a specific endpoint — not a session expiry.
        // Logging out in that case would kick the user out mid-session.
        const tokenExpired = useAuthStore.getState().isTokenExpired()
        if (tokenExpired && isSessionRejected(refreshError)) {
          useAuthStore.getState().clearAuth()
          window.location.href = '/auth/login?reason=session_expired'
        }

        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error)
  }
)

export default apiClient