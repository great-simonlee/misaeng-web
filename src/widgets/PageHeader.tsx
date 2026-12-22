/**
 * 회사 사이트 하위 페이지(About, Our Service, Careers, Roadmap, Mobile Apps, Contact) 공통 상단 타이틀.
 * 작게, 왼쪽 정렬로 통일 (owner 2026-12-21: 타이틀은 컴팩트하게, 내용은 아래 섹션에서).
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string
  title: string
  description?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <header className='border-b border-[var(--border)] bg-[var(--background)]'>
      <div className='mx-auto max-w-7xl px-4 pt-10 pb-8 sm:px-6 sm:pt-14 sm:pb-10 lg:px-8'>
        <p className='text-sm font-medium text-[var(--muted-foreground)]'>
          Misaeng <span className='mx-1 text-[var(--border)]'>/</span>{' '}
          <span className='text-brand'>{eyebrow}</span>
        </p>
        <h1 className='mt-3 text-3xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl'>{title}</h1>
        {description && (
          <p className='mt-3 max-w-2xl text-base leading-relaxed text-[var(--muted-foreground)] sm:text-lg'>{description}</p>
        )}
        {children}
      </div>
    </header>
  )
}
