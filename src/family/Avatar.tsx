import { useQuery } from "@tanstack/react-query";
import { db } from "../db";

/** Initials for the fallback circle: "Thomas Joseph" -> "TJ". Works for Malayalam too. */
export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = Array.from(parts[0])[0] || "?";
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] : "";
  return (first + last).toLocaleUpperCase();
}

/**
 * Round profile picture. Uses the same signed-url function and query key shape
 * as <Media>, so each photo is requested once and shared between the tree,
 * the member list and the profile page. Falls back to initials.
 */
export function Avatar({
  photoId,
  name,
  size = 48,
  className = "",
}: {
  photoId?: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const q = useQuery({
    queryKey: ["archive", "media", "member_photos", photoId, true],
    enabled: !!photoId,
    staleTime: 230000,
    refetchInterval: 240000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await db.functions.invoke("signed-url", {
        body: { table: "member_photos", id: photoId, thumbnail: true },
      });
      if (error || !data?.url) throw error || new Error("File unavailable");
      return String(data.url);
    },
  });
  return (
    <span
      className={"avatar " + className}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {q.data ? (
        <img src={q.data} alt="" loading="lazy" draggable={false} />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
