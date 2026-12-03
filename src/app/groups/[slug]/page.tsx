import Link from "next/link";
import { InvitePopover } from "@/components/invite-popover";
import { ProofForm } from "@/components/proof-form";
import { getSiteUrl } from "@/lib/supabase/config";
import { notFound, redirect } from "next/navigation";

import {
  approveMembershipAction,
  rotateInviteCodeAction,
  setMemberRoleAction,
} from "@/app/actions/groups";
import { AppShell } from "@/components/app-shell";
import { StatusMessage } from "@/components/status-message";
import { requireUser } from "@/lib/auth";
import { firstQueryValue } from "@/lib/form";
import { GroupActivity } from "@/components/group-activity";
import { GroupOverview } from "@/components/group-overview";
import { GroupProblems } from "@/components/group-problems";
import { DiscordMark } from "@/components/discord-mark";
import { GroupSettingsDialog } from "@/components/group-settings-dialog";
import { ProofFilterForm } from "@/components/proof-filter-form";
import { ProofRecordList } from "@/components/proof-record-list";
import type { ProofRecord } from "@/components/proof-record-list";
import { githubHandle } from "@/lib/profile";
import { isRecordKind } from "@/lib/record-goal";
import {
  isActivityKind,
  type GroupActivityEvent,
} from "@/lib/group-activity";
import { problemLink } from "@/lib/proof-input";
import { studyToday } from "@/lib/study-day";
import type { GroupOverviewData } from "@/lib/group-overview";
import type {
  GroupProblemTitleRow,
  ProblemProofRow,
} from "@/lib/group-problems";

type MembershipRow = {
  user_id: string;
  role: "OWNER" | "REVIEWER" | "MEMBER";
  status: "PENDING" | "ACTIVE" | "REVOKED";
  joined_at: string | null;
};

type ProfileRow = {
  id: string;
  display_name: string;
  bio: string | null;
  github_login: string | null;
  avatar_url: string | null;
};

type PlatformAccountRow = {
  id: string;
  user_id: string;
  platform: string;
  handle: string;
  verification_status: string;
};

type ProofRow = {
  id: string;
  user_id: string;
  platform_account_id: string | null;
  problem_key: string;
  problem_url: string | null;
  evidence_path: string | null;
  problem_title: string | null;
  accepted_at: string;
  verification_status: string;
  solution_code: string | null;
  tags: string[] | null;
};

type ReviewRow = {
  proof_id: string;
  decision: string;
  note: string | null;
};

type CheerRow = {
  proof_id: string;
  user_id: string;
};

const platformLabels: Record<string, string> = {
  CODEFORCES: "Codeforces",
  PROGRAMMERS: "프로그래머스",
  LEETCODE: "LeetCode",
  ATCODER: "AtCoder",
  HACKERRANK: "HackerRank",
  CODEWARS: "Codewars",
};

const roleLabels: Record<string, string> = {
  OWNER: "소유자",
  REVIEWER: "검수자",
  MEMBER: "멤버",
};

const proofStatusLabels: Record<string, string> = {
  PENDING: "검수 대기",
  AUTO_APPROVED: "자동 인정",
  MANUAL_REVIEWED: "인증 완료",
  API_VERIFIED: "자동 확인",
  REJECTED: "반려",
  CANCELING: "취소 처리 중",
};

const proofStatusTones: Record<string, ProofRecord["statusTone"]> = {
  PENDING: "pending",
  AUTO_APPROVED: "approved",
  MANUAL_REVIEWED: "approved",
  API_VERIFIED: "approved",
  REJECTED: "rejected",
  CANCELING: "rejected",
};

const PROOF_PAGE_SIZE = 10;
const proofStatusFilters = [
  "all",
  "participating",
  "pending",
  "approved",
  "rejected",
] as const;
const proofPeriodFilters = ["all", "today", "week"] as const;

function selectedFilter<T extends readonly string[]>(
  value: string,
  allowed: T,
  fallback: T[number],
) {
  return allowed.includes(value as T[number]) ? (value as T[number]) : fallback;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00+09:00`);
  return Number.isNaN(date.getTime()) ? "" : value;
}

/** 스터디 하루는 한국시간 새벽 3시에 시작합니다. DB의 private.study_date와 같은 규칙입니다. */
const STUDY_DAY_START = "T03:00:00+09:00";

function studyDayStart(value: string) {
  return new Date(`${value}${STUDY_DAY_START}`).toISOString();
}

function nextStudyDayStart(value: string) {
  const date = new Date(`${value}${STUDY_DAY_START}`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

function weekStart(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function displayDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
}

/** 목록에 짧게 보여줄 한국시간 날짜와 시각입니다. */
function proofDateTime(value: string) {
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return {
    date: `${part("month")}.${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

/** 닉네임이 바뀌어도 누구인지 알 수 있도록 GitHub 아이디를 함께 보여줍니다. */
function MemberLabel({
  profile,
  fallback,
}: {
  profile?: ProfileRow;
  fallback: string;
}) {
  const handle = githubHandle(profile?.github_login);
  return (
    <span className="min-w-0 text-[15px] font-medium">
      {profile?.display_name ?? fallback}
      {handle && (
        <span className="ml-1 font-mono text-[13px] font-normal text-sub">
          @{handle}
        </span>
      )}
    </span>
  );
}

export default async function GroupPage({
  params,
  searchParams,
}: PageProps<"/groups/[slug]">) {
  const { slug } = await params;
  const query = await searchParams;
  const requestedMember = firstQueryValue(query.proofMember) ?? "";
  const proofNameQuery = (firstQueryValue(query.proofQuery) ?? "")
    .trim()
    .slice(0, 80);
  const proofStatus = selectedFilter(
    firstQueryValue(query.proofStatus) ?? "",
    proofStatusFilters,
    "all",
  );
  const proofPeriod = selectedFilter(
    firstQueryValue(query.proofPeriod) ?? "",
    proofPeriodFilters,
    "all",
  );
  const proofDate = validDate(firstQueryValue(query.proofDate) ?? "");
  const requestedWeek = validDate(firstQueryValue(query.week) ?? "");
  const requestedPage = Number(firstQueryValue(query.proofPage));
  const proofPage =
    Number.isInteger(requestedPage) &&
    requestedPage > 0 &&
    Number.isSafeInteger(requestedPage * PROOF_PAGE_SIZE)
      ? requestedPage
      : 1;
  const proofOffset = (proofPage - 1) * PROOF_PAGE_SIZE;
  const { supabase, user } = await requireUser(`/groups/${slug}`);
  const { data: group } = await supabase
    .from("groups")
    .select(
      "id, name, slug, owner_id, auto_approve, auto_approve_joins, is_public, requires_photo, is_coding_study, record_kind, discord_invite_url",
    )
    .eq("slug", slug)
    .maybeSingle();

  if (!group) {
    notFound();
  }

  const { data: currentMembership } = await supabase
    .from("group_members")
    .select("role, status, goal_minutes")
    .eq("group_id", group.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (currentMembership?.status !== "ACTIVE") {
    redirect("/dashboard");
  }

  const isOwner = currentMembership.role === "OWNER";
  // 기록 종류는 그룹 설정이라 현황판과 도장 찍기가 같은 값을 봅니다.
  const recordKind = isRecordKind(group.record_kind) ? group.record_kind : "NONE";
  const [
    { data: membershipData },
    overviewResult,
    { data: invitation },
    { data: hasWebhook },
  ] = await Promise.all([
      supabase
        .from("group_members")
        .select("user_id, role, status, joined_at")
        .eq("group_id", group.id)
        .neq("status", "REVOKED")
        .order("created_at"),
      supabase.rpc("get_group_overview", {
        target_group_id: group.id,
        target_week_start: requestedWeek || null,
      }),
      isOwner
        ? supabase
            .from("group_invite_codes")
            .select("code, expires_at")
            .eq("group_id", group.id)
            .gt("expires_at", "now")
            .maybeSingle()
        : Promise.resolve({ data: null }),
      // 웹훅 주소 자체는 아무도 읽지 못합니다. 켜져 있는지만 물어봅니다.
      isOwner
        ? supabase.rpc("has_group_webhook", { target_group_id: group.id })
        : Promise.resolve({ data: false }),
    ]);

  const overviewData = overviewResult.error
    ? null
    : (overviewResult.data as GroupOverviewData | null);

  const memberships = (membershipData ?? []) as MembershipRow[];
  const memberIds = memberships.map((membership) => membership.user_id);
  const { data: profileData } = memberIds.length
    ? await supabase
        .from("profiles")
        .select("id, display_name, bio, github_login, avatar_url")
        .in("id", memberIds)
    : { data: [] };
  const profiles = (profileData ?? []) as ProfileRow[];
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const overview = overviewData && {
    ...overviewData,
    members: overviewData.members.map((member) => ({
      ...member,
      avatarUrl: profileById.get(member.userId)?.avatar_url ?? null,
    })),
  };
  const activeMemberIds = memberships
    .filter((membership) => membership.status === "ACTIVE")
    .map((membership) => membership.user_id);
  const memberFilter = activeMemberIds.includes(requestedMember)
    ? requestedMember
    : "";
  const matchingMemberIds = proofNameQuery
    ? activeMemberIds.filter((memberId) =>
        (profileById.get(memberId)?.display_name ?? "")
          .toLocaleLowerCase("ko-KR")
          .includes(proofNameQuery.toLocaleLowerCase("ko-KR")),
      )
    : activeMemberIds;
  const memberMatchesName =
    !memberFilter ||
    !proofNameQuery ||
    matchingMemberIds.includes(memberFilter);

  // 이번 주가 아닐 때만 주소에 주를 남겨 링크와 폼 사이에서 유지합니다.
  const selectedWeek =
    overview && overview.weekStart !== overview.currentWeekStart
      ? overview.weekStart
      : null;
  const proofFilterParams = new URLSearchParams();
  if (proofNameQuery) proofFilterParams.set("proofQuery", proofNameQuery);
  if (memberFilter) proofFilterParams.set("proofMember", memberFilter);
  if (proofStatus !== "all") proofFilterParams.set("proofStatus", proofStatus);
  if (proofPeriod !== "all") proofFilterParams.set("proofPeriod", proofPeriod);
  if (proofDate) proofFilterParams.set("proofDate", proofDate);
  const proofFilterQuery = proofFilterParams.toString();
  const groupSlug = group.slug;
  function recordsHref(params: URLSearchParams) {
    if (selectedWeek) params.set("week", selectedWeek);
    const search = params.toString();
    return `/groups/${groupSlug}${search ? `?${search}` : ""}#proof-records`;
  }

  function proofPageHref(page: number) {
    const params = new URLSearchParams(proofFilterParams);
    if (page > 1) params.set("proofPage", String(page));
    return recordsHref(params);
  }

  let proofCount = 0;
  let proofData: unknown[] = [];
  if (
    (!requestedMember || memberFilter) &&
    (!proofNameQuery || matchingMemberIds.length > 0) &&
    memberMatchesName
  ) {
    let proofRequest = supabase
      .from("proofs")
      .select(
        "id, user_id, platform_account_id, problem_key, problem_url, problem_title, accepted_at, verification_status, evidence_path, solution_code, tags",
        { count: "exact" },
      )
      .eq("group_id", group.id);
    if (memberFilter) proofRequest = proofRequest.eq("user_id", memberFilter);
    else if (proofNameQuery)
      proofRequest = proofRequest.in("user_id", matchingMemberIds);
    if (proofStatus === "participating")
      proofRequest = proofRequest.in("verification_status", [
        "PENDING",
        "AUTO_APPROVED",
        "MANUAL_REVIEWED",
        "API_VERIFIED",
      ]);
    else if (proofStatus === "pending")
      proofRequest = proofRequest.eq("verification_status", "PENDING");
    else if (proofStatus === "approved")
      proofRequest = proofRequest.in("verification_status", [
        "AUTO_APPROVED",
        "MANUAL_REVIEWED",
        "API_VERIFIED",
      ]);
    else if (proofStatus === "rejected")
      proofRequest = proofRequest.eq("verification_status", "REJECTED");

    const today = overview?.today ?? studyToday();
    const dateStart =
      proofDate ||
      (proofPeriod === "today"
        ? today
        : proofPeriod === "week"
          ? (overview?.weekStart ?? weekStart(today))
          : "");
    if (dateStart)
      proofRequest = proofRequest.gte("created_at", studyDayStart(dateStart));
    const dateEnd =
      proofDate ||
      (proofPeriod === "today"
        ? today
        : proofPeriod === "week"
          ? (overview?.weekEnd ?? "")
          : "");
    if (dateEnd)
      proofRequest = proofRequest.lt("created_at", nextStudyDayStart(dateEnd));

    const response = await proofRequest
      .order("accepted_at", { ascending: false })
      .order("id", { ascending: false })
      .range(proofOffset, proofOffset + PROOF_PAGE_SIZE - 1);
    proofData = response.data ?? [];
    proofCount = response.count ?? proofData.length;
    if (
      proofPage > 1 &&
      (response.status === 416 || (!response.error && proofOffset >= proofCount))
    ) {
      redirect(proofPageHref(1));
    }
  }
  const proofPageCount = Math.ceil(proofCount / PROOF_PAGE_SIZE);

  // 착석 스터디는 오늘 내 기록이 없는지·앉아만 있는지·끝났는지에 따라 도장이 갈립니다.
  const studyTodayDate = overview?.today ?? studyToday();
  const { data: seatRow } =
    recordKind === "DURATION"
      ? await supabase
          .from("proofs")
          .select("start_minutes, record_minutes")
          .eq("group_id", group.id)
          .eq("user_id", user.id)
          .neq("verification_status", "CANCELING")
          .gte("created_at", studyDayStart(studyTodayDate))
          .lt("created_at", nextStudyDayStart(studyTodayDate))
          .maybeSingle()
      : { data: null };
  const seatToday = seatRow as {
    start_minutes: number | null;
    record_minutes: number | null;
  } | null;

  // 코딩 테스트 스터디는 오른쪽 칸이 푼 문제 목록으로 이미 차 있어 활동을 두지 않습니다.
  // 화면에 없는 목록이라 조회도 하지 않습니다.
  const { data: activityData } = group.is_coding_study
    ? { data: null }
    : await supabase.rpc("get_group_activity", {
        target_group_id: group.id,
        target_limit: 20,
      });
  // 활동은 곁들이는 값이라, 모양이 어긋나도 그룹 화면 전체가 멈추면 안 됩니다.
  const activity = (
    Array.isArray(activityData) ? (activityData as GroupActivityEvent[]) : []
  ).filter((event) => isActivityKind(event?.kind));

  const proofs = proofData as ProofRow[];
  const proofIds = proofs.map((proof) => proof.id);
  const accountIds = [
    ...new Set(
      proofs.flatMap((proof) =>
        proof.platform_account_id ? [proof.platform_account_id] : [],
      ),
    ),
  ];
  const [
    { data: reviewData },
    { data: accountData },
    { data: problemData },
    { data: groupTitleData },
    { data: cheerData },
  ] = await Promise.all([
      proofIds.length
        ? supabase
            .from("proof_reviews")
            .select("proof_id, decision, note")
            .in("proof_id", proofIds)
        : Promise.resolve({ data: [] }),
      accountIds.length
        ? supabase
            .from("platform_accounts")
            .select("id, user_id, platform, handle, verification_status")
            .in("id", accountIds)
        : Promise.resolve({ data: [] }),
      // 문제 목록은 기록 목록의 필터와 무관하게 그룹 전체에서 최근 링크를 모읍니다.
      // 코딩 테스트 스터디가 아니면 화면에 없는 목록이라 조회하지 않습니다.
      group.is_coding_study
        ? supabase
            .from("proofs")
            .select("problem_url, problem_title, user_id, created_at")
            .eq("group_id", group.id)
            .not("problem_url", "is", null)
            .in("verification_status", [
              "PENDING",
              "AUTO_APPROVED",
              "MANUAL_REVIEWED",
              "API_VERIFIED",
            ])
            .order("created_at", { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [] }),
      // 소유자·검수자가 정한 제목입니다. 기록에 적힌 제목보다 앞섭니다.
      group.is_coding_study
        ? supabase
            .from("group_problem_titles")
            .select("url, title")
            .eq("group_id", group.id)
        : Promise.resolve({ data: [] }),
      // 응원은 남긴 순서대로 이름을 보여줍니다.
      proofIds.length
        ? supabase
            .from("proof_cheers")
            .select("proof_id, user_id")
            .in("proof_id", proofIds)
            .order("created_at")
        : Promise.resolve({ data: [] }),
    ]);
  const accounts = (accountData ?? []) as PlatformAccountRow[];
  const problemRows = (problemData ?? []) as ProblemProofRow[];
  const groupTitles = (groupTitleData ?? []) as GroupProblemTitleRow[];
  const reviews = (reviewData ?? []) as ReviewRow[];
  const cheers = (cheerData ?? []) as CheerRow[];
  const cheersByProofId = new Map<string, CheerRow[]>();
  for (const cheer of cheers) {
    const list = cheersByProofId.get(cheer.proof_id) ?? [];
    list.push(cheer);
    cheersByProofId.set(cheer.proof_id, list);
  }
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const reviewByProofId = new Map(
    reviews.map((review) => [review.proof_id, review]),
  );

  const canReview = ["OWNER", "REVIEWER"].includes(currentMembership.role);
  const recordsTitle = group.is_coding_study ? "풀이 기록" : "인증 기록";
  const isCodingStudy = group.is_coding_study;
  const untitledRecordTitle = (proof: ProofRow) => {
    if (proof.evidence_path)
      return isCodingStudy ? "사진 풀이 기록" : "사진 인증 기록";
    if (proof.solution_code) return "풀이 코드";
    return proof.platform_account_id
      ? proof.problem_key
      : isCodingStudy
        ? "풀이 기록"
        : "인증 기록";
  };
  const pendingMemberships = memberships.filter(
    (membership) => membership.status === "PENDING",
  );
  const manageableMembers = memberships.filter(
    (membership) =>
      membership.status === "ACTIVE" &&
      membership.role !== "OWNER" &&
      membership.user_id !== user.id,
  );
  const hasProofFilters = Boolean(
    memberFilter ||
    proofNameQuery ||
    proofDate ||
    proofStatus !== "all" ||
    proofPeriod !== "all",
  );

  const groupPending =
    overview?.members.reduce((total, member) => total + member.pending, 0) ?? 0;

  // 탭은 기간과 선택한 주만 유지하고 나머지 조건은 탭이 정합니다.
  function tabHref(extra: Record<string, string>) {
    const params = new URLSearchParams();
    if (proofPeriod !== "all") params.set("proofPeriod", proofPeriod);
    for (const [key, value] of Object.entries(extra)) params.set(key, value);
    return recordsHref(params);
  }

  const mineTab = memberFilter === user.id;
  const pendingTab = !mineTab && proofStatus === "pending";
  const tabs = [
    { label: "전체 기록", count: null, active: !mineTab && !pendingTab, href: tabHref({}) },
    {
      label: "검수 대기",
      count: groupPending,
      active: pendingTab,
      href: tabHref({ proofStatus: "pending" }),
    },
    {
      label: "내 기록",
      count: null,
      active: mineTab,
      href: tabHref({ proofMember: user.id }),
    },
  ];

  const records: ProofRecord[] = proofs.map((proof) => {
    const profile = profileById.get(proof.user_id);
    const account = accountById.get(proof.platform_account_id ?? "");
    const review = reviewByProofId.get(proof.id);
    const active = proof.verification_status !== "CANCELING";
    const link = active ? problemLink(proof.problem_url) : null;
    const { date, time } = proofDateTime(proof.accepted_at);
    const proofCheers = cheersByProofId.get(proof.id) ?? [];
    const cheeredByMe = proofCheers.some((cheer) => cheer.user_id === user.id);
    return {
      id: proof.id,
      // 사진 없는 기록의 problem_key는 재시도를 막는 열쇠일 뿐이라 보여주지 않습니다.
      title: proof.problem_title || untitledRecordTitle(proof),
      memberName: profile?.display_name ?? "멤버",
      memberAvatarUrl: profile?.avatar_url ?? null,
      memberHandle: githubHandle(profile?.github_login),
      memberBio: profile?.bio ?? null,
      isMine: proof.user_id === user.id,
      date,
      time,
      registeredAt: displayDate(proof.accepted_at),
      statusLabel:
        proofStatusLabels[proof.verification_status] ??
        proof.verification_status,
      statusTone: proofStatusTones[proof.verification_status] ?? "pending",
      source: account
        ? `${platformLabels[account.platform]} ${account.handle}`
        : proof.evidence_path
          ? "사진"
          : proof.solution_code
            ? "코드"
            : "메모",
      hasPhoto: Boolean(proof.evidence_path) && active,
      solutionCode: active ? (proof.solution_code ?? null) : null,
      tags: proof.tags ?? [],
      problemUrl: link?.url ?? null,
      problemPlatform: link?.platform ?? null,
      reviewLabel: review
        ? review.decision === "APPROVED"
          ? "승인"
          : "반려"
        : null,
      reviewNote: review?.note ?? null,
      // 자동 인정된 기록도 검수자가 반려할 수 있습니다.
      reviewable:
        canReview &&
        proof.user_id !== user.id &&
        ["PENDING", "AUTO_APPROVED"].includes(proof.verification_status),
      cancelable:
        proof.user_id === user.id &&
        ["PENDING", "AUTO_APPROVED", "CANCELING"].includes(
          proof.verification_status,
        ),
      cancelRetry: proof.verification_status === "CANCELING",
      cheerNames: proofCheers.map(
        (cheer) => profileById.get(cheer.user_id)?.display_name ?? "멤버",
      ),
      cheered: cheeredByMe,
      // 취소 처리 중인 기록에는 새로 응원할 수 없지만, 이미 남긴 응원은 거둘 수 있어야 합니다.
      cheerable: proof.user_id !== user.id && (active || cheeredByMe),
    };
  });

  return (
    <AppShell user={user} profile={profileById.get(user.id) ?? null}>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h1 className="wrap-anywhere">{group.name}</h1>
            {isOwner && (
              <GroupSettingsDialog
                groupId={group.id}
                groupSlug={group.slug}
                autoApprove={group.auto_approve}
                autoApproveJoins={group.auto_approve_joins}
                isPublic={group.is_public}
                requiresPhoto={group.requires_photo}
                isCodingStudy={group.is_coding_study}
                recordKind={recordKind}
                hasWebhook={Boolean(hasWebhook)}
                discordInviteUrl={group.discord_invite_url}
              />
            )}
          </div>
          <p className="mt-1 text-[15px] text-sub">
            멤버 {activeMemberIds.length}명 ·{" "}
            {roleLabels[currentMembership.role] ?? "멤버"}
          </p>
          {/* 누가 들어왔는지 알 길이 없어 끄지 못합니다. 그래서 배너가 아니라
              눈에 걸리지 않는 크기로 둡니다. 주소는 DB가 형식을 막습니다. */}
          {group.discord_invite_url && (
            <a
              href={group.discord_invite_url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 rounded-control border border-line px-2.5 py-1 text-[13px] text-sub hover:bg-soft hover:text-ink"
            >
              <DiscordMark className="size-3.5 text-[#5865f2]" />
              디스코드에서 알림 받기
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M8 16 16 8M9 8h7v7" />
              </svg>
            </a>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isOwner && (
            <InvitePopover
              inviteUrl={
                invitation ? `${getSiteUrl()}/join/${invitation.code}` : undefined
              }
              autoApproveJoins={group.auto_approve_joins}
            >
              <form
                action={rotateInviteCodeAction}
                className="mt-4 border-t border-line pt-4"
              >
                <input type="hidden" name="groupId" value={group.id} />
                <input type="hidden" name="groupSlug" value={group.slug} />
                {invitation ? (
                  <div className="rounded-control bg-soft p-4">
                    <p className="font-mono text-2xl font-bold tracking-widest select-all">
                      {invitation.code}
                    </p>
                    <p className="mt-2 text-[13px] text-sub">
                      {displayDate(invitation.expires_at)}까지 사용 가능
                    </p>
                  </div>
                ) : (
                  <p className="rounded-control bg-soft p-4 text-[13px] text-sub">
                    사용 가능한 초대코드가 없습니다.
                  </p>
                )}
                <button type="submit" className="btn mt-3 w-full">
                  {invitation ? "새 초대코드 만들기" : "5자리 초대코드 만들기"}
                </button>
                <p className="mt-2 text-[13px] text-sub">
                  유효기간 7일 · 재발급 시 이전 코드 만료
                </p>
              </form>
            </InvitePopover>
          )}
          <ProofForm
            groupId={group.id}
            groupSlug={group.slug}
            userId={user.id}
            autoApprove={group.auto_approve}
            requiresPhoto={group.requires_photo}
            isCodingStudy={group.is_coding_study}
            recordKind={recordKind}
            goalMinutes={currentMembership.goal_minutes ?? null}
            seatStartMinutes={seatToday?.start_minutes ?? null}
            seatFinished={seatToday?.record_minutes !== null && seatToday !== null}
          />
        </div>
      </header>

      <div className="mb-5 empty:mb-0">
        <StatusMessage
          error={firstQueryValue(query.error)}
          message={firstQueryValue(query.message)}
        />
      </div>

      {/* 오른쪽 칸은 어느 그룹에나 있습니다. 최근 활동이 늘 들어가고,
          코딩 테스트 스터디는 그 위에 푼 문제 목록이 함께 놓입니다. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start lg:gap-6">
        <div className="min-w-0">
      {overview ? (
        <GroupOverview
          data={overview}
          groupId={group.id}
          currentUserId={user.id}
          groupSlug={group.slug}
          proofFilterQuery={proofFilterQuery}
        />
      ) : (
        <p
          role="alert"
          className="mb-7 rounded-surface border border-line bg-soft p-5 text-[15px] text-warn"
        >
          도장판을 불러오지 못했습니다. 잠시 후 페이지를 새로고침해주세요.
        </p>
      )}

      <section
        id="proof-records"
        aria-label={recordsTitle}
        className="scroll-mt-4"
      >
        <div className="mb-3">
          <h2>{recordsTitle}</h2>
        </div>

        <nav aria-label="기록 분류" className="flex gap-6 border-b border-line">
          {tabs.map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`border-b-2 pt-3 pb-3 text-[15px] ${
                tab.active
                  ? "border-ink font-[650] text-ink"
                  : "border-transparent text-sub"
              }`}
            >
              {tab.label}
              {tab.count !== null && (
                <span className="ml-1 text-[12px] text-sub tabular-nums">
                  {tab.count}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <ProofFilterForm action={`/groups/${group.slug}#proof-records`}>
          {proofDate && (
            <input type="hidden" name="proofDate" value={proofDate} />
          )}
          {selectedWeek && (
            <input type="hidden" name="week" value={selectedWeek} />
          )}
          <input
            type="search"
            name="proofQuery"
            aria-label="멤버 이름 검색"
            defaultValue={proofNameQuery}
            maxLength={80}
            placeholder="이름 검색"
            className="w-36 max-w-full"
          />
          <select
            name="proofMember"
            aria-label="멤버"
            defaultValue={memberFilter}
          >
            <option value="">모든 멤버</option>
            {memberships
              .filter((membership) => membership.status === "ACTIVE")
              .map((membership) => (
                <option key={membership.user_id} value={membership.user_id}>
                  {profileById.get(membership.user_id)?.display_name ??
                    "멤버"}
                </option>
              ))}
          </select>
          <select name="proofStatus" aria-label="상태" defaultValue={proofStatus}>
            <option value="all">전체 상태</option>
            <option value="participating">인증 완료·검수 대기</option>
            <option value="pending">검수 대기</option>
            <option value="approved">인증 완료</option>
            <option value="rejected">반려</option>
          </select>
          <select name="proofPeriod" aria-label="기간" defaultValue={proofPeriod}>
            <option value="all">전체 기간</option>
            <option value="today">오늘</option>
            <option value="week">이번 주</option>
          </select>
          <button type="submit" className="btn">
            적용
          </button>
          {hasProofFilters && (
            <Link
              href={recordsHref(new URLSearchParams())}
              className="btn btn-ghost"
            >
              초기화
            </Link>
          )}
          <span className="basis-full text-right text-[13px] text-sub tabular-nums">
            {proofDate || "최신순"} · {proofCount.toLocaleString("ko-KR")}건
          </span>
        </ProofFilterForm>

        <ProofRecordList
          records={records}
          groupSlug={group.slug}
          emptyTitle={
            hasProofFilters
              ? "해당하는 기록이 없어요"
              : group.is_coding_study
                ? "아직 등록된 풀이가 없어요"
                : "아직 등록된 인증이 없어요"
          }
          emptyDescription={
            hasProofFilters
              ? "멤버 또는 기간을 바꿔보세요."
              : "도장 찍기로 첫 기록을 남겨보세요."
          }
        />
        {proofPageCount > 1 && (
          <nav aria-label="기록 페이지" className="mt-4 flex items-center justify-center gap-3">
            {proofPage > 1 ? (
              <Link href={proofPageHref(proofPage - 1)} prefetch={false} className="btn">
                이전
              </Link>
            ) : (
              <button type="button" disabled className="btn">이전</button>
            )}
            <span className="text-[13px] text-sub tabular-nums">
              {proofPage} / {proofPageCount}
            </span>
            {proofPage < proofPageCount ? (
              <Link href={proofPageHref(proofPage + 1)} prefetch={false} className="btn">
                다음
              </Link>
            ) : (
              <button type="button" disabled className="btn">다음</button>
            )}
          </nav>
        )}
      </section>
        </div>

        {/* 좁은 화면에서는 기록 아래로 쌓이고, 넓으면 스크롤을 따라옵니다. */}
        <aside className="mt-7 grid gap-7 lg:sticky lg:top-6 lg:mt-0 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto">
          {group.is_coding_study && (
            <GroupProblems
              rows={problemRows}
              groupTitles={groupTitles}
              profileById={profileById}
              currentUserId={user.id}
              groupSlug={group.slug}
              canEditTitle={canReview}
            />
          )}
          {!group.is_coding_study && (
            <GroupActivity events={activity} today={studyTodayDate} />
          )}
        </aside>
      </div>

      {isOwner && (pendingMemberships.length > 0 || manageableMembers.length > 0) && (
        <section aria-label="멤버 관리" className="mt-7">
          <h2>멤버 관리</h2>
          {pendingMemberships.length > 0 && (
            <>
              <p className="mt-3 text-[13px] text-sub">
                가입 승인 대기 {pendingMemberships.length}명
              </p>
              <ul className="mt-2 rounded-surface border border-line bg-surface">
                {pendingMemberships.map((membership) => (
                  <li
                    key={membership.user_id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
                  >
                    <MemberLabel
                      profile={profileById.get(membership.user_id)}
                      fallback="이름 없는 멤버"
                    />
                    <form action={approveMembershipAction}>
                      <input type="hidden" name="groupId" value={group.id} />
                      <input type="hidden" name="groupSlug" value={group.slug} />
                      <input
                        type="hidden"
                        name="userId"
                        value={membership.user_id}
                      />
                      <button type="submit" className="btn btn-primary">
                        가입 승인
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}

          {manageableMembers.length > 0 && (
            <>
              <p className="mt-4 text-[13px] text-sub">검수자 지정</p>
              <ul className="mt-2 rounded-surface border border-line bg-surface">
                {manageableMembers.map((membership) => (
                  <li
                    key={membership.user_id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
                  >
                    <MemberLabel
                      profile={profileById.get(membership.user_id)}
                      fallback="멤버"
                    />
                    <form
                      action={setMemberRoleAction}
                      className="flex items-center gap-2"
                    >
                      <input type="hidden" name="groupId" value={group.id} />
                      <input type="hidden" name="groupSlug" value={group.slug} />
                      <input
                        type="hidden"
                        name="userId"
                        value={membership.user_id}
                      />
                      <select
                        name="role"
                        aria-label={`${profileById.get(membership.user_id)?.display_name ?? "멤버"} 역할`}
                        defaultValue={membership.role}
                      >
                        <option value="MEMBER">멤버</option>
                        <option value="REVIEWER">검수자</option>
                      </select>
                      <button type="submit" className="btn">
                        바꾸기
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </AppShell>
  );
}
