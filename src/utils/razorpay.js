// src/utils/razorpay.js
// ─────────────────────────────────────────────────────────────
// Loads the Razorpay Checkout script exactly once, no matter how many
// times (or from how many components) loadRazorpayScript() is called.
//
// Why this exists: Razorpay's checkout popup is powered by a <script>
// tag from their CDN (https://checkout.razorpay.com/v1/checkout.js).
// That script defines the global `window.Razorpay` class we need to
// open the payment popup. We must not inject it twice — that can
// duplicate global listeners — so we cache the loading promise.
// ─────────────────────────────────────────────────────────────

const RAZORPAY_SRC = 'https://checkout.razorpay.com/v1/checkout.js'

// Cached promise — shared by every caller so the script tag is only
// ever added to the page once, even if multiple components ask for it
// at the same time.
/** Shown when the user has paid but the server did not confirm it. */
export const PAYMENT_UNCONFIRMED =
  'We could not confirm your payment. If money was deducted, please contact support before paying again.'

let razorpayScriptPromise = null

/**
 * loadRazorpayScript — injects the Razorpay checkout script into <head>
 * (only once) and resolves once it has finished loading.
 *
 * @returns {Promise<boolean>} resolves true if window.Razorpay is ready,
 *   false if the script failed to load (e.g. offline / blocked).
 */
export function loadRazorpayScript() {
  // Already loaded in a previous call — reuse it instead of re-injecting.
  if (razorpayScriptPromise) return razorpayScriptPromise

  // Script tag already exists in the DOM (e.g. injected by a fast-refresh
  // reload during development) — just wait for `window.Razorpay` to exist.
  if (window.Razorpay) {
    razorpayScriptPromise = Promise.resolve(true)
    return razorpayScriptPromise
  }

  razorpayScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script')
    script.src = RAZORPAY_SRC
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => {
      script.remove()
      razorpayScriptPromise = null // so the next click tries again
      resolve(false)
    }
    document.body.appendChild(script)
  })

  return razorpayScriptPromise
}

/**
 * openRazorpayCheckout — loads the script (if needed) then opens the
 * Razorpay Checkout popup with the given options.
 *
 * The backend is the source of truth for the order — it creates the
 * Razorpay order and returns { razorpayOrderId, amount, currency, razorpayKeyId }.
 * We NEVER hardcode a key here; it always comes from that response.
 *
 * @param {Object} params
 * @param {string} params.keyId          - Razorpay key id, from the backend response (never hardcoded)
 * @param {string} params.orderId        - Razorpay order id, from the backend response
 * @param {number} params.amount         - Amount in the smallest currency unit (paise), from the backend
 * @param {string} params.currency       - e.g. "INR"
 * @param {string} [params.name]         - Business name shown in the popup
 * @param {string} [params.description]  - Line shown in the popup (e.g. "Unicred — Standard Plan")
 * @param {{name?:string, email?:string, contact?:string}} [params.prefill] - Pre-fills the popup's contact fields
 * @param {(response: {razorpay_order_id:string, razorpay_payment_id:string, razorpay_signature:string}) => void} params.onSuccess
 *        - Called by Razorpay once the user completes payment successfully.
 * @param {() => void} [params.onDismiss] - Called when the user closes the popup without paying.
 * @returns {Promise<void>}
 */
export async function openRazorpayCheckout({
  keyId,
  orderId,
  amount,
  currency = 'INR',
  name = 'Unicred',
  description = '',
  prefill = {},
  onSuccess,
  onDismiss,
}) {
  const loaded = await loadRazorpayScript()
  if (!loaded || !window.Razorpay) {
    throw new Error('Could not load the payment gateway. Check your internet connection and try again.')
  }

  // Fail fast with OUR OWN clear error if the backend response didn't
  // actually give us a key/order id, instead of letting Razorpay open a
  // popup that just says "Authentication key was missing during
  // initialization" — that message gives no hint about which field was
  // empty or why.
  if (!keyId) throw new Error('Payment configuration error: no Razorpay key was returned by the server.')
  if (!orderId) throw new Error('Payment configuration error: no order id was returned by the server.')

  const options = {
    key: keyId,           // From backend response — never hardcoded
    amount,               // In paise, from backend response
    currency,
    name,
    description,
    order_id: orderId,    // From backend response
    prefill,
    handler: onSuccess,   // Razorpay calls this with { razorpay_order_id, razorpay_payment_id, razorpay_signature }
    modal: {
      // Runs when the user closes the popup manually (X button or backdrop click)
      // instead of completing payment — lets the caller show a "retry" state.
      ondismiss: () => { if (onDismiss) onDismiss() },
    },
    theme: { color: '#6366f1' }, // Matches Unicred's --accent indigo
  }

  // `new window.Razorpay(options)` creates a checkout instance;
  // `.open()` renders the actual payment popup.
  const rzp = new window.Razorpay(options)

  // A failed attempt (e.g. card declined) needs no handler: Razorpay shows the
  // error and lets the user retry in the same popup. ondismiss runs on close.
  rzp.open()
}
