import { useState, useRef, useEffect, FormEvent, ReactNode } from "react";
import { Send, Sparkles, RotateCcw, ListPlus, Loader2 } from "lucide-react";
import { ChatMessage, Track } from "../types";
import { apiUrl } from "../utils/api";

interface AiAssistantPanelProps {
  userName?: string | null;
  currentTrack: Track | null;
  activePlaylistName: string | null;
  catalogTracks: Track[];
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onOpenMoodGenerator: () => void;
  onAiAsked?: () => void;
}

function createWelcomeMessage(userName?: string | null): ChatMessage {
  const greet = userName ? `Selamm ${userName}, hoş geldin!` : "Selamm, hoş geldin!";
  return {
    id: "welcome-msg",
    role: "model",
    text: `${greet} Bugün kafan nasıl, modun yerinde mi? İstersen içinden geçenleri anlat hemen ruhuna dokunacak şarkılar açalım, istersen de sevdiğin bir parçanın hikayesine ya da gitar tonlarına dalalım. Kahveni kaptıysan muhabbete başlayalım!`,
    timestamp: "",
  };
}

const QUICK_PROMPTS = [
  "Bugün biraz kafam dolu, ruhuma iyi gelecek şarkılar açar mısın?",
  "Duman ve Mor ve Ötesi'nin gitar sound'u neden bu kadar efsane sence?",
  "Gece yolda giderken dinlemelik en sağlam Türkçe ve yabancı parçalar hangileri?",
  "Şu an çalan şarkı hakkında biraz muhabbet edelim mi?",
];

function formatInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-[#9E7358] mt-1.5 w-1 h-1 rounded-full bg-[#9E7358] shrink-0" />
              <span>{formatInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{formatInlineBold(line)}</p>;
      })}
    </div>
  );
}

export function AiAssistantPanel({
  userName,
  currentTrack,
  activePlaylistName,
  catalogTracks,
  pendingPrompt,
  onClearPendingPrompt,
  onOpenMoodGenerator,
  onAiAsked,
}: AiAssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(userName),
  ]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === "welcome-msg") {
        return [createWelcomeMessage(userName)];
      }
      return prev;
    });
  }, [userName]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: trimmed,
      timestamp: new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const assistantId = `model-${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: "model",
      text: "",
      timestamp: new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const historyForApi = [...messages, userMsg]
      .filter((m) => m.id !== "welcome-msg" && !m.isError && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setInput("");
    setIsStreaming(true);
    onAiAsked?.();

    try {
      const response = await fetch(apiUrl("/api/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: historyForApi,
          context: {
            userName: userName ?? null,
            currentTrack: currentTrack
              ? {
                  id: currentTrack.id,
                  title: currentTrack.title,
                  artist: currentTrack.artist,
                  genre: currentTrack.genre,
                  mood: currentTrack.mood,
                  bpm: currentTrack.bpm,
                  musicalKey: currentTrack.musicalKey,
                }
              : null,
            activePlaylistName,
            catalogTracks: catalogTracks.slice(0, 30).map((t) => ({
              id: t.id,
              title: t.title,
              artist: t.artist,
              genre: t.genre,
              mood: t.mood,
              bpm: t.bpm,
              musicalKey: t.musicalKey,
            })),
          },
        }),
      });

      const ct = response.headers.get("content-type") || "";
      if (response.status === 404 || response.status === 405 || (response.ok && ct.includes("text/html"))) {
        throw new Error(
          "Şu an statik GitHub Pages modundasın; canlı AI sohbeti için bir sunucu adresi (VITE_API_BASE_URL) bağlayabilirsin. Katalogdan ruh haline göre liste kurmak için 'Ruh Halinden Kur' aracını kullanmaya devam edebilirsin."
        );
      }

      if (!response.ok) {
        const errData = ct.includes("application/json")
          ? await response.json().catch(() => ({}))
          : {};
        throw new Error(
          errData?.error || `Sunucu hatası (${response.status}).`
        );
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Yanıt akışı okunamadı.");
      }

      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const event of events) {
          const line = event.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const parsed = JSON.parse(jsonStr) as {
            type: "delta" | "done" | "error";
            text?: string;
            error?: string;
          };

          if (parsed.type === "error") {
            throw new Error(parsed.error || "Yanıt üretilirken hata oluştu.");
          }

          if (parsed.type === "delta" && parsed.text) {
            accumulated += parsed.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: accumulated } : m
              )
            );
          }
        }
      }

      if (!accumulated.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: "Yanıt alınamadı, lütfen sorunuzu tekrar gönderin.",
                  isError: true,
                }
              : m
          )
        );
      }
    } catch (err) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : "Bağlantı sırasında bir sorun oluştu.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, text: errorMsg, isError: true }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt && !isStreaming) {
      const p = pendingPrompt;
      onClearPendingPrompt();
      void sendMessage(p);
    }
  }, [pendingPrompt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const resetChat = () => {
    if (isStreaming) return;
    setMessages([createWelcomeMessage(userName)]);
  };

  return (
    <aside className="flex flex-col h-full bg-gradient-to-b from-[#080707] via-[#050506] to-[#030304] border-l border-white/[0.08]">
      {/* Üst Başlık: Sadece AI */}
      <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-md bg-[#9E7358]/12 border border-[#9E7358]/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#9E7358]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white truncate">
              AI
            </h2>
            <p className="text-[11px] text-[#A89B90] truncate">
              Müzik Dostun · Samimi Sohbet
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenMoodGenerator}
            title="Ruh Halinden Liste Kur"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-white/10 bg-white/[0.04] text-[11px] font-medium text-[#E5E7EB] hover:bg-white/[0.08] transition-colors whitespace-nowrap"
          >
            <ListPlus className="w-3.5 h-3.5 text-[#9E7358]" />
            <span>Liste Kur</span>
          </button>
          <button
            type="button"
            onClick={resetChat}
            disabled={isStreaming}
            title="Sohbeti sıfırla"
            aria-label="Sohbeti sıfırla"
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#8E929C] hover:text-white disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Aktif Çalan Parça Bağlam Şeridi */}
      {currentTrack && (
        <div className="px-4 py-2 border-b border-white/[0.06] bg-white/[0.02] flex items-center justify-between gap-2 text-[11px] text-[#9CA1AC] shrink-0">
          <span className="truncate">
            Dinlenen: <strong className="text-[#E5E7EB] font-medium">{currentTrack.title}</strong> · {currentTrack.artist}
          </span>
          <button
            type="button"
            disabled={isStreaming}
            onClick={() =>
              void sendMessage(
                `Şu an çalan "${currentTrack.title}" (${currentTrack.artist}) parçasını çok merak ettim, gel biraz bundan konuşalım! Hikayesi veya müziğindeki güzel detaylar neler?`
              )
            }
            className="text-[#B5896D] hover:underline shrink-0 font-medium"
          >
            Sohbet Et
          </button>
        </div>
      )}

      {/* Kaydırılabilir Sohbet Akışı */}
      <div className="flex-1 overflow-y-auto studio-scroll px-4 py-4 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[90%] rounded-xl px-3.5 py-2.5 ${
                  isUser
                    ? "bg-[#2C1D16] border border-[#7A523B]/45 text-[#FAF5F0]"
                    : msg.isError
                    ? "bg-red-500/10 border border-red-500/30 text-red-200"
                    : "bg-[#120F0E] border border-white/[0.08] text-[#E6DFD8]"
                }`}
              >
                {msg.text ? (
                  <FormattedMessageText text={msg.text} />
                ) : (
                  <div className="flex items-center gap-2 text-xs text-[#A89B90] py-0.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B5896D]" />
                    <span>Yazıyor...</span>
                  </div>
                )}
              </div>
              {msg.timestamp && (
                <span className="text-[10px] font-mono-tabular text-[#6C717D] mt-1 px-1">
                  {isUser ? "Sen" : "AI"} · {msg.timestamp}
                </span>
              )}
            </div>
          );
        })}

        {messages.length <= 1 && (
          <div className="pt-2 space-y-1.5">
            <div className="text-[11px] font-medium text-[#7D828D] px-1">
              Hızlı Başlangıç
            </div>
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendMessage(prompt)}
                className="w-full text-left px-3 py-2 rounded-lg border border-white/[0.07] bg-white/[0.025] hover:bg-white/[0.06] text-xs text-[#C5C9D3] hover:text-white transition-colors leading-snug"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Alt Sohbet Giriş Kutusu */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 border-t border-white/[0.08] bg-[#070606]/95 shrink-0"
      >
        <div className="flex items-end gap-2 rounded-xl border border-white/12 bg-[#120F0E] p-2 focus-within:border-[#7A523B] transition-colors">
          <textarea
            ref={inputRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="İçinden geleni yaz, ruh halini veya bir şarkıyı sor..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-[#7D756F] resize-none focus:outline-none px-1.5 py-1 max-h-28"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Mesaj gönder"
            className="w-9 h-9 shrink-0 rounded-lg bg-[#523526] border border-[#7D553F]/50 text-[#F7F1EB] flex items-center justify-center hover:bg-[#664330] transition-colors disabled:opacity-35 disabled:pointer-events-none"
          >
            {isStreaming ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </form>
    </aside>
  );
}
