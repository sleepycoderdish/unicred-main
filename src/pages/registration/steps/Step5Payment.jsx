// src/pages/registration/steps/Step5Payment.jsx
// ─────────────────────────────────────────────────────────────
// Registration wizard — Step 5: pay via Razorpay.
//
// Flow:
//   1. User clicks "Proceed to pay" → POST /create-order → backend
//      returns { razorpayOrderId, amount, currency, razorpayKeyId }
//   2. RazorpayButton opens the real Razorpay Checkout popup with that
//      order (see components/registration/RazorpayButton.jsx)
//   3. On success, Razorpay's handler gives us back
//      { razorpay_order_id, razorpay_payment_id, razorpay_signature }
//   4. We POST those to /verify-payment. Only on ITS success do we
//      consider registration complete — the popup succeeding is not
//      enough proof on its own, the backend must verify the signature.
//   5. If the user closes the popup without paying, we let them retry
//      with the same order (Razorpay orders stay open until paid).
// ─────────────────────────────────────────────────────────────

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { PAYMENT_UNCONFIRMED } from '@/utils/razorpay'
import { RazorpayButton } from '@/components/registration/RazorpayButton'
import { useCreateOrder, useVerifyPayment, registrationError } from '@/hooks/useRegistration'

/**
 * Step5Payment
 *
 * @param {Object} props
 * @param {string} props.tempId
 * @param {Object} [props.adminInfo] - { name, email, phone } — used to prefill the Razorpay popup
 * @param {() => void} props.onBack
 * @param {(result: Object) => void} props.onComplete - Called with the backend's success payload
 * @param {(message: string) => void} props.onRestart  - Called if the tempId has expired
 */
export function Step5Payment({ tempId, adminInfo, onBack, onComplete, onRestart }) {
  const [order, setOrder]     = useState(null)   // Razorpay order details, once created
  const [dismissed, setDismissed] = useState(false) // user closed the popup without paying
  const [errorMsg, setErrorMsg]   = useState('')

  const { mutate: createOrder, isPending: creatingOrder } = useCreateOrder()
  const { mutate: verifyPayment, isPending: verifying }   = useVerifyPayment()

  /** handleProceed — asks the backend to open a Razorpay order for this registration. */
  function handleProceed() {
    setErrorMsg('')
    setDismissed(false)
    createOrder(tempId, {
      onSuccess: (res) => setOrder(res.data),
      onError: (err) => {
        const { message, expired } = registrationError(err)
        if (expired) onRestart('Your registration session expired after 30 minutes. Please start again.')
        else setErrorMsg(message)
      },
    })
  }

  /** handleRazorpaySuccess — Razorpay confirmed payment; now verify server-side. */
  function handleRazorpaySuccess(razorpayResponse) {
    setDismissed(false)
    setErrorMsg('')
    verifyPayment(razorpayResponse, {
      onSuccess: (res) => onComplete(res.data),
      onError: (err) => setErrorMsg(`${registrationError(err).message} ${PAYMENT_UNCONFIRMED}`),
    })
  }

  return (
    <div>
      <h2 style={{ margin: '0 0 6px', fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
        Payment
      </h2>
      <p style={{ margin: '0 0 24px', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
        You'll be redirected to Razorpay's secure checkout to complete payment.
      </p>

      {errorMsg && (
        <div style={{ background: 'var(--danger-light)', border: '1px solid rgba(220,38,38,0.25)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', marginBottom: 20 }}>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--danger)' }}>{errorMsg}</p>
        </div>
      )}

      {dismissed && !errorMsg && (
        <div style={{ background: 'var(--warning-light)', border: '1px solid rgba(217,119,6,0.25)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', marginBottom: 20 }}>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--warning)' }}>
            Payment window closed before completing. No charge was made — you can try again.
          </p>
        </div>
      )}

      {verifying && (
        <div style={{ background: 'var(--accent-light)', border: '1px solid var(--accent-border)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', marginBottom: 20 }}>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-accent)' }}>
            Payment received — confirming with the server…
          </p>
        </div>
      )}

      <div style={{ maxWidth: 360, margin: '0 auto 28px' }}>
        {order ? (
          <RazorpayButton
            order={order}
            prefill={{ name: adminInfo?.name, email: adminInfo?.email, contact: adminInfo?.phone }}
            description="Unicred school registration"
            disabled={verifying}
            onSuccess={handleRazorpaySuccess}
            onDismiss={() => setDismissed(true)}
            onError={setErrorMsg}
          >
            Pay ₹{Number(order.amount / 100).toLocaleString('en-IN')}
          </RazorpayButton>
        ) : (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            loading={creatingOrder}
            loadingText="Preparing payment…"
            onClick={handleProceed}
          >
            Proceed to pay
          </Button>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
        <Button variant="ghost" onClick={onBack} disabled={creatingOrder || verifying}>← Back</Button>
      </div>
    </div>
  )
}

export default Step5Payment
