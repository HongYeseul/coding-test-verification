import Link from "next/link";

import { createGroupAction, joinByCodeAction } from "@/app/actions/groups";
import { AppShell } from "@/components/app-shell";
import { FormDialog } from "@/components/form-dialog";
import { ReleaseNotes } from "@/components/release-notes";
import { StatusMessage } from "@/components/status-message";
import { requireUser } from "@/lib/auth";
import { firstQueryValue } from "@/lib/form";

type MembershipRow = {
  group_id: string;
  role: "OWNER" | "REVIEWER" | "MEMBER";
  status: "PENDING" | "ACTIVE" | "REVOKED";
};

type GroupRow = {
  id: string;
  name: string;
  slug: string;
};

const roleLabels: Record<string, string> = {
  OWNER: "소유자",
  REVIEWER: "검수자",
  MEMBER: "멤버",
};

export default async function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  const { supabase, user } = await requireUser();
  const query = await searchParams;
  const [{ data: profile }, { data: membershipData }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("group_members")
      .select("group_id, role, status")
      .eq("user_id", user.id),
  ]);

  const memberships = (membershipData ?? []) as MembershipRow[];
  const activeMemberships = memberships.filter(
    (membership) => membership.status === "ACTIVE",
  );
  const activeGroupIds = activeMemberships.map(
    (membership) => membership.group_id,
  );
  const { data: groupData } = activeGroupIds.length
    ? await supabase
        .from("groups")
        .select("id, name, slug")
        .in("id", activeGroupIds)
        .order("name")
    : { data: [] };
  const groups = (groupData ?? []) as GroupRow[];
  const membershipByGroupId = new Map(
    activeMemberships.map((membership) => [membership.group_id, membership]),
  );
  const pendingCount = memberships.filter(
    (membership) => membership.status === "PENDING",
  ).length;

  return (
    <AppShell user={user} profile={profile} showReviewIntro>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>내 그룹</h1>
          <p className="mt-1 text-[15px] text-sub">
            {groups.length}개 참여 중
            {pendingCount > 0 ? ` · 가입 승인 대기 ${pendingCount}개` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <FormDialog title="초대코드로 가입" submitLabel="가입 신청" action={joinByCodeAction}>
            <div className="grid gap-2">
              <label htmlFor="invite-code">초대코드</label>
              <input
                id="invite-code"
                name="code"
                required
                minLength={5}
                maxLength={5}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="5자리 코드"
                className="font-mono tracking-widest uppercase"
              />
            </div>
          </FormDialog>
          <FormDialog title="그룹 만들기" submitLabel="그룹 만들기" action={createGroupAction}>
            <div className="grid gap-2">
              <label htmlFor="name">그룹 이름</label>
              <input
                id="name"
                name="name"
                required
                maxLength={60}
                placeholder="알고리즘 스터디"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="slug">그룹 주소</label>
              <input
                id="slug"
                name="slug"
                required
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                placeholder="algorithm-study"
                className="font-mono"
                aria-describedby="slug-help"
              />
              <p id="slug-help" className="text-[13px] text-sub">
                영문 소문자, 숫자, 하이픈(-)
              </p>
            </div>
            <label className="flex items-start gap-2 text-[15px]">
              <input type="checkbox" name="isCodingStudy" className="mt-1" />
              <span>
                코딩 테스트 스터디
                <span className="mt-1 block text-[13px] text-sub">
                  풀이에 문제 링크를 남길 수 있습니다.
                </span>
              </span>
            </label>
          </FormDialog>
        </div>
      </header>

      <div className="mb-5 empty:mb-0">
        <StatusMessage
          error={firstQueryValue(query.error)}
          message={firstQueryValue(query.message)}
        />
      </div>

      <section aria-label="참여 중인 그룹" className="mb-6">
        {groups.length ? (
          <ul className="rounded-surface border border-line bg-surface">
            {groups.map((group) => {
              const membership = membershipByGroupId.get(group.id);
              return (
                <li key={group.id} className="border-b border-line last:border-b-0">
                  <Link
                    href={`/groups/${group.slug}`}
                    className="flex items-center justify-between gap-3 px-4 py-4 hover:bg-soft"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {group.name}
                      </span>
                      <span className="mt-1 block truncate text-[13px] text-sub">
                        {roleLabels[membership?.role ?? "MEMBER"] ?? "멤버"}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-[13px] text-sub">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex min-h-[180px] flex-col justify-center rounded-surface border border-line bg-surface px-4 py-8 text-center text-sub">
            <strong className="mb-1 block text-[17px] font-semibold text-ink">
              아직 참여 중인 그룹이 없어요
            </strong>
            <span className="text-[13px]">
              초대코드로 가입하거나 새 그룹을 만들어보세요.
            </span>
          </div>
        )}
      </section>

      <div className="mt-6">
        <ReleaseNotes />
      </div>
    </AppShell>
  );
}
