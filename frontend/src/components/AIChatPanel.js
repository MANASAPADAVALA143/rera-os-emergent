import { useEffect, useRef, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Bot, Send, User as UserIcon, Sparkles } from "lucide-react";
import { API } from "@/lib/api";

const SUGGESTED = [
  "What's my escrow risk today?",
  "Which projects have GST/TDS due this week?",
  "Give me the QPR status across all projects",
  "Summarize today's top 3 risks",
];

export default function AIChatPanel({ open, onOpenChange }) {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hi. I'm your **Gnanova RERA Compliance Copilot**. Ask about escrow risk, GST/TDS obligations, QPR status, or open risk flags." },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, streaming]);

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || streaming) return;
    setInput("");
    setMessages(m => [...m, { role: "user", content: msg }, { role: "assistant", content: "" }]);
    setStreaming(true);

    try {
      const token = localStorage.getItem("rera_token");
      const res = await fetch(`${API}/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ message: msg, session_id: sessionId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop();
        for (const p of parts) {
          const line = p.trim();
          if (!line.startsWith("data: ")) continue;
          try {
            const j = JSON.parse(line.slice(6));
            if (j.delta) {
              setMessages(m => {
                const copy = [...m];
                copy[copy.length - 1] = { ...copy[copy.length - 1], content: copy[copy.length - 1].content + j.delta };
                return copy;
              });
            }
            if (j.session_id) setSessionId(j.session_id);
            if (j.error) {
              setMessages(m => {
                const copy = [...m];
                copy[copy.length - 1] = { role: "assistant", content: `⚠ ${j.error}` };
                return copy;
              });
            }
          } catch { /* ignore */ }
        }
      }
    } catch (err) {
      setMessages(m => {
        const copy = [...m];
        copy[copy.length - 1] = { role: "assistant", content: `⚠ Failed to reach copilot: ${err.message}` };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg p-0 flex flex-col">
        <SheetHeader className="p-5 border-b border-slate-200 bg-white/80 backdrop-blur-xl">
          <SheetTitle className="flex items-center gap-2 font-heading">
            <div className="w-8 h-8 rounded-sm bg-slate-900 grid place-items-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-slate-900">Gnanova RERA Compliance Copilot</div>
              <div className="text-xs text-slate-500 font-normal">Claude Sonnet 4.5 · grounded in live data</div>
            </div>
          </SheetTitle>
        </SheetHeader>

        <div ref={scrollRef} data-testid="chat-messages" className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <div className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${m.role === "user" ? "bg-blue-600 text-white" : "bg-slate-900 text-white"}`}>
                {m.role === "user" ? <UserIcon className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
              </div>
              <div className={`rounded-sm px-4 py-3 max-w-[85%] text-sm ${m.role === "user" ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-800"}`}>
                <div className="whitespace-pre-wrap leading-relaxed">{m.content || (streaming && i === messages.length - 1 ? "…" : "")}</div>
              </div>
            </div>
          ))}
        </div>

        {messages.length <= 2 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-white">
            <div className="text-xs text-slate-500 mb-2 flex items-center gap-1"><Sparkles className="w-3 h-3" /> Try asking</div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map(s => (
                <button
                  key={s}
                  data-testid={`suggested-${s.slice(0,10).replace(/\s+/g,'-')}`}
                  onClick={() => send(s)}
                  className="text-xs px-3 py-1.5 border border-slate-300 hover:border-slate-500 rounded-full text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="p-4 border-t border-slate-200 bg-white">
          <div className="flex gap-2 items-end">
            <Textarea
              data-testid="chat-input"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Ask about escrow, GST, QPR…"
              rows={2}
              className="resize-none text-sm"
              disabled={streaming}
            />
            <Button data-testid="chat-send" onClick={() => send()} disabled={streaming || !input.trim()} className="bg-blue-600 hover:bg-blue-700 text-white h-full">
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
