'use client'

import { useRef } from 'react'

export default function ChatImage({ src }: { src: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  return (
    <>
      <button
        type="button"
        aria-label="画像を拡大表示"
        className="block cursor-zoom-in rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600"
        onClick={() => dialogRef.current?.showModal()}
      >
        <img src={src} alt="チャットの画像" className="max-w-[200px] rounded" loading="lazy" />
      </button>
      <dialog
        ref={dialogRef}
        aria-label="画像の拡大表示"
        className="fixed inset-0 m-auto max-h-[95dvh] max-w-[95vw] overflow-auto rounded-lg border-0 bg-gray-950 p-3 text-white shadow-xl backdrop:bg-black/80"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close()
        }}
      >
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="min-h-[44px] rounded px-4 py-2 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
          >
            閉じる ×
          </button>
        </div>
        <img src={src} alt="チャットの画像（拡大）" className="mx-auto max-h-[75dvh] max-w-full object-contain" />
      </dialog>
    </>
  )
}
