import { lazy, Suspense, useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import type { Locale } from "@/lib/i18n";

// The chat panel (and its code) only loads after the first click. The button only shows when
// /api/chat reports enabled (CHAT_ENABLED="true" and an API key), so the chat can be switched
// off without a code deploy.
const ChatPanel = lazy(() => import("./ChatPanel"));

export const ChatLauncher = ({ locale }: { locale: Locale }) => {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const label = locale === "nl" ? "Stel je vraag" : locale === "he" ? "שאלו אותנו" : "Ask a question";

  useEffect(() => {
    let active = true;
    fetch("/api/chat")
      .then(response => (response.ok ? response.json() : { enabled: false }))
      .then((data: { enabled?: boolean }) => { if (active) setEnabled(Boolean(data.enabled)); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  if (!enabled) return null;

  return (
    <>
      {opened ? (
        <Suspense fallback={null}>
          <ChatPanel locale={locale} open={open} onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
      {!open ? (
        <button
          type="button"
          onClick={() => { setOpened(true); setOpen(true); }}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-blue-700 px-5 py-3 font-semibold text-white shadow-xl transition hover:bg-blue-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
          aria-label={label}
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ) : null}
    </>
  );
};
