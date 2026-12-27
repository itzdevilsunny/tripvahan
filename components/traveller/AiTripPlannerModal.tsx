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
  Maximize2,
  Minimize2,
  Copy,
  Check,
  CloudSun,
  Fuel,
  Share2,
  Download,
  Pencil,
  ArrowDown,
  Search,
  Pin,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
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
  createdAt?: string;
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
  // Render standalone Google Maps links as clean clickable buttons
  const trimmed = line.trim();
  if (/^https:\/\/www\.google\.com\/maps\S*$/i.test(trimmed)) {
    return (
      <a
        key={key}
        href={trimmed}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 mt-1 px-3 py-1.5 rounded-lg bg-[#00A884] hover:bg-[#029676] text-[#0B141A] text-[11px] font-bold transition-colors"
      >
        <MapPin className="w-3.5 h-3.5" />
        Open in Google Maps ↗
      </a>
    );
  }
  // Simple safe **bold** renderer (no dangerouslySetInnerHTML)
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p key={key} className="leading-relaxed text-[#E9EDEF]">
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
    "Namaste! Welcome to **Tripvahan Desk**. Tell us your route in **English, हिंदी, or Hinglish** — we'll plan your trip, recommend the right cab for your budget, or help with bookings, OTP trip sheets, saved address, and fleet quotes.",
  quick_actions: [
    { label: "Explore Circuits", tab: "explore" },
    { label: "View Cab Offers", tab: "offers" },
    { label: "Open Bookings", tab: "bookings" },
  ],
};

const DESK_HISTORY_KEY = "tripvahan_desk_history_v1";

const FOLLOW_UP_CHIPS: Record<AssistantLanguage, string[]> = {
  auto: ["Compare SUV vs Tempo", "How does 250 km/day limit work?", "How to add live pickup address?"],
  en: ["Compare SUV vs Tempo", "Explain 20% advance & balance", "How does OTP Trip Sheet work?"],
  hi: ["SUV और Tempo की तुलना करें", "250 किमी/दिन नियम क्या है?", "सुरक्षा और SOS कैसे काम करता है?"],
  hinglish: ["SUV ya Tempo kaunsi best hai?", "20% advance aur OTP kaise?", "Saved address kaise add kare?"],
};

export default function AiTripPlannerModal({
  isOpen,
  onClose,
  onTransferToForm,
  onNavigateTab,
  activeTripContext,
}: AiTripPlannerModalProps) {
  const { profile } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [language, setLanguage] = useState<AssistantLanguage>("auto");
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [muteAutoSpeak, setMuteAutoSpeak] = useState<boolean>(false);
  const [showContextBanner, setShowContextBanner] = useState<boolean>(true);
  const [expandedFleetIds, setExpandedFleetIds] = useState<Record<string, boolean>>({});
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showJumpLatest, setShowJumpLatest] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, "up" | "down">>({});
  const [largeFont, setLargeFont] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-focus composer on open + Esc to close cleanly
  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  // #1 Restore persisted conversation history on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DESK_HISTORY_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        setMessages(parsed.slice(-30));
      }
    } catch {
      // ignore corrupted history
    }
  }, []);

  // #1 Persist conversation history whenever messages update
  useEffect(() => {
    try {
      if (messages.length > 1) {
        window.localStorage.setItem(DESK_HISTORY_KEY, JSON.stringify(messages.slice(-30)));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [messages]);

  const handleCopyReply = (msg: ChatMessage) => {
    const clean = msg.content.replace(/\*\*/g, "").trim();
    if (!clean) return;
    navigator.clipboard?.writeText(clean).catch(() => {});
    setCopiedMsgId(msg.id);
    setTimeout(() => setCopiedMsgId((prev) => (prev === msg.id ? null : prev)), 2000);
  };
  const [autoVoice, setAutoVoice] = useState<boolean>(true);
  const recognitionRef = useRef<any>(null);
  const voiceTranscriptRef = useRef<string>("");
  const lastInputWasVoiceRef = useRef<boolean>(false);
  const sendMessageRef = useRef<(text?: string) => void>(() => {});
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    width: number;
    height: number;
  } | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isExpanded) return;
    if ((e.target as HTMLElement).closest("button, select, input, a")) return;
    const panel = panelRef.current;
    if (!panel || window.innerWidth < 640) return;
    const rect = panel.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
      width: rect.width,
      height: rect.height,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const nextX = d.origX + (e.clientX - d.startX);
    const nextY = d.origY + (e.clientY - d.startY);
    const maxX = Math.max(8, window.innerWidth - d.width - 8);
    const maxY = Math.max(8, window.innerHeight - d.height - 8);
    setDragPos({
      x: Math.min(Math.max(8, nextX), maxX),
      y: Math.min(Math.max(8, nextY), maxY),
    });
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore release error
      }
    }
  };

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
    try {
      window.localStorage.removeItem(DESK_HISTORY_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleVoiceInput = () => {
    setVoiceNote(null);
    stopSpeech(); // Interrupt active TTS immediately for continuous voice chat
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
      voiceTranscriptRef.current = "";
      lastInputWasVoiceRef.current = true;

      rec.onstart = () => {
        setIsListening(true);
        setVoiceNote(
          language === "auto"
            ? `Listening (${rec.lang === "hi-IN" ? "हिंदी" : "EN / Hinglish"})${autoVoice ? " · auto-send ON" : ""}...`
            : `${langMeta.hint}${autoVoice ? " · auto-send ON" : ""}`
        );
      };
      rec.onresult = (event: any) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript || "";
        }
        const combined = `${baseText}${transcript}`.trim();
        voiceTranscriptRef.current = combined;
        setInput(combined);
      };
      rec.onerror = (event: any) => {
        setIsListening(false);
        recognitionRef.current = null;
        voiceTranscriptRef.current = "";
        lastInputWasVoiceRef.current = false;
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
        const spoken = voiceTranscriptRef.current.trim();
        voiceTranscriptRef.current = "";
        if (autoVoice && spoken.length >= 2) {
          setVoiceNote(
            /[\u0900-\u097F]/.test(spoken)
              ? "Auto-sending your voice message..."
              : "Sending your voice message..."
          );
          sendMessageRef.current(spoken);
        }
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
      u.rate = speechRate;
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
    setLastFailedPrompt(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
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
        createdAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      };
      const shouldSpeak = autoVoice && !muteAutoSpeak && lastInputWasVoiceRef.current;
      lastInputWasVoiceRef.current = false;
      setMessages((prev) => [...prev, assistantMsg]);
      if (shouldSpeak) {
        setTimeout(() => handleSpeakMessage(assistantMsg), 150);
      }
    } catch (err: any) {
      lastInputWasVoiceRef.current = false;
      setLastFailedPrompt(trimmed);
      setErrorMsg(err?.message || "Unable to reach Tripvahan Assistant.");
    } finally {
      setLoading(false);
    }
  };
  sendMessageRef.current = sendMessage;

  const handleDownloadTxt = () => {
    const lines = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => `${m.role === "user" ? "YOU" : "TRIPVAHAN DESK"}:\n${m.content.replace(/\*\*/g, "")}\n`);
    const content = lines.length > 0
      ? `Tripvahan Desk — Offline Trip Notes\nExported: ${new Date().toLocaleString("en-IN")}\n\n${lines.join("\n")}`
      : "Tripvahan Desk — No messages yet.";
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tripvahan-desk-notes-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const SLASH_COMMANDS = [
    { cmd: "/weather", desc: "Live Open-Meteo route weather", prompt: "What is the weather along Delhi to Manali?" },
    { cmd: "/fuel", desc: "Highway Fuel / CNG / EV stops", prompt: "How to find CNG and EV stops on my route?" },
    { cmd: "/budget", desc: "Compare cab budgets", prompt: "Compare SUV vs Tempo for 6 pax 3 days" },
    { cmd: "/hotel", desc: "Nearby budget hotels on Maps", prompt: "Suggest budget hotels near Jaipur under 1500 for 4 people" },
    { cmd: "/gst", desc: "Download GST Invoice PDF", prompt: "How do I download GST invoice PDF?" },
    { cmd: "/sos", desc: "Family Safety & SOS", prompt: "How does Safety and SOS work?" },
  ];

  const handleShareChatWhatsApp = () => {
    const summary = messages
      .filter((m) => m.id !== "welcome")
      .slice(-6)
      .map((m) => `${m.role === "user" ? "Q" : "Desk"}: ${m.content.replace(/\*\*/g, "").slice(0, 260)}`)
      .join("\n\n");
    const text = summary
      ? `Tripvahan Desk Summary\n\n${summary}`
      : "Tripvahan — Outstation Group Travel & Verified Yellow-Plate Cab Marketplace";
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const handleLiveWeatherCheck = async (originCity: string, destCity: string, stopsList: string[] = []) => {
    setLoading(true);
    try {
      const places = [originCity, ...stopsList.slice(0, 2), destCity].filter(Boolean).join(",");
      const res = await fetch(`/api/route-weather?places=${encodeURIComponent(places)}`);
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.waypoints)) {
        setMessages((prev) => [
          ...prev,
          { id: `w_${Date.now()}`, role: "assistant", content: json.error || "Live weather unavailable right now." },
        ]);
        return;
      }
      const lines = json.waypoints.map(
        (w: any) => `- **${w.place}**: ${w.temperatureC}°C, ${w.condition}, Wind ${w.windSpeedKmh} km/h — ${w.advisory}`
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `w_${Date.now()}`,
          role: "assistant",
          content: `Live route weather (**Open-Meteo**):\n${lines.join("\n")}`,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `w_${Date.now()}`, role: "assistant", content: "Unable to reach Open-Meteo weather right now." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleLiveFuelCheck = async (originCity: string, destCity: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/route-fuel-stops?origin=${encodeURIComponent(originCity)}&destination=${encodeURIComponent(destCity)}&type=all`
      );
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.stops)) {
        setMessages((prev) => [
          ...prev,
          { id: `f_${Date.now()}`, role: "assistant", content: json.error || "Fuel/CNG/EV lookup unavailable right now." },
        ]);
        return;
      }
      if (json.stops.length === 0) {
        setMessages((prev) => [
          ...prev,
          { id: `f_${Date.now()}`, role: "assistant", content: `No mapped Fuel/CNG/EV stops found near the midpoint of **${originCity} → ${destCity}**.` },
        ]);
        return;
      }
      const lines = json.stops.slice(0, 6).map(
        (s: any) => `- **${s.name}** (${String(s.kind).toUpperCase()}) — ${s.mapsUrl}`
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `f_${Date.now()}`,
          role: "assistant",
          content: `Live Highway Fuel / CNG / EV stops (**${originCity} → ${destCity}**):\n${lines.join("\n")}`,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `f_${Date.now()}`, role: "assistant", content: "Unable to reach OpenStreetMap Overpass right now." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const roleChips =
    profile?.role === "operator"
      ? [
          { label: "Empty-Leg Matches", text: "How do empty leg return matches work?" },
          { label: "Win-Rate Tips", text: "Explain quote win rate analytics" },
          { label: "Odometer Photos", text: "How to upload odometer photos in trip sheet?" },
        ]
      : profile?.role === "admin"
      ? [
          { label: "Compliance & Expiry", text: "How does operator document verification work?" },
          { label: "GST Invoices", text: "How are sequential GST invoice PDFs generated?" },
          { label: "Live GPS Check", text: "How does live driver GPS tracking work?" },
        ]
      : STARTER_PROMPTS_BY_LANG[language];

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
    <>
      {isExpanded && (
        <div
          aria-hidden="true"
          onClick={() => setIsExpanded(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]"
        />
      )}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={isExpanded ? "true" : "false"}
        aria-labelledby="tripvahan-desk-title"
        style={
          !isExpanded && dragPos
            ? { left: `${dragPos.x}px`, top: `${dragPos.y}px`, right: "auto", bottom: "auto" }
            : undefined
        }
        className={`fixed z-50 bg-[#0B141A] flex flex-col overflow-hidden shadow-2xl border border-[#2A3942] transition-[width,height,border-radius] duration-200 ${
          isExpanded
            ? "inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 top-4 sm:top-1/2 sm:-translate-y-1/2 sm:w-[min(92vw,860px)] h-[calc(100vh-32px)] sm:h-[min(86vh,760px)] rounded-2xl"
            : "bottom-0 right-0 sm:bottom-5 sm:right-5 w-full sm:w-[400px] h-[85vh] sm:h-[580px] sm:max-h-[calc(100vh-40px)] rounded-t-3xl sm:rounded-2xl"
        }`}
      >
      {/* Draggable Matte Dark Header — Tripvahan Brand Logo */}
      <div
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        title="Drag header to move window"
        className="bg-[#202C33] text-[#E9EDEF] px-3.5 py-3 flex items-center justify-between gap-2.5 shrink-0 border-b border-[#2A3942] sm:cursor-grab sm:active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[#075E54] text-white flex items-center justify-center shrink-0">
            <Car className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2
                id="tripvahan-desk-title"
                className="text-sm font-semibold tracking-tight truncate text-[#E9EDEF]"
              >
                Tripvahan Desk
              </h2>
              <span className="w-2 h-2 rounded-full bg-[#00A884] shrink-0" title="Online" />
            </div>
            <p className="text-[10px] text-[#8696A0] truncate">
              EN · हिंदी · Hinglish · Drag to move
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <label className="sr-only" htmlFor="assistant-lang-select">
            Language
          </label>
          <div className="relative flex items-center bg-[#2A3942] hover:bg-[#374751] rounded-lg px-2 py-1 text-[11px] font-medium text-[#E9EDEF] transition-colors">
            <Globe className="w-3 h-3 mr-1 shrink-0 text-[#00A884]" />
            <select
              id="assistant-lang-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value as AssistantLanguage)}
              className="bg-transparent text-[#E9EDEF] text-[11px] font-semibold focus:outline-none cursor-pointer pr-0.5"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="text-[#E9EDEF] bg-[#202C33]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsExpanded((prev) => !prev);
              setDragPos(null);
            }}
            title={isExpanded ? "Compact floating window" : "Open on big screen"}
            aria-label={isExpanded ? "Exit big screen" : "Open on big screen"}
            className="hidden sm:flex w-7 h-7 rounded-lg bg-[#2A3942] hover:bg-[#374751] text-[#AEBAC1] hover:text-white items-center justify-center cursor-pointer transition-colors"
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSearch((s) => !s);
              if (showSearch) setSearchQuery("");
            }}
            title="Search conversation"
            aria-label="Search conversation"
            className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              showSearch
                ? "bg-[#00A884] text-[#0B141A]"
                : "bg-[#2A3942] hover:bg-[#374751] text-[#AEBAC1] hover:text-white"
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setLargeFont((v) => !v)}
            title={largeFont ? "Standard text size" : "Larger text size"}
            aria-label="Toggle text size"
            className={`w-7 h-7 rounded-lg text-[10px] font-bold flex items-center justify-center cursor-pointer transition-colors ${
              largeFont
                ? "bg-[#00A884] text-[#0B141A]"
                : "bg-[#2A3942] hover:bg-[#374751] text-[#AEBAC1] hover:text-white"
            }`}
          >
            {largeFont ? "A-" : "A+"}
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            title="Download offline .txt notes"
            aria-label="Download offline notes"
            className="w-7 h-7 rounded-lg bg-[#2A3942] hover:bg-[#374751] text-[#AEBAC1] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleShareChatWhatsApp}
            title="Share chat summary on WhatsApp"
            aria-label="Share chat summary on WhatsApp"
            className="w-7 h-7 rounded-lg bg-[#2A3942] hover:bg-[#374751] text-[#AEBAC1] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetChat}
            title="New conversation"
            aria-label="New conversation"
            className="w-7 h-7 rounded-lg bg-[#2A3942] hover:bg-[#374751] text-[#AEBAC1] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-full hover:bg-[#2A3942] flex items-center justify-center text-[#AEBAC1] hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* In-Chat Search Bar */}
      {showSearch && (
        <div className="px-3 py-1.5 bg-[#111B21] border-b border-[#222D34] flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-[#8696A0] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages, routes, fares..."
            className="flex-1 bg-transparent text-[11px] text-[#E9EDEF] placeholder:text-[#8696A0] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-[10px] text-[#00A884] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Pinned Replies Strip */}
      {pinnedIds.length > 0 && (
        <div className="px-3 py-1.5 bg-[#0B141A] border-b border-[#222D34] text-[10px] text-[#AEBAC1] flex items-center justify-between gap-2 shrink-0">
          <span className="truncate inline-flex items-center gap-1">
            <Pin className="w-3 h-3 text-[#00A884] shrink-0" />
            <span>
              <strong>{pinnedIds.length} pinned:</strong>{" "}
              {messages.find((m) => m.id === pinnedIds[pinnedIds.length - 1])?.content.replace(/\*\*/g, "").slice(0, 64)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setPinnedIds([])}
            className="text-[#8696A0] hover:text-white cursor-pointer shrink-0"
          >
            Clear
          </button>
        </div>
      )}

      {/* Time-of-Day Personalized Greeting Strip */}
      {messages.length <= 1 && (
        <div className="px-3.5 pt-2 bg-[#111B21] text-[11px] text-[#AEBAC1] shrink-0">
          {(() => {
            const hr = new Date().getHours();
            const greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
            const first = profile?.full_name?.split(" ")[0];
            return `${greet}${first ? `, ${first}` : ""} — how can we help plan your trip?`;
          })()}
        </div>
      )}

      {/* Pinned Active Trip Context Banner */}
      {showContextBanner && activeTripContext && (activeTripContext.origin || activeTripContext.destination) && (
        <div className="px-3 py-1.5 bg-[#0B141A] border-b border-[#222D34] flex items-center justify-between gap-2 text-[10px] text-[#AEBAC1] shrink-0">
          <span className="truncate">
            Active Trip: <strong className="text-[#00A884]">{activeTripContext.origin || "?"} → {activeTripContext.destination || "?"}</strong>
            {activeTripContext.travellers_count ? ` · ${activeTripContext.travellers_count} pax` : ""}
            {activeTripContext.duration ? ` · ${activeTripContext.duration}` : ""}
          </span>
          <button
            type="button"
            onClick={() => setShowContextBanner(false)}
            className="text-[#8696A0] hover:text-white cursor-pointer"
            aria-label="Dismiss active trip context"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Topic Shortcuts — Role-Aware (Traveller / Partner / Admin) */}
      {messages.length <= 1 && (
        <div className="px-3 py-2 bg-[#111B21] border-b border-[#222D34] flex flex-wrap items-center gap-1.5 shrink-0">
          {roleChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => sendMessage(chip.text)}
              disabled={loading}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#202C33] border border-[#2A3942] text-[#D1D7DB] hover:bg-[#005C4B] hover:border-[#00A884]/50 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* Matte Dark Chat Area */}
      <div
        ref={chatBodyRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowJumpLatest(distFromBottom > 140);
        }}
        className="relative flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#0B141A]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      >
        {messages
          .filter((m) =>
            !searchQuery.trim()
              ? true
              : m.content.toLowerCase().includes(searchQuery.trim().toLowerCase())
          )
          .map((msg) => {
          const isUser = msg.role === "user";
          const isPinned = pinnedIds.includes(msg.id);
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2 ${isUser ? "justify-end" : "justify-start"}`}
            >
              {!isUser && (
                <div className="w-6 h-6 rounded-full bg-[#075E54] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Car className="w-3 h-3" />
                </div>
              )}

              <div className={`max-w-[85%] space-y-2 ${isUser ? "items-end" : "items-start"}`}>
                <div
                  className={`rounded-2xl px-3 py-2 ${largeFont ? "text-sm" : "text-xs"} space-y-1 shadow-xs ${
                    isUser
                      ? "bg-[#005C4B] text-[#E9EDEF] rounded-tr-sm"
                      : "bg-[#202C33] border border-[#2A3942] text-[#E9EDEF] rounded-tl-sm"
                  }`}
                >
                  {!isUser && msg.engine && (
                    <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-[#00A884] pb-0.5">
                      <span>{engineBadgeLabel(msg.engine)}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyReply(msg)}
                          aria-label="Copy message"
                          title="Copy reply"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2A3942] hover:bg-[#374751] text-[#D1D7DB] cursor-pointer transition-colors"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#00A884]" />
                              <span className="text-[#00A884]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[#AEBAC1]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg)}
                          aria-label={speakingMsgId === msg.id ? "Stop voice playback" : "Read response aloud"}
                          title={speakingMsgId === msg.id ? "Stop speaking" : "Listen"}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2A3942] hover:bg-[#374751] text-[#D1D7DB] cursor-pointer transition-colors"
                        >
                          {speakingMsgId === msg.id ? (
                            <>
                              <VolumeX className="w-3 h-3 text-rose-400" />
                              <span className="text-rose-400">Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3 text-[#00A884]" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                  {isUser ? (
                    <div className="space-y-1">
                      <p className="leading-relaxed">{msg.content}</p>
                      <button
                        type="button"
                        onClick={() => setInput(msg.content)}
                        title="Edit & resend"
                        className="inline-flex items-center gap-1 text-[10px] text-[#AEBAC1] hover:text-white cursor-pointer"
                      >
                        <Pencil className="w-2.5 h-2.5" /> Edit
                      </button>
                    </div>
                  ) : (
                    msg.content.split("\n").map((line, i) =>
                      line.trim() ? renderFormattedLine(line, i) : <div key={i} className="h-1" />
                    )
                  )}
                </div>

                {/* Reply Rewrite Pills + Pin + Feedback + Timestamp */}
                {!isUser && msg.id !== "welcome" && !loading && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => sendMessage(`Summarize this in 2 short bullet points: ${msg.content.slice(0, 260)}`)}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-[#111B21] border border-[#2A3942] text-[#8696A0] hover:border-[#00A884] hover:text-[#00A884] cursor-pointer"
                    >
                      Shorter
                    </button>
                    <button
                      type="button"
                      onClick={() => sendMessage(`Translate this into simple Hindi: ${msg.content.slice(0, 260)}`)}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-[#111B21] border border-[#2A3942] text-[#8696A0] hover:border-[#00A884] hover:text-[#00A884] cursor-pointer"
                    >
                      हिंदी
                    </button>
                    <button
                      type="button"
                      onClick={() => sendMessage(`Explain this in easy Hinglish: ${msg.content.slice(0, 260)}`)}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-[#111B21] border border-[#2A3942] text-[#8696A0] hover:border-[#00A884] hover:text-[#00A884] cursor-pointer"
                    >
                      Hinglish
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPinnedIds((prev) =>
                          prev.includes(msg.id)
                            ? prev.filter((id) => id !== msg.id)
                            : [...prev, msg.id]
                        )
                      }
                      title={isPinned ? "Unpin reply" : "Pin reply"}
                      className={`p-1 rounded-full border cursor-pointer ${
                        isPinned
                          ? "bg-[#00A884]/20 border-[#00A884] text-[#00A884]"
                          : "bg-[#111B21] border-[#2A3942] text-[#8696A0] hover:text-white"
                      }`}
                    >
                      <Pin className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedbackMap((prev) => ({ ...prev, [msg.id]: "up" }))}
                      title="Helpful"
                      className={`p-1 rounded-full border cursor-pointer ${
                        feedbackMap[msg.id] === "up"
                          ? "bg-emerald-900/50 border-emerald-500 text-emerald-300"
                          : "bg-[#111B21] border-[#2A3942] text-[#8696A0] hover:text-white"
                      }`}
                    >
                      <ThumbsUp className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedbackMap((prev) => ({ ...prev, [msg.id]: "down" }))}
                      title="Not helpful"
                      className={`p-1 rounded-full border cursor-pointer ${
                        feedbackMap[msg.id] === "down"
                          ? "bg-rose-900/50 border-rose-500 text-rose-300"
                          : "bg-[#111B21] border-[#2A3942] text-[#8696A0] hover:text-white"
                      }`}
                    >
                      <ThumbsDown className="w-2.5 h-2.5" />
                    </button>
                    {msg.createdAt && (
                      <span className="text-[9px] text-[#667781] ml-1">{msg.createdAt}</span>
                    )}
                    {feedbackMap[msg.id] === "down" && onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => handleJump("bookings")}
                        className="text-[10px] text-[#00A884] hover:underline font-semibold cursor-pointer ml-1"
                      >
                        Open Bookings / Support →
                      </button>
                    )}
                  </div>
                )}

                {/* Inline Draft Trip Card */}
                {!isUser && msg.draft_plan && (
                  <div className="bg-[#202C33] rounded-2xl border border-[#00A884]/35 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#00A884] flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        Trip Draft Ready
                      </span>
                      <span className="text-[10px] font-medium bg-[#005C4B] text-[#E9EDEF] px-2 py-0.5 rounded-full">
                        {msg.draft_plan.duration}
                      </span>
                    </div>
                    <div className="text-xs text-white font-semibold">
                      {msg.draft_plan.origin} → {msg.draft_plan.destination}
                      {msg.draft_plan.stops.length > 0 && (
                        <span className="block text-[11px] font-normal text-[#8696A0] mt-0.5">
                          Stops: {msg.draft_plan.stops.join(" → ")}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] text-[#AEBAC1]">
                      <span>{msg.draft_plan.travellers_count} pax</span>
                      <span>·</span>
                      <span>{msg.draft_plan.luggage_bags} bags</span>
                      <span>·</span>
                      <span>~{msg.draft_plan.distance_km} km</span>
                      <span>·</span>
                      <span className="font-semibold text-[#00A884]">
                        {msg.draft_plan.matched_vehicle_class}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyDraft(msg.draft_plan!)}
                      className="w-full py-2 px-3 rounded-xl bg-[#00A884] hover:bg-[#029676] text-[#0B141A] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Use This Trip Plan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleLiveWeatherCheck(
                            msg.draft_plan!.origin,
                            msg.draft_plan!.destination,
                            msg.draft_plan!.stops
                          )
                        }
                        className="py-1.5 px-2 rounded-lg bg-[#111B21] hover:bg-[#2A3942] border border-[#2A3942] text-[10px] font-semibold text-[#E9EDEF] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CloudSun className="w-3 h-3 text-[#00A884]" /> Weather
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleLiveFuelCheck(msg.draft_plan!.origin, msg.draft_plan!.destination)
                        }
                        className="py-1.5 px-2 rounded-lg bg-[#111B21] hover:bg-[#2A3942] border border-[#2A3942] text-[10px] font-semibold text-[#E9EDEF] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Fuel className="w-3 h-3 text-[#00A884]" /> Fuel/EV
                      </button>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `budget hotels near ${msg.draft_plan!.destination}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-1.5 px-2 rounded-lg bg-[#111B21] hover:bg-[#2A3942] border border-[#2A3942] text-[10px] font-semibold text-[#E9EDEF] inline-flex items-center justify-center gap-1"
                      >
                        <MapPin className="w-3 h-3 text-[#00A884]" /> Hotels
                      </a>
                    </div>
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
                    <div className="bg-[#202C33] rounded-2xl border border-[#2A3942] p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-semibold text-[#E9EDEF] flex items-center gap-1.5">
                          <IndianRupee className="w-3.5 h-3.5 text-[#00A884]" />
                          <span>{showAll ? "All Cab Options" : "Recommended Cab"}</span>
                        </div>
                        {otherCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFleetIds((prev) => ({ ...prev, [msg.id]: !showAll }))
                            }
                            className="text-[10px] font-semibold text-[#00A884] hover:underline cursor-pointer"
                          >
                            {showAll ? "Best only" : `All ${msg.fleet_comparison.length}`}
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {visibleOpts.map((opt) => (
                          <div
                            key={opt.tier}
                            className={`p-2 rounded-xl border text-[11px] space-y-1 ${
                              opt.recommended
                                ? "bg-[#005C4B]/40 border-[#00A884]/40"
                                : "bg-[#111B21] border-[#2A3942]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-semibold text-white">
                                <Car className="w-3.5 h-3.5 text-[#00A884]" />
                                <span>{opt.short_label}</span>
                              </div>
                              <div className="text-right">
                                <span className="font-bold text-[#00A884]">
                                  ₹{opt.total_estimate.toLocaleString("en-IN")}
                                </span>
                                <span className="text-[10px] text-[#8696A0] ml-1">
                                  (₹{opt.per_person.toLocaleString("en-IN")}/p)
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#8696A0]">
                              <span>
                                {opt.max_pax} seats · {opt.max_bags} bags · ₹{opt.rate_per_km}/km
                              </span>
                              {opt.within_budget !== null && (
                                <span
                                  className={`font-semibold px-1.5 py-0.5 rounded-full ${
                                    opt.within_budget
                                      ? "bg-[#005C4B] text-[#E9EDEF]"
                                      : "bg-amber-900/60 text-amber-200"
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
                        className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#202C33] border border-[#2A3942] text-[#00A884] hover:bg-[#005C4B] hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Compass className="w-3 h-3" />
                        <span>{action.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isUser && (
                <div className="w-6 h-6 rounded-full bg-[#2A3942] text-[#E9EDEF] flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3 h-3" />
                </div>
              )}
            </div>
          );
        })}

        {/* #3 Animated Typing Dots Indicator */}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#8696A0]">
            <div className="w-6 h-6 rounded-full bg-[#075E54] text-white flex items-center justify-center">
              <Car className="w-3 h-3" />
            </div>
            <span className="bg-[#202C33] border border-[#2A3942] px-3 py-2 rounded-2xl inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00A884] animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#00A884] animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#00A884] animate-bounce" />
            </span>
          </div>
        )}

        {/* #3 Smart Contextual Follow-Up Chips */}
        {!loading && messages.length > 1 && messages[messages.length - 1]?.role === "assistant" && (
          <div className="flex flex-wrap gap-1.5 pt-1 pl-8">
            {FOLLOW_UP_CHIPS[language].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendMessage(chip)}
                className="text-[10px] font-medium px-2.5 py-1 rounded-full bg-[#111B21] border border-[#2A3942] text-[#AEBAC1] hover:border-[#00A884] hover:text-[#00A884] cursor-pointer transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-red-950/70 border border-red-700/60 text-xs text-red-200 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </span>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={() => sendMessage(lastFailedPrompt)}
                className="px-2.5 py-1 rounded-lg bg-red-900 hover:bg-red-800 text-white text-[10px] font-semibold cursor-pointer shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Jump to Latest Pill when scrolled up */}
      {showJumpLatest && (
        <div className="px-3.5 py-1 bg-[#0B141A] flex justify-end shrink-0">
          <button
            type="button"
            onClick={() => {
              scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
              setShowJumpLatest(false);
            }}
            className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[#202C33] border border-[#00A884]/50 text-[#00A884] inline-flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <ArrowDown className="w-3 h-3" /> Latest
          </button>
        </div>
      )}

      {/* Slash Command Quick Menu (shown when input starts with "/") */}
      {input.startsWith("/") && (
        <div className="px-2.5 py-1.5 bg-[#111B21] border-t border-[#2A3942] flex flex-wrap gap-1.5 shrink-0">
          {SLASH_COMMANDS.filter((c) => c.cmd.startsWith(input.trim().toLowerCase().split(" ")[0])).map((c) => (
            <button
              key={c.cmd}
              type="button"
              onClick={() => {
                setInput("");
                sendMessage(c.prompt);
              }}
              className="text-[10px] px-2.5 py-1 rounded-lg bg-[#202C33] hover:bg-[#005C4B] border border-[#2A3942] text-[#E9EDEF] cursor-pointer"
              title={c.desc}
            >
              <span className="font-bold text-[#00A884]">{c.cmd}</span>{" "}
              <span className="text-[#8696A0]">· {c.desc}</span>
            </button>
          ))}
        </div>
      )}

      {/* Matte Dark Composer */}
      <div className="bg-[#202C33] border-t border-[#2A3942] shrink-0">
        <div className="px-3.5 pt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <button
            type="button"
            onClick={() => setAutoVoice((v) => !v)}
            className={`px-2 py-0.5 rounded-full border font-semibold cursor-pointer transition-colors ${
              autoVoice
                ? "bg-[#075E54] text-white border-[#00A884]"
                : "bg-[#111B21] text-[#8696A0] border-[#2A3942]"
            }`}
            title="Auto-send voice transcript and speak reply aloud"
          >
            {autoVoice ? "Hands-Free: ON" : "Hands-Free: OFF"}
          </button>
          <div className="flex items-center gap-1">
            {[0.9, 1.0, 1.25].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSpeechRate(r)}
                className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                  speechRate === r
                    ? "bg-[#00A884] text-[#0B141A] border-[#00A884]"
                    : "bg-[#111B21] text-[#8696A0] border-[#2A3942]"
                }`}
              >
                {r}×
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMuteAutoSpeak((m) => !m);
                if (!muteAutoSpeak) stopSpeech();
              }}
              className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                muteAutoSpeak
                  ? "bg-amber-900/60 text-amber-200 border-amber-600/60"
                  : "bg-[#111B21] text-[#AEBAC1] border-[#2A3942]"
              }`}
              title="Mute/unmute auto voice replies"
            >
              {muteAutoSpeak ? "Muted" : "Audio"}
            </button>
            {speakingMsgId && (
              <button
                type="button"
                onClick={stopSpeech}
                className="text-[#00A884] hover:underline font-semibold cursor-pointer ml-1"
              >
                Stop
              </button>
            )}
          </div>
        </div>
        {voiceNote && (
          <div className="px-3.5 pt-2 text-[11px] font-medium text-[#00A884] flex items-center justify-between gap-2">
            <span className={isListening ? "animate-pulse" : ""}>{voiceNote}</span>
            <button
              type="button"
              onClick={() => setVoiceNote(null)}
              className="text-[#8696A0] hover:text-white cursor-pointer"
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
          className="p-2.5 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleToggleVoiceInput}
            disabled={loading}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            title={isListening ? "Stop listening" : "Speak in English, Hindi, or Hinglish"}
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:opacity-50 ${
              isListening
                ? "bg-rose-600 text-white animate-pulse"
                : "bg-[#2A3942] text-[#AEBAC1] hover:text-[#00A884]"
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" && !input.trim()) {
                const lastUser = [...messages].reverse().find((m) => m.role === "user");
                if (lastUser) {
                  e.preventDefault();
                  setInput(lastUser.content);
                }
              }
            }}
            placeholder={
              language === "hi"
                ? "बोलें, लिखें या / दबाएं..."
                : language === "hinglish"
                ? "Bolo, likho ya / dabao..."
                : "Type a message or / for commands..."
            }
            maxLength={1000}
            className="flex-1 text-xs px-3.5 py-2.5 rounded-full bg-[#2A3942] text-[#E9EDEF] placeholder:text-[#8696A0] focus:outline-none focus:ring-1 focus:ring-[#00A884]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="w-9 h-9 rounded-full bg-[#00A884] hover:bg-[#029676] text-[#0B141A] flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
    </>
  );
}
