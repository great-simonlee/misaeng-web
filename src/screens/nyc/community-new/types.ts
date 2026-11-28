import { type FoodCuisineId } from '@lib/community/food'
import { type NycCommunityBoardId } from '@lib/constants/nyc'
import type { FoodCategoryId, PlaceSearchResult } from '@/types/nyc'

export interface CommunityNewScreenProps {
  boardId: NycCommunityBoardId
  title: string
  /** 있으면 수정 모드 */
  editPostId?: string
}

export type MenuDraft = {
  key: string
  imageUrl: string
  name: string
  caption: string
}

export type GalleryDraft = {
  key: string
  imageUrl: string
}

export type FoodWriteDraft = {
  postTitle: string
  contentHtml: string
  location: string
  detail: string
  selectedPlace: PlaceSearchResult | null
  foodCategory: FoodCategoryId | null
  foodCuisine: FoodCuisineId | null
  partySize: string
  totalSpend: string
  tipIncluded: boolean | null
  waitMinutes: string
  menuDrafts: MenuDraft[]
  galleryDrafts: GalleryDraft[]
}
