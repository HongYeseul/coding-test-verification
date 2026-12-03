import type { GroupOverviewData } from "@/lib/group-overview";
import { Seal } from "@/components/seal";
import { formatOpenSeat, formatRecord } from "@/lib/record-goal";

/** 오늘 날짜를 ‘9월 10일 목요일’로 적습니다. 스터디 하루 기준 날짜를 그대로 받습니다. */
function longDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Seoul",
  }).format(new Date(`${value}T12:00:00+09:00`));
}

export function TodayStrip({
  data,
  currentUserId,
}: {
  data: GroupOverviewData;
  currentUserId: string;
}) {
  if (data.members.length === 0) return null;
  // 선택한 주에 오늘이 있을 때만 표시합니다.
  if (!data.members.some((member) => member.days.some((day) => day.date === data.today)))
    return null;

  const members = data.members.map((member) => {
    const today = member.days.find((day) => day.date === data.today);
    const approved = today?.approved ?? 0;
    const pending = today?.pending ?? 0;
    const rejected = today?.rejected ?? 0;
    const state: "approved" | "pending" | "rejected" | "none" =
      approved > 0
        ? "approved"
        : pending > 0
          ? "pending"
          : rejected > 0
            ? "rejected"
            : "none";
    return {
      ...member,
      state,
      recordMinutes: today?.recordMinutes ?? null,
      startMinutes: today?.startMinutes ?? null,
    };
  });
  const recordKind = data.recordKind;
  // 찍은 사람이 앞에 옵니다. 같은 무리 안에서는 도장판과 같은 순서입니다.
  const order = { approved: 0, pending: 1, rejected: 2, none: 3 } as const;
  members.sort((left, right) => order[left.state] - order[right.state]);

  const stampedCount = members.filter((member) => member.state !== "none").length;

  return (
    <section
      aria-label="오늘 인증"
      className="mb-6 rounded-surface border border-line bg-surface px-4 py-3 sm:px-5"
    >
      <p className="text-[12px] tracking-[0.04em] text-sub">
        오늘 · {longDate(data.today)}
      </p>
      <p className="mt-0.5 font-serif text-[26px] leading-[1.2] font-semibold tracking-[-0.02em] tabular-nums">
        {stampedCount}
        <span className="font-sans text-[15px] font-medium text-sub">
          /{members.length}명 인증
        </span>
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {members.map((member) => (
          <li
            key={member.userId}
            className={`inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface pr-3 pl-2 text-[13px] font-medium ${
              member.state === "none" ? "opacity-55" : ""
            }`}
          >
            {member.state === "approved" || member.state === "pending" ? (
              <Seal
                ghost={member.state === "pending"}
                className="size-5"
                tilt={member.state === "pending" ? "-3deg" : "-6deg"}
              />
            ) : member.state === "rejected" ? (
              <span
                aria-hidden="true"
                className="grid size-5 place-items-center rounded-[6px] border border-line text-[11px] font-[650] text-danger"
              >
                ×
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="size-5 rounded-full border border-dashed border-line"
              />
            )}
            {member.displayName}
            {member.userId === currentUserId && (
              <span className="text-[11px] font-normal text-sub">나</span>
            )}
            {/* 기록을 쓰는 그룹에서는 오늘 남긴 값을, 아직이면 목표를 이름 뒤에 답니다. */}
            {recordKind !== "NONE" && member.recordMinutes !== null && (
              <span className="font-mono text-[12px] font-normal text-sub tabular-nums">
                {formatRecord(recordKind, member.recordMinutes, true)}
              </span>
            )}
            {/* 착석은 아직 퇴근 전이라 값이 없습니다. 앉은 시각만 붙입니다. */}
            {recordKind === "DURATION" &&
              member.recordMinutes === null &&
              member.startMinutes !== null && (
                <span className="font-mono text-[12px] font-normal text-sub tabular-nums">
                  {formatOpenSeat(member.startMinutes)}
                </span>
              )}
            {recordKind !== "NONE" &&
              member.recordMinutes === null &&
              member.startMinutes === null &&
              member.goalMinutes !== null && (
                <span className="text-[11px] font-normal text-sub">
                  목표{" "}
                  <span className="font-mono tabular-nums">
                    {formatRecord(recordKind, member.goalMinutes)}
                  </span>
                </span>
              )}
          </li>
        ))}
      </ul>
    </section>
  );
}
