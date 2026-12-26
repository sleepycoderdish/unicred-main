// src/pages/connect-ai/ConnectAiPage.jsx
// Lets any role create and revoke the personal tokens that connect an AI app
// to UniCred. Shared by /admin, /hod, /faculty and /student.
import { useState } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { FlatCard } from '@/components/ui/GlassCard'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { CardLoader } from '@/components/ui/Loader'
import { useMcpTokens, useCreateMcpToken, useRevokeMcpToken } from '@/hooks/useMcpTokens'
import useAuthStore from '@/store/auth.store'
import useUiStore from '@/store/ui.store'
import { API_BASE_URL, ROLES } from '@/config/constants'
import { formatDate } from '@/utils/formatters'

const MCP_URL = `${API_BASE_URL.replace(/\/+$/, '')}/api/mcp`
const MAX_NAME_LENGTH = 100 // same limit as the backend

const EXPIRY_OPTIONS = [
  { value: '1', label: '1 day' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
]

// Must only suggest questions the role's MCP tools can answer.
const SHARED_EXAMPLES = ['Show my latest announcements.', 'Which departments does my school have?']
const EXAMPLES = {
  [ROLES.STUDENT]: ['What is my CGPA for each semester?', ...SHARED_EXAMPLES],
  [ROLES.FACULTY]: ['Which achievements are waiting for my review?', ...SHARED_EXAMPLES],
  [ROLES.HOD]: ['Which achievements are waiting for my review?', ...SHARED_EXAMPLES],
  [ROLES.ADMIN]: SHARED_EXAMPLES,
}

const headingStyle = { fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 12px' }
const textStyle = { fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }

function CopyField({ label, value }) {
  const { toastSuccess, toastError } = useUiStore()

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toastSuccess('Copied.')
    } catch {
      toastError('Could not copy. Select the text and copy it yourself.')
    }
  }

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>{label}</span>
        <Button size="sm" variant="accent" onClick={copy} aria-label={`Copy ${label}`}>Copy</Button>
      </div>
      <code
        style={{
          display: 'block', padding: 12, fontFamily: 'var(--font-mono)', fontSize: '0.8rem',
          color: 'var(--text-primary)', background: 'var(--bg-input)', wordBreak: 'break-all',
          border: '1px solid var(--border-default)', borderRadius: 'var(--radius-sm)',
        }}
      >
        {value}
      </code>
    </div>
  )
}

function NewTokenCard({ token, role, onDone }) {
  const command =
    `claude mcp add --transport http unicred-${role} ${MCP_URL} --header "Authorization: Bearer ${token}"`

  return (
    <FlatCard style={{ borderColor: 'var(--accent-border)' }}>
      <h2 style={headingStyle}>Your token is ready</h2>
      <p style={textStyle}>
        <strong>Copy it now: it won&apos;t be shown again.</strong> Treat it like a password. Anyone who has it
        can read your UniCred data until it expires or you revoke it.
      </p>
      <CopyField label="Claude Code command (paste into a terminal)" value={command} />
      <p style={{ ...textStyle, marginTop: 18 }}>
        Using another AI app that supports MCP? Give it this address, and send the token as a Bearer token.
      </p>
      <CopyField label="Server address" value={MCP_URL} />
      <CopyField label="Token" value={token} />
      <div style={{ marginTop: 18 }}>
        <Button variant="secondary" onClick={onDone}>I&apos;ve copied it</Button>
      </div>
    </FlatCard>
  )
}

function CreateTokenCard({ onCreated }) {
  const [name, setName] = useState('')
  const [days, setDays] = useState('7')
  const [error, setError] = useState('')
  const { mutate: createToken, isPending } = useCreateMcpToken()

  function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) return setError('Enter a name, so you can recognise this token later.')
    createToken(
      { name: name.trim(), expiresInDays: Number(days) },
      { onSuccess: (created) => onCreated(created.token) }
    )
  }

  return (
    <FlatCard>
      <h2 style={headingStyle}>Create a token</h2>
      <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 420 }}>
        <Input
          label="Name" required value={name} error={error} maxLength={MAX_NAME_LENGTH}
          placeholder="e.g. My laptop"
          onChange={(e) => { setName(e.target.value); setError('') }}
        />
        <Select label="Expires after" value={days} options={EXPIRY_OPTIONS} onChange={(e) => setDays(e.target.value)} />
        <div>
          <Button type="submit" loading={isPending} loadingText="Creating...">Create token</Button>
        </div>
      </form>
    </FlatCard>
  )
}

function TokenList() {
  const { data: tokens = [], isLoading, isError, refetch } = useMcpTokens()
  const { mutate: revokeToken, isPending } = useRevokeMcpToken()
  const [tokenToRevoke, setTokenToRevoke] = useState(null)

  let content
  if (isLoading) content = <CardLoader lines={2} />
  else if (isError) {
    content = (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <p style={textStyle}>Your tokens could not be loaded.</p>
        <Button size="sm" variant="secondary" onClick={() => refetch()}>Try again</Button>
      </div>
    )
  } else if (tokens.length === 0) content = <p style={textStyle}>You have no active tokens.</p>
  else {
    content = (
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {tokens.map((token) => (
          <li
            key={token.id}
            style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
              flexWrap: 'wrap', padding: '12px 0', borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <p style={{ ...textStyle, color: 'var(--text-primary)', fontWeight: 600, wordBreak: 'break-word' }}>{token.name}</p>
              <p style={{ ...textStyle, fontSize: '0.8rem' }}>
                Expires {formatDate(token.expiresAt)} ·{' '}
                {token.lastUsedAt ? `Last used ${formatDate(token.lastUsedAt)}` : 'Never used'}
              </p>
            </div>
            <Button size="sm" variant="danger" onClick={() => setTokenToRevoke(token)} aria-label={`Revoke ${token.name}`}>
              Revoke
            </Button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <FlatCard>
      <h2 style={headingStyle}>Active tokens</h2>
      <p style={{ ...textStyle, marginBottom: 12 }}>
        Logging out doesn&apos;t revoke tokens. Revoke any you no longer use.
      </p>
      {content}
      <ConfirmDialog
        isOpen={Boolean(tokenToRevoke)}
        title="Revoke this token?"
        message={`Any AI app using "${tokenToRevoke?.name ?? ''}" will stop working with UniCred straight away.`}
        confirmText="Revoke"
        confirmVariant="danger"
        loading={isPending}
        onConfirm={() => revokeToken(tokenToRevoke.id, { onSettled: () => setTokenToRevoke(null) })}
        onCancel={() => setTokenToRevoke(null)}
      />
    </FlatCard>
  )
}

export default function ConnectAiPage() {
  const role = useAuthStore((s) => s.user?.role)
  const [newToken, setNewToken] = useState(null)

  return (
    <div style={{ maxWidth: 820 }}>
      <PageHeader title="Connect AI" subtitle="Ask an AI app, such as Claude Code, about your UniCred data" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <FlatCard>
          <h2 style={headingStyle}>What you can ask</h2>
          <ul style={{ ...textStyle, paddingLeft: 20, listStyle: 'disc' }}>
            {(EXAMPLES[role] ?? SHARED_EXAMPLES).map((question) => <li key={question}>{question}</li>)}
          </ul>
          <p style={{ ...textStyle, marginTop: 12 }}>
            The AI app can read some of your data but can&apos;t change anything in UniCred. The answers it reads
            are sent to that app&apos;s provider.
          </p>
        </FlatCard>
        {newToken
          ? <NewTokenCard token={newToken} role={role} onDone={() => setNewToken(null)} />
          : <CreateTokenCard onCreated={setNewToken} />}
        <TokenList />
      </div>
    </div>
  )
}
