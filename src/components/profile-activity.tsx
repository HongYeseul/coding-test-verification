import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";

import { firstQueryValue } from "@/lib/form";
import { problemLink } from "@/lib/proof-input";
import { studyToday } from "@/lib/study-day";

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 20;
const KINDS = {
  CODING: "코딩",
  CLOCK: "시각",
  DURATION: "착석",
  GENERAL: "일반",
} as const;

type Stamp = {
  id: string;
  kind: keyof typeof KINDS;
  title: string | null;
  problem_url: string | null;
  solution_code: string | null;
};

function activityUrl(year: number, day?: string, page?: number) {
  const query = new URLSearchParams({ year: String(year) });
  if (day) query.set("day", day);
  if (page && page > 1) query.set("page", String(page));
  return `/settings/profile?${query}#${day ? "activity-day" : "activity"}`;
}

function activityCalendar(year: number, counts: Map<string, number>) {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  return Array.from({ length: (end - start) / DAY_MS }, (_, index) => {
    const date = new Date(start + index * DAY_MS);
    const key = date.toISOString().slice(0, 10);
    return {
      key,
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      week: Math.floor((index + offset) / 7) + 1,
      weekday: (index + offset) % 7 + 2,
      count: counts.get(key) ?? 0,
    };
  });
}

function stampShade(count: number) {
  if (count === 0) return "bg-soft";
  if (count === 1) return "bg-brand/25";
  if (count <= 3) return "bg-brand/50";
  if (count <= 6) return "bg-brand/75";
  return "bg-brand";
}

export async function ProfileActivity({
  supabase,
  userId,
  query,
}: {
  supabase: SupabaseClient;
  userId: string;
  query: Record<string, string | string[] | undefined>;
}) {
  const today = studyToday();
  const currentYear = Number(today.slice(0, 4));
  const requestedYear = Number(firstQueryValue(query.year));
  const year = Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= currentYear
    ? requestedYear
    : currentYear;

  const [summary, earliest] = await Promise.all([
    supabase.rpc("get_profile_stamp_days", { target_year: year }),
    supabase.from("profile_stamps").select("study_day").eq("user_id", userId)
      .order("study_day").limit(1).maybeSingle(),
  ]);
  if (summary.error || earliest.error) {
    return <section id="activity" className="rounded-surface border border-line bg-surface p-5">
      <h2>활동 기록</h2>
      <p className="mt-2 text-[13px] text-sub">활동 기록을 불러오지 못했습니다.</p>
    </section>;
  }

  const counts = new Map<string, number>(
    (summary.data ?? []).map((day: { study_day: string; stamp_count: number }) => [day.study_day, day.stamp_count]),
  );
  const calendar = activityCalendar(year, counts);
  const requestedDay = firstQueryValue(query.day);
  const selectedDay = calendar.find(({ key }) => key === requestedDay && key <= today);
  const firstYear = earliest.data ? Number(earliest.data.study_day.slice(0, 4)) : currentYear;
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const pageCount = Math.max(1, Math.ceil((selectedDay?.count ?? 0) / PAGE_SIZE));
  const requestedPage = Number(firstQueryValue(query.page));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pageCount) : 1;
  const details = selectedDay && selectedDay.count > 0
    ? await supabase.from("profile_stamps").select("id, kind, title, problem_url, solution_code")
      .eq("user_id", userId).eq("study_day", selectedDay.key)
      .order("created_at", { ascending: false }).order("id")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    : null;
  const stamps = (details?.data ?? []) as Stamp[];

  return (
    <section id="activity" aria-labelledby="activity-title" className="rounded-surface border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <div>
          <h2 id="activity-title">활동 기록</h2>
          <p className="mt-1 text-sm text-sub">인증 {total.toLocaleString("ko-KR")}건 · 활동 {counts.size}일</p>
        </div>
        <nav aria-label="활동 연도" className="flex items-center gap-2 text-sm">
          {year > firstYear && <Link href={activityUrl(year - 1)} prefetch={false} aria-label="이전 해" className="btn btn-ghost btn-icon">‹</Link>}
          <span className="font-semibold">{year}년</span>
          {year < currentYear && <Link href={activityUrl(year + 1)} prefetch={false} aria-label="다음 해" className="btn btn-ghost btn-icon">›</Link>}
        </nav>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div className="grid w-max gap-[3px] text-[11px] leading-none text-sub"
          style={{ gridTemplateColumns: `repeat(${calendar.at(-1)?.week ?? 53}, 13px)`, gridTemplateRows: "20px repeat(7, 13px)" }}>
          {calendar.filter(({ day }) => day === 1).map(({ key, month, week }) => (
            <span key={key} className="whitespace-nowrap" style={{ gridColumn: week, gridRow: 1 }}>{month}월</span>
          ))}
          {calendar.map(({ key, month, day, week, weekday, count }) => {
            const style = { gridColumn: week, gridRow: weekday };
            const shade = `rounded-[3px] ${stampShade(count)}`;
            if (key > today) return <span key={key} style={style} className="rounded-[3px] bg-soft/35" />;
            const label = `${month}월 ${day}일, 인증 ${count}건`;
            if (!count && key !== selectedDay?.key)
              return <span key={key} style={style} title={label} className={shade} />;
            return <Link key={key} href={activityUrl(year, key)} style={style} prefetch={false}
              aria-label={label} title={label} aria-current={key === selectedDay?.key ? "date" : undefined}
              className={`${shade} hover:outline-2 hover:outline-brand ${key === selectedDay?.key ? "outline-2 outline-brand" : ""}`} />;
          })}
        </div>
      </div>
      <div aria-hidden="true" className="mt-2 flex items-center justify-end gap-1 text-xs text-sub">
        적음
        {[0, 1, 2, 4, 7].map((count) => <span key={count} className={`size-3 rounded-[3px] ${stampShade(count)}`} />)}
        많음
      </div>

      {selectedDay && (
        <section id="activity-day" className="mt-4 scroll-mt-4 border-t border-line pt-4">
          <h3>{selectedDay.month}월 {selectedDay.day}일 · 인증 {selectedDay.count}건</h3>
          {details?.error && <p className="mt-2 text-sm text-sub">이날의 기록을 불러오지 못했습니다.</p>}
          {selectedDay.count === 0 && <p className="mt-2 text-sm text-sub">이날은 기록이 없습니다.</p>}
          {stamps.length > 0 && <ul className="mt-1 divide-y divide-line">
            {stamps.map((stamp) => {
              const label = KINDS[stamp.kind];
              const url = problemLink(stamp.problem_url)?.url;
              const title = stamp.title || (url ? "문제 열기" : `${label} 도장`);
              return <li key={stamp.id} className="grid grid-cols-[3rem_1fr] items-baseline gap-2 py-2">
                <span className="text-xs text-sub">{label}</span>
                <div className="min-w-0 text-sm">
                  {url ? <a href={url} className="break-words text-brand hover:underline" target="_blank" rel="noreferrer">{title}</a>
                    : <span className="break-words">{title}</span>}
                  {stamp.solution_code && (
                    <details className="mt-1">
                      <summary className="w-fit cursor-pointer text-xs text-sub">풀이 코드</summary>
                      <pre className="my-2 max-h-64 overflow-auto rounded-control bg-soft p-3 font-mono text-xs"><code>{stamp.solution_code}</code></pre>
                    </details>
                  )}
                </div>
              </li>;
            })}
          </ul>}
          {pageCount > 1 && <nav aria-label="하루 도장 목록" className="mt-2 flex gap-3 text-sm text-brand">
            {page > 1 && <Link href={activityUrl(year, selectedDay.key, page - 1)} prefetch={false}>이전 기록</Link>}
            {page < pageCount && <Link href={activityUrl(year, selectedDay.key, page + 1)} prefetch={false}>다음 기록</Link>}
          </nav>}
        </section>
      )}
    </section>
  );
}
