import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { ReleaseNotes } from "@/components/release-notes";
import { StatusMessage } from "@/components/status-message";
import { getOptionalUser } from "@/lib/auth";
import { authErrorMessage, safeNextPath } from "@/lib/auth-navigation";
import { firstQueryValue } from "@/lib/form";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { GroupDirectory } from "@/lib/public-groups";

function Figure({ children }: { children: number }) {
  return (
    <span className="font-[650] text-ink tabular-nums">{children}</span>
  );
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const configured = isSupabaseConfigured();
  const user = await getOptionalUser();
  const query = await searchParams;
  const next = safeNextPath(firstQueryValue(query.next));

  if (user) {
    redirect(next === "/" ? "/dashboard" : next);
  }

  // 로그인 없이도 어떤 스터디가 굴러가는지 보이도록 목록만 먼저 내려줍니다.
  const { data: directoryData } = configured
    ? await (await createClient()).rpc("get_group_directory")
    : { data: null };
  const directory = directoryData as GroupDirectory | null;
  const groups = directory?.groups ?? [];

  return (
    <AppShell user={null} nextPath={next}>
      <header className="mb-6">
        <h1>스터디 둘러보기</h1>
        <p className="mt-1 text-[15px] text-sub">
          코딩 테스트, 기상, 운동을 스터디 멤버와 함께 기록합니다.
        </p>
      </header>

      <div className="mb-6 empty:mb-0">
        <StatusMessage
          error={authErrorMessage(firstQueryValue(query.auth_error)) ??
            (!configured ? "지금은 로그인할 수 없습니다." : undefined)}
        />
      </div>

      <section aria-label="스터디 목록">
        {directory && groups.length > 0 && (
          <p className="mb-3 text-[13px] text-sub">
            스터디 <Figure>{groups.length}</Figure>개 · 멤버{" "}
            <Figure>{directory.totalMembers}</Figure>명
            {directory.totalApproved > 0 && (
              <>
                {" · "}누적 인증{" "}
                <Figure>{directory.totalApproved}</Figure>번
              </>
            )}
          </p>
        )}

        {groups.length ? (
          <ul className="rounded-surface border border-line bg-surface">
            {groups.map((group) => {
              const row = (
                <>
                  <span className="min-w-0">
                    <span className="block truncate text-[17px] font-semibold group-hover/row:underline">
                      {group.name}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-sub tabular-nums">
                      멤버 {group.memberCount}명
                    </span>
                  </span>
                  {group.days ? (
                    <span className="flex shrink-0 flex-col items-end gap-1.5">
                      {/* 그룹 화면의 주간 도장판을 한 줄로 줄인 모양입니다. */}
                      <span aria-hidden="true" className="flex gap-1">
                        {group.days.map((day) => (
                          <span
                            key={day.date}
                            className={`size-2.5 rounded-full border ${
                              day.approved > 0
                                ? "border-brand bg-brand"
                                : "border-line bg-soft"
                            } ${
                              directory && day.date > directory.today
                                ? "opacity-40"
                                : ""
                            }`}
                          />
                        ))}
                      </span>
                      <span className="text-[12px] text-sub tabular-nums">
                        {group.weekApproved
                          ? `이번 주 ${group.weekApproved}번`
                          : "이번 주 0번"}
                      </span>
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-soft px-2 py-0.5 text-[12px] text-sub">
                      비공개
                    </span>
                  )}
                </>
              );
              return (
                <li
                  key={group.slug}
                  className="border-b border-line last:border-b-0"
                >
                  {group.isPublic ? (
                    <Link
                      href={`/open/${group.slug}`}
                      className="group/row flex items-center justify-between gap-4 px-4 py-3 hover:bg-soft"
                    >
                      {row}
                    </Link>
                  ) : (
                    <span className="flex items-center justify-between gap-4 px-4 py-3">
                      {row}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-surface border border-line bg-surface px-5 py-10 text-center text-[13px] text-sub">
            아직 열린 스터디가 없어요. 로그인하면 새 스터디를 만들 수 있어요.
          </p>
        )}
        <p className="mt-3 text-[13px] text-sub">
          그룹 가입에는 초대코드나 초대 링크가 필요합니다.
        </p>
      </section>

      {/* 로그인 전에도 무엇이 달라졌는지 보입니다. 확장은 웹스토어 등록 전이라
          자동 갱신이 되지 않아, 새 버전이 나온 것을 알 자리가 여기와 대시보드뿐입니다. */}
      <div className="mt-6">
        <ReleaseNotes />
      </div>
    </AppShell>
  );
}
