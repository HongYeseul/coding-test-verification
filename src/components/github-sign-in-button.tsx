"use client";

import { useState } from "react";

import { safeNextPath } from "@/lib/auth-navigation";

import { createClient } from "@/lib/supabase/client";

type GithubSignInButtonProps = {
  configured: boolean;
  nextPath?: string;
};

export function GithubSignInButton({
  configured,
  nextPath = "/dashboard",
}: GithubSignInButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async () => {
    if (!configured || loading) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", safeNextPath(nextPath));
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });

      if (signInError) {
        throw signInError;
      }
    } catch {
      setError(
        "GitHub 로그인을 시작하지 못했습니다. 잠시 후 다시 시도해주세요.",
      );
      setLoading(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        disabled={!configured || loading}
        onClick={signIn}
        className="btn btn-primary text-[13px]"
      >
        {loading ? "GitHub로 이동하는 중…" : "GitHub로 계속하기"}
      </button>
      {error && (
        <p role="alert" className="absolute top-full right-0 z-20 mt-2 w-64 max-w-[calc(100vw-24px)] rounded-control border border-line bg-surface px-3 py-2 text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
