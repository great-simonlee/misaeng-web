import { useRouter } from 'next/navigation'
import type { FormEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useCity, useCityPath } from '@hooks/useCity'
import { moveArrayItem, useDragReorder } from '@hooks/useDragReorder'
import { useRequireAuth } from '@hooks/useRequireAuth'
import { getErrorMessage, useToast } from '@hooks/useToast'
import { cityLoginPath, hrefForCommunityPost } from '@lib/constants/cities'
import {
  createCommunityPostRequest,
  shareResultOf,
  fetchCommunityPost,
  localizeCommunityError,
  updateCommunityPostRequest,
} from '@lib/community/client'
import { clearWriteDraft, loadWriteDraft, saveWriteDraft } from '@lib/community/writeDraft'
import { useShareToFeed } from '@widgets/nyc/feed/ShareToFeedRow'
import {
  COMMUNITY_BODY_MAX,
  FOOD_GALLERY_MAX,
  FOOD_INTERIOR_MAX,
  FOOD_MENU_MAX,
  FOOD_PHOTOS_MAX,
  FOOD_MENU_NAME_MAX,
  FOOD_MENU_CAPTION_MAX,
  FOOD_PARTY_MAX,
  FOOD_PARTY_MIN,
  FOOD_SPEND_MAX,
  FOOD_SPEND_MIN,
  FOOD_WAIT_MAX,
  FOOD_WAIT_MIN,
  getFoodCuisineLabel,
  normalizeFoodCuisine,
  parseFoodInt,
  type FoodCuisineId,
} from '@lib/community/food'
import { htmlToPlainText } from '@lib/community/html'
import { uploadCommunityImageFile } from '@lib/community/upload.client'
import { ANONYMOUS_TITLE_MAX } from '@lib/constants/anonymousTopics'
import { NYC_COMMUNITY_BOARD_META, communityBoardKey, isAnonymousBoard } from '@lib/constants/nyc'
import { useFormat, useT } from '@lib/i18n/client'
import type {
  CommunityPost,
  FoodCategoryId,
  FoodMenuItem,
  PlaceSearchResult,
} from '@/types/nyc'
import type {
  CommunityNewScreenProps,
  MenuDraft,
  GalleryDraft,
  FoodWriteDraft,
} from './types'
import { createPhotoKey, pickImageFiles } from './photoFiles'

/** State, effects and handlers of the generic community write screen (moved out of CommunityNewScreen). */
export function useCommunityBoardWriteForm({
  boardId,
  editPostId,
}: Pick<CommunityNewScreenProps, 'boardId' | 'editPostId'>) {
  const t = useT('community')
  const tFood = useT('food')
  const tCommon = useT('common')
  const fmt = useFormat()
  const city = useCity()
  const href = useCityPath()
  const meta = NYC_COMMUNITY_BOARD_META[boardId]
  const boardText = (field: Parameters<typeof communityBoardKey>[1]) =>
    t(communityBoardKey(boardId, field))
  const isEdit = Boolean(editPostId)
  const anonymousBoard = isAnonymousBoard(boardId)
  const loginNext = editPostId
    ? href(`/${boardId}/${editPostId}/edit`)
    : href(`/${boardId}/new`)
  const { user, profile, loading, isAuthenticated } =
    useRequireAuth(loginNext)
  const { error: toastError, success } = useToast()
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editPostId))
  const isFood = boardId === 'food'

  const [postTitle, setPostTitle] = useState('')
  // 피드에도 공유 (owner 12-10): new 맛집 posts only; the text follows the place name until edited
  const share = useShareToFeed('food', postTitle)
  const [contentHtml, setContentHtml] = useState('')
  const [location, setLocation] = useState('')
  const [detail, setDetail] = useState('')
  const [selectedPlace, setSelectedPlace] = useState<PlaceSearchResult | null>(
    null,
  )
  /** 장소 선택으로 자동 입력한 식당 이름 — 사용자가 고치지 않았으면 다른 식당을 고를 때 다시 바꾼다 */
  const autoNameRef = useRef<string | null>(null)
  const [foodCategory, setFoodCategory] = useState<FoodCategoryId | null>(null)
  const [foodCuisine, setFoodCuisine] = useState<FoodCuisineId | null>(null)
  const [partySize, setPartySize] = useState('2')
  const [totalSpend, setTotalSpend] = useState('')
  const [tipIncluded, setTipIncluded] = useState<boolean | null>(null)
  const [waitMinutes, setWaitMinutes] = useState('')
  const [menuDrafts, setMenuDrafts] = useState<MenuDraft[]>([])
  const [galleryDrafts, setGalleryDrafts] = useState<GalleryDraft[]>([])
  const [menuUploading, setMenuUploading] = useState(false)
  const [galleryUploading, setGalleryUploading] = useState(false)
  /** 업로드 진행 중 보이는 플레이스홀더 개수 */
  const [galleryPendingCount, setGalleryPendingCount] = useState(0)
  const [menuPendingCount, setMenuPendingCount] = useState(0)
  const captionRefs = useRef<Record<string, HTMLTextAreaElement | null>>({})
  const nameRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const pendingFocusKeyRef = useRef<string | null>(null)
  const menuFileInputRef = useRef<HTMLInputElement>(null)
  const galleryFileInputRef = useRef<HTMLInputElement>(null)
  const menuDraftsRef = useRef(menuDrafts)
  const galleryDraftsRef = useRef(galleryDrafts)
  menuDraftsRef.current = menuDrafts
  galleryDraftsRef.current = galleryDrafts

  // 맛집 새 형식 (음식 사진 묶음 + 분위기 사진 + 후기 하나): 새 글은 항상, 수정은 그 글의 형식대로
  const [editPhotosLayout, setEditPhotosLayout] = useState(false)
  const photosLayout = isFood && (isEdit ? editPhotosLayout : true)
  const menuMax = photosLayout ? FOOD_PHOTOS_MAX : FOOD_MENU_MAX
  const galleryMax = photosLayout ? FOOD_INTERIOR_MAX : FOOD_GALLERY_MAX

  const [draftHydrated, setDraftHydrated] = useState(!isFood || isEdit)
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null)

  useEffect(() => {
    if (!isFood || isEdit || !user?.uid) return
    const stored = loadWriteDraft<FoodWriteDraft>('food', city, user.uid)
    if (stored) {
      setPostTitle(stored.data.postTitle ?? '')
      setContentHtml(stored.data.contentHtml ?? '')
      setLocation(stored.data.location ?? '')
      setDetail(stored.data.detail ?? '')
      setSelectedPlace(stored.data.selectedPlace ?? null)
      setFoodCategory(stored.data.foodCategory ?? null)
      setFoodCuisine(stored.data.foodCuisine ?? null)
      setPartySize(stored.data.partySize ?? '2')
      setTotalSpend(stored.data.totalSpend ?? '')
      setTipIncluded(stored.data.tipIncluded ?? null)
      setWaitMinutes(stored.data.waitMinutes ?? '')
      setMenuDrafts(Array.isArray(stored.data.menuDrafts) ? stored.data.menuDrafts : [])
      setGalleryDrafts(
        Array.isArray(stored.data.galleryDrafts) ? stored.data.galleryDrafts : [],
      )
      setDraftSavedAt(stored.savedAt)
    }
    setDraftHydrated(true)
  }, [city, isEdit, isFood, user?.uid])

  const galleryRemaining = galleryMax - galleryDrafts.length
  const menuRemaining = menuMax - menuDrafts.length
  const canAddGallery = galleryRemaining > 0 && !galleryUploading
  const canAddMenu = menuRemaining > 0 && !menuUploading

  useEffect(() => {
    if (!editPostId || !user?.uid) return
    let cancelled = false
    ;(async () => {
      try {
        const post = await fetchCommunityPost(editPostId)
        if (cancelled) return
        if (!post) {
          toastError(t('write.errors.postNotFound'))
          router.replace(href('/me/posts'))
          return
        }
        if (post.authorUid !== user.uid) {
          toastError(t('write.errors.noEditPermission'))
          router.replace(hrefForCommunityPost(post, city))
          return
        }
        if (post.categoryId !== boardId) {
          router.replace(hrefForCommunityPost(post, city, 'edit'))
          return
        }
        setPostTitle(
          isAnonymousBoard(boardId)
            ? post.title.slice(0, ANONYMOUS_TITLE_MAX)
            : post.title,
        )
        setContentHtml(post.contentHtml)
        setLocation(post.location)
        setDetail(post.detail)
        setEditPhotosLayout(post.foodLayout === 'photos')
        setFoodCategory(post.foodCategory)
        setFoodCuisine(normalizeFoodCuisine(post.detail))
        setPartySize(
          post.partySize != null ? String(post.partySize) : '2',
        )
        setTotalSpend(
          post.totalSpend != null ? String(Math.floor(post.totalSpend)) : '',
        )
        setTipIncluded(
          post.tipIncluded === true || post.tipIncluded === false
            ? post.tipIncluded
            : null,
        )
        setWaitMinutes(
          post.waitMinutes != null ? String(post.waitMinutes) : '',
        )
        if (post.placeId && (post.location || post.placeName)) {
          setSelectedPlace({
            placeId: post.placeId,
            name: post.location?.split(',')[0]?.trim() || post.placeName || '',
            address: post.location || post.placeName || '',
            latitude: post.latitude,
            longitude: post.longitude,
          })
        }
        if (post.menuItems?.length) {
          setMenuDrafts(
            post.menuItems.map((item, index) => ({
              key: item.id || `menu_${index + 1}`,
              imageUrl: item.imageUrl,
              name: item.name || '',
              caption: item.caption,
            })),
          )
        }
        if (post.galleryPhotos?.length) {
          setGalleryDrafts(
            post.galleryPhotos.map((item, index) => ({
              key: item.id || `gallery_${index + 1}`,
              imageUrl: item.imageUrl,
            })),
          )
        }
      } catch (err) {
        if (!cancelled) {
          toastError(
            getErrorMessage(
              localizeCommunityError(err, t),
              t('detail.loadFailed'),
            ),
          )
          router.replace(href('/me/posts'))
        }
      } finally {
        if (!cancelled) setLoadingEdit(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [city, editPostId, href, user?.uid, boardId, router, t, toastError])

  useEffect(() => {
    const key = pendingFocusKeyRef.current
    if (!key) return
    pendingFocusKeyRef.current = null
    const card = document.getElementById(`menu-card-${key}`)
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => {
      nameRefs.current[key]?.focus()
    }, 280)
  }, [menuDrafts])

  function updateMenuRow(key: string, patch: Partial<MenuDraft>) {
    setMenuDrafts((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    )
  }

  function removeMenuRow(key: string) {
    setMenuDrafts((prev) => prev.filter((item) => item.key !== key))
  }

  // 메뉴 카드 순서 바꾸기 — 0번이 대표 사진(thumbnailUrl)이 된다
  const [menuOrderMessage, setMenuOrderMessage] = useState('')
  const menuReorder = useDragReorder({
    keys: menuDrafts.map((item) => item.key),
    onReorder: (from, to) => {
      setMenuDrafts((prev) => moveArrayItem(prev, from, to))
      setMenuOrderMessage(
        to === 0
          ? t('write.food.reorderMovedToCover')
          : t('write.food.reorderMoved', { n: to + 1 }),
      )
    },
  })

  function resetMenuFileInput() {
    if (menuFileInputRef.current) menuFileInputRef.current.value = ''
  }

  function resetGalleryFileInput() {
    if (galleryFileInputRef.current) galleryFileInputRef.current.value = ''
  }

  function openMenuPicker() {
    if (!canAddMenu) return
    resetMenuFileInput()
    menuFileInputRef.current?.click()
  }

  function openGalleryPicker() {
    if (!canAddGallery) return
    resetGalleryFileInput()
    galleryFileInputRef.current?.click()
  }

  async function handleMenuFilesSelected(files: FileList | null) {
    if (!files?.length || menuUploading) {
      resetMenuFileInput()
      return
    }

    const remaining = menuMax - menuDraftsRef.current.length
    if (remaining <= 0) {
      toastError(
        t(photosLayout ? 'write.food.photosMaxReached' : 'write.food.menuMaxReached', {
          max: menuMax,
        }),
      )
      resetMenuFileInput()
      return
    }

    const selected = pickImageFiles(files, remaining)
    if (selected.length === 0) {
      toastError(t('write.food.imagesOnly'))
      resetMenuFileInput()
      return
    }
    if (files.length > remaining) {
      toastError(
        t(photosLayout ? 'write.food.photosMaxPartial' : 'write.food.menuMaxPartial', {
          max: menuMax,
          count: selected.length,
        }),
      )
    }

    setMenuUploading(true)
    setMenuPendingCount(selected.length)
    let successCount = 0
    let failCount = 0
    let didSetFocus = false

    for (const file of selected) {
      try {
        const url = await uploadCommunityImageFile(file, t)
        const draft: MenuDraft = {
          key: createPhotoKey('menu'),
          imageUrl: url,
          name: '',
          caption: '',
        }
        // 새 형식은 이름·한 줄 평 입력이 없어 포커스 이동 안 함
        if (!didSetFocus && !photosLayout) {
          pendingFocusKeyRef.current = draft.key
          didSetFocus = true
        }
        setMenuDrafts((prev) => {
          if (prev.length >= menuMax) return prev
          return [...prev, draft]
        })
        successCount += 1
      } catch {
        failCount += 1
      } finally {
        setMenuPendingCount((count) => Math.max(0, count - 1))
      }
    }

    if (failCount > 0) {
      toastError(
        successCount > 0
          ? t('write.food.uploadPartial', {
              success: successCount,
              failed: failCount,
            })
          : t(photosLayout ? 'write.food.photosUploadFailed' : 'write.food.menuUploadFailed'),
      )
    }

    setMenuUploading(false)
    setMenuPendingCount(0)
    resetMenuFileInput()
  }

  function removeGalleryRow(key: string) {
    setGalleryDrafts((prev) => prev.filter((item) => item.key !== key))
  }

  async function handleGalleryFilesSelected(files: FileList | null) {
    if (!files?.length || galleryUploading) {
      resetGalleryFileInput()
      return
    }

    const remaining = galleryMax - galleryDraftsRef.current.length
    if (remaining <= 0) {
      toastError(t('write.food.galleryMaxReached', { max: galleryMax }))
      resetGalleryFileInput()
      return
    }

    const selected = pickImageFiles(files, remaining)
    if (selected.length === 0) {
      toastError(t('write.food.imagesOnly'))
      resetGalleryFileInput()
      return
    }
    if (files.length > remaining) {
      toastError(
        t('write.food.galleryMaxPartial', {
          max: galleryMax,
          count: selected.length,
        }),
      )
    }

    setGalleryUploading(true)
    setGalleryPendingCount(selected.length)
    let successCount = 0
    let failCount = 0

    for (const file of selected) {
      try {
        const url = await uploadCommunityImageFile(file, t)
        const draft: GalleryDraft = {
          key: createPhotoKey('gallery'),
          imageUrl: url,
        }
        setGalleryDrafts((prev) => {
          if (prev.length >= galleryMax) return prev
          return [...prev, draft]
        })
        successCount += 1
      } catch {
        failCount += 1
      } finally {
        setGalleryPendingCount((count) => Math.max(0, count - 1))
      }
    }

    if (failCount > 0) {
      toastError(
        successCount > 0
          ? t('write.food.uploadPartial', {
              success: successCount,
              failed: failCount,
            })
          : t('write.food.galleryUploadFailed'),
      )
    }

    setGalleryUploading(false)
    setGalleryPendingCount(0)
    resetGalleryFileInput()
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user?.email) {
      toastError(t('errors.loginRequired'))
      router.replace(cityLoginPath(city, loginNext))
      return
    }

    const plain = htmlToPlainText(contentHtml)
    if (!plain) {
      toastError(t('write.errors.bodyRequired'))
      return
    }
    if (plain.length > COMMUNITY_BODY_MAX) {
      toastError(
        t('write.errors.bodyTooLong', { max: fmt.number(COMMUNITY_BODY_MAX) }),
      )
      return
    }

    let partySizeNum: number | null = null
    let totalSpendNum: number | null = null
    let waitMinutesNum: number | null = null
    let menuItems: FoodMenuItem[] = []
    let galleryPhotos: CommunityPost['galleryPhotos'] = []
    let thumb: string | null = null
    let locationValue = location.trim()
    let titleValue = postTitle.trim()
    let detailValue = detail.trim()

    if (anonymousBoard) {
      if (!titleValue) {
        toastError(t('write.errors.titleRequired'))
        return
      }
      if (titleValue.length > ANONYMOUS_TITLE_MAX) {
        toastError(t('write.errors.titleTooLong', { max: ANONYMOUS_TITLE_MAX }))
        return
      }
    }

    if (isFood) {
      if (!selectedPlace) {
        toastError(t('write.food.errors.addressRequired'))
        return
      }
      if (
        selectedPlace.latitude == null ||
        selectedPlace.longitude == null
      ) {
        toastError(t('write.food.errors.coordinatesMissing'))
        return
      }
      if (!foodCategory) {
        toastError(t('write.food.errors.categoryRequired'))
        return
      }
      if (!foodCuisine) {
        toastError(t('write.food.errors.cuisineRequired'))
        return
      }
      if (!postTitle.trim()) {
        toastError(t('write.food.errors.nameRequired'))
        return
      }
      partySizeNum = parseFoodInt(
        partySize,
        FOOD_PARTY_MIN,
        FOOD_PARTY_MAX,
      )
      totalSpendNum = parseFoodInt(
        totalSpend,
        FOOD_SPEND_MIN,
        FOOD_SPEND_MAX,
      )
      waitMinutesNum = parseFoodInt(
        waitMinutes,
        FOOD_WAIT_MIN,
        FOOD_WAIT_MAX,
      )
      if (partySizeNum == null) {
        toastError(
          t('write.food.errors.partySizeRange', {
            min: FOOD_PARTY_MIN,
            max: FOOD_PARTY_MAX,
          }),
        )
        return
      }
      if (totalSpendNum == null) {
        toastError(
          t('write.food.errors.spendRange', {
            max: fmt.usd(FOOD_SPEND_MAX),
          }),
        )
        return
      }
      if (tipIncluded == null) {
        toastError(t('write.food.errors.tipRequired'))
        return
      }
      if (waitMinutesNum == null) {
        toastError(t('write.food.errors.waitRange', { max: FOOD_WAIT_MAX }))
        return
      }

      const incompleteMenu = !photosLayout && menuDrafts.find((item) => {
        const hasImage = Boolean(item.imageUrl.trim())
        const hasName = Boolean(item.name.trim())
        const hasCaption = Boolean(item.caption.trim())
        return hasImage && (!hasName || !hasCaption)
      })
      if (incompleteMenu) {
        toastError(t('write.food.errors.menuIncomplete'))
        return
      }

      menuItems = photosLayout
        ? menuDrafts
            .filter((item) => item.imageUrl.trim())
            .slice(0, FOOD_PHOTOS_MAX)
            .map((item, index) => ({
              id: `menu_${index + 1}`,
              imageUrl: item.imageUrl.trim(),
              name: '',
              caption: '',
            }))
        : menuDrafts
            .filter(
              (item) =>
                item.imageUrl.trim() &&
                item.name.trim() &&
                item.caption.trim(),
            )
            .map((item, index) => ({
              id: `menu_${index + 1}`,
              imageUrl: item.imageUrl.trim(),
              name: item.name.trim().slice(0, FOOD_MENU_NAME_MAX),
              caption: item.caption.trim().slice(0, FOOD_MENU_CAPTION_MAX),
            }))

      galleryPhotos = galleryDrafts
        .filter((item) => item.imageUrl.trim())
        .slice(0, galleryMax)
        .map((item, index) => ({
          id: `gallery_${index + 1}`,
          imageUrl: item.imageUrl.trim(),
          caption: '',
        }))

      // 대표 사진은 첫 번째 메뉴 사진을 자동 사용
      thumb = menuItems[0]?.imageUrl?.trim() || null

      titleValue = postTitle.trim()
      locationValue =
        selectedPlace.address?.trim() || selectedPlace.name.trim()
      detailValue = getFoodCuisineLabel(foodCuisine) || ''
    } else if (!titleValue) {
      toastError(t('write.errors.titleAndBodyRequired'))
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        title: titleValue,
        contentHtml,
        location: locationValue,
        detail: detailValue,
        thumbnailUrl: isFood ? thumb : null,
        partySize: isFood ? partySizeNum : null,
        totalSpend: isFood ? totalSpendNum : null,
        tipIncluded: isFood ? tipIncluded : null,
        waitMinutes: isFood ? waitMinutesNum : null,
        foodCategory: isFood ? foodCategory : null,
        menuItems: isFood ? menuItems : [],
        galleryPhotos: isFood ? galleryPhotos : [],
        placeId: isFood ? selectedPlace?.placeId ?? null : null,
        placeName: isFood ? titleValue : null,
        latitude: isFood ? selectedPlace?.latitude ?? null : null,
        longitude: isFood ? selectedPlace?.longitude ?? null : null,
      }

      const post = isEdit && editPostId
        ? await updateCommunityPostRequest(editPostId, payload)
        : await createCommunityPostRequest({
            categoryId: boardId,
            city,
            ...payload,
            ...(isFood && photosLayout ? { foodLayout: 'photos' as const } : {}),
            ...(isFood && share.payload ? { shareToFeed: share.payload } : {}),
            authorNickname: anonymousBoard
              ? null
              : profile?.nickname?.trim() || null,
            authorPhotoURL: anonymousBoard
              ? null
              : profile?.photoURL?.trim() || null,
            authorSchoolId: anonymousBoard
              ? null
              : (profile?.verifiedSchoolId ?? null),
            authorSchoolName: anonymousBoard
              ? null
              : (profile?.verifiedSchoolName ?? null),
          })
      if (!isEdit && isFood && user.uid) {
        clearWriteDraft('food', city, user.uid)
      }
      const shareResult = shareResultOf(post)
      success(isEdit ? t('write.updated') : shareResult?.shared ? t('feed.share.shared') : t('write.created'))
      router.push(hrefForCommunityPost(post, city))
    } catch (err) {
      toastError(
        getErrorMessage(
          localizeCommunityError(err, t),
          isEdit ? t('errors.updateFailed') : t('errors.createFailed'),
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  function handleSaveDraft() {
    if (!user?.uid || !isFood) return
    try {
      const savedAt = saveWriteDraft<FoodWriteDraft>('food', city, user.uid, {
        postTitle,
        contentHtml,
        location,
        detail,
        selectedPlace,
        foodCategory,
        foodCuisine,
        partySize,
        totalSpend,
        tipIncluded,
        waitMinutes,
        menuDrafts,
        galleryDrafts,
      })
      setDraftSavedAt(savedAt)
      success(t('write.draftSaved'))
    } catch {
      toastError(t('write.draftSaveFailed'))
    }
  }

  /**
   * 맛집 장소 선택 — 상호를 고르면 식당 이름이 비어 있거나 직전 자동 입력값 그대로일 때만 상호명으로 채운다.
   * 주소를 고르거나 사용자가 이름을 직접 고친 경우에는 이름을 건드리지 않는다.
   */
  function pickFoodPlace(place: PlaceSearchResult | null) {
    setSelectedPlace(place)
    const name = place?.isEstablishment ? place.name.trim() : ''
    if (!name) return
    const current = postTitle.trim()
    if (!current || current === autoNameRef.current) {
      setPostTitle(name)
      autoNameRef.current = name
    }
  }

  return {
    share,
    t,
    tFood,
    tCommon,
    fmt,
    city,
    href,
    meta,
    boardText,
    isEdit,
    anonymousBoard,
    loginNext,
    user,
    profile,
    loading,
    isAuthenticated,
    toastError,
    success,
    router,
    submitting,
    setSubmitting,
    loadingEdit,
    setLoadingEdit,
    isFood,
    photosLayout,
    menuMax,
    galleryMax,
    postTitle,
    setPostTitle,
    contentHtml,
    setContentHtml,
    location,
    setLocation,
    detail,
    setDetail,
    selectedPlace,
    setSelectedPlace,
    pickFoodPlace,
    foodCategory,
    setFoodCategory,
    foodCuisine,
    setFoodCuisine,
    partySize,
    setPartySize,
    totalSpend,
    setTotalSpend,
    tipIncluded,
    setTipIncluded,
    waitMinutes,
    setWaitMinutes,
    menuDrafts,
    setMenuDrafts,
    galleryDrafts,
    setGalleryDrafts,
    menuUploading,
    setMenuUploading,
    galleryUploading,
    setGalleryUploading,
    galleryPendingCount,
    setGalleryPendingCount,
    menuPendingCount,
    setMenuPendingCount,
    captionRefs,
    nameRefs,
    pendingFocusKeyRef,
    menuFileInputRef,
    galleryFileInputRef,
    menuDraftsRef,
    galleryDraftsRef,
    draftHydrated,
    setDraftHydrated,
    draftSavedAt,
    setDraftSavedAt,
    galleryRemaining,
    menuRemaining,
    canAddGallery,
    canAddMenu,
    updateMenuRow,
    removeMenuRow,
    menuOrderMessage,
    setMenuOrderMessage,
    menuReorder,
    resetMenuFileInput,
    resetGalleryFileInput,
    openMenuPicker,
    openGalleryPicker,
    handleMenuFilesSelected,
    removeGalleryRow,
    handleGalleryFilesSelected,
    handleSubmit,
    handleSaveDraft,
  }
}

export type CommunityBoardWriteForm = ReturnType<typeof useCommunityBoardWriteForm>
