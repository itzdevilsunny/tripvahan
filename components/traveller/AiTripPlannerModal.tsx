"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Send,
  X,
  RotateCcw,
  Bot,
  User,
  Car,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Compass,
  IndianRupee,
  MapPin,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Globe,
} from "lucide-react";
import type {
  AiEngine,
  VehicleRecommendation,
  IndicativeBudgetBreakdown,
  RouteIntelligence,
} from "@/lib/aiTripEngine";

export type AssistantTabTarget =
  | "explore"
  | "plan"
  | "offers"
  | "requests"
  | "partner_hub"
  | "bookings";

export interface TransferredAiPlan {
  origin: string;
  destination: string;
  stops: string[];
  circuit_type: string;
  duration: string;
  days_count: number;
  distance_km: number;
  duration_hours: number;
  formatted_travel_time: string;
  travellers_count: number;
  adults_count: number;
  children_count: number;
  seniors_count: number;
  luggage_bags: number;
  luggage_warning?: string | null;
  target_budget: number;
  indicative_budget_min: number;
  indicative_budget_max: number;
  matched_vehicle_class: string;
  vehicle_recommendations?: VehicleRecommendation[];
  budget_breakdown?: IndicativeBudgetBreakdown;
  route_intelligence?: RouteIntelligence;
  amenities: string[];
  itinerary_highlights: string[];
  engine: AiEngine;
  user_facts: Record<string, any>;
  ai_suggestions: Record<string, any>;
}

interface FleetOptionComparison {
  tier: "sedan" | "suv" | "tempo" | "coach";
  label: string;
  short_label: string;
  max_pax: number;
  max_bags: number;
  rate_per_km: number;
  min_km_per_day: number;
  driver_allowance_per_day: number;
  billable_km: number;
  fuel_and_vehicle: number;
  driver_allowance: number;
  estimated_tolls: number;
  total_estimate: number;
  per_person: number;
  fits_group: boolean;
  within_budget: boolean | null;
  recommended: boolean;
  reason: string;
}

interface QuickAction {
  label: string;
  tab: AssistantTabTarget;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: "groq_live" | "gemini_live" | "structured_guide";
  draft_plan?: TransferredAiPlan | null;
  fleet_comparison?: FleetOptionComparison[] | null;
  quick_actions?: QuickAction[];
}

export interface ActiveTripContext {
  origin?: string;
  destination?: string;
  stops?: string[];
  distance_km?: number;
  duration?: string;
  travellers_count?: number;
  target_budget?: number;
}

interface AiTripPlannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTransferToForm: (plan: TransferredAiPlan) => void;
  onNavigateTab?: (tab: AssistantTabTarget) => void;
  activeTripContext?: ActiveTripContext | null;
}

type AssistantLanguage = "auto" | "en" | "hi" | "hinglish";

const LANGUAGE_OPTIONS: { id: AssistantLanguage; label: string; speechLang: string; hint: string }[] = [
  { id: "auto", label: "Auto", speechLang: "en-IN", hint: "Speak EN / Hinglish" },
  { id: "en", label: "EN", speechLang: "en-IN", hint: "Listening in English (India)..." },
  { id: "hi", label: "हिंदी", speechLang: "hi-IN", hint: "सुन रहे हैं... हिंदी में बोलें" },
  { id: "hinglish", label: "Hinglish", speechLang: "hi-IN", hint: "Sun rahe hain... Hinglish ya Hindi mein bolo" },
];

const STARTER_PROMPTS_BY_LANG: Record<AssistantLanguage, { label: string; text: string }[]> = {
  auto: [
    {
      label: "Draft Manali Trip (8 Pax)",
      text: "Plan a 5-day Delhi to Manali trip for 8 people with 8 bags, budget ₹35,000",
    },
    {
      label: "Golden Triangle Draft",
      text: "3 days Golden Triangle Delhi Agra Fatehpur Sikri Jaipur for 6 people",
    },
    {
      label: "Hinglish: Kaunsi Gaadi?",
      text: "Delhi se Jaipur 3 din 6 log budget 20000 mein kaunsi gaadi best rahegi?",
    },
    {
      label: "How Booking & OTP Work",
      text: "Explain how quotations, atomic bookings, OTP trip sheets, advance payment, and reviews work",
    },
  ],
  en: [
    {
      label: "Draft Manali Trip (8 Pax)",
      text: "Plan a 5-day Delhi to Manali trip for 8 people with 8 bags, budget ₹35,000",
    },
    {
      label: "Golden Triangle Draft",
      text: "3 days Golden Triangle Delhi Agra Fatehpur Sikri Jaipur for 6 people",
    },
    {
      label: "Compare Cabs vs Budget",
      text: "Compare Sedan, SUV, and Tempo Traveller for Delhi to Jaipur 3 days 4 people budget ₹18000",
    },
    {
      label: "How Booking & OTP Work",
      text: "Explain how quotations, atomic bookings, OTP trip sheets, advance payment, and reviews work",
    },
  ],
  hi: [
    {
      label: "गोल्डन ट्राएंगल प्लान",
      text: "3 दिन दिल्ली से जयपुर आगरा होते हुए 6 लोगों के लिए, बजट ₹20,000",
    },
    {
      label: "मनाली ट्रिप (8 लोग)",
      text: "5 दिन दिल्ली से मनाली 8 लोगों और 8 बैग के लिए कौनसी गाड़ी सही रहेगी?",
    },
    {
      label: "OTP ट्रिप शीट क्या है?",
      text: "OTP ट्रिप शीट और 20% एडवांस पेमेंट कैसे काम करता है?",
    },
    {
      label: "कोटेशन की तुलना कैसे करें?",
      text: "Cab Offers में कोटेशन की तुलना, Shortlist और Request Tweak कैसे करें?",
    },
  ],
  hinglish: [
    {
      label: "Delhi → Jaipur (6 log)",
      text: "3 days Delhi se Jaipur via Agra 6 log budget 20000 mein kaunsi gaadi best hai?",
    },
    {
      label: "Manali Trip Banao",
      text: "5 din Delhi se Manali 8 log aur 8 bags ke saath trip draft banao",
    },
    {
      label: "OTP & Payment Kaise?",
      text: "OTP trip sheet aur 20% advance payment kaise kaam karta hai batao",
    },
    {
      label: "Partner Rate Card",
      text: "Partner rate card kya hota hai aur kiraya kaise calculate hota hai?",
    },
  ],
};

function engineBadgeLabel(engine?: ChatMessage["engine"]) {
  if (engine === "groq_live") return "Live Co-Pilot";
  if (engine === "gemini_live") return "Live Co-Pilot";
  return "Tripvahan Co-Pilot";
}

function renderFormattedLine(line: string, key: number) {
  // Simple safe **bold** renderer (no dangerouslySetInnerHTML)
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p key={key} className="leading-relaxed text-slate-200">
      {parts.map((part, idx) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={idx} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </p>
  );
}

const INITIAL_WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  engine: "structured_guide",
  content:
    "Hey! I'm your **Tripvahan Co-Pilot**. Tell me where you want to go in **English, हिंदी, or Hinglish** — I'll plan your route, pick the best cab for your budget, or help with bookings, OTP trip sheets, saved profile address, and fleet quotes.",
  quick_actions: [
    { label: "Explore Circuits", tab: "explore" },
    { label: "View Cab Offers", tab: "offers" },
    { label: "Open Bookings", tab: "bookings" },
  ],
};

export default function AiTripPlannerModal({
  isOpen,
  onClose,
  onTransferToForm,
  onNavigateTab,
  activeTripContext,
}: AiTripPlannerModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [language, setLanguage] = useState<AssistantLanguage>("auto");
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [expandedFleetIds, setExpandedFleetIds] = useState<Record<string, boolean>>({});
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      try {
        voicesRef.current = window.speechSynthesis.getVoices() || [];
      } catch {
        voicesRef.current = [];
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  const stopSpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    setSpeakingMsgId(null);
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore recognition stop errors
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopListening();
      stopSpeech();
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      stopListening();
      stopSpeech();
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  if (!isOpen) return null;

  const handleResetChat = () => {
    stopListening();
    stopSpeech();
    setMessages([INITIAL_WELCOME]);
    setInput("");
    setErrorMsg(null);
    setVoiceNote(null);
  };

  const handleToggleVoiceInput = () => {
    setVoiceNote(null);
    if (isListening) {
      stopListening();
      return;
    }
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote("Voice input is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    try {
      const rec = new SpeechRec();
      const langMeta = LANGUAGE_OPTIONS.find((l) => l.id === language) || LANGUAGE_OPTIONS[0];
      // Smart Auto mode: follow Devanagari if user previously typed Hindi, else en-IN
      const lastUserText = [...messages].reverse().find((m) => m.role === "user")?.content || "";
      const autoSpeechLang = /[\u0900-\u097F]/.test(lastUserText) ? "hi-IN" : "en-IN";
      rec.lang = language === "auto" ? autoSpeechLang : langMeta.speechLang;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      let baseText = input.trim();
      if (baseText) baseText += " ";

      rec.onstart = () => {
        setIsListening(true);
        setVoiceNote(
          language === "auto"
            ? `Listening (${rec.lang === "hi-IN" ? "हिंदी" : "EN / Hinglish"})...`
            : langMeta.hint
        );
      };
      rec.onresult = (event: any) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript || "";
        }
        setInput(`${baseText}${transcript}`.trim());
      };
      rec.onerror = (event: any) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (event?.error === "not-allowed" || event?.error === "service-not-allowed") {
          setVoiceNote("Microphone permission denied. Allow mic access in browser settings.");
        } else if (event?.error === "no-speech") {
          setVoiceNote(
            language === "hi"
              ? "कोई आवाज़ नहीं सुनी गई — माइक दबाकर फिर बोलें।"
              : "No speech heard — tap the mic and speak clearly."
          );
        } else {
          setVoiceNote("Could not hear clearly. Tap the mic and try again.");
        }
      };
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceNote("Unable to start voice recognition.");
    }
  };

  const handleSpeakMessage = (msg: ChatMessage) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setVoiceNote("Voice playback is not supported in this browser.");
      return;
    }
    if (speakingMsgId === msg.id) {
      stopSpeech();
      return;
    }
    stopSpeech();

    const cleanText = msg.content
      .replace(/\*\*/g, "")
      .replace(/`/g, "")
      .replace(/[#_>~|]/g, " ")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleanText) return;

    const hasDevanagari = /[\u0900-\u097F]/.test(cleanText);
    const targetLang = hasDevanagari || language === "hi" ? "hi-IN" : "en-IN";
    const voices = voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices() || [];
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ||
      voices[0];

    // Chunk into ~160 char sentences so Chrome doesn't cut off long replies
    const chunks = cleanText.match(/[^.?!।]+[.?!।]?/g)?.map((c) => c.trim()).filter(Boolean) || [cleanText];
    setSpeakingMsgId(msg.id);

    let idx = 0;
    const speakNext = () => {
      if (idx >= chunks.length) {
        setSpeakingMsgId(null);
        return;
      }
      const u = new SpeechSynthesisUtterance(chunks[idx++]);
      u.lang = matchedVoice?.lang || targetLang;
      if (matchedVoice) u.voice = matchedVoice;
      u.rate = 0.98;
      u.onend = () => speakNext();
      u.onerror = () => setSpeakingMsgId(null);
      window.speechSynthesis.speak(u);
    };
    speakNext();
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          language,
          history: nextHistory
            .filter((m) => m.id !== "welcome")
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
          active_trip_context: activeTripContext || undefined,
        }),
      });

      const raw = await res.text();
      let json: any = null;
      try {
        json = raw ? JSON.parse(raw) : null;
      } catch {
        throw new Error(`Assistant returned an unexpected response (HTTP ${res.status}).`);
      }

      if (!res.ok) {
        throw new Error(json?.error || `Assistant error (HTTP ${res.status}).`);
      }

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: String(json?.reply || "Here is what I found for your trip."),
        engine: json?.engine || "structured_guide",
        draft_plan: json?.draft_plan || null,
        fleet_comparison: Array.isArray(json?.fleet_comparison) ? json.fleet_comparison : null,
        quick_actions: Array.isArray(json?.quick_actions) ? json.quick_actions : [],
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to reach Tripvahan Assistant.");
    } finally {
      setLoading(false);
    }
  };

  const handleApplyDraft = (plan: TransferredAiPlan) => {
    onTransferToForm(plan);
    onClose();
  };

  const handleJump = (tab: AssistantTabTarget) => {
    if (onNavigateTab) {
      onNavigateTab(tab);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tripvahan-assistant-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-[#0B1220] rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-700/70"
      >
        {/* Colourful Dark Header */}
        <div className="bg-gradient-to-r from-[#0F172A] via-[#0C2F34] to-[#1E1B4B] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 via-cyan-400 to-indigo-500 p-[1.5px] shrink-0 shadow-lg shadow-emerald-500/20">
              <div className="w-full h-full rounded-[14px] bg-[#0B1220] flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-emerald-300" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="tripvahan-assistant-title"
                  className="text-sm sm:text-base font-bold tracking-tight truncate text-white"
                >
                  Tripvahan Co-Pilot
                </h2>
                <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Online
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Voice &amp; chat · English · हिंदी · Hinglish
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <label className="sr-only" htmlFor="assistant-lang-select">
              Language
            </label>
            <div className="relative flex items-center bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl px-2 py-1 text-[11px] font-medium text-white transition-colors">
              <Globe className="w-3 h-3 mr-1 shrink-0 text-cyan-300" />
              <select
                id="assistant-lang-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value as AssistantLanguage)}
                className="bg-transparent text-white text-[11px] font-semibold focus:outline-none cursor-pointer pr-1"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="text-slate-900 bg-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleResetChat}
              title="New chat"
              aria-label="New chat"
              className="px-2 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Colourful Dark Quick Starter Chips */}
        {messages.length <= 1 && (
          <div className="px-4 py-2.5 bg-[#0F172A] border-b border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
            {STARTER_PROMPTS_BY_LANG[language].map((chip, idx) => {
              const accents = [
                "border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/15",
                "border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/15",
                "border-amber-500/40 text-amber-200 hover:bg-amber-500/15",
                "border-indigo-500/40 text-indigo-200 hover:bg-indigo-500/15",
              ];
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => sendMessage(chip.text)}
                  disabled={loading}
                  className={`text-[11px] font-medium px-3 py-1.5 rounded-full bg-slate-900/80 border shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                    accents[idx % accents.length]
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable Dark Chat History */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gradient-to-b from-[#0B1220] to-[#0F172A]">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 flex items-center justify-center shrink-0 mt-0.5 shadow-md shadow-emerald-500/20">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div className={`max-w-[88%] space-y-2.5 ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 shadow-md ${
                      isUser
                        ? "bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 text-white rounded-tr-sm"
                        : "bg-[#131C31] border border-slate-700/70 text-slate-200 rounded-tl-sm"
                    }`}
                  >
                    {!isUser && msg.engine && (
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-cyan-300 mb-1">
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-emerald-300" />
                          <span>{engineBadgeLabel(msg.engine)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg)}
                          aria-label={speakingMsgId === msg.id ? "Stop voice playback" : "Read response aloud"}
                          title={speakingMsgId === msg.id ? "Stop speaking" : "Listen"}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-emerald-500/20 text-emerald-300 cursor-pointer transition-colors"
                        >
                          {speakingMsgId === msg.id ? (
                            <>
                              <VolumeX className="w-3 h-3 text-amber-300" />
                              <span className="text-amber-300">Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                    {isUser ? (
                      <p className="leading-relaxed">{msg.content}</p>
                    ) : (
                      msg.content.split("\n").map((line, i) =>
                        line.trim() ? renderFormattedLine(line, i) : <div key={i} className="h-1" />
                      )
                    )}
                  </div>

                  {/* Inline Draft Trip Card */}
                  {!isUser && msg.draft_plan && (
                    <div className="bg-[#131C31] rounded-2xl border border-emerald-500/40 p-3.5 shadow-lg space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          Trip Draft Ready
                        </span>
                        <span className="text-[10px] font-semibold bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded-full">
                          {msg.draft_plan.duration}
                        </span>
                      </div>
                      <div className="text-xs text-white font-semibold">
                        {msg.draft_plan.origin} → {msg.draft_plan.destination}
                        {msg.draft_plan.stops.length > 0 && (
                          <span className="block text-[11px] font-normal text-slate-400 mt-0.5">
                            Stops: {msg.draft_plan.stops.join(" → ")}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
                        <span>{msg.draft_plan.travellers_count} pax</span>
                        <span>·</span>
                        <span>{msg.draft_plan.luggage_bags} bags</span>
                        <span>·</span>
                        <span>~{msg.draft_plan.distance_km} km</span>
                        <span>·</span>
                        <span className="font-semibold text-cyan-300">
                          {msg.draft_plan.matched_vehicle_class}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyDraft(msg.draft_plan!)}
                        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Use This Trip Plan</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Clean Cab Recommendation */}
                  {!isUser && msg.fleet_comparison && msg.fleet_comparison.length > 0 && (() => {
                    const showAll = Boolean(expandedFleetIds[msg.id]);
                    const visibleOpts = showAll
                      ? msg.fleet_comparison
                      : [msg.fleet_comparison.find((f) => f.recommended) || msg.fleet_comparison[0]];
                    const otherCount = msg.fleet_comparison.length - 1;
                    return (
                      <div className="bg-[#131C31] rounded-2xl border border-slate-700/70 p-3 shadow-lg space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
                            <IndianRupee className="w-3.5 h-3.5 text-amber-300" />
                            <span>{showAll ? "All Cab Options" : "Best Cab for Your Trip"}</span>
                          </div>
                          {otherCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedFleetIds((prev) => ({ ...prev, [msg.id]: !showAll }))
                              }
                              className="text-[10px] font-semibold text-cyan-300 hover:underline cursor-pointer"
                            >
                              {showAll ? "Show best only" : `Compare all ${msg.fleet_comparison.length}`}
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {visibleOpts.map((opt) => (
                            <div
                              key={opt.tier}
                              className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                                opt.recommended
                                  ? "bg-emerald-500/10 border-emerald-400/40"
                                  : "bg-slate-900/60 border-slate-700/60"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-semibold text-white">
                                  <Car className="w-3.5 h-3.5 text-emerald-300" />
                                  <span>{opt.short_label}</span>
                                  {opt.recommended && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-emerald-400 text-slate-950">
                                      Best Match
                                    </span>
                                  )}
                                </div>
                                <div className="text-right">
                                  <span className="font-bold text-emerald-300">
                                    ₹{opt.total_estimate.toLocaleString("en-IN")}
                                  </span>
                                  <span className="text-[10px] text-slate-400 ml-1">
                                    (₹{opt.per_person.toLocaleString("en-IN")}/person)
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                                <span>
                                  Up to {opt.max_pax} seats · {opt.max_bags} bags · ₹{opt.rate_per_km}/km
                                </span>
                                {opt.within_budget !== null && (
                                  <span
                                    className={`font-semibold px-1.5 py-0.5 rounded-full ${
                                      opt.within_budget
                                        ? "bg-emerald-500/20 text-emerald-300"
                                        : "bg-amber-500/20 text-amber-300"
                                    }`}
                                  >
                                    {opt.within_budget ? "Within Budget" : "Over Budget"}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Inline Quick Navigation Actions */}
                  {!isUser && msg.quick_actions && msg.quick_actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.quick_actions.map((action) => (
                        <button
                          key={`${msg.id}-${action.tab}-${action.label}`}
                          type="button"
                          onClick={() => handleJump(action.tab)}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-800/90 border border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/20 flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Compass className="w-3 h-3" />
                          <span>{action.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-xl bg-slate-700 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 flex items-center justify-center">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <span className="bg-[#131C31] border border-slate-700/70 px-3 py-2 rounded-2xl animate-pulse">
                Checking routes, rates &amp; best cab...
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Dark Input Footer with Glowing Voice Mic */}
        <div className="bg-[#0F172A] border-t border-slate-800 shrink-0">
          {voiceNote && (
            <div className="px-4 pt-2.5 text-[11px] font-medium text-emerald-300 flex items-center justify-between gap-2">
              <span className={isListening ? "animate-pulse" : ""}>{voiceNote}</span>
              <button
                type="button"
                onClick={() => setVoiceNote(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Dismiss voice note"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              stopListening();
              sendMessage();
            }}
            className="p-3 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleToggleVoiceInput}
              disabled={loading}
              aria-label={isListening ? "Stop voice input" : "Start voice input"}
              title={isListening ? "Stop listening" : "Speak in English, Hindi, or Hinglish"}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:opacity-50 ${
                isListening
                  ? "bg-rose-500 border-rose-400 text-white shadow-lg shadow-rose-500/40 ring-4 ring-rose-500/25 animate-pulse"
                  : "bg-slate-800 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === "hi"
                  ? "बोलें या लिखें — ट्रिप प्लान, किराया या ऐप मदद..."
                  : language === "hinglish"
                  ? "Bolo ya likho — trip plan, kiraya ya app help..."
                  : "Type or speak in English, हिंदी, or Hinglish..."
              }
              maxLength={1000}
              className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-slate-700 bg-[#131C31] text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-all"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
