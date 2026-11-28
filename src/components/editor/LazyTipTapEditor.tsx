'use client'

import { lazy, Suspense, type ComponentProps } from 'react'

import { cn } from '@lib'

/**
 * TipTap (ProseMirror) is ~100 KB gzipped. The `@components` barrel is imported by the site header,
 * so exporting the editor directly put it in every page's first load. This wrapper loads it on demand;
 * the fallback is the same empty box TipTapEditor draws before its editor is ready.
 */
const TipTapEditorImpl = lazy(() =>
  import('./TipTapEditor').then((m) => ({ default: m.TipTapEditor })),
)

type Props = ComponentProps<typeof TipTapEditorImpl>

export function TipTapEditor(props: Props) {
  return (
    <Suspense
      fallback={
        <div
          className={cn(
            'rounded-2xl bg-white ring-1 ring-black/[0.06]',
            props.minHeightClassName ?? 'min-h-[220px]',
            props.className,
          )}
        />
      }
    >
      <TipTapEditorImpl {...props} />
    </Suspense>
  )
}
