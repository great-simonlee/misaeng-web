'use client'

import { useState } from 'react'
import { getErrorMessage } from '@hooks/useToast'
import { setPrimarySchool } from '@lib/api/schoolVerification'
import { MAX_VERIFIED_SCHOOLS, type VerifiedSchoolEntry } from '@lib/verification/verifiedSchools'
import { useT } from '@lib/i18n/client'
import {
  verifyDescriptionClass,
  verifyHintClass,
  verifyPrimaryButtonClass,
  VerifySheet,
} from './shared'

/** 인증한 학교 목록 — 대표 학교(글 배지·학교 게시판)를 고르고, 최대 MAX_VERIFIED_SCHOOLS개까지 더 인증한다 */
export function SchoolsSheet({
  schools,
  onClose,
  onAddSchool,
  onChanged,
  onError,
}: {
  schools: VerifiedSchoolEntry[]
  onClose: () => void
  onAddSchool: () => void
  onChanged: (profile: Record<string, unknown> | null, schoolName: string) => void
  onError: (msg: string) => void
}) {
  const t = useT('me')
  const tRoot = useT()
  const [saving, setSaving] = useState<string | null>(null)
  const primaryEmail = schools[0]?.email
  const canAdd = schools.length < MAX_VERIFIED_SCHOOLS

  async function choose(school: VerifiedSchoolEntry) {
    if (school.email === primaryEmail || saving) return
    setSaving(school.email)
    try {
      const profile = await setPrimarySchool(school.email, tRoot)
      onChanged(profile, school.name)
    } catch (err) {
      onError(getErrorMessage(err, t('verification.errors.confirmFailed')))
    } finally {
      setSaving(null)
    }
  }

  return (
    <VerifySheet title={t('verification.school.manageTitle')} onClose={onClose}>
      <p className={verifyDescriptionClass}>
        {t('verification.school.manageDescription', { max: MAX_VERIFIED_SCHOOLS })}
      </p>
      <ul className='overflow-hidden rounded-2xl ring-1 ring-black/[0.06]'>
        {schools.map((school, index) => {
          const primary = school.email === primaryEmail
          return (
            <li key={school.email} className={index > 0 ? 'border-t border-[#f0f1f3]' : undefined}>
              <button
                type='button'
                onClick={() => void choose(school)}
                disabled={Boolean(saving)}
                className='flex w-full items-center gap-3 px-4 py-3.5 text-left touch-manipulation transition active:bg-[#f8f9fb] disabled:opacity-60'
              >
                <span
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    primary ? 'border-[var(--brand)]' : 'border-[#d4d7dd]'
                  }`}
                  aria-hidden
                >
                  {primary && <span className='size-2.5 rounded-full bg-[var(--brand)]' />}
                </span>
                <span className='min-w-0 flex-1'>
                  <span className='flex items-center gap-1.5'>
                    <span className='truncate text-[14px] font-medium text-[var(--foreground)]'>
                      {school.name}
                    </span>
                    {primary && (
                      <span className='shrink-0 rounded-md bg-[var(--brand)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--brand)]'>
                        {t('verification.school.primary')}
                      </span>
                    )}
                  </span>
                  <span className='block truncate text-[12px] text-[var(--muted)]'>{school.email}</span>
                </span>
                {saving === school.email && (
                  <span className='size-4 shrink-0 animate-spin rounded-full border-2 border-[var(--brand)] border-t-transparent' />
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {canAdd ? (
        <button type='button' onClick={onAddSchool} className={verifyPrimaryButtonClass}>
          {t('verification.school.addAnother')}
        </button>
      ) : (
        <p className={verifyHintClass}>
          {t('verification.school.limitReached', { max: MAX_VERIFIED_SCHOOLS })}
        </p>
      )}
    </VerifySheet>
  )
}
