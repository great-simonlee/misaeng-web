'use client'

import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'

/**
 * Cloudflare Turnstile, rendered explicitly (2026-12-08). The old `<Script> + <div class="cf-turnstile">` only rendered
 * the widget when the script first loaded: a form shown again (applicants: Change → Apply, "use another email") or
 * reached by in-site navigation after the script had loaded had no widget and no token, so the server refused it.
 * Here every mount renders its own widget and removes it on unmount. The token is also in the form as the hidden
 * input `cf-turnstile-response`, as before.
 */

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId?: string) => void
  remove: (widgetId: string) => void
}

export type TurnstileHandle = { reset: () => void }

const SCRIPT_PREFIX = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
let loading: Promise<TurnstileApi> | null = null

const turnstileOf = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile

/** The Turnstile script once per page (explicit rendering). */
function loadTurnstile(): Promise<TurnstileApi> {
  const ready = turnstileOf()
  if (ready) return Promise.resolve(ready)
  if (loading) return loading
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src^="${SCRIPT_PREFIX}"]`)
    const script = existing ?? document.createElement('script')
    script.addEventListener(
      'load',
      () => {
        const api = turnstileOf()
        if (api) resolve(api)
        else reject(new Error('Turnstile did not load'))
      },
      { once: true },
    )
    script.addEventListener(
      'error',
      () => {
        loading = null
        script.remove()
        reject(new Error('Turnstile failed to load'))
      },
      { once: true },
    )
    if (!existing) {
      script.src = `${SCRIPT_PREFIX}?render=explicit`
      script.async = true
      document.head.appendChild(script)
    }
  })
  return loading
}

export function TurnstileWidget({
  siteKey,
  theme = 'dark',
  onToken,
  ref,
}: {
  siteKey: string
  theme?: 'dark' | 'light' | 'auto'
  /** The current token ('' when expired, failed or reset). */
  onToken?: (token: string) => void
  ref?: Ref<TurnstileHandle>
}) {
  const box = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  const onTokenRef = useRef(onToken)

  useEffect(() => {
    onTokenRef.current = onToken
  }, [onToken])

  useImperativeHandle(
    ref,
    () => ({
      reset() {
        onTokenRef.current?.('')
        try {
          if (widgetId.current) turnstileOf()?.reset(widgetId.current)
        } catch {
          // A widget that is already gone: nothing to reset
        }
      },
    }),
    [],
  )

  useEffect(() => {
    let cancelled = false
    // A token from an earlier widget (this form shown before) was used or expired: start without one
    onTokenRef.current?.('')
    loadTurnstile()
      .then((api) => {
        if (cancelled || !box.current) return
        widgetId.current = api.render(box.current, {
          sitekey: siteKey,
          theme,
          callback: (token: string) => onTokenRef.current?.(token),
          'expired-callback': () => onTokenRef.current?.(''),
          'error-callback': () => onTokenRef.current?.(''),
        })
      })
      .catch((error) => console.error('[turnstile]', error))
    return () => {
      cancelled = true
      const id = widgetId.current
      widgetId.current = null
      if (!id) return
      try {
        turnstileOf()?.remove(id)
      } catch {
        // Already removed with its element
      }
    }
  }, [siteKey, theme])

  return <div ref={box} className="min-h-[65px]" />
}
