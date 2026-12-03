"use client";

import { useEffect, useRef, useState } from "react";

import { updateGroupSettingsAction } from "@/app/actions/groups";
import { DiscordMark } from "@/components/discord-mark";
import {
  RECORD_KINDS,
  type RecordKind,
} from "@/lib/record-goal";

const recordKindTitles: Record<RecordKind, string> = {
  NONE: "도장만 찍기",
  CLOCK: "도장 찍은 시각",
  DURATION: "착석 시간",
};

/** 자주 여는 화면이 아니라 본문에 두지 않고 헤더에서 모달로 엽니다. */
export function GroupSettingsDialog({
  groupId,
  groupSlug,
  autoApprove,
  autoApproveJoins,
  isPublic,
  requiresPhoto,
  isCodingStudy,
  recordKind,
  hasWebhook,
  discordInviteUrl,
}: {
  groupId: string;
  groupSlug: string;
  autoApprove: boolean;
  autoApproveJoins: boolean;
  isPublic: boolean;
  requiresPhoto: boolean;
  isCodingStudy: boolean;
  recordKind: RecordKind;
  hasWebhook: boolean;
  discordInviteUrl: string | null;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      {/* 그룹 이름 옆에 놓이므로 글자 없이 아이콘만 씁니다. */}
      <button
        type="button"
        aria-label="그룹 설정"
        title="그룹 설정"
        onClick={() => setOpen(true)}
        className="grid size-9 shrink-0 place-items-center rounded-control text-sub hover:bg-soft hover:text-ink"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 8h8M18 8h2M4 16h2M12 16h8" />
          <circle cx="15" cy="8" r="2.4" />
          <circle cx="9" cy="16" r="2.4" />
        </svg>
      </button>

      <dialog
        ref={dialogRef}
        aria-label="그룹 설정"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
        className="m-auto max-h-[calc(100dvh-40px)] w-[min(520px,calc(100%-32px))] overflow-y-auto rounded-surface border border-line bg-surface p-6 text-ink backdrop:bg-black/40"
      >
        {/* 취소하고 다시 열면 저장된 값으로 돌아오도록 폼을 다시 그립니다. */}
        <form
          key={open ? "open" : "closed"}
          action={updateGroupSettingsAction}
          onSubmit={() => setOpen(false)}
        >
          <div className="flex items-center justify-between gap-3">
            <h2>그룹 설정</h2>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setOpen(false)}
            >
              닫기
            </button>
          </div>
          <input type="hidden" name="groupId" value={groupId} />
          <input type="hidden" name="groupSlug" value={groupSlug} />

          <div className="my-5 grid gap-5">
            <label className="flex items-start gap-2 text-[15px]">
              <input
                type="checkbox"
                name="autoApprove"
                defaultChecked={autoApprove}
                className="mt-1"
              />
              <span>
                자동 인정
                <span className="mt-1 block text-[13px] text-sub">
                  새 도장을 검수 없이 인정합니다.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 text-[15px]">
              <input
                type="checkbox"
                name="isPublic"
                defaultChecked={isPublic}
                className="mt-1"
              />
              <span>
                공개 리더보드
                <span className="mt-1 block text-[13px] text-sub">
                  누구나 닉네임과 인증 건수를 볼 수 있습니다. 그룹 이름과 인원은 항상 공개됩니다.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 text-[15px]">
              <input
                type="checkbox"
                name="autoApproveJoins"
                defaultChecked={autoApproveJoins}
                className="mt-1"
              />
              <span>
                가입 자동 승인
                <span className="mt-1 block text-[13px] text-sub">
                  초대코드나 초대 링크로 신청하면 바로 멤버가 됩니다.
                  이미 대기 중인 신청은 멤버 관리에서 승인할 수 있습니다.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 text-[15px]">
              <input
                type="checkbox"
                name="requiresPhoto"
                defaultChecked={requiresPhoto}
                className="mt-1"
              />
              <span>
                사진 필수
                {isCodingStudy && (
                  <span className="mt-1 block text-[13px] text-sub">
                    풀이 코드로도 도장을 찍을 수 있습니다.
                  </span>
                )}
              </span>
            </label>

            <label className="flex items-start gap-2 text-[15px]">
              <input
                type="checkbox"
                name="isCodingStudy"
                defaultChecked={isCodingStudy}
                className="mt-1"
              />
              <span>
                코딩 테스트 스터디
                <span className="mt-1 block text-[13px] text-sub">
                  풀이에 문제 링크를 남길 수 있습니다.
                </span>
              </span>
            </label>

            <fieldset className="border-0 p-0">
              <legend className="p-0 text-[15px]">기록 종류</legend>
              <div className="mt-2 grid gap-3">
                {RECORD_KINDS.map((kind) => (
                  <label
                    key={kind}
                    className="flex items-start gap-2 text-[15px]"
                  >
                    <input
                      type="radio"
                      name="recordKind"
                      value={kind}
                      defaultChecked={recordKind === kind}
                      className="mt-1"
                    />
                    <span>
                      {recordKindTitles[kind]}
                      {kind === "DURATION" && (
                        <span className="ml-1.5 text-[13px] text-sub">
                          착석·퇴근 도장으로 계산
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* 주소는 저장하고 나면 다시 보여주지 않습니다. 그 주소를 아는 사람은
                누구나 그 채널에 글을 쓸 수 있어 브라우저로 내려보내지 않습니다. */}
            <div>
              <label className="flex items-start gap-2 text-[15px]">
                <input
                  type="checkbox"
                  name="discordEnabled"
                  defaultChecked={hasWebhook}
                  className="mt-1"
                />
                <span>
                  디스코드 알림
                  {/* 저장된 주소는 되읽지 못하니, 연동됐다는 사실만이라도 보여줍니다. */}
                  {hasWebhook && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-soft px-2 py-0.5 align-middle text-[12px] text-sub">
                      <DiscordMark className="size-3 text-[#5865f2]" />
                      연동됨
                    </span>
                  )}
                  <span className="mt-1 block text-[13px] text-sub">
                    디스코드 서버 설정 → 연동 → 웹훅에서 주소를 복사해 붙여넣어주세요.
                  </span>
                </span>
              </label>
              <input
                type="url"
                name="webhookUrl"
                autoComplete="off"
                aria-label="디스코드 웹훅 주소"
                placeholder={
                  hasWebhook
                    ? "새 웹훅 주소 (변경 시)"
                    : "https://discord.com/api/webhooks/..."
                }
                className="mt-2"
              />
              <p className="mt-2 text-[13px] text-sub">
                {hasWebhook
                  ? "체크를 풀고 저장하면 연동이 해제됩니다."
                  : "웹훅 주소는 저장 후 숨겨집니다."}
              </p>

              {/* 초대 링크는 웹훅 주소에서 알아낼 수 없어 따로 받습니다. 남에게 주라고
                  있는 값이라 웹훅과 달리 저장한 것을 그대로 보여주고, 지울 때는 비우면 됩니다. */}
              <input
                type="url"
                name="discordInviteUrl"
                autoComplete="off"
                aria-label="디스코드 초대 링크"
                defaultValue={discordInviteUrl ?? ""}
                placeholder="https://discord.gg/... (디스코드 초대 링크, 선택)"
                className="mt-3"
              />
              <p className="mt-2 text-[13px] text-sub">
                멤버에게 공유할 초대 링크는 만료 기간을 ‘없음’으로 설정해주세요.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => setOpen(false)}
            >
              취소
            </button>
            <button type="submit" className="btn btn-primary">
              저장
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
