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

const STARTER_PROMPTS = [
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
];

function engineBadgeLabel(engine?: ChatMessage["engine"]) {
  if (engine === "groq_live") return "Groq Live AI";
  if (engine === "gemini_live") return "Gemini Live AI";
  return "Tripvahan Smart Guide";
}

function renderFormattedLine(line: string, key: number) {
  // Simple safe **bold** renderer (no dangerouslySetInnerHTML)
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p key={key} className="leading-relaxed">
      {parts.map((part, idx) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={idx} className="font-semibold text-[#172B2A]">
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
    "Hi! I'm your **Tripvahan Assistant**. Tell me where you want to go to draft a trip request, ask which fleet cab fits your budget best, or ask how quotes, atomic bookings, OTP trip sheets, payments, or Partner Rate Cards work.",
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
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  if (!isOpen) return null;

  const handleResetChat = () => {
    setMessages([INITIAL_WELCOME]);
    setInput("");
    setErrorMsg(null);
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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tripvahan-assistant-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-[#E5EAF0]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#075E54] to-teal-800 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#DDF7ED]" />
            </div>
            <div className="min-w-0">
              <h2
                id="tripvahan-assistant-title"
                className="text-sm sm:text-base font-bold tracking-tight truncate"
              >
                Tripvahan Assistant
              </h2>
              <p className="text-[11px] text-emerald-100/90 truncate">
                Trip drafts · Fleet &amp; budget advisor · App guide
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              title="New chat"
              aria-label="New chat"
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Chat</span>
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

        {/* Quick Starter Chips */}
        <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E5EAF0] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {STARTER_PROMPTS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => sendMessage(chip.text)}
              disabled={loading}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white border border-[#E5EAF0] text-[#172B2A] hover:border-[#075E54] hover:text-[#075E54] shrink-0 transition-colors cursor-pointer disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Scrollable Chat History */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F7F8FA]/40">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-full bg-[#075E54] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div className={`max-w-[88%] space-y-2.5 ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 shadow-xs ${
                      isUser
                        ? "bg-[#075E54] text-white rounded-tr-sm"
                        : "bg-white border border-[#E5EAF0] text-[#334155] rounded-tl-sm"
                    }`}
                  >
                    {!isUser && msg.engine && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-[#075E54] mb-1">
                        <Sparkles className="w-3 h-3" />
                        <span>{engineBadgeLabel(msg.engine)}</span>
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
                    <div className="bg-white rounded-2xl border border-[#075E54]/30 p-3.5 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#075E54] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          Trip Draft Ready
                        </span>
                        <span className="text-[10px] font-semibold bg-[#DDF7ED] text-[#075E54] px-2 py-0.5 rounded-full">
                          {msg.draft_plan.duration}
                        </span>
                      </div>
                      <div className="text-xs text-[#172B2A] font-semibold">
                        {msg.draft_plan.origin} → {msg.draft_plan.destination}
                        {msg.draft_plan.stops.length > 0 && (
                          <span className="block text-[11px] font-normal text-[#718096] mt-0.5">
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
                        className="w-full py-2 px-3 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Fill Trip Form / Save Draft</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Inline Fleet & Budget Comparison */}
                  {!isUser && msg.fleet_comparison && msg.fleet_comparison.length > 0 && (
                    <div className="bg-white rounded-2xl border border-[#E5EAF0] p-3 shadow-xs space-y-2">
                      <div className="text-[11px] font-bold text-[#172B2A] flex items-center gap-1.5">
                        <IndianRupee className="w-3.5 h-3.5 text-[#075E54]" />
                        Fleet Comparison (Partner Rate Cards)
                      </div>
                      <div className="space-y-1.5">
                        {msg.fleet_comparison.map((opt) => (
                          <div
                            key={opt.tier}
                            className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                              opt.recommended
                                ? "bg-[#F0FAF6] border-[#075E54]/40"
                                : "bg-[#F7F8FA] border-[#E5EAF0]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-semibold text-[#172B2A]">
                                <Car className="w-3.5 h-3.5 text-[#075E54]" />
                                <span>{opt.short_label}</span>
                                <span className="text-[10px] font-normal text-[#718096]">
                                  ₹{opt.rate_per_km}/km · {opt.min_km_per_day} km/d
                                </span>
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
                                <span className="text-[10px] text-[#718096] ml-1">
                                  (₹{opt.per_person.toLocaleString("en-IN")}/p)
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#64748B]">
                              <span>{opt.reason}</span>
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
                  )}

                  {/* Inline Quick Navigation Actions */}
                  {!isUser && msg.quick_actions && msg.quick_actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.quick_actions.map((action) => (
                        <button
                          key={`${msg.id}-${action.tab}-${action.label}`}
                          type="button"
                          onClick={() => handleJump(action.tab)}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white border border-[#075E54]/30 text-[#075E54] hover:bg-[#DDF7ED] flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Compass className="w-3 h-3" />
                          <span>{action.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-full bg-[#E5EAF0] text-[#172B2A] flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#718096]">
              <div className="w-7 h-7 rounded-full bg-[#075E54] text-white flex items-center justify-center">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <span className="bg-white border border-[#E5EAF0] px-3 py-2 rounded-2xl animate-pulse">
                Analyzing route, rates &amp; options...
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

        {/* Input Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 bg-white border-t border-[#E5EAF0] flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything, draft a trip, or compare cabs vs budget..."
            maxLength={1000}
            className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] text-[#172B2A] focus:outline-none focus:bg-white focus:border-[#075E54]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="px-3.5 py-2.5 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
