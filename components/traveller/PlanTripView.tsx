"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  Route,
  Users,
  Luggage,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  ChevronRight,
  BookmarkCheck,
  Plus,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
} from "lucide-react";
import { dataService } from "@/lib/dataService";
import { TripRequest } from "@/lib/types";
import { useAuth } from "@/lib/authContext";
import { DESTINATION_IMAGES, getVehicleImage } from "@/lib/mediaAssets";
import {
  estimatePartnerCost,
  getCorridorStopSuggestions,
  inferVehicleTier,
} from "@/lib/routeUtils";
import { useToast } from "@/components/common/ToastProvider";
import { SavedTripDraft, saveTripDraft } from "@/lib/tripDrafts";
import { loadUserProfileExtras, PROFILE_EXTRAS_EVENT } from "@/lib/userProfileExtras";
import AuthModal from "@/components/common/AuthModal";
import GroupShareBar from "@/components/common/GroupShareBar";
import GroupFareSplitCard from "@/components/common/GroupFareSplitCard";
import DayWiseSlabCard from "./DayWiseSlabCard";
import ConvoyAndCorridorPanel from "./ConvoyAndCorridorPanel";
import DayItineraryBuilder from "./DayItineraryBuilder";
import SavedRoutesBar from "./SavedRoutesBar";
import HillRoadAdvisory from "./HillRoadAdvisory";
import NearbyBudgetHotelsCard from "./NearbyBudgetHotelsCard";
import FareAlertAndAddonsCard from "./FareAlertAndAddonsCard";
import SmartTripExtrasPack from "./SmartTripExtrasPack";
import RouteWeatherCard from "./RouteWeatherCard";
import RouteFuelStopsCard from "./RouteFuelStopsCard";
import TripPlanningSuperPack from "./TripPlanningSuperPack";
import PlaceAutocompleteInput from "@/components/common/PlaceAutocompleteInput";
import TripProposalModal from "./TripProposalModal";
import { buildPlanShareText } from "@/lib/shareItinerary";
import AiTripPlannerModal, {
  AssistantTabTarget,
  TransferredAiPlan,
} from "./AiTripPlannerModal";
import RouteMapCostPanel, { RouteEstimateData } from "./RouteMapCostPanel";

export interface InitialCircuit {
  origin?: string;
  destination?: string;
  title?: string;
  duration?: string;
  distanceKm?: number;
  budget?: number;
  route?: string;
  paxRecommendation?: string;
}

interface PlanTripViewProps {
  onPublished: (trip: TripRequest) => void;
  initialCircuit?: InitialCircuit | null;
  onClearInitialCircuit?: () => void;
  onNavigateTab?: (tab: AssistantTabTarget) => void;
  loadedDraft?: SavedTripDraft | null;
  onClearLoadedDraft?: () => void;
}

export default function PlanTripView({
  onPublished,
  initialCircuit,
  onClearInitialCircuit,
  onNavigateTab,
  loadedDraft,
  onClearLoadedDraft,
}: PlanTripViewProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProposalModal, setShowProposalModal] = useState(false);

  // Form state
  const [circuitType, setCircuitType] = useState<string>("Multi-day circuit");
  const [origin, setOrigin] = useState("New Delhi");
  const [destination, setDestination] = useState("Jaipur");
  const [duration, setDuration] = useState("3 Days, 2 Nights");
  const [distanceKm, setDistanceKm] = useState(680);
  const [oneWayDistanceKm, setOneWayDistanceKm] = useState(340);
  const [routeVerified, setRouteVerified] = useState(false);
  const [isRouteUpdating, setIsRouteUpdating] = useState(false);
  const [stopDistanceMap, setStopDistanceMap] = useState<
    Record<string, { fromPickupKm?: number; legKm?: number; legDuration?: string }>
  >({});
  const getDefaultDate = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };
  const [startDate, setStartDate] = useState(() => getDefaultDate(1));
  const [endDate, setEndDate] = useState(() => getDefaultDate(3));
  const [pickupTime, setPickupTime] = useState("06:30 AM");
  const [pickupAddress, setPickupAddress] = useState("");
  const [flightTrainRef, setFlightTrainRef] = useState("");
  const [includeStayInSplit, setIncludeStayInSplit] = useState(false);
  const [estimatedStayTotal, setEstimatedStayTotal] = useState(0);

  // Auto-fill pickup address from My Profile Saved Address when signed in
  useEffect(() => {
    if (!user?.id) return;
    const syncAddress = () => {
      const extras = loadUserProfileExtras(user.id);
      if (extras.savedAddress && !pickupAddress.trim()) {
        setPickupAddress(extras.savedAddress);
      }
    };
    syncAddress();
    window.addEventListener(PROFILE_EXTRAS_EVENT, syncAddress);
    return () => window.removeEventListener(PROFILE_EXTRAS_EVENT, syncAddress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const [isEditingRoute, setIsEditingRoute] = useState(false);
  const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);
  const [routeNote, setRouteNote] = useState<string | null>(null);

  const [stops, setStops] = useState<string[]>([
    "Agra & Taj Mahal",
    "Fatehpur Sikri",
  ]);
  const [newStopInput, setNewStopInput] = useState("");
  const [showAddStop, setShowAddStop] = useState(false);

  // Synchronize when initialCircuit is passed from ExploreView
  React.useEffect(() => {
    if (initialCircuit) {
      if (initialCircuit.origin) setOrigin(initialCircuit.origin);
      if (initialCircuit.destination) setDestination(initialCircuit.destination);
      if (initialCircuit.duration) setDuration(initialCircuit.duration);
      if (initialCircuit.distanceKm) setDistanceKm(initialCircuit.distanceKm);
      if (initialCircuit.budget) setTargetBudget(initialCircuit.budget);

      if (initialCircuit.route) {
        const parts = initialCircuit.route.split("→").map((s) => s.trim());
        if (parts.length > 2) {
          setStops(parts.slice(1, -1));
        }
      }

      if (initialCircuit.paxRecommendation) {
        if (initialCircuit.paxRecommendation.includes("10–14") || initialCircuit.paxRecommendation.includes("12–16")) {
          setAdults(10);
          setSeniors(2);
          setTrolleys(10);
          setDuffles(2);
        } else if (initialCircuit.paxRecommendation.includes("6–7")) {
          setAdults(5);
          setSeniors(1);
          setTrolleys(5);
          setDuffles(1);
        }
      }

      setRouteNote(`Pre-loaded from curated circuit: ${initialCircuit.title || initialCircuit.destination}`);
    }
  }, [initialCircuit]);

  // Synchronize when a saved draft is loaded from Settings -> Saved Trip Drafts
  React.useEffect(() => {
    if (!loadedDraft) return;
    setOrigin(loadedDraft.origin);
    setDestination(loadedDraft.destination);
    setStops(Array.isArray(loadedDraft.stops) ? loadedDraft.stops : []);
    setCircuitType(loadedDraft.circuit_type || "Multi-day circuit");
    setDuration(loadedDraft.duration || "3 Days, 2 Nights");
    if (loadedDraft.distance_km > 0) setDistanceKm(loadedDraft.distance_km);
    if (loadedDraft.start_date) setStartDate(loadedDraft.start_date);
    if (loadedDraft.end_date) setEndDate(loadedDraft.end_date);
    if (loadedDraft.pickup_time) setPickupTime(loadedDraft.pickup_time);
    if (loadedDraft.pickup_address) setPickupAddress(loadedDraft.pickup_address);
    setAdults(Math.max(1, loadedDraft.adults_count || 1));
    setChildren(Math.max(0, loadedDraft.children_count || 0));
    setSeniors(Math.max(0, loadedDraft.seniors_count || 0));
    setTrolleys(Math.max(0, loadedDraft.luggage_bags || 0));
    setDuffles(0);
    if (loadedDraft.target_budget > 0) setTargetBudget(loadedDraft.target_budget);
    if (Array.isArray(loadedDraft.amenities)) setAmenities(loadedDraft.amenities);
    const isRebook = loadedDraft.id.startsWith("rebook-");
    setRouteNote(
      isRebook
        ? `Rebooked from previous trip: ${loadedDraft.origin} → ${loadedDraft.destination} (fresh dates, no prior booking or payment data carried over).`
        : `Loaded saved draft: ${loadedDraft.title}`
    );
    showToast(
      isRebook
        ? `Rebooked route loaded: ${loadedDraft.origin} → ${loadedDraft.destination}`
        : `Loaded draft: ${loadedDraft.title}`,
      "info"
    );
    onClearLoadedDraft?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedDraft]);

  // Passengers & Luggage
  const [adults, setAdults] = useState(6);
  const [children, setChildren] = useState(2);
  const [seniors, setSeniors] = useState(0);
  const [trolleys, setTrolleys] = useState(8);
  const [duffles, setDuffles] = useState(0);

  const totalPax = adults + children + seniors;
  const totalBags = trolleys + duffles;

  // Partner-driven fare preference (optional max cap — default flexible)
  const [targetBudget, setTargetBudget] = useState(25000);
  const [useMaxBudgetCap, setUseMaxBudgetCap] = useState(false);
  const [maxBudgetCapInput, setMaxBudgetCapInput] = useState<string>("");

  // Sensible default preferences (optional heavy add-ons start unchecked)
  const [amenities, setAmenities] = useState<string[]>([
    "Dual AC & Reclining Pushback Seats",
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);

  // AI Trip Planner States
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiPrefilledFields, setAiPrefilledFields] = useState<string[]>([]);

  const handleAiPlanTransferred = (plan: TransferredAiPlan) => {
    const prefilled: string[] = [];
    if (plan.origin) {
      setOrigin(plan.origin);
      prefilled.push("Origin");
    }
    if (plan.destination) {
      setDestination(plan.destination);
      prefilled.push("Destination");
    }
    if (plan.stops && plan.stops.length > 0) {
      setStops(plan.stops);
      prefilled.push("Stops");
    }
    if (plan.circuit_type) {
      setCircuitType(plan.circuit_type);
      prefilled.push("Trip Type");
    }
    if (plan.duration) {
      setDuration(plan.duration);
      prefilled.push("Duration");
    }
    if (plan.distance_km) {
      setDistanceKm(plan.distance_km);
      prefilled.push("Distance");
    }
    if (typeof plan.adults_count === "number") {
      setAdults(plan.adults_count);
      prefilled.push("Adults");
    }
    if (typeof plan.children_count === "number") {
      setChildren(plan.children_count);
      prefilled.push("Children");
    }
    if (typeof plan.seniors_count === "number") {
      setSeniors(plan.seniors_count);
      prefilled.push("Seniors");
    }
    if (plan.luggage_bags) {
      setTrolleys(plan.luggage_bags);
      prefilled.push("Luggage");
    }
    if (plan.target_budget) {
      setTargetBudget(plan.target_budget);
      prefilled.push("Budget");
    }
    if (plan.amenities && plan.amenities.length > 0) {
      setAmenities(plan.amenities);
      prefilled.push("Amenities");
    }

    setAiPrefilledFields(prefilled);
    const engineLabel =
      plan.engine === "groq_live"
        ? "Groq Live AI (gpt-oss-120b)"
        : plan.engine === "gemini_live"
        ? "Gemini 2.5 Flash (Live)"
        : "Corridor Benchmark Engine";
    setAiNotice(
      `Itinerary pre-filled via ${engineLabel}. All parameters remain completely editable. Review and click "Submit Quote" to publish.`
    );
  };

  const recommendedTier = inferVehicleTier(totalPax, totalBags);
  const partnerEstimate = estimatePartnerCost({
    oneWayDistanceKm: oneWayDistanceKm > 0 ? oneWayDistanceKm : Math.max(100, Math.round(distanceKm / 2)),
    duration,
    circuitType,
    tier: recommendedTier,
  });
  const effectiveTargetBudget =
    useMaxBudgetCap && Number(maxBudgetCapInput) > 0
      ? Math.round(Number(maxBudgetCapInput))
      : partnerEstimate.total;
  const perPersonCost = totalPax > 0 ? Math.round(effectiveTargetBudget / totalPax) : 0;

  // Corridor stop suggestions (e.g. Golden Triangle)
  const stopSuggestions = getCorridorStopSuggestions(origin, destination, stops);

  // Determine matched vehicle class based on capacity matrix
  const getMatchedVehicleClass = (pax: number, bags: number) => {
    if (pax <= 4 && bags <= 4) return "Executive Sedan (Dzire / Etios)";
    if (pax <= 7 && bags <= 6) return "Innova Crysta / Premium SUV (6+1 / 7+1)";
    if (pax <= 16 && bags <= 14) return "Force Urbania / Tempo (12-16 Seater)";
    return "BharatBenz Executive Coach (19-26 Seater)";
  };

  const matchedVehicle = getMatchedVehicleClass(totalPax, totalBags);
  const vehicleThumbnail = getVehicleImage(undefined, matchedVehicle);

  const toggleAmenity = (item: string) => {
    if (amenities.includes(item)) {
      setAmenities(amenities.filter((a) => a !== item));
    } else {
      setAmenities([...amenities, item]);
    }
  };

  const addStop = (overrideName?: string) => {
    const candidate = (overrideName ?? newStopInput).trim();
    if (!candidate) return;
    if (stops.some((s) => s.toLowerCase() === candidate.toLowerCase())) {
      showToast(`${candidate} is already on your route`, "info");
      return;
    }
    setStops([...stops, candidate]);
    setNewStopInput("");
    setShowAddStop(false);
    setRouteNote(`Added stop: ${candidate}. Recalculating route distances...`);
  };

  const removeStop = (idx: number) => {
    setStops(stops.filter((_, i) => i !== idx));
  };

  const moveStop = (idx: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= stops.length) return;
    const next = [...stops];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setStops(next);
  };

  const handleLoadGoldenTriangle = () => {
    setOrigin("New Delhi");
    setDestination("Jaipur");
    const saved = user?.id ? loadUserProfileExtras(user.id).savedAddress : "";
    setPickupAddress(saved || "New Delhi");
    setStops(["Agra & Taj Mahal", "Fatehpur Sikri"]);
    setCircuitType("Multi-day circuit");
    setDuration("3 Days, 2 Nights");
    setAdults(4);
    setChildren(0);
    setSeniors(0);
    setTrolleys(4);
    setDuffles(0);
    setRouteNote("Golden Triangle test circuit loaded (Delhi → Agra → Fatehpur Sikri → Jaipur).");
    showToast("Golden Triangle circuit loaded", "success");
  };

  const handleRouteResolved = (
    totalKm: number,
    oneWayKm: number,
    data: RouteEstimateData
  ) => {
    setDistanceKm(totalKm);
    setOneWayDistanceKm(oneWayKm);
    setRouteVerified(true);
    const nextMap: Record<string, { fromPickupKm?: number; legKm?: number; legDuration?: string }> = {};
    (data.stop_coords || []).forEach((s) => {
      nextMap[s.name] = {
        fromPickupKm: s.distance_from_pickup_km,
        legKm: s.leg_distance_km,
        legDuration: s.leg_duration,
      };
    });
    setStopDistanceMap(nextMap);
    // Keep legacy targetBudget state synced with real partner estimate unless user set a cap
    if (!useMaxBudgetCap) {
      const synced = estimatePartnerCost({
        oneWayDistanceKm: oneWayKm,
        duration,
        circuitType,
        tier: inferVehicleTier(totalPax, totalBags),
      });
      setTargetBudget(synced.total);
    }
  };

  // Real route calculation via /api/route-estimate
  const handleRecalculateRoute = async () => {
    if (!origin.trim() || !destination.trim()) {
      setErrorMsg("Please enter both origin and destination");
      return;
    }

    setIsCalculatingRoute(true);
    setRouteNote(null);
    try {
      const res = await fetch("/api/route-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin, destination, stops }),
      });

      const rawText = await res.text();
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        throw new Error(`Routing service returned HTTP ${res.status}`);
      }

      if (!res.ok) {
        setRouteNote(data?.message || data?.error || "Could not calculate route distance.");
        return;
      }

      if (data?.distance_km) {
        const isRound = /round|circuit|multi/i.test(circuitType);
        const calculatedKm = isRound ? data.distance_km * 2 : data.distance_km;
        handleRouteResolved(calculatedKm, data.distance_km, data as RouteEstimateData);
        setRouteNote(`Verified road route: ${data.distance_km} km${isRound ? ` (≈ ${calculatedKm} km round)` : ""}`);
      } else if (data?.message) {
        setRouteNote(data.message);
      }
    } catch (err: any) {
      const msg = err?.message || "Live routing unavailable. Please retry.";
      setRouteNote(msg);
      showToast(msg, "error");
    } finally {
      setIsCalculatingRoute(false);
    }
  };

  const handlePublish = async () => {
    setErrorMsg(null);
    if (!origin.trim() || !destination.trim()) {
      setErrorMsg("Origin and destination are required.");
      return;
    }
    if (totalPax < 1) {
      setErrorMsg("At least 1 passenger is required.");
      return;
    }

    if (!user) {
      showToast(
        "Please sign in to publish your trip request — your route, stops, and preferences are preserved.",
        "info"
      );
      setShowAuthModal(true);
      return;
    }

    setIsSubmitting(true);
    try {
      const travelerId = user.id;
      const travelerName = profile?.full_name || user?.email?.split("@")[0] || "Group Traveller";

      const newTrip = await dataService.createTripRequest({
        traveler_id: travelerId,
        traveler_name: travelerName,
        circuit_title: `${origin} → ${destination}`,
        origin,
        destination,
        stops,
        circuit_type: circuitType,
        distance_km: distanceKm,
        start_date: startDate,
        end_date: endDate,
        duration,
        pickup_time: pickupTime,
        pickup_address: pickupAddress,
        travellers_count: totalPax,
        adults_count: adults,
        children_count: children,
        seniors_count: seniors,
        luggage_bags: totalBags,
        matched_vehicle_class: matchedVehicle,
        indicative_budget_min: partnerEstimate.rangeMin,
        indicative_budget_max: partnerEstimate.rangeMax,
        target_budget: effectiveTargetBudget,
        amenities,
      });

      onPublished(newTrip);
    } catch (e: any) {
      setErrorMsg(e.message || "Failed to publish trip request");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDraft = () => {
    if (!origin.trim() || !destination.trim()) {
      showToast("Enter pickup and destination cities before saving a draft.", "error");
      return;
    }
    saveTripDraft({
      title: `${origin.trim()} → ${destination.trim()}`,
      origin: origin.trim(),
      destination: destination.trim(),
      stops,
      circuit_type: circuitType,
      duration,
      distance_km: distanceKm,
      start_date: startDate,
      end_date: endDate,
      pickup_time: pickupTime,
      pickup_address: pickupAddress,
      adults_count: adults,
      children_count: children,
      seniors_count: seniors,
      luggage_bags: totalBags,
      target_budget: effectiveTargetBudget,
      amenities,
    });
    setDraftSaved(true);
    showToast("Saved to Settings → Saved Trip Drafts!", "success");
    setTimeout(() => setDraftSaved(false), 2500);
  };

  return (
    <div className="max-w-5xl mx-auto pb-24 md:pb-12 px-4 sm:px-6 space-y-5 pt-4">
      {/* 1. Scenic Mountain Hero Banner matching Column 4 of reference mockup */}
      <div className="relative rounded-2xl overflow-hidden h-48 sm:h-56 w-full p-5 flex flex-col justify-between shadow-xs">
        <Image
          src={DESTINATION_IMAGES.highwayHero}
          alt="Plan Your Group Journey"
          fill
          className="object-cover"
          priority
          sizes="(max-width: 768px) 100vw, 600px"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/20" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white">
            <Route className="w-4 h-4 text-white" />
          </div>
          <span className="text-[11px] font-semibold bg-[#DDF7ED] text-[#075E54] px-2.5 py-0.5 rounded-full uppercase tracking-wider">
            Verified Fleets
          </span>
        </div>

        <div className="relative z-10 space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Plan Your Group Journey
          </h1>
          <p className="text-xs sm:text-sm text-white/90">
            Get quotes from verified fleet partners for your outstation trip.
          </p>
        </div>
      </div>

      {/* Pre-populated Circuit Badge */}
      {initialCircuit && (
        <div className="bg-[#DDF7ED] border border-[#075E54]/25 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[#075E54] text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-[#DDF7ED]" />
            </span>
            <div>
              <p className="font-bold text-[#075E54]">
                Preloaded: {initialCircuit.title || `${origin} → ${destination}`}
              </p>
              <p className="text-[11px] text-[#172B2A]/80">
                Route benchmarks loaded. Customize your travel dates, passenger group, and pickup below.
              </p>
            </div>
          </div>
          {onClearInitialCircuit && (
            <button
              type="button"
              onClick={onClearInitialCircuit}
              className="text-[11px] font-semibold text-[#075E54] hover:underline shrink-0 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {/* Trip Plan Transfer Notice */}
      {aiNotice && (
        <div className="bg-[#DDF7ED] border border-[#075E54]/30 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[#075E54] text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-[#DDF7ED]" />
            </span>
            <div>
              <p className="font-bold text-[#075E54]">Trip Plan Applied</p>
              <p className="text-[11px] text-[#172B2A]/80">{aiNotice}</p>
              {aiPrefilledFields.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {aiPrefilledFields.map((f, i) => (
                    <span
                      key={i}
                      className="text-[10px] font-medium bg-[#075E54]/10 text-[#075E54] px-2 py-0.5 rounded-md"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiNotice(null)}
            className="text-[11px] font-semibold text-[#075E54] hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* #1 Saved Favourite Routes */}
      <SavedRoutesBar
        origin={origin}
        destination={destination}
        stops={stops}
        duration={duration}
        onApplyRoute={(r) => {
          setOrigin(r.origin);
          setDestination(r.destination);
          setStops(r.stops || []);
          if (r.duration) setDuration(r.duration);
          showToast(`Loaded ${r.origin} → ${r.destination}`, "success");
        }}
      />

      {/* 2. Trip Type Switcher matching Column 4 mockup: [One Way] [Round Trip] [Multi-City] */}
      <div className="bg-white rounded-2xl p-4 border border-[#E5EAF0] shadow-xs space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-[#172B2A]">Trip Type</label>
          <span className="text-[11px] text-[#718096]">{duration}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 bg-[#F7F8FA] p-1 rounded-xl border border-[#E5EAF0]">
          {["One Way", "Round Trip", "Multi-City"].map((t) => {
            const isSelected =
              (t === "One Way" && circuitType === "One-Way Outstation") ||
              (t === "Round Trip" && circuitType === "Round Trip") ||
              (t === "Multi-City" && circuitType === "Multi-day circuit");

            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  if (t === "One Way") setCircuitType("One-Way Outstation");
                  else if (t === "Round Trip") setCircuitType("Round Trip");
                  else setCircuitType("Multi-day circuit");
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#075E54] text-white shadow-xs"
                    : "text-[#718096] hover:text-[#172B2A]"
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Route Details Panel with Connected Vertical Tracker matching Column 4 mockup */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#718096]">
              Route Details
            </h2>
            {isRouteUpdating && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#075E54] bg-[#DDF7ED] px-2 py-0.5 rounded-full">
                <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                Updating route...
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const prevOrigin = origin;
                setOrigin(destination);
                setDestination(prevOrigin);
                setStops((prev) => [...prev].reverse());
                showToast("Swapped origin & destination", "info");
              }}
              title="Swap origin and destination"
              className="text-[11px] font-semibold text-[#075E54] hover:underline cursor-pointer"
            >
              ⇅ Swap
            </button>
            <button
              type="button"
              onClick={handleLoadGoldenTriangle}
              className="text-[11px] font-medium text-[#718096] hover:text-[#075E54] cursor-pointer"
            >
              Golden Triangle Preset
            </button>
            <button
              type="button"
              onClick={() => setIsEditingRoute(!isEditingRoute)}
              className="text-xs font-medium text-[#075E54] hover:underline cursor-pointer"
            >
              {isEditingRoute ? "Done Editing" : "Change Cities"}
            </button>
          </div>
        </div>

        {/* Vertical Connected Route Timeline */}
        <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#E5EAF0]">
          {/* Pickup location */}
          <div className="relative">
            <span className="absolute -left-6 top-1 w-4 h-4 rounded-full border-3 border-[#075E54] bg-white ring-2 ring-white" />
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-[#172B2A]">{origin}</div>
              <div className="text-xs text-[#718096]">
                {pickupAddress ? `Pickup location (${pickupAddress})` : "Pickup location"}
              </div>
            </div>
          </div>

          {/* Intermediate Stops with distances & reorder controls */}
          {stops.map((stop, i) => {
            const distInfo = stopDistanceMap[stop];
            return (
              <div key={`${stop}-${i}`} className="relative flex items-center justify-between gap-2 pr-1">
                <span className="absolute -left-6 top-1.5 w-3 h-3 rounded-full bg-amber-500 ring-2 ring-white" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#172B2A] truncate">
                    {i + 1}. {stop}
                  </div>
                  {typeof distInfo?.fromPickupKm === "number" && (
                    <div className="text-[10px] text-[#718096]">
                      +{distInfo.fromPickupKm} km from pickup
                      {typeof distInfo.legKm === "number" ? ` · Leg: ${distInfo.legKm} km` : ""}
                      {distInfo.legDuration ? ` (${distInfo.legDuration})` : ""}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveStop(i, "up")}
                    disabled={i === 0}
                    aria-label={`Move ${stop} up`}
                    className="p-1 text-slate-400 hover:text-[#075E54] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveStop(i, "down")}
                    disabled={i === stops.length - 1}
                    aria-label={`Move ${stop} down`}
                    className="p-1 text-slate-400 hover:text-[#075E54] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStop(i)}
                    aria-label={`Remove ${stop}`}
                    className="p-1 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}

          {/* Add Stop Button Pill Centered in Timeline */}
          <div className="relative pt-1 pb-1 space-y-2">
            <button
              type="button"
              onClick={() => setShowAddStop(!showAddStop)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DDF7ED] text-[#075E54] text-xs font-medium hover:bg-[#075E54] hover:text-white transition-all cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Stop</span>
            </button>

            {stopSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-[#718096] font-medium">Suggested along route:</span>
                {stopSuggestions.slice(0, 3).map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => addStop(s.name)}
                    className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F7F8FA] border border-[#E5EAF0] text-[#172B2A] hover:border-[#075E54] hover:text-[#075E54] transition-colors cursor-pointer"
                  >
                    + {s.name}
                    {s.approxFromOriginKm ? ` (~${s.approxFromOriginKm} km)` : ""}
                  </button>
                ))}
              </div>
            )}
          </div>

          {showAddStop && (
            <div className="flex gap-2 pt-1">
              <div className="flex-1">
                <PlaceAutocompleteInput
                  value={newStopInput}
                  onChange={setNewStopInput}
                  onSelect={(place) => addStop(place.name)}
                  onEnter={() => addStop()}
                  placeholder="Search city or stop (e.g. Mathura, Fatehpur Sikri)"
                  ariaLabel="Add intermediate stop"
                  showIcon={false}
                  className="w-full text-xs px-3 py-2 border border-[#E5EAF0] rounded-lg focus:outline-none focus:border-[#075E54] bg-white text-[#172B2A]"
                />
              </div>
              <button
                type="button"
                onClick={() => addStop()}
                className="bg-[#075E54] hover:bg-[#064e46] text-white px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          )}

          {/* Destination */}
          <div className="relative">
            <span className="absolute -left-6 top-1 w-4 h-4 rounded-full bg-red-600 ring-2 ring-white" />
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-[#172B2A]">{destination}</div>
              <div className="text-xs text-[#718096]">
                {routeVerified
                  ? `Final destination (${oneWayDistanceKm} km one-way · ≈ ${distanceKm} km billable)`
                  : `Final destination (distance updates live from map below)`}
              </div>
            </div>
          </div>
        </div>

        {/* Expandable Inline City Editor */}
        {isEditingRoute && (
          <div className="pt-3 border-t border-[#E5EAF0] space-y-2.5 animate-in fade-in duration-150">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium text-[#172B2A] block mb-1">Origin City</label>
                <PlaceAutocompleteInput
                  value={origin}
                  onChange={setOrigin}
                  placeholder="Search origin city"
                  ariaLabel="Origin city"
                  showIcon={false}
                  className="w-full text-xs p-2 rounded-lg border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#172B2A] block mb-1">Destination</label>
                <PlaceAutocompleteInput
                  value={destination}
                  onChange={setDestination}
                  placeholder="Search destination city"
                  ariaLabel="Destination city"
                  showIcon={false}
                  className="w-full text-xs p-2 rounded-lg border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-medium text-[#172B2A] block mb-1">Pickup Address</label>
              <PlaceAutocompleteInput
                value={pickupAddress}
                onChange={setPickupAddress}
                onSelect={(place) => setPickupAddress(place.displayName)}
                placeholder="Search pickup landmark or street"
                ariaLabel="Pickup address"
                showIcon={false}
                className="w-full text-xs p-2 rounded-lg border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRecalculateRoute}
                disabled={isCalculatingRoute}
                className="flex items-center gap-1.5 text-xs font-medium text-white bg-[#075E54] hover:bg-[#064e46] px-3.5 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCalculatingRoute ? "animate-spin" : ""}`} />
                <span>{isCalculatingRoute ? "Calculating Road Distance..." : "Recalculate Distance"}</span>
              </button>
            </div>
          </div>
        )}

        {routeNote && (
          <p className="text-xs text-[#075E54] font-medium bg-[#DDF7ED] p-2 rounded-lg">
            {routeNote}
          </p>
        )}
      </div>

      {/* Interactive OpenStreetMap Route Preview & Live Cost Breakdown */}
      <RouteMapCostPanel
        origin={origin}
        destination={destination}
        stops={stops}
        duration={duration}
        circuitType={circuitType}
        totalPax={totalPax}
        totalBags={totalBags}
        onDistanceResolved={handleRouteResolved}
        onRouteLoadingChange={setIsRouteUpdating}
        onApplyRecommendedOrder={(ordered) => {
          setStops(ordered);
          showToast("Stops reordered along pickup → destination route", "success");
        }}
      />

      {/* 4. Travel Dates Panel matching Column 4 mockup */}
      <div className="bg-white rounded-2xl p-4 border border-[#E5EAF0] shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#DDF7ED] text-[#075E54] shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#718096]">Travel Dates</div>
            <div className="text-sm font-bold text-[#172B2A] mt-0.5">
              {startDate} – {endDate}
            </div>
            <div className="text-[11px] text-[#718096]">({duration}) · Pickup {pickupTime}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="text-xs p-1.5 rounded-lg border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54]"
          />
        </div>
      </div>

      {/* 5. Travellers Panel matching Column 4 mockup */}
      <div className="bg-white rounded-2xl p-4 border border-[#E5EAF0] shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#DDF7ED] text-[#075E54] shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#718096]">Travellers</div>
            <div className="text-sm font-bold text-[#172B2A] mt-0.5">
              {totalPax} Travellers
            </div>
            <div className="text-[11px] text-[#718096]">
              {adults} Adults, {children} Kids, {seniors} Elders
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <div className="flex items-center gap-1">
            <span className="text-[#718096]">Ad:</span>
            <select
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
              className="bg-[#F7F8FA] border border-[#E5EAF0] rounded-lg px-2 py-1 text-xs font-semibold text-[#172B2A]"
            >
              {[1, 2, 4, 6, 8, 10, 12, 14, 16, 20].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[#718096]">Kd:</span>
            <select
              value={children}
              onChange={(e) => setChildren(Number(e.target.value))}
              className="bg-[#F7F8FA] border border-[#E5EAF0] rounded-lg px-2 py-1 text-xs font-semibold text-[#172B2A]"
            >
              {[0, 1, 2, 3, 4, 5, 6, 8].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[#718096]">El:</span>
            <select
              value={seniors}
              onChange={(e) => setSeniors(Number(e.target.value))}
              className="bg-[#F7F8FA] border border-[#E5EAF0] rounded-lg px-2 py-1 text-xs font-semibold text-[#172B2A]"
            >
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 6. Luggage Panel matching Column 4 mockup */}
      <div className="bg-white rounded-2xl p-4 border border-[#E5EAF0] shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#DDF7ED] text-[#075E54] shrink-0">
            <Luggage className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#718096]">Luggage</div>
            <div className="text-sm font-bold text-[#172B2A] mt-0.5">
              {totalBags} Bags (Suitcases)
            </div>
            <div className="text-[11px] text-[#718096]">{trolleys} Trolleys, {duffles} Small Bags</div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            value={trolleys}
            onChange={(e) => setTrolleys(Number(e.target.value))}
            className="bg-[#F7F8FA] border border-[#E5EAF0] rounded-lg px-2.5 py-1 text-xs font-semibold text-[#172B2A]"
          >
            {[0, 2, 4, 6, 8, 10, 12, 14].map((n) => (
              <option key={n} value={n}>{n} Trolleys</option>
            ))}
          </select>
        </div>
      </div>

      {/* 7. Preferred Vehicle Preview Card matching Column 4 mockup */}
      <div className="bg-white rounded-2xl p-4 border border-[#E5EAF0] shadow-xs space-y-2">
        <div className="text-xs font-semibold text-[#718096] uppercase tracking-wider">
          Preferred Vehicle
        </div>
        <div className="p-3 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-16 h-12 rounded-lg overflow-hidden relative bg-slate-100 shrink-0 border border-[#E5EAF0]">
              <Image
                src={vehicleThumbnail}
                alt={matchedVehicle}
                fill
                className="object-cover"
                sizes="64px"
              />
            </div>
            <div>
              <div className="text-sm font-bold text-[#172B2A]">{matchedVehicle}</div>
              <div className="text-xs text-[#718096]">Matched to {totalPax} pax & {totalBags} bags</div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#718096] shrink-0" />
        </div>
      </div>

      {/* 8. Partner-Driven Fare Estimate (replaces arbitrary Target Budget slider) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[#172B2A] text-sm sm:text-base">
              Partner-Driven Fare Estimate
            </h3>
            <p className="text-xs text-[#718096] mt-0.5 leading-snug">
              Verified fleet partners quote using fixed rate cards (₹{partnerEstimate.rateCard.ratePerKm}/km + driver allowance + tolls) — no need to guess a budget.
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="text-lg font-bold text-[#075E54]">
              ₹{effectiveTargetBudget.toLocaleString("en-IN")}
            </span>
            <div className="text-[11px] text-[#718096]">
              ~₹{perPersonCost.toLocaleString("en-IN")} / person
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F0FAF6] border border-[#075E54]/20 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#172B2A] font-medium">
            Expected quote range ({partnerEstimate.rateCard.shortLabel})
          </span>
          <span className="font-bold text-[#075E54]">
            ₹{partnerEstimate.rangeMin.toLocaleString("en-IN")} – ₹{partnerEstimate.rangeMax.toLocaleString("en-IN")}
          </span>
        </div>

        {/* Optional Max Budget Cap Preference */}
        <div className="pt-1 border-t border-[#E5EAF0]">
          <button
            type="button"
            onClick={() => setUseMaxBudgetCap(!useMaxBudgetCap)}
            className="text-xs font-medium text-[#718096] hover:text-[#075E54] flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              {useMaxBudgetCap
                ? "Using optional max budget preference (click to let partners quote freely)"
                : "Optional: Share a max budget preference with partners"}
            </span>
          </button>

          {useMaxBudgetCap && (
            <div className="mt-2.5 flex items-center gap-2">
              <span className="text-xs font-semibold text-[#172B2A]">Max ₹</span>
              <input
                type="number"
                min={partnerEstimate.rangeMin > 5000 ? 5000 : 1000}
                step={500}
                value={maxBudgetCapInput}
                onChange={(e) => setMaxBudgetCapInput(e.target.value)}
                placeholder={String(partnerEstimate.total)}
                className="flex-1 text-xs px-3 py-2 rounded-lg border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54]"
              />
              <button
                type="button"
                onClick={() => setMaxBudgetCapInput(String(partnerEstimate.total))}
                className="px-2.5 py-2 rounded-lg bg-[#F7F8FA] border border-[#E5EAF0] text-[11px] font-semibold text-[#075E54] hover:bg-[#DDF7ED] cursor-pointer"
              >
                Use Est.
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Corridor Amenities — compact 3-column chips */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5EAF0] shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-[#172B2A] text-sm">Trip Preferences</h3>
          <span className="text-[11px] text-[#718096]">Optional</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            {
              title: "Dual AC & Reclining Pushback Seats",
              short: "Dual AC & Pushback",
            },
            {
              title: "Waterproof Carrier Roof Rack",
              short: "Roof Luggage Rack",
            },
            {
              title: "Bilingual Driver (Hindi & English)",
              short: "Hindi / EN Driver",
            },
          ].map((item, i) => {
            const checked = amenities.includes(item.title);
            return (
              <button
                key={i}
                type="button"
                onClick={() => toggleAmenity(item.title)}
                className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  checked
                    ? "bg-[#DDF7ED]/50 border-[#075E54] text-[#075E54]"
                    : "bg-[#F7F8FA] border-[#E5EAF0] text-[#475569] hover:border-[#075E54]/40"
                }`}
              >
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${checked ? "text-[#075E54]" : "text-slate-300"}`} />
                <span className="truncate">{item.short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* #1 Convoy Planner, #6 Highway Stops & #8 Peak Demand Badge */}
      {origin.trim() && destination.trim() && (
        <>
          {/* #1 Optional Flight / Train PNR Arrival Note */}
          <div className="bg-white rounded-2xl border border-[#E5EAF0] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs">
              <span className="font-semibold text-[#172B2A]">Flight / Train Pickup Sync</span>
              <span className="text-[#718096] ml-1.5 text-[11px]">(optional)</span>
            </div>
            <input
              type="text"
              value={flightTrainRef}
              onChange={(e) => setFlightTrainRef(e.target.value.toUpperCase().slice(0, 24))}
              placeholder="e.g. 6E-2142 / 12951 Rajdhani"
              className="sm:w-56 px-3 py-1.5 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] focus:bg-white text-xs font-mono text-[#172B2A] focus:outline-none focus:border-[#075E54]"
            />
          </div>

          <ConvoyAndCorridorPanel
            origin={origin}
            destination={destination}
            stops={stops}
            startDate={startDate}
            paxCount={totalPax}
            luggageBags={totalBags}
          />

          {/* Smart Extras: Duration Presets, Luggage Meter, Night Safety, CO2 Estimate & Fleet Note */}
          <SmartTripExtrasPack
            distanceKm={distanceKm}
            totalPax={totalPax}
            totalBags={totalBags}
            pickupTime={pickupTime}
            matchedVehicle={matchedVehicle}
            onSelectDurationPreset={(label, days) => {
              setDuration(label);
              const base = new Date(startDate);
              if (!Number.isNaN(base.getTime())) {
                const end = new Date(base);
                end.setDate(end.getDate() + Math.max(0, days - 1));
                setEndDate(end.toISOString().slice(0, 10));
              }
            }}
          />

          {/* Smart Hill-Road & Season Safety Advisory */}
          <HillRoadAdvisory
            origin={origin}
            destination={destination}
            stops={stops}
            startDate={startDate}
          />

          {/* Live Route Weather Warnings (Open-Meteo) */}
          <RouteWeatherCard
            origin={origin}
            destination={destination}
            stops={stops}
          />

          {/* Real Highway Fuel / CNG / EV Stop Lookup (OpenStreetMap Overpass) */}
          <RouteFuelStopsCard
            origin={origin}
            destination={destination}
            onAddStop={(stopName) => {
              if (!stops.includes(stopName)) {
                setStops((prev) => [...prev, stopName]);
              }
            }}
          />

          {/* More Planning Tools: Convoy Bundle, Master List, Festival Alert, One-Way vs Round & Packing List */}
          <TripPlanningSuperPack
            distanceKm={distanceKm}
            startDate={startDate}
            destination={destination}
            estimatedTotal={partnerEstimate.total}
            isRoundTrip={!circuitType.toLowerCase().includes("one-way")}
          />

          {/* Nearby Budget Hotels Helper (strictly user-entered budget + live Google Maps link) */}
          <NearbyBudgetHotelsCard
            destination={destination}
            stops={stops}
            totalPax={totalPax}
            tripDays={Math.max(1, parseInt((duration.match(/(\d+)\s*[dD]/) || [])[1] || "1", 10))}
            cabEstimateTotal={partnerEstimate.total}
            includeStayInSplit={includeStayInSplit}
            onIncludeStayChange={setIncludeStayInSplit}
            onStayTotalChange={setEstimatedStayTotal}
          />

          {/* #1 Fare Alert, #2 Add-Ons, #4 Fuel Note & #5 Full Multi-Stop Google Maps Route */}
          <FareAlertAndAddonsCard
            origin={origin}
            destination={destination}
            stops={stops}
            estimatedTotal={partnerEstimate.total}
            selectedAddons={amenities}
            onToggleAddon={toggleAmenity}
          />

          {/* #4 Day-by-Day Visual Itinerary Builder */}
          <DayItineraryBuilder
            origin={origin}
            destination={destination}
            stops={stops}
            days={Math.max(1, parseInt((duration.match(/(\d+)\s*[dD]/) || [])[1] || "1", 10))}
          />
        </>
      )}

      {/* Operator Standard Guarantee */}
      <div className="bg-[#F7F8FA] rounded-2xl p-4 border border-[#E5EAF0] space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#075E54]">
          <ShieldCheck className="w-4 h-4 text-[#075E54]" />
          TRIPVAHAN OPERATOR STANDARD
        </div>
        <p className="text-xs text-[#718096] leading-relaxed">
          Matches are restricted strictly to commercial Yellow-Plate vehicles with valid interstate permits, speed governors, and comprehensive passenger insurance.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Sign-in clarity notice when unauthenticated */}
      {!user && (
        <div className="p-3 bg-[#F0FAF6] border border-[#075E54]/20 rounded-xl text-xs text-[#172B2A] flex items-center justify-between gap-2">
          <span>
            Sign in required to publish your trip request. Your route and preferences stay saved on this screen.
          </span>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="text-[#075E54] font-semibold hover:underline shrink-0 cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      {/* Primary Action Button matching Column 4 mockup */}
      <div className="space-y-2 pt-2">
        {origin.trim() && destination.trim() && distanceKm > 0 && (
          <details className="group rounded-2xl border border-[#E5EAF0] bg-white overflow-hidden">
            <summary className="px-4 py-3 text-xs font-semibold text-[#172B2A] hover:bg-[#F7F8FA] cursor-pointer list-none flex items-center justify-between gap-2 select-none">
              <span>Optional: Fare Split &amp; {partnerEstimate.rateCard.minKmPerDay || 250} km/day Details</span>
              <span className="text-[11px] font-medium text-[#075E54] group-open:hidden">
                Show
              </span>
              <span className="text-[11px] font-medium text-[#718096] hidden group-open:inline">
                Hide
              </span>
            </summary>
            <div className="p-3 pt-0 space-y-4 border-t border-[#E5EAF0]">
              <DayWiseSlabCard
                oneWayDistanceKm={distanceKm}
                days={Math.max(1, parseInt((duration.match(/(\d+)\s*[dD]/) || [])[1] || "1", 10))}
                ratePerKm={partnerEstimate.rateCard.ratePerKm}
                minKmPerDay={partnerEstimate.rateCard.minKmPerDay}
                slabSourceLabel={
                  partnerEstimate.rateCard.minKmPerDay && partnerEstimate.rateCard.minKmPerDay !== 250
                    ? `partner rate card (${partnerEstimate.rateCard.minKmPerDay} km/day)`
                    : "standard 250 km/day commercial slab"
                }
                isRoundTrip={!circuitType.toLowerCase().includes("one-way")}
                vehicleLabel={partnerEstimate.rateCard.shortLabel}
              />
              <GroupFareSplitCard
                title={
                  includeStayInSplit
                    ? `${origin} → ${destination} (Cab + Stay)`
                    : `${origin} → ${destination}`
                }
                totalAmountInr={
                  includeStayInSplit
                    ? partnerEstimate.total + estimatedStayTotal
                    : partnerEstimate.total
                }
                defaultTravellersCount={totalPax}
                defaultHalfWeightCount={children}
                label={
                  includeStayInSplit
                    ? "Group Fare Split Calculator (Est. Cab + Stay)"
                    : "Group Fare Split Calculator (Estimated)"
                }
              />
            </div>
          </details>
        )}

        <button
          type="button"
          onClick={handlePublish}
          disabled={isSubmitting}
          className="w-full py-3.5 px-5 active:scale-[0.99] text-white rounded-xl font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer bg-[#075E54] hover:bg-[#064e46]"
        >
          {isSubmitting ? (
            <span>Publishing to Fleet Partners...</span>
          ) : !user ? (
            <span>Sign In to Publish Trip Request →</span>
          ) : (
            <>
              <span>Publish Trip &amp; Get Quotes →</span>
            </>
          )}
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="w-full py-2.5 px-4 bg-white hover:bg-[#F7F8FA] text-[#475569] hover:text-[#172B2A] border border-[#E5EAF0] rounded-xl font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <BookmarkCheck className="w-4 h-4 text-[#075E54]" />
            {draftSaved ? "Saved to Drafts!" : "Save Draft"}
          </button>

          {origin.trim() && destination.trim() && (
            <button
              type="button"
              onClick={() => setShowProposalModal(true)}
              className="w-full py-2.5 px-4 bg-[#F7F8FA] hover:bg-[#DDF7ED] text-[#075E54] border border-[#075E54]/20 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>PDF Proposal / Brochure</span>
            </button>
          )}
        </div>

        {origin.trim() && destination.trim() && (
          <GroupShareBar
            title="Share Itinerary with Group"
            subtitle="Send route, dates, group size & fare estimate via WhatsApp or clipboard."
            shareText={buildPlanShareText({
              origin,
              destination,
              stops,
              circuitType,
              startDate,
              endDate,
              duration,
              travellersCount: totalPax,
              luggageBags: totalBags,
              distanceKm,
              matchedVehicle,
              estimateMin: partnerEstimate.rangeMin,
              estimateMax: partnerEstimate.rangeMax,
            })}
          />
        )}
      </div>

      {/* Trust Badges */}
      <div className="flex items-center justify-center gap-4 text-xs text-[#718096] font-normal pt-1">
        <span className="flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#075E54]" /> Zero Commission Pilot
        </span>
        <span>·</span>
        <span className="flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#075E54]" /> Verified Fleets
        </span>
        <span>·</span>
        <span className="flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#075E54]" /> Commercial Permits
        </span>
      </div>

      {/* Auth Modal for unauthenticated trip publication */}
      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />

      {/* Printable Group Trip Proposal / Brochure */}
      <TripProposalModal
        isOpen={showProposalModal}
        onClose={() => setShowProposalModal(false)}
        origin={origin}
        destination={destination}
        stops={stops}
        circuitType={circuitType}
        startDate={startDate}
        endDate={endDate}
        duration={duration}
        pickupTime={pickupTime}
        pickupAddress={pickupAddress}
        totalPax={totalPax}
        adults={adults}
        childrenCount={children}
        seniors={seniors}
        luggageBags={totalBags}
        matchedVehicle={matchedVehicle}
        distanceKm={distanceKm}
        days={Math.max(1, parseInt((duration.match(/(\d+)\s*[dD]/) || [])[1] || "1", 10))}
        ratePerKm={partnerEstimate.rateCard.ratePerKm}
        minKmPerDay={partnerEstimate.rateCard.minKmPerDay}
        estimatedTotal={partnerEstimate.total}
        rangeMin={partnerEstimate.rangeMin}
        rangeMax={partnerEstimate.rangeMax}
        amenities={amenities}
      />

      {/* Tripvahan Assistant Modal */}
      <AiTripPlannerModal
        isOpen={showAiModal}
        onClose={() => setShowAiModal(false)}
        onTransferToForm={handleAiPlanTransferred}
        onNavigateTab={onNavigateTab}
        activeTripContext={{
          origin,
          destination,
          stops,
          distance_km: distanceKm,
          duration,
          travellers_count: totalPax,
          target_budget: effectiveTargetBudget,
        }}
      />
    </div>
  );
}

