import { useState } from "react";
import { MessageSquare, Send, X, Sparkles } from "lucide-react";
import api from "../services/api";
import { useLanguage } from "../context/LanguageContext";

export default function ChatbotWidget() {
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: "bot",
      isWelcome: true,
    },
  ]);

  const sendMessage = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setMessages((prev) => [...prev, { sender: "user", text }]);
    setInput("");
    setBusy(true);
    try {
      const res = await api.post("/ai/chat", {
        message: text,
        session_id: "web-widget",
        language,
      });
      setMessages((prev) => [
        ...prev,
        { sender: "bot", text: res.data.reply, sources: res.data.sources },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: "bot", isError: true },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-3 text-white shadow-xl hover:bg-indigo-700 transition cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span className="text-sm font-semibold">{t("chatbot.fabLabel")}</span>
        </button>
      ) : (
        <div className="w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
          <div className="bg-indigo-600 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4" />
              <span className="font-semibold text-sm">{t("chatbot.title")}</span>
            </div>
            <button onClick={() => setOpen(false)} aria-label={t("common.close")} className="hover:opacity-80 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="h-80 overflow-y-auto p-3 space-y-3 bg-slate-50">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-xs whitespace-pre-line ${
                    m.sender === "user"
                      ? "bg-indigo-600 text-white"
                      : "bg-white border border-slate-200 text-slate-800"
                  }`}
                >
                  {m.isWelcome ? t("chatbot.welcome") : m.isError ? t("chatbot.error") : m.text}
                  {m.sources && (
                    <div className="mt-1 text-[10px] text-slate-400">
                      {t("chatbot.source")}: {m.sources.join(", ")}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={sendMessage} className="p-2 border-t border-slate-200 flex gap-2 bg-white">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("chatbot.placeholder")}
              className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={busy}
              aria-label={t("common.send")}
              className="bg-indigo-600 text-white px-3 py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
