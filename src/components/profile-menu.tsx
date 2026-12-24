"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { signOutAction } from "@/app/actions/auth";
import { MemberAvatar } from "@/components/member-avatar";
import { ProfileReviewIntro } from "@/components/profile-review-intro";

const itemClassName =
  "block w-full rounded-control px-3 py-2 text-left text-[14px] text-ink hover:bg-soft focus-visible:bg-soft";

export function ProfileMenu({
  name,
  avatarUrl,
  reviewIntroUserId,
}: {
  name: string;
  avatarUrl?: string | null;
  reviewIntroUserId?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    function dismiss(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="프로필 메뉴"
        aria-expanded={open}
        aria-controls={panelId}
        className="flex min-h-[var(--control-height)] items-center gap-1 rounded-full py-0.5 pr-1.5 pl-0.5 text-sub hover:bg-soft aria-expanded:bg-soft"
        onClick={() => setOpen(!open)}
      >
        <MemberAvatar
          name={name}
          avatarUrl={avatarUrl}
          className="grid size-9 border border-line bg-soft text-[13px] font-semibold text-ink"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className="size-3.5"
        >
          <path
            d="m4 6 4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="absolute top-full right-0 z-30 mt-2 w-40 rounded-surface border border-line bg-surface p-1 shadow-[0_4px_20px_rgba(0,0,0,0.12)]"
      >
        <Link href="/settings/profile" className={itemClassName} onClick={() => setOpen(false)}>
          내 프로필
        </Link>
        <Link href="/dashboard" className={itemClassName} onClick={() => setOpen(false)}>
          내 그룹
        </Link>
        <form action={signOutAction} className="mt-1 border-t border-line pt-1">
          <button type="submit" className={itemClassName}>
            로그아웃
          </button>
        </form>
      </div>
      {reviewIntroUserId && (
        <ProfileReviewIntro key={reviewIntroUserId} userId={reviewIntroUserId} menuOpen={open} onClose={() => triggerRef.current?.focus()} />
      )}
    </div>
  );
}
