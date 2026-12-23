'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './DemoPayment.module.css'

type Stage = 'review' | 'processing' | 'approved' | 'declined'

export function DemoPayment({
  method,
  amount,
  onComplete,
  onCancel,
}: {
  method: string
  amount: number
  onComplete: () => void
  onCancel: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [stage, setStage] = useState<Stage>('review')
  const cashOnDelivery = method === 'Cash on delivery'
  const formattedAmount = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
  }).format(amount)

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    dialog.current?.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      if (timer.current) clearTimeout(timer.current)
      dialog.current?.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  function simulate(outcome: 'approved' | 'declined') {
    if (stage === 'processing') return
    setStage('processing')
    timer.current = setTimeout(() => setStage(outcome), 700)
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="demo-payment-title"
      aria-describedby="demo-payment-description"
      onCancel={(event) => {
        event.preventDefault()
        if (stage !== 'processing') onCancel()
      }}
    >
      <div className={styles.heading}>
        <span>PAYMENT DEMO</span>
        <button
          type="button"
          aria-label="Close demo payment"
          disabled={stage === 'processing'}
          onClick={onCancel}
        >
          ×
        </button>
      </div>
      <h2 id="demo-payment-title">
        {stage === 'approved'
          ? cashOnDelivery
            ? 'Demo delivery payment selected'
            : 'Demo payment approved'
          : stage === 'declined'
            ? 'Demo payment declined'
            : 'Review your demo payment'}
      </h2>
      <p id="demo-payment-description" className={styles.notice}>
        This payment is simulated. No money is charged.
      </p>
      <div className={styles.amount}>{formattedAmount}</div>
      <div className={styles.method}>
        <b>{method}</b>
        <span>
          {method === 'Credit / debit card'
            ? 'Demo card •••• 4242'
            : method === 'GCash'
              ? 'Demo wallet •••• 0000'
              : 'Demo cash on delivery'}
        </span>
      </div>
      {stage === 'review' && (
        <p className={styles.copy}>
          Choose a demo outcome to preview the payment flow. Your order will be saved after you
          continue from a successful simulation.
        </p>
      )}
      {stage === 'processing' && (
        <p role="status" className={styles.feedback}>
          <span className={styles.spinner} aria-hidden="true" />
          Simulating payment…
        </p>
      )}
      {stage === 'declined' && (
        <p role="alert" className={styles.error}>
          The simulated payment was declined. Your checkout details and shopping bag are ready for
          another attempt.
        </p>
      )}
      {stage === 'approved' && (
        <p role="status" className={styles.feedback}>
          {cashOnDelivery
            ? 'The demo cash-on-delivery option is confirmed.'
            : 'The demo payment succeeded.'}{' '}
          Continue to save your order.
        </p>
      )}
      <div className={styles.actions}>
        {stage === 'approved' ? (
          <button type="button" className={styles.primary} onClick={onComplete}>
            Continue to save order
          </button>
        ) : (
          <button
            type="button"
            className={styles.primary}
            disabled={stage === 'processing'}
            onClick={() => simulate('approved')}
          >
            {stage === 'processing'
              ? 'Processing demo…'
              : cashOnDelivery
                ? 'Confirm demo cash on delivery'
                : stage === 'declined'
                  ? 'Retry successful demo'
                  : 'Simulate successful payment'}
          </button>
        )}
        {!cashOnDelivery && stage === 'review' && (
          <button type="button" className={styles.secondary} onClick={() => simulate('declined')}>
            Simulate declined payment
          </button>
        )}
        <button
          type="button"
          className={styles.secondary}
          disabled={stage === 'processing'}
          onClick={onCancel}
        >
          Return to checkout
        </button>
      </div>
    </dialog>
  )
}
