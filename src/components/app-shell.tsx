import Link from "next/link";
import type { ReactNode } from "react";

import { GithubSignInButton } from "@/components/github-sign-in-button";
import { ProfileMenu } from "@/components/profile-menu";
import { Seal } from "@/components/seal";
import { ThemeToggle } from "@/components/theme-toggle";
import type { SessionUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function AppShell({
  user,
  profile,
  nextPath,
  showReviewIntro = false,
  children,
}: {
  user: SessionUser | null;
  profile?: { display_name: string; avatar_url: string | null } | null;
  nextPath?: string;
  showReviewIntro?: boolean;
  children: ReactNode;
}) {
  let viewerProfile = profile;
  if (user && viewerProfile === undefined) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle();
    viewerProfile = data;
  }

  return (
    <main className="mx-auto w-full max-w-[1024px] px-4 py-4 sm:px-8 sm:py-5">
      <header className="mb-6 flex items-center justify-between gap-3 border-b border-line pb-3 sm:mb-8">
        <Link href={user ? "/dashboard" : "/"} className="flex shrink-0 items-center gap-2">
          <Seal className="size-7" />
          <span className="font-semibold">도장</span>
        </Link>
        <nav aria-label="상단 메뉴" className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          {user ? (
            <ProfileMenu
              name={viewerProfile?.display_name || user.githubUserName || "나"}
              avatarUrl={viewerProfile?.avatar_url}
              reviewIntroUserId={showReviewIntro ? user.id : undefined}
            />
          ) : (
            <GithubSignInButton configured={isSupabaseConfigured()} nextPath={nextPath} />
          )}
        </nav>
      </header>
      {children}
    </main>
  );
}
