/**
 * Maps Supabase Auth errors (by code first, then by message) to friendly
 * Bangla copy. Unknown errors fall back to a generic message.
 */
const BY_CODE: Record<string, string> = {
  invalid_credentials: "ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।",
  email_not_confirmed: "আপনার ইমেইল এখনো যাচাই করা হয়নি। ইনবক্সে পাঠানো লিংকে ক্লিক করুন।",
  user_not_found: "এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি।",
  user_already_exists: "এই ইমেইলে আগেই একটি অ্যাকাউন্ট আছে। লগইন করুন।",
  email_exists: "এই ইমেইলে আগেই একটি অ্যাকাউন্ট আছে। লগইন করুন।",
  weak_password: "পাসওয়ার্ডটি দুর্বল। কমপক্ষে ৮ অক্ষরের একটি শক্ত পাসওয়ার্ড দিন।",
  same_password: "নতুন পাসওয়ার্ডটি আগের পাসওয়ার্ড থেকে আলাদা হতে হবে।",
  over_request_rate_limit: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
  over_email_send_rate_limit: "অনেকগুলো ইমেইল পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
  otp_expired: "লিংকটির মেয়াদ শেষ হয়ে গেছে বা আগেই ব্যবহার করা হয়েছে। নতুন লিংক নিন।",
  bad_jwt: "আপনার সেশনের মেয়াদ শেষ। আবার লগইন করুন।",
  session_not_found: "আপনার সেশনের মেয়াদ শেষ। আবার লগইন করুন।",
  refresh_token_not_found: "আপনার সেশনের মেয়াদ শেষ। আবার লগইন করুন।",
  validation_failed: "তথ্যগুলো ঠিকমতো দেওয়া হয়নি। আবার দেখে নিন।",
  provider_disabled: "এই লগইন পদ্ধতিটি এখন চালু নেই।",
  access_denied: "অনুমতি দেওয়া হয়নি। আবার চেষ্টা করুন।",
  signup_disabled: "এই মুহূর্তে নতুন অ্যাকাউন্ট খোলা বন্ধ আছে।",
  user_banned: "এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। আমাদের সাথে যোগাযোগ করুন।",
  flow_state_expired: "লগইনের সময় পেরিয়ে গেছে। আবার লগইন করুন।",
  flow_state_not_found: "লগইন প্রক্রিয়াটি খুঁজে পাওয়া যায়নি। আবার লগইন করুন।",
  bad_code_verifier: "লগইন প্রক্রিয়াটি অসম্পূর্ণ। যে ব্রাউজারে শুরু করেছিলেন সেখানেই আবার চেষ্টা করুন।",
};

const BY_MESSAGE: Array<[RegExp, string]> = [
  [/invalid login credentials/i, BY_CODE.invalid_credentials],
  [/email not confirmed/i, BY_CODE.email_not_confirmed],
  [/user already registered/i, BY_CODE.user_already_exists],
  [/password should be at least|password is too weak/i, BY_CODE.weak_password],
  [/should be different from the old password/i, BY_CODE.same_password],
  [/rate limit|too many requests/i, BY_CODE.over_request_rate_limit],
  [/(link|token) .*(invalid|expired)|has expired/i, BY_CODE.otp_expired],
  [/unable to validate email address|invalid email/i, "ইমেইল ঠিকানাটি সঠিক নয়।"],
  [/auth session missing|jwt expired/i, BY_CODE.session_not_found],
  [/failed to fetch|network/i, "ইন্টারনেট সংযোগে সমস্যা হচ্ছে। সংযোগ দেখে আবার চেষ্টা করুন।"],
  [/code verifier/i, BY_CODE.bad_code_verifier],
];

export const GENERIC_AUTH_ERROR = "কিছু একটা সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।";

export function translateAuthError(
  input: { code?: string | null; message?: string | null; error?: string | null; description?: string | null } | string | null | undefined,
): string {
  if (!input) return GENERIC_AUTH_ERROR;
  const err = typeof input === "string" ? { message: input } : input;
  const code = err.code ?? err.error ?? null;
  if (code && BY_CODE[code]) return BY_CODE[code];
  const message = err.message ?? err.description ?? "";
  for (const [pattern, text] of BY_MESSAGE) {
    if (pattern.test(message)) return text;
  }
  return GENERIC_AUTH_ERROR;
}
