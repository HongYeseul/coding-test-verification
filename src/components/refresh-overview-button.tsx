"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export function RefreshOverviewButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      aria-busy={isPending}
      aria-label={isPending ? "도장판 불러오는 중" : "도장판 새로고침"}
      title="새로고침"
      onClick={() => startTransition(() => router.refresh())}
      className="btn btn-ghost btn-icon disabled:cursor-wait"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`size-4 ${isPending ? "motion-safe:animate-spin" : ""}`}
      >
        <path d="M20 11a8 8 0 1 0-2 6m2-11v5h-5" />
      </svg>
    </button>
  );
}
