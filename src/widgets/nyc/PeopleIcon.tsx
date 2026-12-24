/** Two people: the 룸메이트 대기 filter chip and the 룸메이트 대기 n명 card badge (owner 2026-12-23) */
export function PeopleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.9' className={className} aria-hidden>
      <circle cx='9' cy='8' r='3.2' />
      <path strokeLinecap='round' d='M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5' />
      <circle cx='16.5' cy='9' r='2.6' />
      <path strokeLinecap='round' d='M15.6 14.1c2.4-.2 4.3 1.4 4.9 4.4' />
    </svg>
  )
}
