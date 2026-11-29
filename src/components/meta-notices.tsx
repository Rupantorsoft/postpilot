const META_ERRORS: Record<string, string> = {
  cancelled: "Facebook সংযোগ বাতিল করা হয়েছে। চাইলে আবার চেষ্টা করুন।",
  state: "নিরাপত্তা যাচাই ব্যর্থ হয়েছে (সময় পেরিয়ে গেছে বা অন্য ট্যাব থেকে এসেছে)। আবার কানেক্ট করুন।",
  exchange: "Facebook থেকে অনুমতি নেওয়া যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।",
  forbidden: "এই কাজটি করার অনুমতি আপনার নেই।",
};

export function MetaNotices({ params }: { params: Record<string, string | string[] | undefined> }) {
  const get = (k: string) => (Array.isArray(params[k]) ? params[k]?.[0] : (params[k] as string | undefined));
  const error = get("meta_error");
  const connected = get("connected");
  return (
    <div aria-live="polite" className="mb-6 space-y-3 empty:hidden">
      {error && (
        <p className="notice-error" role="alert">
          {META_ERRORS[error] ?? META_ERRORS.exchange}
        </p>
      )}
      {connected && <p className="notice-success">Facebook পেজ কানেক্ট হয়েছে! এখন পোস্ট শিডিউল করতে পারবেন।</p>}
      {get("disconnected") && <p className="notice-success">পেজটি ডিসকানেক্ট করা হয়েছে এবং এর টোকেন ও পোস্ট মুছে ফেলা হয়েছে।</p>}
      {get("checked") && <p className="notice-info">টোকেনের অবস্থা হালনাগাদ করা হয়েছে।</p>}
    </div>
  );
}
