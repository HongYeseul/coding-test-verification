"use client";

import { useId, useRef, type ReactNode } from "react";

export function FormDialog({
  title,
  submitLabel = "저장",
  action,
  children,
}: {
  title: string;
  submitLabel?: string;
  action: (data: FormData) => void | Promise<void>;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="btn shrink-0 self-start"
        onClick={() => {
          formRef.current?.reset();
          dialogRef.current?.showModal();
        }}
      >
        {title}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto max-h-[calc(100dvh-32px)] w-[min(440px,calc(100%-32px))] overflow-y-auto rounded-surface border border-line bg-surface p-6 text-ink backdrop:bg-black/40"
      >
        <form
          ref={formRef}
          action={action}
          onSubmit={() => dialogRef.current?.close()}
        >
          <h2 id={titleId}>{title}</h2>
          <div className="my-5 grid gap-4">{children}</div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => dialogRef.current?.close()}
            >
              취소
            </button>
            <button type="submit" className="btn btn-primary">
              {submitLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
