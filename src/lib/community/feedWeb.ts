/**
 * Website feed UI switch (owner 12-10). Default OFF: misaeng.com keeps the old 질문·자유 board UI and nav label.
 * NEXT_PUBLIC_FEED_WEB=1 → the nav shows 피드 (/feed) and the website reads/writes board 'feed' like the apps.
 * The 'feed' API itself is always on (apps use it).
 */
export const FEED_WEB = process.env.NEXT_PUBLIC_FEED_WEB === '1'

/** 피드 글 사진 상한 (owner 12-11: 4 → 6) */
export const FEED_PHOTO_MAX = 6
