import { useId, type ReactNode, type SVGProps } from 'react'

import { feedTopicKey } from './feedTopics'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function LineIcon({ size = 16, children, strokeWidth = 1.8, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox='0 0 24 24'
      width={size}
      height={size}
      fill='none'
      stroke='currentColor'
      strokeWidth={strokeWidth}
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  )
}

/** Line icons of the feed topics (app FeedTopics.symbols) */
const TOPIC_PATHS: Record<string, ReactNode> = {
  opt: (
    <>
      <path d='M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z' />
      <path d='M14 3v5h5M9 13h6M9 17h6' />
    </>
  ),
  visa: (
    <>
      <rect x='3' y='5' width='18' height='14' rx='2' />
      <circle cx='9' cy='11' r='2' />
      <path d='M14 10h4M14 14h4M6 16.5c.6-1.2 1.6-1.8 3-1.8s2.4.6 3 1.8' />
    </>
  ),
  jobs: (
    <>
      <rect x='3' y='7' width='18' height='13' rx='2' />
      <path d='M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18' />
    </>
  ),
  housing: <path d='M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' />,
  campusLife: <path d='M3 21h18M4 10h16M12 3 3 8h18zM6 10v8M10 10v8M14 10v8M18 10v8' />,
  classes: <path d='M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5' />,
  finance: (
    <>
      <circle cx='12' cy='12' r='9' />
      <path d='M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6.5V8M12 16v1.5' />
    </>
  ),
  investing: <path d='m3 17 6-6 4 4 8-8M15 7h6v6' />,
  bank: <path d='M3 21h18M4 10h16M12 3 3 8h18zM6 10v8M10 10v8M14 10v8M18 10v8' />,
  hospital: (
    <>
      <rect x='3' y='3' width='18' height='18' rx='4' />
      <path d='M12 8v8M8 12h8' />
    </>
  ),
  relationships: (
    <>
      <circle cx='9' cy='8' r='3' />
      <path d='M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6' />
      <path d='M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.8.9 3 2.9 3 5.7' />
    </>
  ),
  mentalHealth: <path d='M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9z' />,
  transportation: (
    <>
      <rect x='5' y='3' width='14' height='14' rx='3' />
      <path d='M5 10h14M8.5 13.5h.01M15.5 13.5h.01M8 17l-2 4M16 17l2 4' />
    </>
  ),
  lifeTips: (
    <path d='M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z' />
  ),
  secondhand: <path d='M4 9h15l-3.5-3.5M20 15H5l3.5 3.5' />,
  daily: <path d='M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2' />,
  other: (
    <>
      <circle cx='12' cy='12' r='9' />
      <path d='M8 12h.01M12 12h.01M16 12h.01' strokeWidth={2.6} />
    </>
  ),
}

const NUMBER_PATH = <path d='M5 9h14M5 15h14M10 4 8 20M16 4l-2 16' />

/** The topic's line icon; a plain # for old / unknown values */
export function FeedTopicIcon({ value, ...props }: IconProps & { value: string }) {
  const key = feedTopicKey(value)
  return <LineIcon {...props}>{(key && TOPIC_PATHS[key]) || NUMBER_PATH}</LineIcon>
}

export function HashIcon(props: IconProps) {
  return <LineIcon {...props}>{NUMBER_PATH}</LineIcon>
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <LineIcon strokeWidth={2.4} {...props}>
      <path d='m9 6 6 6-6 6' />
    </LineIcon>
  )
}

export function HeartIcon(props: IconProps) {
  return (
    <LineIcon {...props}>
      <path d='M12 20s-7.5-4.6-9.2-9.3C1.7 7.6 3.8 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.2 0 5.3 3.1 4.2 6.2C19.5 15.4 12 20 12 20z' />
    </LineIcon>
  )
}

export function CommentIcon(props: IconProps) {
  return (
    <LineIcon {...props}>
      <path d='M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.3A7.5 7.5 0 1 1 20 11.5z' />
    </LineIcon>
  )
}

export function PhotoIcon(props: IconProps) {
  return (
    <LineIcon {...props}>
      <rect x='3' y='4' width='18' height='16' rx='3' />
      <circle cx='9' cy='10' r='1.8' />
      <path d='m21 16-5-5-9 9' />
    </LineIcon>
  )
}

export function PollIcon(props: IconProps) {
  return (
    <LineIcon {...props}>
      <path d='M4 20h16M7 16V10M12 16V5M17 16v-4' />
    </LineIcon>
  )
}

export function QuestionIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <LineIcon {...props}>
      <path
        d='M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.3A7.5 7.5 0 1 1 20 11.5z'
        fill={filled ? 'currentColor' : 'none'}
      />
      <path
        d='M10.2 9.4a1.9 1.9 0 0 1 3.7.6c0 1.3-1.9 1.6-1.9 2.8M12 15.2h.01'
        stroke={filled ? 'white' : 'currentColor'}
      />
    </LineIcon>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <LineIcon strokeWidth={2.2} {...props}>
      <path d='M6 6l12 12M18 6 6 18' />
    </LineIcon>
  )
}

export function CheckIcon(props: IconProps) {
  return (
    <LineIcon strokeWidth={2.6} {...props}>
      <path d='m5 12.5 4.5 4.5L19 7.5' />
    </LineIcon>
  )
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <svg viewBox='0 0 24 24' width={props.size ?? 16} height={props.size ?? 16} aria-hidden className={props.className}>
      <circle cx='12' cy='12' r='10' fill='currentColor' />
      <path d='m7.5 12.3 3 3 6-6.3' fill='none' stroke='white' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round' />
    </svg>
  )
}

export function PlusIcon(props: IconProps) {
  return (
    <LineIcon strokeWidth={2.4} {...props}>
      <path d='M12 5v14M5 12h14' />
    </LineIcon>
  )
}

export function SparklesIcon(props: IconProps) {
  return (
    <svg viewBox='0 0 24 24' width={props.size ?? 14} height={props.size ?? 14} fill='currentColor' aria-hidden className={props.className}>
      <path d='M10 3.5 11.6 8a3 3 0 0 0 1.9 1.9L18 11.5l-4.5 1.6a3 3 0 0 0-1.9 1.9L10 19.5 8.4 15a3 3 0 0 0-1.9-1.9L2 11.5 6.5 9.9A3 3 0 0 0 8.4 8z' />
      <path d='M18.5 2.5l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z' />
    </svg>
  )
}

/**
 * The composer row's sprout (owner 12-10, app FeedSprout3D): a filled sprout in a pastel gradient
 * (green → mint → sky blue), a glossy highlight on the upper left and two soft teal shadows.
 */
export function FeedSprout({ size = 26, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '')
  const leaves =
    'M12.9 13.2C12.6 8 16 4.2 21.2 3.8c.4 5.3-3.2 9.1-8.3 9.4zM11.1 15.6C11.4 10.9 8.3 7.4 3.4 7c-.4 4.9 2.9 8.4 7.7 8.6z'
  const stem = 'M11 21.2c.2-2.6.5-4.9 1.3-7.2'
  return (
    <svg
      viewBox='0 0 24 24'
      width={size}
      height={size}
      aria-hidden
      className={className}
      style={{
        filter:
          'drop-shadow(0 1.5px 1px rgba(30,140,140,0.40)) drop-shadow(0 4px 6px rgba(30,140,140,0.22))',
      }}
    >
      <defs>
        <linearGradient id={`${id}-g`} x1='0' y1='1' x2='1' y2='0'>
          <stop offset='0' stopColor='#5CD678' />
          <stop offset='0.5' stopColor='#4DD9BF' />
          <stop offset='1' stopColor='#5CB3FF' />
        </linearGradient>
        <linearGradient id={`${id}-h`} x1='0' y1='0' x2='0.6' y2='0.6'>
          <stop offset='0' stopColor='#fff' stopOpacity='0.5' />
          <stop offset='1' stopColor='#fff' stopOpacity='0' />
        </linearGradient>
      </defs>
      <path d={leaves} fill={`url(#${id}-g)`} />
      <path d={stem} fill='none' stroke={`url(#${id}-g)`} strokeWidth='2.4' strokeLinecap='round' />
      <path d={leaves} fill={`url(#${id}-h)`} />
    </svg>
  )
}
