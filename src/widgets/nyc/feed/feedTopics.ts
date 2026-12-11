import { FEED_TOPICS as FEED_TOPIC_VALUES, feedTopicKey as storedFeedTopicKey } from '@lib/constants/anonymousTopics'
import type { Translate } from '@lib/i18n/translate'

/**
 * 피드 주제 (owner 12-10, same as the app's FeedTopics): one per post, stored in Korean in the post's `location`.
 * The picker offers FEED_TOPICS (no 학교생활, with 금융·투자); a free / unknown value is shown as written.
 * Each topic has its own color (picker tile) and a line icon (`FeedTopicIcon`).
 */
export const FEED_TOPICS = FEED_TOPIC_VALUES

/** The topic key (`community.anonymousTopics.<key>`) of a stored value, or null for a free / unknown value */
export function feedTopicKey(value: string): string | null {
  const key = storedFeedTopicKey(value)
  return key ? key.replace(/^anonymousTopics\./, '') : null
}

/** Label in the UI language; unknown values are shown as written */
export function feedTopicLabel(value: string, t: Translate): string {
  const key = storedFeedTopicKey(value)
  return key ? t(key) : value
}

/** Each topic's own color (app FeedTopics.tints) */
export const FEED_TOPIC_COLORS: Record<string, string> = {
  opt: '#3B6EF5',
  visa: '#6B5CE8',
  jobs: '#F08C00',
  housing: '#1FA363',
  campusLife: '#0A9BD6',
  classes: '#9C52E0',
  finance: '#12A68C',
  investing: '#E6474D',
  bank: '#1C789E',
  hospital: '#0A9BD6',
  relationships: '#E84A80',
  mentalHealth: '#5C6BF0',
  transportation: '#F2612E',
  lifeTips: '#E0A800',
  secondhand: '#5CA31F',
  daily: '#A1633D',
  other: '#6B7380',
}

export function feedTopicColor(value: string): string {
  const key = feedTopicKey(value)
  return (key && FEED_TOPIC_COLORS[key]) || '#6B7380'
}
