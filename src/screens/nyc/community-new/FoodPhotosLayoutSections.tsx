'use client'

import type { RefObject } from 'react'
import { TipTapEditor } from '@components'
import { cn } from '@lib'
import { COMMUNITY_BODY_MAX } from '@lib/community/food'
import { IMAGE_LIBRARY_ACCEPT } from '@lib/constants/imageUpload'
import type { CommunityBoardWriteForm } from './useCommunityBoardWriteForm'
import { PlusIcon } from './fields'

type PhotoTile = { key: string; imageUrl: string }

/**
 * 맛집 새 글 형식 (foodLayout: 'photos', owner 11-29): 음식 사진 묶음 → 가게 내부·분위기 사진 묶음 → 후기 하나.
 * 사진마다 메뉴 이름·한 줄 평을 적지 않는다. 첫 음식 사진이 대표 사진.
 * 예전 형식 글을 수정할 때는 쓰지 않는다 (FoodWriteForm*의 메뉴 카드 UI 그대로).
 */
export function FoodPhotosLayoutSections({
  form,
  reviewPlaceholder,
}: {
  form: CommunityBoardWriteForm
  reviewPlaceholder: string
}) {
  const {
    t,
    contentHtml,
    setContentHtml,
    menuDrafts,
    galleryDrafts,
    menuUploading,
    galleryUploading,
    menuPendingCount,
    galleryPendingCount,
    menuFileInputRef,
    galleryFileInputRef,
    canAddMenu,
    canAddGallery,
    menuMax,
    galleryMax,
    removeMenuRow,
    removeGalleryRow,
    menuReorder,
    openMenuPicker,
    openGalleryPicker,
    handleMenuFilesSelected,
    handleGalleryFilesSelected,
  } = form

  return (
    <>
      <PhotoGridSection
        title={t('write.food.photosTitle')}
        description={t('write.food.photosDescription')}
        pickLabel={t('write.food.photosPick')}
        items={menuDrafts}
        max={menuMax}
        pendingCount={menuPendingCount}
        uploading={menuUploading}
        canAdd={canAddMenu}
        inputRef={menuFileInputRef}
        onFiles={(files) => void handleMenuFilesSelected(files)}
        onPick={openMenuPicker}
        onRemove={removeMenuRow}
        coverLabel={t('write.food.cover')}
        makeCoverLabel={t('write.food.makeCover')}
        onMakeCover={(index) => menuReorder.move(index, 0)}
        deleteLabel={t('detail.delete')}
        uploadingLabel={t('write.food.uploading')}
      />

      <PhotoGridSection
        title={t('write.food.interiorTitle')}
        description={t('write.food.interiorDescription')}
        pickLabel={t('write.food.interiorPick')}
        items={galleryDrafts}
        max={galleryMax}
        pendingCount={galleryPendingCount}
        uploading={galleryUploading}
        canAdd={canAddGallery}
        inputRef={galleryFileInputRef}
        onFiles={(files) => void handleGalleryFilesSelected(files)}
        onPick={openGalleryPicker}
        onRemove={removeGalleryRow}
        threeColumns
        deleteLabel={t('detail.delete')}
        uploadingLabel={t('write.food.uploading')}
      />

      <section className='mt-8'>
        <div>
          <h2 className='text-[15px] font-semibold text-[var(--foreground)]'>
            {t('write.food.reviewTitle')}
          </h2>
          <p className='mt-0.5 text-[12px] text-[var(--muted)]'>
            {t('write.food.reviewDescription')}
          </p>
        </div>
        <div className='mt-3'>
          <TipTapEditor
            value={contentHtml}
            onChange={setContentHtml}
            placeholder={reviewPlaceholder}
            minHeightClassName='min-h-[200px]'
            maxLength={COMMUNITY_BODY_MAX}
          />
        </div>
      </section>
    </>
  )
}

function PhotoGridSection({
  title,
  description,
  pickLabel,
  items,
  max,
  pendingCount,
  uploading,
  canAdd,
  inputRef,
  onFiles,
  onPick,
  onRemove,
  coverLabel,
  makeCoverLabel,
  onMakeCover,
  deleteLabel,
  uploadingLabel,
  threeColumns = false,
}: {
  title: string
  description: string
  pickLabel: string
  items: PhotoTile[]
  max: number
  pendingCount: number
  uploading: boolean
  canAdd: boolean
  inputRef: RefObject<HTMLInputElement | null>
  onFiles: (files: FileList | null) => void
  onPick: () => void
  onRemove: (key: string) => void
  /** 있으면 첫 사진에 대표 배지 + 나머지에 대표로 지정 버튼 */
  coverLabel?: string
  makeCoverLabel?: string
  onMakeCover?: (index: number) => void
  deleteLabel: string
  uploadingLabel: string
  /** 항상 3열 (내부·분위기 사진 — 최대 6장이라 3×2로 딱 맞는다) */
  threeColumns?: boolean
}) {
  const empty = items.length === 0 && pendingCount === 0
  return (
    <section className='mt-8'>
      <div className='flex items-end justify-between gap-3'>
        <div>
          <h2 className='text-[15px] font-semibold text-[var(--foreground)]'>{title}</h2>
          <p className='mt-0.5 text-[12px] text-[var(--muted)]'>{description}</p>
        </div>
        <p className='shrink-0 pb-0.5 text-[12px] font-medium tabular-nums text-[var(--muted)]'>
          {items.length}/{max}
        </p>
      </div>

      <input
        ref={inputRef}
        type='file'
        accept={IMAGE_LIBRARY_ACCEPT}
        multiple
        className='hidden'
        onChange={(e) => onFiles(e.target.files)}
      />

      {empty ? (
        <button
          type='button'
          disabled={!canAdd}
          onClick={onPick}
          className='mt-3 flex w-full items-center gap-3 rounded-2xl bg-white px-3.5 py-3.5 text-left ring-1 ring-dashed ring-black/[0.12] touch-manipulation transition hover:bg-brand-soft hover:ring-[var(--brand)]/30 disabled:opacity-60'
        >
          <span className='inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-[var(--brand)]'>
            <PlusIcon className='size-3.5' />
          </span>
          <span className='min-w-0 flex-1'>
            <span className='block text-[13px] font-semibold text-[var(--foreground)]'>
              {pickLabel}
            </span>
            <span className='mt-0.5 block text-[11px] tabular-nums text-[var(--muted)]'>
              0/{max}
            </span>
          </span>
        </button>
      ) : (
        <div
          className={cn('mt-3 grid grid-cols-3 gap-2', !threeColumns && 'sm:grid-cols-4')}
        >
          {items.map((item, index) => {
            const isCover = Boolean(coverLabel) && index === 0
            return (
              <div
                key={item.key}
                className='relative aspect-square overflow-hidden rounded-xl bg-[#e8eaee] ring-1 ring-black/[0.06]'
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.imageUrl} alt='' className='h-full w-full object-cover' />
                {isCover ? (
                  <span className='pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-sm'>
                    {coverLabel}
                  </span>
                ) : null}
                <button
                  type='button'
                  onClick={() => onRemove(item.key)}
                  className='absolute right-1 top-1 inline-flex h-6 items-center rounded-full bg-black/55 px-2 text-[10px] font-semibold text-white touch-manipulation backdrop-blur-sm'
                >
                  {deleteLabel}
                </button>
                {onMakeCover && makeCoverLabel && index > 0 ? (
                  <button
                    type='button'
                    onClick={() => onMakeCover(index)}
                    className='absolute bottom-1 left-1 inline-flex h-6 items-center rounded-full bg-black/55 px-2 text-[10px] font-semibold text-white touch-manipulation backdrop-blur-sm'
                  >
                    {makeCoverLabel}
                  </button>
                ) : null}
              </div>
            )
          })}

          {Array.from({ length: pendingCount }, (_, index) => (
            <div
              key={`pending-${index}`}
              className='flex aspect-square items-center justify-center rounded-xl bg-[#f3f4f6] ring-1 ring-dashed ring-black/[0.1]'
              aria-hidden
            >
              <span className='text-[11px] font-medium text-[var(--muted)]'>…</span>
            </div>
          ))}

          {items.length + pendingCount < max ? (
            <button
              type='button'
              disabled={!canAdd}
              onClick={onPick}
              aria-label={pickLabel}
              className='flex aspect-square flex-col items-center justify-center gap-1 rounded-xl bg-white text-[var(--brand)] ring-1 ring-dashed ring-black/[0.12] touch-manipulation transition hover:bg-brand-soft hover:ring-[var(--brand)]/30 disabled:opacity-60'
            >
              <PlusIcon className='size-4' />
              <span className='text-[10px] font-semibold tabular-nums text-[var(--muted)]'>
                {items.length}/{max}
              </span>
            </button>
          ) : null}
        </div>
      )}

      {uploading ? (
        <p className='mt-2 text-[11px] font-medium text-[var(--muted)]'>{uploadingLabel}</p>
      ) : null}
    </section>
  )
}
