// src/hooks/useMcpTokens.js
// React Query hooks for the Connect AI page.
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import * as api from '@/api/mcpTokens.api'
import useAuthStore from '@/store/auth.store'
import useUiStore from '@/store/ui.store'
import { parseApiError } from '@/utils/errorHandler'

const TOKENS_KEY = ['mcp-tokens']

export function useMcpTokens() {
  const userId = useAuthStore((s) => s.user?.userId)
  return useQuery({
    queryKey: [...TOKENS_KEY, userId],
    queryFn: async () => (await api.getMcpTokens()).data ?? [],
  })
}

export function useCreateMcpToken() {
  const queryClient = useQueryClient()
  const { toastError } = useUiStore()
  return useMutation({
    mutationFn: async (payload) => (await api.createMcpToken(payload)).data,
    gcTime: 0, // the result holds the token: don't keep it after leaving the page
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TOKENS_KEY }),
    onError: (err) => toastError(parseApiError(err).message),
  })
}

export function useRevokeMcpToken() {
  const queryClient = useQueryClient()
  const { toastSuccess, toastError } = useUiStore()
  return useMutation({
    mutationFn: (id) => api.revokeMcpToken(id),
    onSuccess: () => toastSuccess('Token revoked. Apps using it can no longer connect.'),
    onError: (err) => toastError(parseApiError(err).message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TOKENS_KEY }),
  })
}
