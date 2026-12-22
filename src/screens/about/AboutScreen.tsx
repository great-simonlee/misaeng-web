'use client'

import Image from 'next/image'

import { AboutTeamSection } from './AboutTeamSection'
import type { AboutTeamMember } from '@lib/about/team'

export function AboutScreen({ members }: { members: AboutTeamMember[] }) {
  return (
    <div className='min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]'>
      {/* Hero */}
      <header className='bg-[var(--background)]'>
        <div className='mx-auto max-w-7xl px-4 py-8 text-center sm:px-6 sm:py-8 sm:text-left lg:px-8 lg:py-10'>
          <p className='text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]'>
            About Us
          </p>
          <p className='mt-3 text-2xl font-light leading-tight tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:text-5xl lg:text-6xl lg:leading-[1.1]'>
            Far from home, <span className='font-bold'>never on your own.</span>
          </p>
          <p className='mt-4 text-base font-semibold tracking-tight text-brand sm:mt-6 sm:text-xl md:text-2xl'>
            The All-in-One App <br className='sm:hidden' /> for International Students in the U.S.
          </p>
          <p className='mt-3 text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]'>
            Your first apartment, your first internship, your first visa question—we help international{' '}
            <br className='sm:hidden' />
            students and young professionals build a life in the U.S., in their own language.
          </p>
        </div>
      </header>

      {/* SECTION 1 — What we stand for */}
      <section className='mx-auto max-w-7xl border-t border-[var(--border)] px-4 pt-8 pb-8 text-center sm:px-6 sm:pt-12 sm:pb-14 sm:text-left lg:px-8'>
        <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
          What We Stand For
        </h2>
        <p className='mt-3 text-base text-[var(--muted-foreground)]'>
          Two ideas behind everything we build
        </p>
        <div className='mt-6 space-y-6 sm:mt-10 sm:space-y-10 md:space-y-12'>
          {/* One app — image left, text right */}
          <article className='flex flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm md:flex-row md:gap-8'>
            <div className='relative h-44 w-full shrink-0 sm:h-52 md:h-auto md:min-h-[240px] md:w-[36%]'>
              <Image
                src='/img/halftherent.jpeg'
                alt='Two young people sharing breakfast in a New York City apartment'
                fill
                className='object-cover object-center'
                sizes='(max-width: 768px) 100vw, 36vw'
              />
            </div>
            <div className='flex min-w-0 flex-col justify-center px-4 py-6 sm:px-6 sm:py-8 md:pl-0 md:pr-10 md:py-10'>
              <p className='text-xs font-semibold uppercase tracking-[0.2em] text-brand'>
                One App
              </p>
              <h2 className='mt-1.5 text-lg font-bold tracking-tight text-[var(--foreground)] sm:mt-2 sm:text-xl md:text-2xl'>
                Everything you need, in one place
              </h2>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4'>
                Arriving in the U.S. means figuring out housing, classes, internships and visas all
                at once—usually across scattered apps, group chats and websites. Misaeng puts them in
                one place, in your language, so you spend less time searching and more time living.
              </p>
            </div>
          </article>

          {/* Real people — text left, image right */}
          <article className='flex flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm md:flex-row-reverse md:gap-8'>
            <div className='relative h-44 w-full shrink-0 sm:h-52 md:h-auto md:min-h-[240px] md:w-[36%]'>
              <Image
                src='/img/twicethestory.jpeg'
                alt='Two roommates laughing together in a New York City kitchen'
                fill
                className='object-cover object-center'
                sizes='(max-width: 768px) 100vw, 36vw'
              />
            </div>
            <div className='flex min-w-0 flex-col justify-center px-4 py-6 sm:px-6 sm:py-8 md:pl-6 md:pr-0 md:py-10'>
              <p className='text-xs font-semibold uppercase tracking-[0.2em] text-brand'>
                Real People
              </p>
              <h2 className='mt-1.5 text-lg font-bold tracking-tight text-[var(--foreground)] sm:mt-2 sm:text-xl md:text-2xl'>
                More than an app—a place to belong
              </h2>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4'>
                The best answers come from people who have been where you are. In our communities,
                verified students and professionals share what they know—from interview tips to
                the best first apartment.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* SECTION 2 — How we help */}
      <section className='mx-auto max-w-7xl border-t border-[var(--border)] px-4 pt-8 pb-8 text-center sm:px-6 sm:pt-12 sm:pb-14 sm:text-left lg:px-8'>
        <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
          How We Help
        </h2>
        <p className='mt-3 text-base text-[var(--muted-foreground)]'>
          Reliable information and verified people for every step of life in the U.S.
        </p>
        <div className='mt-6 grid grid-cols-1 gap-4 text-left sm:mt-8 sm:gap-6 lg:grid-cols-2'>
          <div className='rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-8'>
            <h3 className='text-xs font-bold uppercase tracking-wider text-brand sm:text-sm'>
              What we bring
            </h3>
            <ul className='mt-3 space-y-2 sm:mt-4 sm:space-y-2.5'>
              {[
                'Daily job postings and an internship tracker with reminders',
                'Visa news, Visa Bulletin updates and sponsorship data',
                'Interview reviews and coffee chats with verified mentors',
                'Rentals with New York–licensed agents, roommates and sublets',
                'Communities and the app in 7 languages',
              ].map((item, i) => (
                <li
                  key={i}
                  className='flex items-start gap-2 text-sm leading-relaxed text-[var(--muted-foreground)] sm:gap-2.5'
                >
                  <span className='mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand' />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className='rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-8'>
            <h3 className='text-xs font-bold uppercase tracking-wider text-brand sm:text-sm'>
              Built on trust
            </h3>
            <ul className='mt-3 space-y-2 sm:mt-4 sm:space-y-2.5'>
              {[
                'School email verification',
                'Workplace verification',
                'Reporting and blocking',
                'Clear safety rules',
                'Parent accounts linked to students',
              ].map((item, i) => (
                <li
                  key={i}
                  className='flex items-start gap-2 text-sm leading-relaxed text-[var(--muted-foreground)] sm:gap-2.5'
                >
                  <span className='mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand' />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className='mt-4 max-w-2xl text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-6'>
          We build for people—not just algorithms. Answers come from members who have walked the
          same path, and points reward the contributions that help others most—wherever you study
          and work in the U.S.
        </p>
      </section>

      <AboutTeamSection members={members} />

      {/* Office & Contact */}
      <section className='mx-auto max-w-7xl border-t border-[var(--border)] px-4 pt-8 pb-12 sm:px-6 sm:pt-10 sm:pb-16 lg:px-8'>
        <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
          Get in Touch
        </h2>
        <p className='mt-3 text-base text-[var(--muted-foreground)]'>Office & Contact</p>
        <div className='mt-4 flex flex-col gap-1 text-sm text-[var(--foreground)] sm:mt-5 sm:gap-2'>
          <p className='font-medium'>45 Rockefeller Plaza, Fl 20, New York, NY 10111</p>
          <p>
            <span className='text-[var(--muted-foreground)]'>Email</span>{' '}
            <a
              href='mailto:info@misaeng.com'
              className='font-medium text-brand underline-offset-2 hover:underline'
            >
              info@misaeng.com
            </a>
          </p>
        </div>
      </section>
    </div>
  )
}
