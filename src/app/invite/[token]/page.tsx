import { notFound } from "next/navigation";

import { signOutAction } from "@/app/actions/auth";
import { acceptInvitationAction } from "@/app/actions/groups";
import { AppShell } from "@/components/app-shell";
import { StatusMessage } from "@/components/status-message";
import { getOptionalUser } from "@/lib/auth";
import { firstQueryValue } from "@/lib/form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function InvitationPage({
  params,
  searchParams,
}: PageProps<"/invite/[token]">) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) notFound();
  const query = await searchParams;
  const error = firstQueryValue(query.error);
  const configured = isSupabaseConfigured();
  const user = await getOptionalUser();
  const invitationPath = `/invite/${token}`;

  return (
    <AppShell user={user} nextPath={invitationPath}>
      <header className="mb-6">
        <h1>스터디 초대</h1>
        <p className="mt-1 max-w-xl text-[15px] text-sub">
          {user ? "초대받은 GitHub 계정으로 수락하세요." : "초대받은 GitHub 계정으로 로그인하세요."}
        </p>
      </header>

      <StatusMessage error={error ?? (!configured ? "지금은 초대를 수락할 수 없습니다." : undefined)} />
      {user && (
        <section className="mt-4 grid max-w-lg gap-4 rounded-surface border border-line bg-surface p-5">
          <form action={acceptInvitationAction}>
            <input type="hidden" name="token" value={token} />
            <p className="mb-3 text-[13px] text-sub">
              {/* 영문 아이디 뒤에 ‘으로’를 붙이면 어색해 조사 없이 적습니다. */}
              로그인한 계정{" "}
              <strong className="font-semibold text-ink">
                {user.githubUserName
                  ? `@${user.githubUserName}`
                  : (user.email ?? "현재 계정")}
              </strong>
            </p>
            <button type="submit" className="btn btn-primary w-full">
              초대 수락
            </button>
          </form>
          <form action={signOutAction}>
            <input type="hidden" name="next" value={invitationPath} />
            <button type="submit" className="text-[13px] text-sub underline">
              다른 GitHub 계정으로 로그인
            </button>
          </form>
        </section>
      )}
    </AppShell>
  );
}
