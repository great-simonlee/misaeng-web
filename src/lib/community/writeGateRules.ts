/**
 * Pure write-gate rules (no imports, so node tests can load them — writeGateRules.test.mjs).
 * Import them from '@lib/community/schoolGate', which re-exports this file.
 */

/** 글·댓글 작성에 필요한 학생/직장인 인증 게이트 */

export type SchoolVerificationProfile = {
  schoolEmailVerified?: boolean | null
  verifiedSchoolId?: string | null
  occupationType?: string | null
  workplaceStatus?: string | null
  accountType?: string | null
} | null

export function isSchoolVerified(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return Boolean(profile?.schoolEmailVerified)
}

export function isWorkplaceApproved(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return profile?.workplaceStatus === 'approved'
}

export function isIdentityVerified(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return isSchoolVerified(profile) || isWorkplaceApproved(profile)
}

/** 학생 초대 링크로 가입한 학부모 계정 (학교·직장 인증 없이 허용된 일만 할 수 있다) */
export function isParentAccount(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return profile?.accountType === 'parent'
}

/**
 * 직장인 account (occupationType 'professional', owner 2026-12-24): writes posts / comments and every other member
 * action without workplace verification — their posts and comments carry a gray "직장 미인증" mark until the
 * workplace is approved (authorWorkplaceUnverified). Students keep the school / workplace rules below.
 */
export function isProfessionalAccount(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return profile?.occupationType === 'professional' && !isParentAccount(profile)
}

/** 직장인 account whose workplace is not approved yet (none / pending / rejected) → the "직장 미인증" mark */
export function isWorkplaceUnverifiedProfessional(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return isProfessionalAccount(profile) && !isWorkplaceApproved(profile)
}

/** 학생 account (occupationType 'student', not a parent) */
export function isStudentAccount(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return profile?.occupationType === 'student' && !isParentAccount(profile)
}

/**
 * 학생 account whose school email isn't verified → the gray "학교 미인증" mark (owner 2026-12-24). Badge only: the
 * write rules for students are unchanged (an unverified student still can't post or comment).
 */
export function isSchoolUnverifiedStudent(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return isStudentAccount(profile) && !isSchoolVerified(profile)
}

/**
 * The one "may act" rule outside the parent rules (gate off): school verified, workplace approved, or a 직장인
 * account (owner 12-24). Coffee chat, career questions, housing chat, comments use this.
 */
export function canActAsMember(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return isIdentityVerified(profile) || isProfessionalAccount(profile)
}

/** 직장 인증(회사 이메일 확인 또는 서류 제출)을 냈고 아직 승인 전 */
export function isWorkplacePending(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return profile?.workplaceStatus === 'pending'
}

/**
 * 글쓰기 게이트 (1.0.7): 학교 인증 · 직장 승인 · 직장인 계정(12-24, 바로 공개) · 직장 인증 대기(보류 글) · 학부모(질문·자유만).
 * 게시판 제한은 canParentWriteBoard, 보류 여부는 isWriteHeldForApproval.
 */
export function canWritePosts(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return (
    canActAsMember(profile) ||
    isWorkplacePending(profile) ||
    isParentAccount(profile)
  )
}

/**
 * 학교 인증 없이 직장 인증만 대기 중 → 새 글은 승인 전까지 본인에게만 보이는 보류 글.
 * 직장인 계정은 보류 없이 바로 공개 (owner 12-24: "직장 미인증" 표시만).
 */
export function isWriteHeldForApproval(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return (
    !isSchoolVerified(profile) &&
    !isWorkplaceApproved(profile) &&
    !isParentAccount(profile) &&
    !isProfessionalAccount(profile) &&
    isWorkplacePending(profile)
  )
}

/** 학부모 계정은 질문·자유(anonymous)에만 글을 쓴다 */
export const PARENT_WRITE_BOARD = 'anonymous'

export function canWriteOnBoard(
  profile: SchoolVerificationProfile | undefined,
  boardId: string,
): boolean {
  if (!canWritePosts(profile)) return false
  if (isParentAccount(profile)) return boardId === PARENT_WRITE_BOARD
  return true
}

/** 댓글: 학교 인증 · 직장 승인 · 직장인 계정(12-24) · 학부모. 학생이 직장 인증 대기만으로는 못 쓴다 */
export function canComment(
  profile: SchoolVerificationProfile | undefined,
): boolean {
  return canActAsMember(profile) || isParentAccount(profile)
}

/** 승인 대기 중에 동시에 둘 수 있는 보류 글 수 */
export const HELD_POST_LIMIT = 3

export const HELD_POST_LIMIT_CODE = 'HELD_POST_LIMIT'
export const WORKPLACE_PENDING_COMMENT_CODE = 'WORKPLACE_PENDING_COMMENT'
export const PARENT_BOARD_NOT_ALLOWED_CODE = 'PARENT_BOARD_NOT_ALLOWED'
export const PARENT_NOT_ALLOWED_CODE = 'PARENT_NOT_ALLOWED'

export function prefersWorkplaceVerification(): boolean {
  return false
}

export function isAccountSuspended(
  profile: { status?: string | null } | null | undefined,
): boolean {
  return profile?.status === 'suspended'
}

export const ACCOUNT_SUSPENDED_CODE = 'ACCOUNT_SUSPENDED'

export const SCHOOL_VERIFY_REQUIRED_CODE = 'SCHOOL_VERIFICATION_REQUIRED'
