import type { Metadata } from 'next'

import { TakedownForm } from '@screens/legal/TakedownForm'

export const metadata: Metadata = {
  title: 'Content takedown requests · 게시 중단 요청 | Misaeng',
  description:
    'How companies and their representatives can ask Misaeng to review and remove member content (reviews, Q&A, posts) that is false, defamatory, confidential or exposes personal information.',
  alternates: { canonical: 'https://misaeng.com/legal/takedown' },
}

/**
 * Company takedown request page (owner 2026-12-15), English + Korean. The form posts to /api/legal/takedown
 * (src/lib/protect/takedown.server.ts): saved to the ERP "Takedowns" queue + mail to the owner; a request from a company
 * email domain hides the linked posts pending review. Keep the promised response times in sync with the ERP queue.
 */
export default function TakedownPage() {
  return (
    <main className='mx-auto max-w-2xl px-5 py-14 text-slate-800'>
      <p className='text-xs font-semibold tracking-[0.2em] text-[#F64310]'>MISAENG</p>
      <h1 className='mt-2 text-3xl font-bold tracking-tight text-slate-900'>Content takedown requests</h1>
      <p className='mt-1 text-lg font-semibold text-slate-500'>게시 중단 요청</p>

      <p className='mt-5 text-[15px] leading-7 text-slate-600'>
        Misaeng members share their own interview, job and visa experiences. Members agree not to post false statements,
        confidential company information or other people&rsquo;s personal information. If you represent a company and
        believe content on Misaeng is false or defamatory, discloses confidential information, or exposes an
        employee&rsquo;s personal information, send us a request below.
      </p>
      <p className='mt-3 text-[15px] leading-7 text-slate-600'>
        미생 회원은 직접 겪은 면접 · 취업 · 비자 경험을 나눠요. 회원은 허위 사실, 회사 기밀, 다른 사람의 개인정보를 올리지
        않기로 약속해요. 회사를 대신해 미생의 글이 사실이 아니거나 명예를 훼손하는지, 기밀을 노출하는지, 임직원 개인정보를
        드러내는지 검토를 원하시면 아래 양식으로 요청해 주세요.
      </p>

      <section className='mt-8 rounded-2xl bg-slate-50 px-5 py-5 text-[14.5px] leading-7 ring-1 ring-slate-200'>
        <h2 className='text-[15px] font-bold text-slate-900'>What happens next · 처리 절차</h2>
        <ol className='mt-2 list-decimal space-y-1.5 pl-5'>
          <li>
            We confirm your request by email within <b>1 business day</b>. · 영업일 기준 <b>1일</b> 안에 이메일로 접수를
            확인해요.
          </li>
          <li>
            Requests sent from a company email address temporarily hide the linked content while we review it. · 회사
            이메일로 보낸 요청은 검토하는 동안 해당 글을 임시로 숨겨요.
          </li>
          <li>
            We reply with our decision within <b>3 business days</b>: remove the content, ask the author to edit it, or
            keep it with the reason. · <b>3일</b> 안에 결과(삭제, 작성자에게 수정 요청, 유지와 그 이유)를 알려 드려요.
          </li>
          <li>
            We do not share the author&rsquo;s identity without a valid legal process. · 적법한 법적 절차 없이는 작성자
            정보를 제공하지 않아요.
          </li>
        </ol>
        <p className='mt-3 text-[13px] text-slate-500'>
          You can also email{' '}
          <a className='font-semibold text-[#F64310] underline' href='mailto:info@misaeng.com?subject=Takedown%20request'>
            info@misaeng.com
          </a>{' '}
          (subject: Takedown request). Members can report content in the app from the ··· menu. · 이메일로도 요청할 수
          있어요. 회원은 앱의 ··· 메뉴에서 신고할 수 있어요.
        </p>
      </section>

      <TakedownForm />
    </main>
  )
}
