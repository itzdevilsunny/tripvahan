"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { X, Send, MessageCircle, ShieldCheck, AlertCircle, Mic, MicOff } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

interface TripMessageRow {
  id: string;
  sender_id: string;
  sender_role: "traveller" | "operator" | "admin";
  body: string;
  created_at: string;
}

interface TripChatModalProps {
  tripRequestId: string;
  quotationId?: string;
  travelerId: string;
  operatorId: string;
  partnerName: string;
  subtitle?: string;
  onClose: () => void;
}

export default function TripChatModal({
  tripRequestId,
  quotationId,
  travelerId,
  operatorId,
  partnerName,
  subtitle,
  onClose,
}: TripChatModalProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<TripMessageRow[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const recRef = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const loadMessages = useCallback(async () => {
    if (!isSupabaseConfigured || !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setError("Please sign in to view and send messages.");
        setLoading(false);
        return;
      }
      const res = await fetch(
        `/api/messages?trip_request_id=${encodeURIComponent(tripRequestId)}&operator_id=${encodeURIComponent(operatorId)}`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error || "Unable to load messages.");
        setMessages([]);
        return;
      }
      setMessages(Array.isArray(body?.data) ? body.data : []);
    } catch {
      setError("Network error while loading messages.");
    } finally {
      setLoading(false);
    }
  }, [tripRequestId, operatorId, user]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending || !user) return;
    setSending(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setError("Session expired. Please sign in again.");
        return;
      }
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          trip_request_id: tripRequestId,
          quotation_id: quotationId,
          traveler_id: travelerId,
          operator_id: operatorId,
          body: text,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Failed to send message.");
        return;
      }
      setInput("");
      if (data?.data) {
        setMessages((prev) => [...prev, data.data]);
      }
    } catch {
      setError("Network error while sending message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-chat-title"
        className="w-full max-w-md max-h-[85vh] flex flex-col bg-white rounded-2xl border border-[#E5EAF0] shadow-2xl overflow-hidden"
      >
        <div className="bg-[#075E54] text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircle className="w-5 h-5 text-[#DDF7ED] shrink-0" />
            <div className="min-w-0">
              <h2 id="trip-chat-title" className="text-sm font-bold truncate">
                {partnerName}
              </h2>
              {subtitle && (
                <p className="text-[11px] text-emerald-100/90 truncate">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3.5 py-2 bg-[#F0FAF6] border-b border-[#075E54]/15 text-[10px] text-[#075E54] flex items-center gap-1.5 shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Phone numbers &amp; emails are masked automatically before booking confirmation.</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#F7F8FA]/60 min-h-[200px]">
          {!user ? (
            <div className="py-10 text-center text-xs text-[#718096]">
              Please sign in to chat with this fleet partner.
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-xs text-[#718096]">Loading conversation...</div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#718096]">
              No messages yet. Ask about pickup gate, luggage space, tolls, or extra stops.
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === user.id;
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs space-y-1 shadow-xs ${
                      mine
                        ? "bg-[#075E54] text-white rounded-tr-sm"
                        : "bg-white border border-[#E5EAF0] text-[#172B2A] rounded-tl-sm"
                    }`}
                  >
                    <p className="leading-relaxed">{m.body}</p>
                    <p className={`text-[9px] ${mine ? "text-emerald-100/80" : "text-[#94A3B8]"}`}>
                      {new Date(m.created_at).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={handleSend}
          className="p-3 bg-white border-t border-[#E5EAF0] flex items-center gap-2 shrink-0"
        >
          <button
            type="button"
            disabled={!user || sending}
            onClick={() => {
              if (isDictating) {
                try { recRef.current?.stop(); } catch { /* ignore */ }
                setIsDictating(false);
                return;
              }
              const SpeechRec =
                typeof window !== "undefined"
                  ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
                  : null;
              if (!SpeechRec) return;
              const rec = new SpeechRec();
              rec.lang = "hi-IN";
              rec.interimResults = true;
              const prefix = input.trim() ? `${input.trim()} ` : "";
              rec.onstart = () => setIsDictating(true);
              rec.onresult = (e: any) => {
                let text = "";
                for (let i = 0; i < e.results.length; i++) text += e.results[i][0]?.transcript || "";
                setInput(`${prefix}${text}`.trim());
              };
              rec.onerror = () => setIsDictating(false);
              rec.onend = () => setIsDictating(false);
              recRef.current = rec;
              rec.start();
            }}
            aria-label={isDictating ? "Stop voice note" : "Dictate voice message"}
            title="Hands-free voice note (Hindi / EN)"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 ${
              isDictating
                ? "bg-rose-500 border-rose-500 text-white animate-pulse"
                : "bg-[#F7F8FA] border-[#E5EAF0] text-[#075E54] hover:bg-[#DDF7ED]"
            }`}
          >
            {isDictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!user || sending}
            maxLength={1000}
            placeholder={user ? "Write a message..." : "Sign in to chat"}
            className="flex-1 text-xs px-3 py-2 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:bg-white focus:border-[#075E54] disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!user || sending || !input.trim()}
            aria-label="Send message"
            className="px-3 py-2 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
