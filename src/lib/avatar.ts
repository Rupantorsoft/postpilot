/** Public bucket for profile photos; objects live under "<user_id>/". */
export const AVATAR_BUCKET = "avatars";
/** The browser resizes photos to this square before upload. */
export const AVATAR_SIZE = 384;
export const AVATAR_MAX_BYTES = 1024 * 1024;
export const AVATAR_TYPES = ["image/webp", "image/png", "image/jpeg"] as const;
