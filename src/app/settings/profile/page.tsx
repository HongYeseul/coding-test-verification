import { updateProfileAction } from "@/app/actions/profile";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { MemberAvatar } from "@/components/member-avatar";
import { ProfileActivity } from "@/components/profile-activity";
import { ProfileReview } from "@/components/profile-review";
import { FormDialog } from "@/components/form-dialog";
import { StatusMessage } from "@/components/status-message";
import { requireUser } from "@/lib/auth";
import { firstQueryValue } from "@/lib/form";
import { githubHandle, MAX_BIO_LENGTH, MAX_DISPLAY_NAME_LENGTH } from "@/lib/profile";

type ProfileRow = {
  display_name: string;
  bio: string | null;
  github_login: string | null;
  avatar_url: string | null;
};

export default async function ProfileSettingsPage({
  searchParams,
}: PageProps<"/settings/profile">) {
  const { supabase, user } = await requireUser("/settings/profile");
  const query = await searchParams;
  const { data } = await supabase
    .from("profiles")
    .select("display_name, bio, github_login, avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  const profile = data as ProfileRow | null;
  const handle = githubHandle(profile?.github_login);
  const name = profile?.display_name || handle || "내 프로필";

  return (
    <AppShell user={user} profile={profile}>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4 sm:gap-5">
          <MemberAvatar
            name={name}
            avatarUrl={profile?.avatar_url}
            className="grid size-14 bg-brand-soft font-serif text-2xl font-semibold text-brand sm:size-[72px]"
          />
          <div className="grid min-w-0 gap-1">
            <h1 className="wrap-anywhere">{name}</h1>
            {handle && (
              <p className="wrap-anywhere font-mono text-[13px] text-sub">
                @{handle}
              </p>
            )}
            {profile?.bio && (
              <p className="mt-1 wrap-anywhere text-[15px]">{profile.bio}</p>
            )}
          </div>
        </div>
        <FormDialog title="프로필 편집" action={updateProfileAction}>
          <div className="grid gap-2">
            <label htmlFor="profile-display-name">닉네임</label>
            <input
              id="profile-display-name"
              name="displayName"
              required
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              autoComplete="nickname"
              defaultValue={profile?.display_name ?? ""}
            />
          </div>
          <div className="grid gap-2">
            <label htmlFor="profile-bio">
              한 줄 소개 <span className="text-[13px] text-sub">선택</span>
            </label>
            <input
              id="profile-bio"
              name="bio"
              maxLength={MAX_BIO_LENGTH}
              defaultValue={profile?.bio ?? ""}
            />
          </div>
        </FormDialog>
      </header>

      <div className="mb-5 empty:mb-0">
        <StatusMessage
          error={firstQueryValue(query.error)}
          message={firstQueryValue(query.message)}
        />
      </div>

      <Suspense fallback={null}>
        <ProfileReview supabase={supabase} userId={user.id} />
      </Suspense>
      <ProfileActivity supabase={supabase} userId={user.id} query={query} />
    </AppShell>
  );
}
