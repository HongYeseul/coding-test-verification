import { notFound } from "next/navigation";
import { joinByCodeAction } from "@/app/actions/groups";
import { AppShell } from "@/components/app-shell";
import { StatusMessage } from "@/components/status-message";
import { getOptionalUser } from "@/lib/auth";
import { firstQueryValue } from "@/lib/form";
import { normalizeInviteCode } from "@/lib/proof-input";

export default async function JoinPage({
  params,
  searchParams,
}: PageProps<"/join/[code]">) {
  const code = normalizeInviteCode((await params).code);
  if (!code) notFound();
  const user = await getOptionalUser();
  const query = await searchParams;

  return (
    <AppShell user={user} nextPath={`/join/${code}`}>
      <header className="mb-6">
        <h1>초대코드로 가입</h1>
        {/* 코드가 어느 그룹 것인지는 신청하기 전에 알려 주지 않습니다. 코드가 맞는지
            미리 물어볼 길이 생기면 신청 횟수 제한을 돌아서 코드를 찾을 수 있습니다. */}
        {!user && (
          <p className="mt-1 text-[15px] text-sub">
            GitHub로 로그인한 뒤 가입을 신청해주세요.
          </p>
        )}
      </header>

      <section className="grid max-w-lg gap-4 rounded-surface border border-line bg-surface p-5">
        <div>
          <p className="text-[13px] text-sub">초대코드</p>
          <p className="mt-1 font-mono text-3xl font-bold tracking-widest">
            {code}
          </p>
        </div>
        <StatusMessage error={firstQueryValue(query.error)} />
        {user && (
          <form action={joinByCodeAction}>
            <input type="hidden" name="code" value={code} />
            <button type="submit" className="btn btn-primary w-full">
              가입 신청
            </button>
          </form>
        )}
      </section>
    </AppShell>
  );
}
