'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  decodeGoogleCredential,
  getGoogleClientId,
  isGoogleSignInConfigured,
} from '@lib/google/config'
import { useT } from '@lib/i18n/client'

/** 화면에서 `auth.google.<key>`로 번역해 보여 주는 오류 */
class GoogleSignInError extends Error {
  readonly key: string

  constructor(message: string, key: string) {
    super(message)
    this.name = 'GoogleSignInError'
    this.key = key
  }
}

interface GoogleSignInButtonProps {
  disabled?: boolean
  onCredential: (credential: {
    idToken: string
    email: string | null
    name: string | null
  }) => void
  onError: (message: string) => void
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

let gisScriptPromise: Promise<void> | null = null
let gisInitializedClientId: string | null = null
let gisInitPromise: Promise<void> | null = null

type GisCredentialHandler = (response: GoogleCredentialResponse) => void

const gisCredentialHandlerRef: { current: GisCredentialHandler | null } = {
  current: null,
}

async function ensureGoogleIdentityInitialized(clientId: string) {
  await loadGoogleIdentityScript()
  if (!window.google?.accounts?.id) return false
  if (gisInitializedClientId === clientId) return true

  if (!gisInitPromise) {
    gisInitPromise = Promise.resolve().then(() => {
      if (!window.google?.accounts?.id) return
      if (gisInitializedClientId === clientId) return

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => gisCredentialHandlerRef.current?.(response),
        ux_mode: 'popup',
        auto_select: false,
      })
      gisInitializedClientId = clientId
    })
    // A failed initialize should not stick until a full reload
    gisInitPromise.catch(() => {
      gisInitPromise = null
    })
  }

  await gisInitPromise
  return gisInitializedClientId === clientId
}

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(
      new GoogleSignInError(
        'Google sign-in is only available in the browser.',
        'browserOnly',
      ),
    )
  }

  if (window.google?.accounts?.id) {
    return Promise.resolve()
  }

  if (gisScriptPromise) {
    return gisScriptPromise
  }

  gisScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    )

    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener(
        'error',
        () =>
          reject(
            new GoogleSignInError(
              'Failed to load the Google sign-in script.',
              'scriptLoadFailed',
            ),
          ),
        { once: true },
      )
      return
    }

    const script = document.createElement('script')
    script.src = GIS_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => {
      // Drop the failed tag and the cached promise so the next attempt loads it again
      script.remove()
      gisScriptPromise = null
      reject(
        new GoogleSignInError(
          'Failed to load the Google sign-in script.',
          'scriptLoadFailed',
        ),
      )
    }
    document.head.appendChild(script)
  })

  return gisScriptPromise
}

function GoogleLogo() {
  return (
    <svg aria-hidden='true' viewBox='0 0 24 24' className='h-5 w-5 shrink-0'>
      <path
        fill='#4285F4'
        d='M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z'
      />
      <path
        fill='#34A853'
        d='M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z'
      />
      <path
        fill='#FBBC05'
        d='M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z'
      />
      <path
        fill='#EA4335'
        d='M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z'
      />
    </svg>
  )
}

function GoogleSignInInner({
  disabled,
  onCredential,
  onError,
}: GoogleSignInButtonProps) {
  const t = useT('auth')
  const clientId = getGoogleClientId()
  const containerRef = useRef<HTMLDivElement>(null)
  const googleRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [buttonWidth, setButtonWidth] = useState(0)

  const handleCredential = useCallback(
    (response: GoogleCredentialResponse) => {
      if (!response.credential) {
        onError(t('google.failed'))
        return
      }

      setSubmitting(true)
      try {
        const { email, name } = decodeGoogleCredential(response.credential)
        onCredential({
          idToken: response.credential,
          email,
          name,
        })
      } finally {
        setSubmitting(false)
      }
    },
    [onCredential, onError, t],
  )

  useEffect(() => {
    gisCredentialHandlerRef.current = handleCredential
  }, [handleCredential])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    function measure() {
      const width = Math.floor(container!.getBoundingClientRect().width)
      if (width > 0) {
        setButtonWidth(width)
      }
    }

    measure()

    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!clientId || !googleRef.current || buttonWidth <= 0) return

    let cancelled = false
    const googleRoot = googleRef.current

    void ensureGoogleIdentityInitialized(clientId)
      .then((initialized) => {
        if (
          cancelled ||
          !initialized ||
          !window.google?.accounts?.id ||
          !googleRoot
        ) {
          return
        }

        googleRoot.innerHTML = ''
        window.google.accounts.id.renderButton(googleRoot, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: buttonWidth,
        })

        setReady(true)
      })
      .catch((error) => {
        if (!cancelled) {
          onError(
            error instanceof GoogleSignInError
              ? t(`google.${error.key}`)
              : error instanceof Error
                ? error.message
                : t('google.prepareFailed'),
          )
        }
      })

    return () => {
      cancelled = true
      setReady(false)
    }
  }, [buttonWidth, clientId, onError, t])

  const isDisabled = disabled || submitting || !ready
  const label = submitting
    ? t('google.connecting')
    : !ready
      ? t('google.preparing')
      : t('google.continue')

  return (
    <div ref={containerRef} className='relative w-full min-h-[48px]'>
      <div
        aria-hidden
        className={`pointer-events-none flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full border border-[#dde2ea] bg-white px-4 text-[15px] font-medium text-[#344054] transition ${
          isDisabled ? 'opacity-50' : ''
        }`}
      >
        <GoogleLogo />
        {label}
      </div>

      <div
        ref={googleRef}
        aria-label={t('google.continue')}
        className={`absolute inset-0 z-10 overflow-hidden rounded-full [&>div]:!h-full [&>div]:!w-full [&_iframe]:!h-full [&_iframe]:!w-full ${
          isDisabled
            ? 'pointer-events-none invisible'
            : 'cursor-pointer opacity-[0.001]'
        }`}
      />
    </div>
  )
}

function GoogleSignInNotConfigured() {
  const t = useT('auth')
  const [before, after = ''] = t('google.notConfigured').split('{envVar}')
  return (
    <p className='rounded-full border border-[#dde2ea] bg-[#f9fafb] px-4 py-3 text-center text-[13px] font-normal leading-relaxed text-[#667085]'>
      {before}
      <code className='font-mono text-[11px]'>
        NEXT_PUBLIC_GOOGLE_CLIENT_ID
      </code>
      {after}
    </p>
  )
}

export function GoogleSignInButton(props: GoogleSignInButtonProps) {
  if (!isGoogleSignInConfigured()) {
    return <GoogleSignInNotConfigured />
  }

  return <GoogleSignInInner {...props} />
}
