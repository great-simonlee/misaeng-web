'use client'

import { TipTapEditor } from '@components'
import { getCity } from '@lib/constants/cities'
import { COMMUNITY_BODY_MAX } from '@lib/community/food'
import { htmlToPlainText } from '@lib/community/html'
import { ANONYMOUS_TITLE_MAX } from '@lib/constants/anonymousTopics'
import { communityBoardKey } from '@lib/constants/nyc'
import { cn } from '@lib'
import { BoardBackLink, BoardPageShell, BoardSurface } from '@widgets/nyc/BoardPageShell'
import { AnonymousTopicSelect } from '@widgets/nyc/AnonymousTopicSelect'
import { CommunityWritingGuidelines } from '@widgets/nyc/CommunityWritingGuidelines'
import {
  WriteColumns,
  WritePageHeader,
  WriteStepCard,
  WriteSubmitCard,
  writeSubmitClass,
} from '@widgets/nyc/WriteFormLayout'
import { byBrand } from '@lib/brand/design'
import type { CommunityBoardWriteForm } from './useCommunityBoardWriteForm'
import type { CommunityNewScreenProps } from './types'
import { inputClass, Field } from './fields'

/** Generic board write form, Misaeng design (moved out of CommunityNewScreen). */
export function BoardWriteFormMisaeng({
  boardId,
  title,
  editPostId,
  form,
}: CommunityNewScreenProps & { form: CommunityBoardWriteForm }) {
  const {
    t,
    city,
    href,
    meta,
    boardText,
    isEdit,
    anonymousBoard,
    submitting,
    postTitle,
    setPostTitle,
    contentHtml,
    setContentHtml,
    location,
    setLocation,
    detail,
    setDetail,
    handleSubmit,
  } = form
  // 물건 올리기 layout (owner 11-23): step cards left, guidelines + submit right; no generic rail
  const missing = [
    !postTitle.trim() ? t('write.titleLabel') : null,
    !htmlToPlainText(contentHtml) ? t('write.bodyLabel') : null,
  ].filter((item): item is string => Boolean(item))
  const hasDetail = Boolean(meta.detailInput && meta.hasDetail)
  return (
    <BoardPageShell width='wide' rail={null}>
      <WritePageHeader
        back={
          <BoardBackLink
            href={isEdit && editPostId ? href(`/${boardId}/${editPostId}`) : href(`/${boardId}`)}
            label={isEdit ? t('write.backToPost') : t('detail.backToList', { board: title })}
            className='mb-4'
          />
        }
        title={isEdit ? t('write.editTitle', { board: title }) : t('write.newTitle', { board: title })}
        intro={t(communityBoardKey(boardId, 'listIntro'), { city: getCity(city).name })}
      />
      <form onSubmit={handleSubmit}>
        <WriteColumns
          main={
            <>
              <WriteStepCard
                step={1}
                title={t('write.titleLabel')}
                trailing={anonymousBoard ? `${postTitle.length}/${ANONYMOUS_TITLE_MAX}` : undefined}
              >
                <input
                  required
                  value={postTitle}
                  maxLength={anonymousBoard ? ANONYMOUS_TITLE_MAX : undefined}
                  onChange={(e) =>
                    setPostTitle(anonymousBoard ? e.target.value.slice(0, ANONYMOUS_TITLE_MAX) : e.target.value)
                  }
                  aria-label={t('write.titleLabel')}
                  className={cn(inputClass, 'mt-0 h-12 rounded-2xl')}
                  placeholder={boardText('titlePlaceholder')}
                />
              </WriteStepCard>
              <WriteStepCard step={2} title={boardText('locationLabel')}>
                <div className={cn('grid gap-4', hasDetail ? 'sm:grid-cols-2' : null)}>
                  {anonymousBoard ? (
                    <AnonymousTopicSelect value={location} onChange={setLocation} placeholder={boardText('locationPlaceholder')} />
                  ) : (
                    <input
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      aria-label={boardText('locationLabel')}
                      className={cn(inputClass, 'mt-0 h-12 rounded-2xl')}
                      placeholder={boardText('locationPlaceholder')}
                    />
                  )}
                  {hasDetail ? (
                    <Field label={boardText('detailLabel')}>
                      <input
                        type={meta.detailInput === 'number' ? 'number' : (meta.detailInput ?? undefined)}
                        min={meta.detailInput === 'number' ? 0 : undefined}
                        value={detail}
                        onChange={(e) => setDetail(e.target.value)}
                        className={inputClass}
                        placeholder={meta.hasDetailPlaceholder ? boardText('detailPlaceholder') : ''}
                      />
                    </Field>
                  ) : null}
                </div>
              </WriteStepCard>
              <WriteStepCard step={3} title={`${t('write.bodyLabel')} *`}>
                <TipTapEditor
                  value={contentHtml}
                  onChange={setContentHtml}
                  placeholder={boardText('descriptionPlaceholder')}
                  maxLength={COMMUNITY_BODY_MAX}
                />
              </WriteStepCard>
            </>
          }
          aside={
            <>
              <CommunityWritingGuidelines anonymous={anonymousBoard} className='rounded-[1.375rem] p-5' />
              <WriteSubmitCard
                missing={missing}
                submit={
                  <button type='submit' disabled={submitting} className={writeSubmitClass}>
                    {submitting
                      ? isEdit
                        ? t('comments.saving')
                        : t('comments.submitting')
                      : isEdit
                        ? t('comments.saveEdit')
                        : t('write.publish')}
                  </button>
                }
              />
            </>
          }
        />
      </form>
    </BoardPageShell>
  )
}

/** Generic board write form, classic (Ellieo) design (moved out of CommunityNewScreen). */
export function BoardWriteFormClassic({
  boardId,
  title,
  editPostId,
  form,
}: CommunityNewScreenProps & { form: CommunityBoardWriteForm }) {
  const {
    t,
    href,
    meta,
    boardText,
    isEdit,
    anonymousBoard,
    submitting,
    postTitle,
    setPostTitle,
    contentHtml,
    setContentHtml,
    location,
    setLocation,
    detail,
    setDetail,
    handleSubmit,
  } = form
  return (
    <BoardPageShell width='narrow' rail={null}>
      <div className={byBrand('pb-16 pt-4 sm:pt-5 lg:pt-6', 'pb-16 pt-4 sm:pt-6')}>
        <BoardBackLink
            href={
              isEdit && editPostId
                ? href(`/${boardId}/${editPostId}`)
                : href(`/${boardId}`)
            }
            label={
              isEdit
                ? t('write.backToPost')
                : t('detail.backToList', { board: title })
            }
            className='mb-5'
        />

        <BoardSurface className='p-5 sm:p-6'>
          <CommunityWritingGuidelines
            anonymous={anonymousBoard}
            className='mb-5'
          />
          <form onSubmit={handleSubmit} className='space-y-5'>
            <Field
              label={t('write.titleLabel')}
              required
              hint={
                anonymousBoard
                  ? `${postTitle.length}/${ANONYMOUS_TITLE_MAX}`
                  : undefined
              }
            >
              <input
                required
                value={postTitle}
                maxLength={anonymousBoard ? ANONYMOUS_TITLE_MAX : undefined}
                onChange={(e) =>
                  setPostTitle(
                    anonymousBoard
                      ? e.target.value.slice(0, ANONYMOUS_TITLE_MAX)
                      : e.target.value,
                  )
                }
                className={inputClass}
                placeholder={boardText('titlePlaceholder')}
              />
            </Field>

            <div
              className={cn(
                'grid gap-4',
                meta.detailInput && meta.hasDetail
                  ? 'sm:grid-cols-2'
                  : null,
              )}
            >
              <Field label={boardText('locationLabel')}>
                {anonymousBoard ? (
                  <AnonymousTopicSelect
                    value={location}
                    onChange={setLocation}
                    placeholder={boardText('locationPlaceholder')}
                  />
                ) : (
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className={inputClass}
                    placeholder={boardText('locationPlaceholder')}
                  />
                )}
              </Field>
              {meta.detailInput && meta.hasDetail && (
                <Field label={boardText('detailLabel')}>
                  <input
                    type={
                      meta.detailInput === 'number'
                        ? 'number'
                        : meta.detailInput
                    }
                    min={meta.detailInput === 'number' ? 0 : undefined}
                    value={detail}
                    onChange={(e) => setDetail(e.target.value)}
                    className={inputClass}
                    placeholder={
                      meta.hasDetailPlaceholder ? boardText('detailPlaceholder') : ''
                    }
                  />
                </Field>
              )}
            </div>

            <div>
              <p className='text-[13px] font-medium text-[var(--foreground)]'>
                {t('write.bodyLabel')} *
              </p>
              <div className='mt-1.5'>
                <TipTapEditor
                  value={contentHtml}
                  onChange={setContentHtml}
                  placeholder={boardText('descriptionPlaceholder')}
                  maxLength={COMMUNITY_BODY_MAX}
                />
              </div>
            </div>

            <button
              type='submit'
              disabled={submitting}
              className='h-11 w-full rounded-full bg-[var(--brand)] text-[14px] font-semibold text-white shadow-[0_4px_14px_rgb(var(--brand-rgb)/0.28)] touch-manipulation hover:bg-[var(--brand-hover)] disabled:opacity-50'
            >
              {submitting
                ? isEdit
                  ? t('comments.saving')
                  : t('comments.submitting')
                : isEdit
                  ? t('comments.saveEdit')
                  : t('write.publish')}
            </button>
          </form>
        </BoardSurface>
      </div>
    </BoardPageShell>
  )
}
