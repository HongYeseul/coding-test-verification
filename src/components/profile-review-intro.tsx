"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import {
  REVIEW_INTRO_CHANGE_EVENT,
  REVIEW_INTRO_DISMISSED,
  reviewIntroCheckedDay,
  reviewIntroKey,
  reviewIntroStatus,
} from "@/lib/review-intro";
import { studyToday } from "@/lib/study-day";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(REVIEW_INTRO_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(REVIEW_INTRO_CHANGE_EVENT, onChange);
  };
}

export function ProfileReviewIntro({ userId, menuOpen, onClose }: {
  userId: string;
  menuOpen: boolean;
  onClose: () => void;
}) {
  const key = reviewIntroKey(userId);
  const today = studyToday();
  const read = useCallback(() => {
    try {
      const saved = localStorage.getItem(key);
      let availableDay: string | null = null;
      try {
        availableDay = sessionStorage.getItem(key);
      } catch {
        // 세션 저장소를 쓸 수 없어도 추천 여부를 확인할 수 있습니다.
      }
      return reviewIntroStatus(saved, availableDay, today);
    } catch {
      // 안내를 닫아도 기억할 수 없는 브라우저에서는 표시하지 않습니다.
      return "hidden" as const;
    }
  }, [key, today]);
  const status = useSyncExternalStore(subscribe, read, () => "hidden" as const);
  const [availableDay, setAvailableDay] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (status !== "check") return;
    const controller = new AbortController();
    // 안내를 이미 닫았거나 오늘 후보가 없던 사용자는 서버에 요청하지 않습니다.
    void fetch("/api/profile/review-intro", {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (result.available === true) {
        setAvailableDay(today);
        try {
          sessionStorage.setItem(key, today);
          window.dispatchEvent(new Event(REVIEW_INTRO_CHANGE_EVENT));
        } catch {
          // 세션 저장에 실패해도 현재 화면에서는 안내를 표시합니다.
        }
      } else if (result.available === false) {
        setAvailableDay(null);
        try {
          // 다른 탭에서 닫은 안내를 이전 요청이 덮어쓰지 않도록 합니다.
          if (localStorage.getItem(key) !== REVIEW_INTRO_DISMISSED) {
            localStorage.setItem(key, reviewIntroCheckedDay(today));
            window.dispatchEvent(new Event(REVIEW_INTRO_CHANGE_EVENT));
          }
        } catch {
          // 저장에 실패해도 안내를 표시하지 않습니다.
        }
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [key, status, today]);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(key, REVIEW_INTRO_DISMISSED);
      window.dispatchEvent(new Event(REVIEW_INTRO_CHANGE_EVENT));
    } catch {
      // 저장에 실패해도 현재 화면에서는 다시 표시하지 않습니다.
    }
  }

  const available = status === "available" || availableDay === today;
  if (status === "hidden" || !available || dismissed || menuOpen) return null;

  return (
    <aside
      aria-label="복습 추천 안내"
      className="absolute top-full right-0 z-30 mt-2 w-[21rem] max-w-[calc(100vw-2rem)] rounded-surface bg-primary p-3 text-primary-ink shadow-[0_4px_20px_rgba(0,0,0,0.12)]"
    >
      <span aria-hidden="true" className="absolute -top-1.5 right-5 size-3 rotate-45 bg-primary" />
      <div className="flex items-start gap-2">
        <p role="status" className="min-w-0 flex-1 text-sm font-medium">예전에 풀었던 문제를 복습해 보세요!</p>
        <button
          type="button"
          aria-label="복습 안내 닫기"
          className="-mt-2 -mr-2 grid size-[var(--control-height)] shrink-0 place-items-center rounded-control hover:bg-black/10 focus-visible:outline-current"
          onClick={() => { dismiss(); onClose(); }}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="m4 4 8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>
      <div className="flex justify-end">
        <Link href="/settings/profile#profile-review" prefetch={false} onClick={dismiss} className="inline-flex min-h-[var(--control-height)] items-center gap-1 rounded-control text-sm font-semibold hover:underline focus-visible:outline-current">
          추천 문제 보기 <span aria-hidden="true">›</span>
        </Link>
      </div>
    </aside>
  );
}
