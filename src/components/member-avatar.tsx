import Image from "next/image";

export function MemberAvatar({
  name,
  avatarUrl,
  className,
}: {
  name: string;
  avatarUrl?: string | null;
  className: string;
}) {
  const photo = avatarUrl?.startsWith("https://avatars.githubusercontent.com/")
    ? avatarUrl
    : null;

  return (
    <span
      aria-hidden="true"
      className={`relative shrink-0 place-items-center overflow-hidden rounded-full ${className}`}
    >
      {Array.from(name.trim()).slice(0, 2).join("").toUpperCase()}
      {photo && (
        <Image
          src={photo}
          alt=""
          width={72}
          height={72}
          unoptimized
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </span>
  );
}
