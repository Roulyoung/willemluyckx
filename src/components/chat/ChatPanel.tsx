import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send, X } from "lucide-react";
import type { Locale } from "@/lib/i18n";

type ChatMessage = { role: "user" | "assistant"; content: string };

const MAX_MESSAGES = 20;

// Turns plain URLs in assistant replies into links; everything else is rendered as text.
const renderText = (text: string) =>
  text.split(/(https?:\/\/[^\s)]+)/g).map((part, index) =>
    /^https?:\/\//.test(part) ? (
      <a key={index} href={part.replace(/[.,]$/, "")} className="break-all font-semibold text-blue-700 underline" target={part.includes("topfitrunning.com") ? undefined : "_blank"} rel="noreferrer">
        {part}
      </a>
    ) : (
      <span key={index}>{part}</span>
    ),
  );

const ChatPanel = ({ locale, open, onClose }: { locale: Locale; open: boolean; onClose: () => void }) => {
  const he = locale === "he";
  const nl = locale === "nl";
  const t = (nlText: string, enText: string, heText: string) => (he ? heText : nl ? nlText : enText);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const greeting = t(
    "Hoi! Ik ben de AI-assistent van TopFit Running. Vraag me gerust iets over het schema van €19, de loopanalyse, begeleiding, clinics of het boek.",
    "Hi! I'm the TopFit Running AI assistant. Ask me anything about the €19 plan, the video running analysis, coaching, clinics or the book.",
    "שלום! אני העוזר הדיגיטלי של TopFit Running. אפשר לשאול על התוכנית ב־€19, ניתוח הריצה, ליווי, סדנאות או הספר.",
  );
  const limitReached = messages.length >= MAX_MESSAGES;

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [messages, pending]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const text = input.trim();
    if (!text || pending || limitReached) return;
    const next = [...messages, { role: "user" as const, content: text.slice(0, 1200) }];
    setMessages(next);
    setInput("");
    setPending(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, messages: next }),
      });
      const data = (await response.json()) as { reply?: string; limit?: boolean };
      const fallback = data.limit
        ? t("Dit gesprek is vol. Stuur je vraag gerust via WhatsApp: https://topfitrunning.com/wa", "This conversation is full. Feel free to send your question via WhatsApp: https://topfitrunning.com/wa", "השיחה הגיעה למגבלה. אפשר לשלוח את השאלה בוואטסאפ: https://topfitrunning.com/wa")
        : t("Er ging iets mis. Probeer het opnieuw of stuur je vraag via WhatsApp: https://topfitrunning.com/wa", "Something went wrong. Please try again or send your question via WhatsApp: https://topfitrunning.com/wa", "משהו השתבש. נסו שוב או שלחו את השאלה בוואטסאפ: https://topfitrunning.com/wa");
      setMessages([...next, { role: "assistant", content: data.reply || fallback }]);
    } catch {
      setMessages([...next, { role: "assistant", content: t("Er ging iets mis met de verbinding. Probeer het zo nog eens.", "The connection failed. Please try again shortly.", "החיבור נכשל. נסו שוב בעוד רגע.") }]);
    } finally {
      setPending(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label={t("Chat met TopFit Running", "Chat with TopFit Running", "צ׳אט עם TopFit Running")}
      dir={he ? "rtl" : "ltr"}
      className="fixed inset-x-3 bottom-3 z-50 flex max-h-[80vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[380px]"
    >
      <div className="flex items-center justify-between bg-slate-950 px-4 py-3 text-white">
        <div>
          <p className="font-bold">TopFit Running</p>
          <p className="text-xs text-slate-300">{t("AI-assistent · antwoorden kunnen fouten bevatten", "AI assistant · answers may contain mistakes", "עוזר AI · תשובות עשויות לכלול טעויות")}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-white/10" aria-label={t("Sluiten", "Close", "סגירה")}>
          <X className="h-5 w-5" />
        </button>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4 text-sm leading-6" aria-live="polite">
        <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white p-3 text-slate-800 shadow-sm">{greeting}</div>
        {messages.map((message, index) => (
          <div
            key={index}
            className={message.role === "user"
              ? "ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-blue-700 p-3 text-white"
              : "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-white p-3 text-slate-800 shadow-sm"}
          >
            {message.role === "assistant" ? renderText(message.content) : message.content}
          </div>
        ))}
        {pending ? <div className="w-16 rounded-2xl bg-white p-3 text-center text-slate-400 shadow-sm">•••</div> : null}
      </div>

      <form onSubmit={send} className="border-t border-slate-200 bg-white p-3">
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={event => setInput(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }}
            rows={1}
            maxLength={1200}
            disabled={limitReached}
            placeholder={limitReached ? t("Gesprek is vol", "Conversation is full", "השיחה מלאה") : t("Typ je vraag…", "Type your question…", "הקלידו שאלה…")}
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:outline-blue-600"
          />
          <button type="submit" disabled={pending || !input.trim() || limitReached} className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white disabled:opacity-40" aria-label={t("Versturen", "Send", "שליחה")}>
            <Send className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-4 text-slate-500">
          {t("Gesprekken worden niet bewaard. Contactgegevens geven we alleen door als je daar in de chat mee instemt. ", "Conversations are not stored. Contact details are only passed on if you agree in the chat. ", "השיחות אינן נשמרות. פרטי קשר מועברים רק בהסכמתכם בצ׳אט. ")}
          <a href={`/${locale}/privacy`} className="underline">{t("Privacy", "Privacy", "פרטיות")}</a>
        </p>
      </form>
    </div>
  );
};

export default ChatPanel;
