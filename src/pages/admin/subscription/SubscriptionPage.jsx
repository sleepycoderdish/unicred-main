// src/pages/admin/subscription/SubscriptionPage.jsx
// ─────────────────────────────────────────────────────────────
// Admin page: current subscription status + renewal history + renew flow.
//
// Data flow:
//   useSubscriptionStatus()  → GET /api/admin/subscription
//   useSubscriptionHistory() → GET /api/admin/subscription/history
//   usePlans()               → GET /api/registration/plans (same public plan list used at signup)
//   useCreateRenewOrder()     → POST /api/admin/subscription/renew-order  { planId }
//   useVerifyRenewal()        → POST /api/admin/subscription/renew-verify
// ─────────────────────────────────────────────────────────────

import { useState, useMemo } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { CardLoader } from '@/components/ui/Loader'
import { PlanCard } from '@/components/registration/PlanCard'
import { PAYMENT_UNCONFIRMED } from '@/utils/razorpay'
import { parseApiError } from '@/utils/errorHandler'
import { RazorpayButton } from '@/components/registration/RazorpayButton'
import { usePlans } from '@/hooks/useRegistration'
import {
  useSubscriptionStatus,
  useSubscriptionHistory,
  useCreateRenewOrder,
  useVerifyRenewal,
} from '@/hooks/useSubscription'
import useSubscriptionStore from '@/store/subscription.store'
import useAuthStore from '@/store/auth.store'
import { formatDate } from '@/utils/formatters'

// Maps subscription status strings to the shared Badge's status styles.
// Falls back to a plain label for anything not in that map (e.g. "trial").
function statusBadge(status) {
  const known = ['active', 'inactive']
  return known.includes(status) ? <Badge type="status" value={status} /> : <Badge label={status} color="muted" />
}

// GST (Goods & Services Tax) rate applied on top of a plan's base price.
// Matches the rate used on the registration review screen (Step4Review.jsx).
const GST_RATE = 0.18

// formatMoney — turns a plain number into "₹4,999.00" style text for display.
// toLocaleString() is a built-in JS function that formats numbers using a
// given locale's conventions (here: Indian digit grouping) and lets us force
// exactly 2 decimal places, so ₹899.8 always shows as ₹899.80, not ₹899.8.
function formatMoney(amount) {
  return `₹${(Number(amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// ── Renew modal: pick a plan → pay → verify ─────────────────────
function RenewModal({ isOpen, onClose }) {
  // useState = React's hook for "remember this value between re-renders".
  // selectedPlanId  -> which plan card the admin has clicked on
  // order           -> the Razorpay order we get back once payment starts
  // errorMsg        -> any error message to show in the red banner
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [order, setOrder] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  const user = useAuthStore((s) => s.user)
  const clearExpired = useSubscriptionStore((s) => s.clearExpired)

  // usePlans() fetches the list of available plans (6 Months, 1 Year, etc.)
  const { data: plans = [], isLoading: plansLoading } = usePlans()
  const { mutate: createRenewOrder, isPending: creatingOrder } = useCreateRenewOrder()
  const { mutate: verifyRenewal, isPending: verifying } = useVerifyRenewal()

  // ── Derived state: the full plan object for whichever plan is selected ──
  // "Derived state" means we don't store this in its own useState — we just
  // calculate it fresh from `plans` + `selectedPlanId` every render. This
  // avoids having two sources of truth (the id AND a separate copy of the
  // plan object) that could drift out of sync with each other.
  //
  // useMemo = a React hook that says "only recalculate this value when one
  // of the listed dependencies (plans, selectedPlanId) actually changes".
  // Here the list is tiny so it's not about raw speed — it's about giving
  // `selectedPlan` a stable value that doesn't get rebuilt on every
  // unrelated re-render (e.g. while `errorMsg` is changing).
  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) || null,
    [plans, selectedPlanId]
  )

  // ── Derived state: the price breakdown shown to the admin ──────────
  // Answers "why is the Pay button higher than the plan's listed price?"
  // by splitting the total into Base price + Tax/Fees, recalculated any
  // time the selected plan OR the real backend order changes.
  //
  //   - Once a real order exists (handleCreateOrder succeeded), we use
  //     order.amount — the ACTUAL amount Razorpay will charge — and work
  //     backwards to show how much of it is tax/fees. This is always the
  //     source of truth once it exists.
  //   - Before that (just previewing plans), there's no order yet, so we
  //     show an estimate using the same GST_RATE as the registration
  //     screen. It's only a preview — the real order above is what's
  //     actually charged, never anything calculated here in the browser.
  const priceBreakdown = useMemo(() => {
    if (!selectedPlan) return null

    const base = Number(selectedPlan.price) || 0

    if (order) {
      // order.amount is in paise (Razorpay's smallest currency unit) —
      // divide by 100 to get real rupees, matching the Pay button's own math.
      const total = Number(order.amount) / 100
      return { base, taxFees: total - base, total }
    }

    // No order yet — show a live preview at the standard GST rate.
    const taxFees = base * GST_RATE
    return { base, taxFees, total: base + taxFees }
  }, [selectedPlan, order])

  /**
   * handleSelectPlan — runs whenever the admin clicks a different plan card.
   *
   * BUG FIX: previously, once a Razorpay order was created for one plan,
   * the plan cards were disabled entirely, which is why the "Pay ₹X" button
   * looked "stuck" on the first amount — there was no way to pick a
   * different plan and get a fresh order for it. Now, selecting any plan
   * clears any leftover `order` from a previous selection, so the amount
   * shown always matches whatever plan is currently selected: either the
   * plan's listed price (before payment starts) or a brand-new order's
   * amount (after "Continue to payment" is pressed again).
   */
  function handleSelectPlan(planId) {
    setSelectedPlanId(planId)
    setOrder(null) // force a fresh order to be created for the new plan
  }

  // Resets everything back to blank when the modal is closed, so the next
  // time it's opened it doesn't show stale data from the last time.
  function handleClose() {
    setSelectedPlanId(null)
    setOrder(null)
    setErrorMsg('')
    onClose()
  }

  // Asks the backend to create a real Razorpay order for the selected plan.
  // The amount actually charged always comes from THIS response — never
  // calculated in the browser — so it can never be wrong or out of date.
  function handleCreateOrder() {
    setErrorMsg('')
    createRenewOrder(selectedPlanId, {
      onSuccess: (res) => setOrder(res.data),
      onError: (err) => setErrorMsg(err?.response?.data?.message || 'Could not start the renewal payment.'),
    })
  }

  // Runs after Razorpay's popup reports a successful payment. We still have
  // to ask OUR backend to verify it before treating the renewal as real.
  function handleRazorpaySuccess(razorpayResponse) {
    setErrorMsg('')
    verifyRenewal(razorpayResponse, {
      onSuccess: () => {
        clearExpired() // if this admin was locked out, renewing lifts the lock immediately
        handleClose()
      },
      onError: (err) => setErrorMsg(`${parseApiError(err).message} ${PAYMENT_UNCONFIRMED}`),
    })
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Renew subscription" maxWidth={720}>
      {errorMsg && (
        <div style={{ background: 'var(--danger-light)', border: '1px solid rgba(220,38,38,0.25)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', marginBottom: 16 }}>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--danger)' }}>{errorMsg}</p>
        </div>
      )}

      {plansLoading ? (
        <CardLoader lines={3} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
          {/* .map() = built-in JS array function that turns each `plan` into
              a <PlanCard>, one per plan in the list. */}
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              selected={plan.id === selectedPlanId}
              // Only lock the cards while a network request is actually in
              // flight (creating the order, or verifying payment) — NOT
              // just because an order object happens to exist. That's the
              // actual fix for Bug 1: the admin can always switch plans.
              disabled={creatingOrder || verifying}
              onSelect={handleSelectPlan}
            />
          ))}
        </div>
      )}

      {/* ── Price breakdown ──────────────────────────────────────────
          Shows Base price / Tax & Fees / Total so the admin can see
          exactly why the Pay button's amount is higher than the plan's
          listed price. Re-renders automatically whenever priceBreakdown
          changes — i.e. live, on every plan switch. */}
      {priceBreakdown && (
        <div
          className="flat-card"
          style={{ padding: '14px 18px', marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 6 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Base price</span>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{formatMoney(priceBreakdown.base)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Tax / Fees</span>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{formatMoney(priceBreakdown.taxFees)}</span>
          </div>
          <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 4, paddingTop: 8, display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>Total</span>
            <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-accent)', fontFamily: 'var(--font-display)' }}>{formatMoney(priceBreakdown.total)}</span>
          </div>
        </div>
      )}

      {order ? (
        // An order exists for the CURRENTLY selected plan (handleSelectPlan
        // guarantees this by clearing `order` on every new selection) — so
        // `order.amount` is always the right number for what's selected.
        <RazorpayButton
          order={order}
          prefill={{ name: user?.name }}
          description="Unicred subscription renewal"
          disabled={verifying}
          onSuccess={handleRazorpaySuccess}
          onDismiss={() => setOrder(null)}
          onError={setErrorMsg}
        >
          Pay ₹{Number(order.amount / 100).toLocaleString('en-IN')}
        </RazorpayButton>
      ) : (
        <Button
          variant="primary"
          fullWidth
          loading={creatingOrder}
          loadingText="Preparing payment…"
          disabled={!selectedPlanId}
          onClick={handleCreateOrder}
        >
          {/* The price breakdown above already shows the live total, so the
              button itself just needs to say what it does. */}
          Continue to payment
        </Button>
      )}
    </Modal>
  )
}

// ── Main page ────────────────────────────────────────────────────
export default function SubscriptionPage() {
  const [renewOpen, setRenewOpen] = useState(false)

  const { data: status, isLoading: statusLoading } = useSubscriptionStatus()
  const { data: history = [], isLoading: historyLoading } = useSubscriptionHistory()

  return (
    <div>
      <PageHeader
        title="Subscription"
        subtitle="Manage your school's plan and renewals"
        action={<Button variant="primary" onClick={() => setRenewOpen(true)}>Upgrade</Button>}
      />

      {/* ── Status card ──────────────────────────────────────── */}
      {statusLoading ? (
        <CardLoader lines={4} />
      ) : (
        <div className="flat-card" style={{ padding: '24px 28px', marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
            <div>
              <p style={{ margin: '0 0 4px', fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Current plan</p>
              <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
                {status?.planName || '—'}
              </h2>
            </div>
            {statusBadge(status?.status)}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 16 }}>
            <div>
              <p style={{ margin: '0 0 4px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>Start date</p>
              <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>{formatDate(status?.startDate)}</p>
            </div>
            <div>
              <p style={{ margin: '0 0 4px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>Expiry date</p>
              <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>{formatDate(status?.expiryDate)}</p>
            </div>
            <div>
              <p style={{ margin: '0 0 4px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>Days left</p>
              <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: (status?.daysLeft ?? 0) <= 7 ? 'var(--danger)' : 'var(--text-primary)' }}>
                {status?.daysLeft ?? '—'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Renewal history timeline ─────────────────────────── */}
      <h3 style={{ margin: '0 0 14px', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>Renewal history</h3>

      {historyLoading ? (
        <CardLoader lines={3} />
      ) : history.length === 0 ? (
        <div className="flat-card" style={{ padding: '32px 20px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>No renewals yet.</p>
        </div>
      ) : (
        <div className="flat-card" style={{ overflow: 'hidden' }}>
          {history.map((entry, idx) => (
            <div
              key={entry.id ?? idx}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
                padding: '14px 20px',
                borderBottom: idx < history.length - 1 ? '1px solid var(--border-subtle)' : 'none',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', flexShrink: 0 }} />
                <div>
                  <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>{entry.plan || 'Plan'}</p>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatDate(entry.renewedAt || entry.createdAt)}</p>
                </div>
              </div>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-accent)' }}>
                ₹{Number(entry.amount || 0).toLocaleString('en-IN')}
              </span>
            </div>
          ))}
        </div>
      )}

      <RenewModal isOpen={renewOpen} onClose={() => setRenewOpen(false)} />
    </div>
  )
}
