'use client'

import { useRef, useState, type FormEvent } from 'react'

import { TurnstileWidget, type TurnstileHandle } from '@widgets/TurnstileWidget'

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''

const REASONS: { value: string; en: string; ko: string }[] = [
  { value: 'defamation', en: 'False statements / defamation', ko: '허위 사실 · 명예훼손' },
  { value: 'confidential', en: 'Confidential or trade-secret information', ko: '회사 기밀 · 영업비밀' },
  { value: 'personal_info', en: 'Personal information of an employee', ko: '임직원 개인정보 노출' },
  { value: 'copyright', en: 'Copyright (e.g. copied test questions or documents)', ko: '저작권 (시험 문제 · 문서 복제 등)' },
  { value: 'other', en: 'Other legal concern', ko: '기타 법적 문제' },
]

const field =
  'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 outline-none focus:border-[#F64310] focus:ring-2 focus:ring-[#F64310]/20'

function Label({ en, ko, children }: { en: string; ko: string; children: React.ReactNode }) {
  return (
    <label className='block text-[14px] font-semibold text-slate-800'>
      {en} <span className='font-normal text-slate-500'>· {ko}</span>
      {children}
    </label>
  )
}

/** Takedown request form (owner 2026-12-15) → POST /api/legal/takedown. English + Korean labels. */
export function TakedownForm() {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')
  const turnstileRef = useRef<TurnstileHandle>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setStatus('sending')
    setError('')
    try {
      const res = await fetch('/api/legal/takedown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.get('name'),
          email: form.get('email'),
          company: form.get('company'),
          role: form.get('role'),
          reason: form.get('reason'),
          urls: String(form.get('urls') || ''),
          message: form.get('message'),
          confirm: form.get('confirm') === 'on',
          website: form.get('website'),
          turnstileToken: form.get('cf-turnstile-response') || '',
          locale: typeof navigator !== 'undefined' ? navigator.language : null,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Something went wrong.')
      setStatus('sent')
    } catch (submitError) {
      setStatus('error')
      setError(submitError instanceof Error ? submitError.message : 'Something went wrong.')
      turnstileRef.current?.reset()
    }
  }

  if (status === 'sent') {
    return (
      <div className='mt-8 rounded-2xl bg-emerald-50 px-5 py-5 text-[15px] leading-7 text-emerald-900 ring-1 ring-emerald-200'>
        <p className='font-semibold'>Your request was received. · 요청을 접수했어요.</p>
        <p className='mt-1'>
          We will confirm by email within 1 business day and reply with our decision within 3 business days.
          <br />
          영업일 기준 1일 안에 이메일로 접수를 확인하고, 3일 안에 처리 결과를 알려 드려요.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className='mt-8 space-y-5'>
      <input type='text' name='website' tabIndex={-1} autoComplete='off' className='hidden' aria-hidden='true' />
      <div className='grid gap-5 sm:grid-cols-2'>
        <Label en='Your name' ko='이름'>
          <input name='name' required maxLength={120} className={field} autoComplete='name' />
        </Label>
        <Label en='Work email' ko='회사 이메일'>
          <input name='email' type='email' required maxLength={200} className={field} autoComplete='email' />
        </Label>
        <Label en='Company' ko='회사'>
          <input name='company' required maxLength={160} className={field} autoComplete='organization' />
        </Label>
        <Label en='Your role (optional)' ko='직책 (선택)'>
          <input name='role' maxLength={120} className={field} placeholder='Legal, HR, Communications…' />
        </Label>
      </div>
      <Label en='Reason' ko='사유'>
        <select name='reason' required defaultValue='' className={field}>
          <option value='' disabled>
            Choose one · 선택
          </option>
          {REASONS.map((reason) => (
            <option key={reason.value} value={reason.value}>
              {reason.en} · {reason.ko}
            </option>
          ))}
        </select>
      </Label>
      <Label en='Links to the content on Misaeng (one per line, up to 10)' ko='해당 글 주소 (한 줄에 하나, 최대 10개)'>
        <textarea
          name='urls'
          required
          rows={3}
          className={field}
          placeholder='https://misaeng.com/nyc/job-review/…'
        />
      </Label>
      <Label en='What is wrong and why (which statements, which information)' ko='문제가 되는 내용과 이유'>
        <textarea name='message' required minLength={20} maxLength={5000} rows={6} className={field} />
      </Label>
      <label className='flex items-start gap-2.5 text-[13.5px] leading-6 text-slate-700'>
        <input type='checkbox' name='confirm' required className='mt-1 size-4 accent-[#F64310]' />
        <span>
          I am authorized to make this request for the company, and the information in it is accurate to the best of my
          knowledge. · 회사를 대신해 요청할 권한이 있으며, 적은 내용이 사실임을 확인해요.
        </span>
      </label>
      {TURNSTILE_SITE_KEY ? <TurnstileWidget ref={turnstileRef} siteKey={TURNSTILE_SITE_KEY} page='takedown' theme='light' /> : null}
      {status === 'error' && error ? <p className='text-[14px] font-medium text-red-600'>{error}</p> : null}
      <button
        type='submit'
        disabled={status === 'sending'}
        className='inline-flex min-h-[46px] items-center rounded-xl bg-[#F64310] px-6 text-[15px] font-semibold text-white disabled:opacity-60'
      >
        {status === 'sending' ? 'Sending… · 보내는 중' : 'Send request · 요청 보내기'}
      </button>
    </form>
  )
}
