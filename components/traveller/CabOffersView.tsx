"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  Star,
  Heart,
  Check,
  CreditCard,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  ShieldCheck,
  Hourglass,
  Wind,
  UserCheck,
  Shield,
  FileCheck,
  Route,
  Scale,
  Clock,
  MessageSquarePlus,
  RefreshCw,
} from "lucide-react";
import { Quotation, TripRequest } from "@/lib/types";
import { dataService } from "@/lib/dataService";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { getVehicleImage } from "@/lib/mediaAssets";
import QuoteComparisonModal from "./QuoteComparisonModal";
import QuoteRevisionModal from "./QuoteRevisionModal";
import VerifiedReviewsModal from "./VerifiedReviewsModal";
import TripChatModal from "@/components/common/TripChatModal";
import GroupShareBar from "@/components/common/GroupShareBar";
import GroupFareSplitCard from "@/components/common/GroupFareSplitCard";
import OffersInsightsBar from "./OffersInsightsBar";
import OperatorProfileDrawer from "./OperatorProfileDrawer";
import FairPriceMeter from "./FairPriceMeter";
import SkeletonCards from "@/components/common/SkeletonCards";
import { buildOffersShareText } from "@/lib/shareItinerary";
import {
  QUOTE_REVISIONS_EVENT,
  QuoteRevisionRequest,
  loadQuoteRevisions,
} from "@/lib/quoteRevisions";
import {
  QUOTE_SHORTLIST_EVENT,
  loadShortlistedQuoteIds,
  toggleShortlistedQuoteId,
} from "@/lib/quoteShortlist";

interface CabOffersViewProps {
  tripRequest?: TripRequest | null;
  onSelectQuotation: (quotation: Quotation) => void;
  onPlanNewTrip?: () => void;
}

export default function CabOffersView({
  tripRequest,
  onSelectQuotation,
  onPlanNewTrip,
}: CabOffersViewProps) {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(false);
  const [splitFare, setSplitFare] = useState(true);
  const [activeFilter, setActiveFilter] = useState<"all" | "lowest" | "top_rated" | "shortlisted">("all");
  const [expandedDetailsId, setExpandedDetailsId] = useState<string | null>(null);
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [revisingQuote, setRevisingQuote] = useState<Quotation | null>(null);
  const [reviewsQuote, setReviewsQuote] = useState<Quotation | null>(null);
  const [chatQuote, setChatQuote] = useState<Quotation | null>(null);
  const [profileQuote, setProfileQuote] = useState<Quotation | null>(null);
  const [revisions, setRevisions] = useState<QuoteRevisionRequest[]>([]);
  const [revisionNotice, setRevisionNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const syncRevisions = () => setRevisions(loadQuoteRevisions());
    syncRevisions();
    window.addEventListener(QUOTE_REVISIONS_EVENT, syncRevisions);
    return () => window.removeEventListener(QUOTE_REVISIONS_EVENT, syncRevisions);
  }, []);

  useEffect(() => {
    const syncShortlist = () => setShortlistedIds(loadShortlistedQuoteIds());
    syncShortlist();
    window.addEventListener(QUOTE_SHORTLIST_EVENT, syncShortlist);
    return () => window.removeEventListener(QUOTE_SHORTLIST_EVENT, syncShortlist);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const getExpiryBadge = (quote: Quotation) => {
    if (!quote.created_at || !quote.validity_hours || quote.validity_hours <= 0) return null;
    const expiresAt = new Date(quote.created_at).getTime() + quote.validity_hours * 3600000;
    if (Number.isNaN(expiresAt)) return null;
    const diffMs = expiresAt - nowMs;
    if (diffMs <= 0) {
      return { label: "Expired", urgent: true };
    }
    const hrs = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    if (hrs < 4) {
      return { label: `Expires in ${hrs}h ${mins}m`, urgent: true };
    }
    return { label: `Valid ${hrs}h ${mins}m`, urgent: false };
  };

  const fetchQuotesNow = React.useCallback(async () => {
    if (!tripRequest?.id) {
      setQuotations([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const realQuotes = await dataService.getQuotations(tripRequest.id);
    setQuotations(realQuotes);
    setLoading(false);
  }, [tripRequest?.id]);

  useEffect(() => {
    fetchQuotesNow();
    if (!tripRequest?.id || !isSupabaseConfigured) return;

    const channel = supabase
      .channel(`quotations-live-${tripRequest.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "quotations",
          filter: `trip_request_id=eq.${tripRequest.id}`,
        },
        () => {
          fetchQuotesNow();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tripRequest?.id, fetchQuotesNow]);

  // When no active trip request exists, display an honest empty state with planning CTA
  if (!tripRequest) {
    return (
      <div className="max-w-5xl mx-auto pb-24 md:pb-12 px-4 sm:px-6 space-y-5 pt-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-[#172B2A] tracking-tight">
            Cab Offers
          </h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Compare verified fleet partners and choose the best quotation
          </p>
        </div>

        <div className="bg-white rounded-2xl p-8 border border-[#E5EAF0] shadow-xs text-center space-y-3">
          <div className="w-12 h-12 bg-[#DDF7ED] text-[#075E54] rounded-full flex items-center justify-center mx-auto">
            <Route className="w-6 h-6 text-[#075E54]" />
          </div>
          <h3 className="font-semibold text-[#172B2A] text-sm sm:text-base">No Active Trip Request</h3>
          <p className="text-xs text-[#718096] max-w-sm mx-auto leading-relaxed">
            No active trip request. Plan and publish your itinerary to receive competitive fleet offers.
          </p>
          {onPlanNewTrip && (
            <button
              type="button"
              onClick={onPlanNewTrip}
              className="py-2.5 px-4 bg-[#075E54] hover:bg-[#064e46] text-white rounded-xl font-medium text-xs shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Plan and Publish Itinerary</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // Filter quotes: exclude already accepted/booked quotes from available offers
  const availableQuotations = quotations.filter((q) => q.status === "pending" || !q.status);
  const tripStatus = String(tripRequest.status || "open").toLowerCase();
  const isTripConfirmed = tripStatus === "confirmed" || tripStatus === "completed";
  const isTripCancelled = tripStatus === "cancelled";

  const shortlistedCount = availableQuotations.filter((q) =>
    shortlistedIds.includes(q.id)
  ).length;

  const filteredQuotations = [...availableQuotations]
    .filter((q) => (activeFilter === "shortlisted" ? shortlistedIds.includes(q.id) : true))
    .sort((a, b) => {
      if (activeFilter === "lowest") return a.total_quote - b.total_quote;
      if (activeFilter === "top_rated") return b.operator_rating - a.operator_rating;
      return 0;
    });

  const lowestFare =
    availableQuotations.length > 0
      ? Math.min(...availableQuotations.map((q) => q.total_quote))
      : 0;
  const paxCount = tripRequest.travellers_count > 0 ? tripRequest.travellers_count : 1;
  const hasPaxBreakdown =
    (tripRequest.adults_count || 0) > 0 || (tripRequest.seniors_count || 0) > 0;

  const toggleLike = (quoteId: string) => {
    setShortlistedIds(toggleShortlistedQuoteId(quoteId));
  };

  const toggleCompare = (quoteId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(quoteId)) return prev.filter((id) => id !== quoteId);
      if (prev.length >= 4) return prev;
      return [...prev, quoteId];
    });
  };

  const selectedCompareQuotes = availableQuotations.filter((q) =>
    selectedCompareIds.includes(q.id)
  );

  return (
    <div className="max-w-5xl mx-auto pb-24 md:pb-12 px-4 sm:px-6 space-y-5 pt-4">
      {/* Page Title & Subtitle */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-[#172B2A] tracking-tight">
              Cab Offers
            </h1>
            {isSupabaseConfigured && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#075E54] bg-[#DDF7ED] px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#718096]">
            Compare verified fleet partners and choose the best quotation
          </p>
        </div>
        <button
          type="button"
          onClick={fetchQuotesNow}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-white border border-[#E5EAF0] hover:border-[#075E54] text-[11px] font-semibold text-[#075E54] inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* #2 Trust Metrics, #5 Group Vote Poll & #10 Expiry Alert / Partner Nudge */}
      <OffersInsightsBar
        tripRequest={tripRequest}
        quotations={availableQuotations}
        shortlistedIds={shortlistedIds}
        nowMs={nowMs}
      />

      {/* Confirmed Request Summary Pill Card */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(`#${tripRequest.trip_code}`).catch(() => {});
            }}
            title="Copy trip code"
            className="text-[11px] font-medium tracking-wider text-[#075E54] bg-[#DDF7ED] hover:bg-[#c8f0e1] px-2.5 py-0.5 rounded-full uppercase cursor-pointer transition-colors"
          >
            Active Request #{tripRequest.trip_code} · Copy
          </button>
          <span className="text-xs text-[#718096]">
            Status: <span className="text-[#075E54] font-semibold uppercase">{tripRequest.status}</span>
          </span>
        </div>

        <div>
          <h2 className="text-base sm:text-lg font-semibold text-[#172B2A] leading-snug">
            {tripRequest.circuit_title}
          </h2>
          <p className="text-xs text-[#718096] mt-1">
            {tripRequest.travellers_count} Travellers
            {hasPaxBreakdown
              ? ` (${tripRequest.adults_count || 0} Adults, ${tripRequest.seniors_count || 0} Seniors)`
              : ""}
            {tripRequest.luggage_bags > 0 ? ` · ${tripRequest.luggage_bags} Bags` : ""} ·{" "}
            {tripRequest.matched_vehicle_class}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E5EAF0]">
          <span className="text-[#718096]">Estimated Partner Fare</span>
          <span className="font-bold text-[#075E54] text-base">
            ₹{tripRequest.target_budget.toLocaleString("en-IN")}
          </span>
        </div>

        <GroupShareBar
          compact
          title={
            selectedCompareQuotes.length > 0
              ? `Share ${selectedCompareQuotes.length} shortlisted quote${selectedCompareQuotes.length > 1 ? "s" : ""}`
              : "Share offers with group"
          }
          shareText={buildOffersShareText({
            tripRequest,
            quotes: selectedCompareQuotes.length > 0 ? selectedCompareQuotes : availableQuotations,
            shortlistedCount: selectedCompareQuotes.length,
          })}
        />
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 text-xs">
        <button
          type="button"
          onClick={() => setActiveFilter("all")}
          className={`px-3.5 py-1.5 rounded-full font-medium transition-all shrink-0 cursor-pointer ${
            activeFilter === "all"
              ? "bg-[#075E54] text-white shadow-xs font-semibold"
              : "bg-white text-[#718096] border border-[#E5EAF0] hover:border-slate-300 hover:text-[#172B2A]"
          }`}
        >
          All Offers ({availableQuotations.length})
        </button>

        {lowestFare > 0 && (
          <button
            type="button"
            onClick={() => setActiveFilter("lowest")}
            className={`px-3.5 py-1.5 rounded-full font-medium transition-all shrink-0 cursor-pointer ${
              activeFilter === "lowest"
                ? "bg-[#075E54] text-white shadow-xs font-semibold"
                : "bg-white text-[#718096] border border-[#E5EAF0] hover:border-slate-300 hover:text-[#172B2A]"
            }`}
          >
            Lowest Fare
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveFilter("top_rated")}
          className={`px-3.5 py-1.5 rounded-full font-medium transition-all shrink-0 cursor-pointer ${
            activeFilter === "top_rated"
              ? "bg-[#075E54] text-white shadow-xs font-semibold"
              : "bg-white text-[#718096] border border-[#E5EAF0] hover:border-slate-300 hover:text-[#172B2A]"
          }`}
        >
          ★ Top Rated
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter("shortlisted")}
          className={`px-3.5 py-1.5 rounded-full font-medium transition-all shrink-0 inline-flex items-center gap-1 cursor-pointer ${
            activeFilter === "shortlisted"
              ? "bg-[#075E54] text-white shadow-xs font-semibold"
              : "bg-white text-[#718096] border border-[#E5EAF0] hover:border-slate-300 hover:text-[#172B2A]"
          }`}
        >
          <Heart className={`w-3 h-3 ${shortlistedCount > 0 ? "fill-rose-500 text-rose-500" : ""}`} />
          <span>Shortlisted ({shortlistedCount})</span>
        </button>
      </div>

      {/* Split Fare Toggle Bar */}
      <div className="bg-white rounded-xl p-3 border border-[#E5EAF0] shadow-xs flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[#172B2A]">
          <CreditCard className="w-4 h-4 text-[#075E54]" />
          <span className="font-medium">Show pricing per passenger ({paxCount} travellers)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#718096]">{splitFare ? "On" : "Off"}</span>
          <button
            type="button"
            role="switch"
            aria-checked={splitFare}
            onClick={() => setSplitFare(!splitFare)}
            className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
              splitFare ? "bg-[#075E54]" : "bg-slate-300"
            }`}
          >
            <div
              className={`bg-white w-4 h-4 rounded-full shadow-xs transform transition-transform ${
                splitFare ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Quotation Cards List or Honest Empty State */}
      {loading ? (
        <SkeletonCards count={3} />
      ) : filteredQuotations.length === 0 ? (
        isTripConfirmed ? (
          <div className="bg-white rounded-2xl p-8 border border-[#075E54]/25 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#DDF7ED] flex items-center justify-center text-[#075E54]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-[#172B2A] text-sm">
              {tripStatus === "completed" ? "Trip Completed" : "Booking Confirmed — Quote Accepted"}
            </h3>
            <p className="text-xs text-[#718096] max-w-sm mx-auto leading-relaxed">
              Your trip request #{tripRequest.trip_code} is already {tripStatus}. Open the Bookings tab to view your voucher, driver details, OTP trip sheet, or payment status.
            </p>
            {onPlanNewTrip && (
              <button
                type="button"
                onClick={onPlanNewTrip}
                className="py-2 px-4 bg-[#075E54] hover:bg-[#064e46] text-white rounded-xl font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Plan Another Trip</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : isTripCancelled ? (
          <div className="bg-white rounded-2xl p-8 border border-[#E5EAF0] text-center space-y-3 shadow-xs">
            <h3 className="font-semibold text-[#172B2A] text-sm">Trip Request Cancelled</h3>
            <p className="text-xs text-[#718096] max-w-sm mx-auto leading-relaxed">
              Request #{tripRequest.trip_code} is no longer accepting quotations.
            </p>
          </div>
        ) : activeFilter === "shortlisted" ? (
          <div className="bg-white rounded-2xl p-8 border border-[#E5EAF0] text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 flex items-center justify-center text-rose-500">
              <Heart className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-[#172B2A] text-sm">
              No Shortlisted Offers Yet
            </h3>
            <p className="text-xs text-[#718096] max-w-sm mx-auto leading-relaxed">
              Tap the heart icon on any cab offer to save it to your shortlist across refreshes.
            </p>
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className="py-2 px-4 bg-[#075E54] hover:bg-[#064e46] text-white rounded-xl font-medium text-xs cursor-pointer"
            >
              Show All Offers
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-8 border border-[#E5EAF0] text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#DDF7ED] flex items-center justify-center text-[#075E54]">
              <Hourglass className="w-5 h-5 animate-pulse" />
            </div>
            <h3 className="font-semibold text-[#172B2A] text-sm">
              Waiting for Operator Quotations
            </h3>
            <p className="text-xs text-[#718096] max-w-sm mx-auto leading-relaxed">
              Your trip request #{tripRequest.trip_code} is open. Commercial fleet partners along the route are preparing verified all-inclusive quotes.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {filteredQuotations.map((quote) => {
            const isExpanded = expandedDetailsId === quote.id;
            const perPerson = Math.round(quote.total_quote / paxCount);
            const isLiked = shortlistedIds.includes(quote.id);
            const vehicleImg = getVehicleImage(undefined, quote.vehicle_name);

            return (
              <div
                key={quote.id}
                className="bg-white rounded-2xl border border-[#E5EAF0] shadow-xs overflow-hidden transition-all hover:border-[#075E54]/40"
              >
                {/* Vehicle Image Header with Badges */}
                <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-slate-100">
                  <Image
                    src={vehicleImg}
                    alt={quote.vehicle_name}
                    fill
                    className="object-cover transition-transform duration-300 hover:scale-105"
                    sizes="(max-width: 768px) 100vw, 600px"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20 pointer-events-none" />

                  {/* Top-left: Verified Fleet Partner Badge */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-[#075E54] text-white text-[11px] font-medium px-2.5 py-1 rounded-full shadow-xs">
                    <ShieldCheck className="w-3.5 h-3.5 text-white" />
                    <span>{quote.badge || "Verified Fleet Partner"}</span>
                  </div>

                  {/* Top-right: Heart Favorite Button */}
                  <button
                    type="button"
                    onClick={() => toggleLike(quote.id)}
                    aria-label="Save offer"
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center shadow-xs hover:bg-white transition-all cursor-pointer"
                  >
                    <Heart
                      className={`w-4 h-4 transition-colors ${
                        isLiked ? "fill-rose-500 text-rose-500" : "text-[#718096] hover:text-rose-500"
                      }`}
                    />
                  </button>

                  {/* Bottom-right: Rating pill (clickable to view real verified reviews) */}
                  <button
                    type="button"
                    onClick={() => setReviewsQuote(quote)}
                    className="absolute bottom-3 right-3 bg-black/75 hover:bg-black/90 backdrop-blur-xs text-white text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {quote.operator_rating > 0 ? (
                      <>
                        <span>{quote.operator_rating}</span>
                        {quote.reviews_count > 0 && (
                          <span className="text-white/80 font-normal">({quote.reviews_count})</span>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] font-medium">Verified Reviews</span>
                    )}
                  </button>
                </div>

                {/* Card Content Body */}
                <div className="p-4 sm:p-5 space-y-3.5">
                  <div>
                    <button
                      type="button"
                      onClick={() => setProfileQuote(quote)}
                      className="text-left font-bold text-[#172B2A] hover:text-[#075E54] text-base sm:text-lg leading-snug hover:underline cursor-pointer transition-colors"
                      title="View verified operator profile"
                    >
                      {quote.operator_name}
                    </button>
                    <p className="text-xs text-[#718096] mt-0.5">
                      {quote.vehicle_name} · {quote.model_year}
                    </p>
                    <p className="text-[11px] font-mono text-[#718096] mt-0.5">
                      Yellow Plate: {quote.vehicle_reg}
                    </p>
                    <p className="text-[10px] font-medium text-[#075E54] mt-0.5">
                      Slab: {quote.min_km_per_day && quote.min_km_per_day > 0 ? `${quote.min_km_per_day} km/day (Partner)` : "250 km/day (Standard)"}
                    </p>
                    <FairPriceMeter
                      totalQuote={quote.total_quote}
                      distanceKm={tripRequest.distance_km}
                      benchmarkTotal={tripRequest.target_budget || quote.total_quote}
                      startDate={tripRequest.start_date}
                    />
                    {(() => {
                      const expiry = getExpiryBadge(quote);
                      if (!expiry) return null;
                      return (
                        <span
                          className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            expiry.urgent
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-[#F7F8FA] text-[#475569] border border-[#E5EAF0]"
                          }`}
                        >
                          <Clock className="w-2.5 h-2.5" />
                          {expiry.label}
                        </span>
                      );
                    })()}
                  </div>

                  {/* Feature Tags Row */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0] text-[#172B2A] text-xs font-medium">
                      <Wind className="w-3.5 h-3.5 text-[#075E54]" />
                      AC
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0] text-[#172B2A] text-xs font-medium">
                      <UserCheck className="w-3.5 h-3.5 text-[#075E54]" />
                      Experienced Driver
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0] text-[#172B2A] text-xs font-medium">
                      <Shield className="w-3.5 h-3.5 text-[#075E54]" />
                      All-Inclusive
                    </span>
                  </div>

                  {/* Inclusions */}
                  <div className="bg-[#F7F8FA] p-3 rounded-xl border border-[#E5EAF0] text-xs text-[#172B2A] space-y-1.5">
                    <div className="flex items-center gap-2 font-medium text-[#075E54]">
                      <Check className="w-3.5 h-3.5 text-[#075E54] shrink-0" />
                      <span>{quote.inclusions[0] || "All-inclusive fuel and driver allowance"}</span>
                    </div>
                    {quote.inclusions.length > 1 && (
                      <div className="flex items-center gap-2 text-[#718096]">
                        <Check className="w-3.5 h-3.5 text-[#075E54] shrink-0" />
                        <span>{quote.inclusions[1]}</span>
                      </div>
                    )}
                  </div>

                  {/* Operator Note */}
                  {quote.operator_note && (
                    <div className="bg-[#DDF7ED]/40 p-3 rounded-xl border border-[#075E54]/20 flex items-start gap-2 text-xs text-[#172B2A]">
                      <MessageSquare className="w-3.5 h-3.5 text-[#075E54] shrink-0 mt-0.5" />
                      <p className="text-xs italic leading-relaxed text-[#172B2A]">
                        &quot;{quote.operator_note}&quot;
                      </p>
                    </div>
                  )}

                  {/* Active Quote Revision Status Banner */}
                  {(() => {
                    const latestRev = revisions.find((r) => r.quotation_id === quote.id);
                    if (!latestRev) return null;
                    const isOpen = latestRev.status === "open";
                    return (
                      <div
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          isOpen
                            ? "bg-amber-50 border-amber-200 text-amber-900"
                            : "bg-[#DDF7ED]/50 border-[#075E54]/25 text-[#075E54]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold inline-flex items-center gap-1">
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            {isOpen ? "Revision Requested" : "Revision Addressed"}
                          </span>
                          <span className="text-[10px] font-medium uppercase tracking-wide">
                            {latestRev.status}
                          </span>
                        </div>
                        {latestRev.requested_changes.length > 0 && (
                          <p className="text-[11px] opacity-90">
                            {latestRev.requested_changes.join(" · ")}
                          </p>
                        )}
                        {latestRev.note && (
                          <p className="text-[11px] italic opacity-90">&quot;{latestRev.note}&quot;</p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Price Breakdown Toggle */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedDetailsId(isExpanded ? null : quote.id)}
                      className="text-xs font-medium text-[#718096] hover:text-[#172B2A] flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{isExpanded ? "Hide transparent fare breakdown" : "View transparent fee calculation"}</span>
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] text-xs space-y-2 animate-in fade-in duration-200">
                        <div className="flex justify-between text-[#718096] text-xs">
                          <span>Base Fuel & Vehicle Usage</span>
                          <span className="font-semibold text-[#172B2A]">₹{quote.base_vehicle_fuel_rate.toLocaleString("en-IN")}</span>
                        </div>
                        <div className="flex justify-between text-[#718096] text-xs">
                          <span>Driver Allowance & Night Bata</span>
                          <span className="font-semibold text-[#172B2A]">₹{quote.driver_night_allowance.toLocaleString("en-IN")}</span>
                        </div>
                        <div className="flex justify-between text-[#718096] text-xs">
                          <span>FASTag Tolls & State Border Taxes</span>
                          <span className="font-semibold text-[#172B2A]">₹{quote.tolls_state_permit_taxes.toLocaleString("en-IN")}</span>
                        </div>
                        <div className="pt-2 border-t border-[#E5EAF0] flex justify-between font-bold text-sm text-[#172B2A]">
                          <span>Total Quoted Fare</span>
                          <span className="text-[#075E54]">₹{quote.total_quote.toLocaleString("en-IN")}</span>
                        </div>

                        {quote.exclusions.length > 0 && (
                          <div className="pt-1.5 text-[11px] text-[#718096]">
                            <span className="font-medium text-[#172B2A]">Excluded: </span>
                            {quote.exclusions.join(", ")}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bottom Row: Price & Action */}
                  <div className="pt-2 border-t border-[#E5EAF0] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xl sm:text-2xl font-bold text-[#075E54]">
                        {splitFare ? `₹${perPerson.toLocaleString("en-IN")}` : `₹${quote.total_quote.toLocaleString("en-IN")}`}
                      </div>
                      <div className="text-[11px] text-[#718096]">
                        {splitFare ? "per passenger" : "all-inclusive total"}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setChatQuote(quote)}
                        className="px-3 py-2.5 rounded-xl text-xs font-semibold border border-[#E5EAF0] bg-white text-[#172B2A] hover:border-[#075E54]/40 hover:text-[#075E54] flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Chat</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRevisingQuote(quote)}
                        className="px-3 py-2.5 rounded-xl text-xs font-semibold border border-[#E5EAF0] bg-white text-[#172B2A] hover:border-[#075E54]/40 hover:text-[#075E54] flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        <span>Request Tweak</span>
                      </button>

                      {availableQuotations.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => toggleCompare(quote.id)}
                          disabled={!selectedCompareIds.includes(quote.id) && selectedCompareIds.length >= 4}
                          className={`px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            selectedCompareIds.includes(quote.id)
                              ? "bg-[#075E54] text-white border-[#075E54]"
                              : "bg-white text-[#172B2A] border-[#E5EAF0] hover:border-[#075E54]/40"
                          }`}
                        >
                          <Scale className="w-3.5 h-3.5" />
                          <span>{selectedCompareIds.includes(quote.id) ? "Selected" : "Compare"}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelectQuotation(quote)}
                        className="px-5 py-2.5 rounded-xl bg-[#DDF7ED] hover:bg-[#075E54] text-[#075E54] hover:text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                      >
                        <span>View Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dynamic Comparison Matrix (Only when 2+ quotes exist) */}
      {filteredQuotations.length > 1 && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#DDF7ED] text-[#075E54]">
                <FileCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-[#172B2A] text-sm">Honest Comparison Matrix</h3>
                <p className="text-[11px] text-[#718096]">Side-by-side transparent fleet comparison</p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#E5EAF0] text-[#718096] text-xs">
                  <th className="py-2.5 font-medium">Metric</th>
                  {filteredQuotations.map((q) => (
                    <th key={q.id} className="py-2.5 font-semibold text-[#172B2A]">
                      {q.vehicle_name.split(" ")[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF0] font-normal">
                <tr>
                  <td className="py-2.5 text-[#718096]">Total Price</td>
                  {filteredQuotations.map((q) => (
                    <td key={q.id} className="py-2.5 font-semibold text-[#172B2A]">
                      ₹{q.total_quote.toLocaleString("en-IN")}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 text-[#718096]">Per Person</td>
                  {filteredQuotations.map((q) => (
                    <td key={q.id} className="py-2.5 font-semibold text-[#075E54]">
                      ₹{Math.round(q.total_quote / paxCount).toLocaleString("en-IN")}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 text-[#718096]">Model Year</td>
                  {filteredQuotations.map((q) => (
                    <td key={q.id} className="py-2.5 text-[#172B2A]">
                      {q.model_year}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 text-[#718096]">Operator Rating</td>
                  {filteredQuotations.map((q) => (
                    <td key={q.id} className="py-2.5 text-amber-600 font-semibold">
                      ★ {q.operator_rating}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Group Fare Split Calculator (shown only when real quotes exist) */}
      {lowestFare > 0 && (
        <GroupFareSplitCard
          title={tripRequest.circuit_title}
          totalAmountInr={lowestFare}
          defaultTravellersCount={paxCount}
          defaultHalfWeightCount={tripRequest.children_count || 0}
          label="Group Fare Split (Lowest Active Offer)"
        />
      )}

      {/* Trust & Guarantee Disclaimer */}
      <p className="text-[11px] text-center text-[#718096] px-4 leading-normal">
        Quotation prices are binding once confirmed. All offers are submitted by verified yellow-plate fleet partners.
      </p>

      {/* Sticky Compare Bar (appears when 1+ quotes selected) */}
      {selectedCompareQuotes.length > 0 && (
        <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-30 max-w-md w-[92%] bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2 min-w-0">
            <Scale className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold truncate">
              {selectedCompareQuotes.length} of 4 selected
              {selectedCompareQuotes.length < 2 ? " (pick 1 more)" : ""}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedCompareIds([])}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={selectedCompareQuotes.length < 2}
              onClick={() => setShowCompareModal(true)}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Compare ({selectedCompareQuotes.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Side-by-Side Comparison Matrix Modal */}
      <QuoteComparisonModal
        isOpen={showCompareModal}
        onClose={() => setShowCompareModal(false)}
        quotes={selectedCompareQuotes}
        tripRequest={tripRequest}
        onSelectQuotation={onSelectQuotation}
      />

      {/* Revision Request Modal */}
      {revisingQuote && (
        <QuoteRevisionModal
          quotation={revisingQuote}
          tripRequest={tripRequest}
          onClose={() => setRevisingQuote(null)}
          onSubmitted={() => {
            const name = revisingQuote.operator_name;
            setRevisingQuote(null);
            setRevisions(loadQuoteRevisions());
            setRevisionNotice(`Revision request sent to ${name}.`);
            window.setTimeout(() => setRevisionNotice(null), 4000);
          }}
        />
      )}

      {/* Verified Operator Quick Profile Drawer */}
      {profileQuote && (
        <OperatorProfileDrawer
          quotation={profileQuote}
          onClose={() => setProfileQuote(null)}
          onSelect={(q) => onSelectQuotation(q)}
        />
      )}

      {/* Verified Post-Trip Reviews Modal */}
      {reviewsQuote && (
        <VerifiedReviewsModal
          operatorId={reviewsQuote.operator_id}
          operatorName={reviewsQuote.operator_name}
          vehicleName={reviewsQuote.vehicle_name}
          onClose={() => setReviewsQuote(null)}
        />
      )}

      {/* Live In-App Chat Modal (Traveller <-> Fleet Partner) */}
      {chatQuote && (
        <TripChatModal
          tripRequestId={tripRequest.id}
          quotationId={chatQuote.id}
          travelerId={tripRequest.traveler_id}
          operatorId={chatQuote.operator_id}
          partnerName={chatQuote.operator_name}
          subtitle={`${chatQuote.vehicle_name} · ₹${chatQuote.total_quote.toLocaleString("en-IN")}`}
          onClose={() => setChatQuote(null)}
        />
      )}

      {/* Lightweight inline toast for revision feedback */}
      {revisionNotice && (
        <div
          role="status"
          className="fixed top-20 right-4 z-50 bg-[#075E54] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{revisionNotice}</span>
        </div>
      )}
    </div>
  );
}
