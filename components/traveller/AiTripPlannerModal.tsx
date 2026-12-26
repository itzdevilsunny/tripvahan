"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  X,
  RotateCcw,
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
  if (engine === "groq_live") return "Tripvahan Desk";
  if (engine === "gemini_live") return "Tripvahan Desk";
  return "Tripvahan Desk";
}

function renderFormattedLine(line: string, key: number) {
  // Simple safe **bold** renderer (no dangerouslySetInnerHTML)
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p key={key} className="leading-relaxed text-[#1E293B]">
      {parts.map((part, idx) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={idx} className="font-semibold text-[#0F172A]">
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
    "Namaste! Welcome to **Tripvahan Desk**. Tell us your route in **English, हिंदी, or Hinglish** — we'll plan your trip, recommend the right cab for your budget, or help with bookings, OTP trip sheets, saved address, and fleet quotes.",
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
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tripvahan-desk-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-3xl sm:rounded-2xl max-w-2xl w-full h-[88vh] sm:h-[640px] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-[#E2E8F0]"
      >
        {/* Clean Branded Header — Tripvahan Logo (Zero sparkles, zero neon glow) */}
        <div className="bg-[#075E54] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0 border-b border-[#064e46]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white text-[#075E54] flex items-center justify-center shrink-0 shadow-xs">
              <Car className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="tripvahan-desk-title"
                  className="text-sm sm:text-[15px] font-bold tracking-tight truncate text-white"
                >
                  Tripvahan Desk
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/15 text-emerald-50">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                  Online
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/90 truncate">
                Travel planner &amp; support · English · हिंदी · Hinglish
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <label className="sr-only" htmlFor="assistant-lang-select">
              Language
            </label>
            <div className="relative flex items-center bg-white/12 hover:bg-white/20 rounded-lg px-2 py-1 text-[11px] font-medium text-white transition-colors">
              <Globe className="w-3 h-3 mr-1 shrink-0 text-emerald-100" />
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
              title="New conversation"
              aria-label="New conversation"
              className="px-2 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Topic Shortcuts */}
        {messages.length <= 1 && (
          <div className="px-4 py-2.5 bg-white border-b border-[#E5EAF0] flex items-center gap-2 overflow-x-auto shrink-0">
            {STARTER_PROMPTS_BY_LANG[language].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => sendMessage(chip.text)}
                disabled={loading}
                className="text-[11px] font-medium px-3 py-1.5 rounded-full bg-[#F6F7F9] border border-[#E5EAF0] text-[#172B2A] hover:bg-[#DDF7ED]/60 hover:border-[#075E54]/40 hover:text-[#075E54] shrink-0 transition-colors cursor-pointer disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {/* Clean Travel Desk Chat Area (WhatsApp/Intercom-style template) */}
        <div
          className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F1F5F4]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(7, 94, 84, 0.045) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        >
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-lg bg-[#075E54] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                    <Car className="w-3.5 h-3.5" />
                  </div>
                )}

                <div className={`max-w-[86%] space-y-2 ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ${
                      isUser
                        ? "bg-[#075E54] text-white rounded-tr-sm"
                        : "bg-white border border-[#E2E8F0] text-[#1E293B] rounded-tl-sm"
                    }`}
                  >
                    {!isUser && msg.engine && (
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#075E54] pb-1 border-b border-slate-100">
                        <span>{engineBadgeLabel(msg.engine)}</span>
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg)}
                          aria-label={speakingMsgId === msg.id ? "Stop voice playback" : "Read response aloud"}
                          title={speakingMsgId === msg.id ? "Stop speaking" : "Listen"}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#F1F5F4] hover:bg-[#DDF7ED] text-[#075E54] cursor-pointer transition-colors"
                        >
                          {speakingMsgId === msg.id ? (
                            <>
                              <VolumeX className="w-3 h-3 text-red-600" />
                              <span className="text-red-600">Stop</span>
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
                    <div className="bg-white rounded-2xl border border-[#075E54]/25 p-3.5 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#075E54] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          Trip Draft Ready
                        </span>
                        <span className="text-[10px] font-semibold bg-[#DDF7ED] text-[#075E54] px-2 py-0.5 rounded-full">
                          {msg.draft_plan.duration}
                        </span>
                      </div>
                      <div className="text-xs text-[#0F172A] font-semibold">
                        {msg.draft_plan.origin} → {msg.draft_plan.destination}
                        {msg.draft_plan.stops.length > 0 && (
                          <span className="block text-[11px] font-normal text-[#64748B] mt-0.5">
                            Stops: {msg.draft_plan.stops.join(" → ")}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] text-[#475569]">
                        <span>{msg.draft_plan.travellers_count} pax</span>
                        <span>·</span>
                        <span>{msg.draft_plan.luggage_bags} bags</span>
                        <span>·</span>
                        <span>~{msg.draft_plan.distance_km} km</span>
                        <span>·</span>
                        <span className="font-semibold text-[#075E54]">
                          {msg.draft_plan.matched_vehicle_class}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyDraft(msg.draft_plan!)}
                        className="w-full py-2.5 px-3 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
                      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3 shadow-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] font-bold text-[#0F172A] flex items-center gap-1.5">
                            <IndianRupee className="w-3.5 h-3.5 text-[#075E54]" />
                            <span>{showAll ? "All Cab Options" : "Recommended Cab"}</span>
                          </div>
                          {otherCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedFleetIds((prev) => ({ ...prev, [msg.id]: !showAll }))
                              }
                              className="text-[10px] font-semibold text-[#075E54] hover:underline cursor-pointer"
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
                                  ? "bg-[#F0FAF6] border-[#075E54]/30"
                                  : "bg-[#F8FAFC] border-[#E2E8F0]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                                  <Car className="w-3.5 h-3.5 text-[#075E54]" />
                                  <span>{opt.short_label}</span>
                                  {opt.recommended && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#075E54] text-white">
                                      Best Match
                                    </span>
                                  )}
                                </div>
                                <div className="text-right">
                                  <span className="font-bold text-[#075E54]">
                                    ₹{opt.total_estimate.toLocaleString("en-IN")}
                                  </span>
                                  <span className="text-[10px] text-[#64748B] ml-1">
                                    (₹{opt.per_person.toLocaleString("en-IN")}/pax)
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#64748B]">
                                <span>
                                  Up to {opt.max_pax} seats · {opt.max_bags} bags · ₹{opt.rate_per_km}/km
                                </span>
                                {opt.within_budget !== null && (
                                  <span
                                    className={`font-semibold px-1.5 py-0.5 rounded-full ${
                                      opt.within_budget
                                        ? "bg-[#DDF7ED] text-[#075E54]"
                                        : "bg-amber-100 text-amber-800"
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
                          className="text-[11px] font-semibold px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-[#075E54] hover:bg-[#DDF7ED]/70 hover:border-[#075E54]/30 flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Compass className="w-3 h-3" />
                          <span>{action.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-lg bg-slate-200 text-[#172B2A] flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <div className="w-7 h-7 rounded-lg bg-[#075E54] text-white flex items-center justify-center">
                <Car className="w-3.5 h-3.5" />
              </div>
              <span className="bg-white border border-[#E2E8F0] px-3 py-2 rounded-2xl shadow-xs">
                Checking routes &amp; partner rates...
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Clean Composer Footer */}
        <div className="bg-white border-t border-[#E5EAF0] shrink-0">
          {voiceNote && (
            <div className="px-4 pt-2 text-[11px] font-medium text-[#075E54] flex items-center justify-between gap-2">
              <span className={isListening ? "animate-pulse" : ""}>{voiceNote}</span>
              <button
                type="button"
                onClick={() => setVoiceNote(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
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
                  ? "bg-red-600 border-red-600 text-white animate-pulse"
                  : "bg-[#F6F7F9] border-[#E2E8F0] text-[#075E54] hover:bg-[#DDF7ED]/70"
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
              className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F6F7F9] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#075E54]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="px-4 py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors"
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
