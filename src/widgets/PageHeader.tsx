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
    <header className='border-b border-[var(--border)] bg-[var(--surface)]'>
      <div className='mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8'>
        <p className='text-[11px] font-semibold uppercase tracking-[0.2em] text-brand'>{eyebrow}</p>
        <h1 className='mt-2 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>{title}</h1>
        {description && (
          <p className='mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base'>{description}</p>
        )}
        {children}
      </div>
    </header>
  )
}
