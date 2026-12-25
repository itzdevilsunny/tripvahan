"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Clock,
  Car,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  Send,
  Save,
  Check,
  Fuel,
  Info,
} from "lucide-react";
import { Quotation, TripRequest, Vehicle } from "@/lib/types";
import { dataService } from "@/lib/dataService";
import { useAuth } from "@/lib/authContext";
import { useToast } from "@/components/common/ToastProvider";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  SavedPartnerRateCard,
  VehicleRateCard,
  estimatePartnerCost,
} from "@/lib/routeUtils";
import {
  QuoteTemplate,
  deleteQuoteTemplate,
  loadQuoteTemplates,
  saveQuoteTemplate,
} from "@/lib/quoteTemplates";
import {
  SHOWCASE_EVENT,
  isShowcaseModeEnabled,
  saveShowcaseQuote,
  setShowcaseModeEnabled,
} from "@/lib/showcaseMode";
import AuthModal from "@/components/common/AuthModal";

interface QuoteSubmitterModalProps {
  tripRequest: TripRequest | null;
  onClose: () => void;
  onQuotationSubmitted: (quote: Quotation) => void;
}

export default function QuoteSubmitterModal({
  tripRequest,
  onClose,
  onQuotationSubmitted,
}: QuoteSubmitterModalProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState(false);

  useEffect(() => {
    const sync = () => setShowcaseMode(isShowcaseModeEnabled());
    sync();
    window.addEventListener(SHOWCASE_EVENT, sync);
    return () => window.removeEventListener(SHOWCASE_EVENT, sync);
  }, []);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");

  // Step 2 Calculator state
  const [baseFuelRate, setBaseFuelRate] = useState<number>(18500);
  const [nightAllowance, setNightAllowance] = useState<number>(2000);
  const [includeTolls, setIncludeTolls] = useState<boolean>(true);
  const [tollsAmount, setTollsAmount] = useState<number>(4300);

  // Step 3 Terms state
  const [validityHours, setValidityHours] = useState<number>(48);
  const [operatorNote, setOperatorNote] = useState<string>(
    "Well-maintained commercial vehicle with high headroom, sanitized interior, dual mobile charging ports at each seat, and a veteran hill/expressway chauffeur."
  );

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedDraft, setSavedDraft] = useState<boolean>(false);

  // Partner Rate Cards & Quote Templates state
  const [rateCards, setRateCards] = useState<SavedPartnerRateCard[]>([]);
  const [rateCardSourceLabel, setRateCardSourceLabel] = useState<string | null>(null);
  const [templates, setTemplates] = useState<QuoteTemplate[]>([]);
  const [newTemplateName, setNewTemplateName] = useState<string>("");
  const [showSaveTemplateInput, setShowSaveTemplateInput] = useState<boolean>(false);
  const [customInclusions, setCustomInclusions] = useState<string[] | null>(null);
  const [customExclusions, setCustomExclusions] = useState<string[] | null>(null);

  useEffect(() => {
    setTemplates(loadQuoteTemplates());
  }, []);

  useEffect(() => {
    async function loadRateCards() {
      if (!user?.id || !isSupabaseConfigured) {
        setRateCards([]);
        return;
      }
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch("/api/partner/rate-cards", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) return;
        const json = await res.json();
        if (Array.isArray(json?.data)) setRateCards(json.data);
      } catch {
        // Leave empty — falls back clearly to Default Reference rates
      }
    }
    loadRateCards();
  }, [user?.id]);

  useEffect(() => {
    async function loadVehicles() {
      if (!user?.id) {
        setVehicles([]);
        setSelectedVehicleId("");
        return;
      }
      const data = await dataService.getVehicles(user.id);
      if (data.length > 0) {
        setVehicles(data);
        setSelectedVehicleId(data[0].id);
      } else {
        setVehicles([]);
        setSelectedVehicleId("");
      }
    }
    loadVehicles();
  }, [profile, user]);

  if (!tripRequest) return null;

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];

  const resolveVehicleTier = (veh?: Vehicle): VehicleRateCard["id"] => {
    const cat = String(veh?.category || "").toLowerCase();
    const name = String(veh?.name || "").toLowerCase();
    if (cat.includes("coach") || cat.includes("bus") || name.includes("coach")) return "coach";
    if (cat.includes("tempo") || cat.includes("urbania") || name.includes("tempo") || name.includes("urbania")) {
      return "tempo";
    }
    if (cat.includes("sedan") || name.includes("dzire") || name.includes("etios")) return "sedan";
    return "suv";
  };

  const handleAutoFillFromRateCard = () => {
    const tier = resolveVehicleTier(selectedVehicle);
    const saved =
      rateCards.find((c) => c.vehicle_id && c.vehicle_id === selectedVehicle?.id) ||
      rateCards.find((c) => c.vehicle_category === tier && !c.vehicle_id);
    const totalKm = Math.max(50, Number(tripRequest.distance_km) || 300);
    const isOneWay = /one[-\s]?way/i.test(String(tripRequest.circuit_type || ""));
    const oneWayKm = isOneWay ? totalKm : Math.max(50, Math.round(totalKm / 2));

    const est = estimatePartnerCost({
      oneWayDistanceKm: oneWayKm,
      duration: tripRequest.duration || "1 Day",
      circuitType: tripRequest.circuit_type || "Multi-day circuit",
      tier,
      customRateCard: saved
        ? {
            ratePerKm: Number(saved.rate_per_km),
            minKmPerDay: Number(saved.min_km_per_day),
            driverAllowancePerDay: Number(saved.driver_allowance_per_day),
            tollFactorPerKm:
              typeof saved.toll_factor_per_km === "number"
                ? saved.toll_factor_per_km
                : undefined,
            nightChargePerNight:
              typeof saved.night_charge_per_night === "number"
                ? saved.night_charge_per_night
                : 0,
          }
        : undefined,
    });

    setBaseFuelRate(est.fuelAndVehicle);
    setNightAllowance(est.driverAllowance);
    setTollsAmount(est.estimatedTolls);
    const label = saved ? "Saved Rate Card" : "Default Reference";
    setRateCardSourceLabel(`${label} (${est.rateCard.shortLabel} · ₹${est.rateCard.ratePerKm}/km)`);
    showToast(`Auto-filled from ${label} (${est.rateCard.shortLabel})`, "success");
  };

  const handleApplyTemplate = (tpl: QuoteTemplate) => {
    setValidityHours(tpl.validity_hours);
    setIncludeTolls(tpl.include_tolls);
    setOperatorNote(tpl.operator_note);
    setCustomInclusions(tpl.inclusions);
    setCustomExclusions(tpl.exclusions);
    showToast(`Applied template: ${tpl.name}`, "info");
  };

  const handleSaveCurrentTemplate = () => {
    const cleanName = newTemplateName.trim();
    if (!cleanName) {
      showToast("Enter a short name for your template", "error");
      return;
    }
    const updated = saveQuoteTemplate({
      name: cleanName,
      validity_hours: validityHours,
      include_tolls: includeTolls,
      operator_note: operatorNote,
      inclusions:
        customInclusions || [
          `Fuel for complete ${tripRequest.distance_km} km route itinerary`,
          "Chauffeur uniform, night stay bata & meals",
          "Dual AC operation across highways & cities",
        ],
      exclusions:
        customExclusions || [
          "Monument entry tickets / Guide fee",
          "Hotel overnight parking charges (if levied)",
        ],
    });
    setTemplates(updated);
    setNewTemplateName("");
    setShowSaveTemplateInput(false);
    showToast(`Saved quote template "${cleanName}"`, "success");
  };

  const handleDeleteTemplate = (id: string) => {
    setTemplates(deleteQuoteTemplate(id));
    showToast("Template removed", "info");
  };

  const totalQuote =
    baseFuelRate + nightAllowance + (includeTolls ? tollsAmount : 0);
  const perPersonFare =
    tripRequest.travellers_count > 0
      ? Math.round(totalQuote / tripRequest.travellers_count)
      : totalQuote;

  const handleSubmit = async () => {
    setErrorMsg(null);
    // Demo Showcase Mode: submit client-side showcase quote (ZERO server auth bypass)
    if (showcaseMode && (!user || profile?.role !== "operator" || profile?.verified === false)) {
      const demoVehicle = selectedVehicle || {
        id: "demo-showcase-vehicle",
        name: "Toyota Innova Crysta (Demo)",
        category: "Innova Crysta",
        registration_number: "DL-01-DEMO-2026",
        model_year: 2025,
        image_url:
          "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
      };
      const demoQuote = {
        id: `showcase-quote-${Date.now()}`,
        trip_request_id: tripRequest.id,
        trip_code: tripRequest.trip_code,
        operator_id: "demo-showcase-operator",
        operator_name: "Tripvahan Demo Fleet",
        operator_rating: 0,
        reviews_count: 0,
        vehicle_id: demoVehicle.id,
        vehicle_name: demoVehicle.name,
        vehicle_category: demoVehicle.category,
        vehicle_reg: demoVehicle.registration_number,
        vehicle_image: demoVehicle.image_url,
        model_year: demoVehicle.model_year || 2025,
        badge: "Demo Showcase",
        base_vehicle_fuel_rate: baseFuelRate,
        driver_night_allowance: nightAllowance,
        tolls_state_permit_taxes: includeTolls ? tollsAmount : 0,
        total_quote: totalQuote,
        per_person_fare: perPersonFare,
        inclusions:
          customInclusions || [
            `Fuel for complete ${tripRequest.distance_km} km route itinerary`,
            "Chauffeur uniform, night stay bata & meals",
            "Dual AC operation across highways & cities",
          ],
        exclusions:
          customExclusions || [
            "Monument entry tickets / Guide fee",
            "Hotel overnight parking charges (if levied)",
          ],
        validity_hours: validityHours,
        operator_note: operatorNote || "Submitted via SEVA First Demo Showcase Mode.",
        status: "pending" as const,
        created_at: new Date().toISOString(),
      };
      saveShowcaseQuote(demoQuote);
      showToast(
        `Demo Showcase quote ₹${totalQuote.toLocaleString("en-IN")} added! Open Cab Offers to compare.`,
        "success"
      );
      onQuotationSubmitted(demoQuote);
      return;
    }

    if (!user) {
      showToast(
        "Please sign in as a verified Fleet Partner to submit your quotation — your quote amounts are preserved.",
        "info"
      );
      setShowAuthModal(true);
      return;
    }
    if (profile && profile.role !== "operator") {
      setErrorMsg("Fleet Operator Account Required: You must be registered as an operator to quote on itineraries.");
      return;
    }
    if (profile && profile.verified === false) {
      setErrorMsg("Compliance Verification Required: Unverified fleet operators cannot submit quotes to passenger circuits until approved by platform administrators.");
      return;
    }
    if (!selectedVehicle?.id) {
      setErrorMsg("No commercial vehicle selected. Please register a vehicle in the Fleet Console before quoting.");
      return;
    }
    setIsSubmitting(true);
    try {
      const opId = user.id;
      const opName = profile?.operator_name || profile?.full_name || "Commercial Fleet Partner";

      const newQuote = await dataService.submitQuotation({
        trip_request_id: tripRequest.id,
        trip_code: tripRequest.trip_code,
        operator_id: opId,
        operator_name: opName,
        operator_rating: profile?.rating || 0,
        reviews_count: profile?.reviews_count || 0,
        vehicle_id: selectedVehicle.id,
        vehicle_name: selectedVehicle.name,
        vehicle_category: selectedVehicle.category,
        vehicle_reg: selectedVehicle.registration_number,
        vehicle_image:
          selectedVehicle.image_url ||
          "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
        model_year: selectedVehicle.model_year || 2023,
        badge: profile?.verified ? "Tier-1 Verified Partner" : "Pending Verification",
        base_vehicle_fuel_rate: baseFuelRate,
        driver_night_allowance: nightAllowance,
        tolls_state_permit_taxes: includeTolls ? tollsAmount : 0,
        total_quote: totalQuote,
        per_person_fare: perPersonFare,
        inclusions:
          customInclusions || [
            `Fuel for complete ${tripRequest.distance_km} km route itinerary`,
            "Chauffeur uniform, night stay bata & meals",
            "All interstate entry permits (UP & Rajasthan)",
            "Dual AC operation across highways & cities",
          ],
        exclusions:
          customExclusions || [
            "Monument entry tickets / Guide fee",
            "Hotel overnight parking charges (if levied)",
          ],
        validity_hours: validityHours,
        operator_note: operatorNote,
      });

      onQuotationSubmitted(newQuote);
    } catch (e: any) {
      setErrorMsg(e.message || "Failed to submit quotation");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-[#E5EAF0] overflow-hidden my-6">
        {/* Header Bar */}
        <div className="bg-[#075E54] px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 text-white">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#DDF7ED] uppercase tracking-wider">
                  Req #{tripRequest.trip_code}
                </span>
                <span className="text-[10px] bg-white/20 text-white px-2 py-0.5 rounded-full flex items-center gap-1 font-medium">
                  <Clock className="w-2.5 h-2.5" /> Open for Bids
                </span>
              </div>
              <h3 className="font-semibold text-sm sm:text-base leading-tight mt-0.5">
                {tripRequest.traveler_name} · {tripRequest.travellers_count} Guests
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-emerald-100 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto text-xs sm:text-sm">
          {profile?.verified === false && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block text-amber-900">Operator Verification Pending</span>
                <span className="text-[11px] text-amber-700 leading-relaxed block mt-0.5">
                  Your fleet documents are under review by platform administrators. Bidding on public trip requests will be unlocked as soon as your commercial yellow board and tourist permits are approved.
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Trip Summary strip */}
          <div className="bg-[#F7F8FA] rounded-xl p-3 sm:p-3.5 border border-[#E5EAF0] flex items-center justify-between text-xs">
            <div>
              <span className="text-[11px] text-[#718096] block">Duration</span>
              <span className="font-semibold text-[#172B2A]">{tripRequest.duration}</span>
            </div>
            <div>
              <span className="text-[11px] text-[#718096] block">Plan Est.</span>
              <span className="font-semibold text-[#172B2A]">{tripRequest.distance_km} km</span>
            </div>
            <div>
              <span className="text-[11px] text-[#718096] block">Capacity Req.</span>
              <span className="font-semibold text-[#172B2A]">{tripRequest.travellers_count}+ Pax</span>
            </div>
          </div>

          {/* Section 1: Assign Fleet Vehicle */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-[#172B2A] text-xs sm:text-sm">
                <span className="w-5 h-5 rounded-full bg-[#075E54] text-white flex items-center justify-center text-[11px]">
                  1
                </span>
                <span>Assign Fleet Vehicle</span>
              </div>
              <span className="text-[11px] font-medium text-[#075E54] bg-[#DDF7ED] px-2.5 py-0.5 rounded-full">
                {vehicles.length} Vehicle Available
              </span>
            </div>

            {vehicles.length === 0 ? (
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-xs">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>No Registered Fleet Vehicles</span>
                </div>
                <p className="text-xs text-amber-800 leading-relaxed">
                  You have not registered any commercial vehicles yet. Please open the Fleet Console to register your vehicle before submitting quotations.
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-[#DDF7ED] text-[#075E54]">
                      <Car className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-[#172B2A] text-xs sm:text-sm">
                        {selectedVehicle?.name}
                      </h4>
                      <p className="text-xs text-[#718096] font-mono">
                        {selectedVehicle?.registration_number}
                      </p>
                    </div>
                  </div>

                  {vehicles.length > 1 && (
                    <select
                      value={selectedVehicleId}
                      onChange={(e) => setSelectedVehicleId(e.target.value)}
                      className="text-xs bg-white border border-[#E5EAF0] rounded-lg px-2.5 py-1 font-medium text-[#172B2A]"
                    >
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Requirement Check banner */}
                <div className="p-2 rounded-lg bg-[#DDF7ED] text-xs text-[#075E54] flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#075E54] shrink-0" />
                  <span>
                    Capacity: {selectedVehicle?.seating_capacity} Seats for{" "}
                    {tripRequest.travellers_count} Pax · {selectedVehicle?.luggage_capacity} Bags
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#718096] pt-0.5">
                  <span className="flex items-center gap-1 font-medium text-[#172B2A]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#075E54]" />
                    Commercial Yellow Plate Valid
                  </span>
                  <span className="font-medium text-[#075E54]">
                    Speed-Gov: 80 km/h Active
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Cost Breakdown Calculator */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[#172B2A] text-xs sm:text-sm">
                <span className="w-5 h-5 rounded-full bg-[#075E54] text-white flex items-center justify-center text-[11px]">
                  2
                </span>
                <span>Cost Breakdown Calculator</span>
              </div>
              <button
                type="button"
                onClick={handleAutoFillFromRateCard}
                className="text-[11px] font-semibold text-[#075E54] bg-[#DDF7ED] hover:bg-[#075E54] hover:text-white px-2.5 py-1 rounded-full transition-colors cursor-pointer"
              >
                Auto-Fill from Rate Card
              </button>
            </div>
            {rateCardSourceLabel && (
              <p className="text-[11px] text-[#075E54] font-medium">
                Filled using: {rateCardSourceLabel}
              </p>
            )}

            <div className="space-y-2.5">
              {/* Base Vehicle & Fuel Rate */}
              <div className="p-3 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#718096] font-normal">
                    Base Vehicle & Fuel (for {tripRequest.distance_km} km)
                  </span>
                  <span className="font-semibold text-[#172B2A]">
                    ₹{baseFuelRate.toLocaleString("en-IN")}
                  </span>
                </div>
                <input
                  type="range"
                  min={8000}
                  max={45000}
                  step={500}
                  value={baseFuelRate}
                  onChange={(e) => setBaseFuelRate(Number(e.target.value))}
                  className="w-full accent-[#075E54] cursor-pointer"
                />
              </div>

              {/* Driver Night Allowance */}
              <div className="p-3 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#718096] font-normal">
                    Driver Bata & Night Allowance
                  </span>
                  <span className="font-semibold text-[#172B2A]">
                    ₹{nightAllowance.toLocaleString("en-IN")}
                  </span>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={6000}
                  step={200}
                  value={nightAllowance}
                  onChange={(e) => setNightAllowance(Number(e.target.value))}
                  className="w-full accent-[#075E54] cursor-pointer"
                />
              </div>

              {/* FASTag Tolls & Permits */}
              <div className="p-3 rounded-xl border border-[#E5EAF0] bg-[#F7F8FA] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-[#172B2A]">
                    <input
                      type="checkbox"
                      checked={includeTolls}
                      onChange={(e) => setIncludeTolls(e.target.checked)}
                      className="accent-[#075E54] w-4 h-4 rounded cursor-pointer"
                    />
                    <span>Include Highway Tolls & State Border Permits</span>
                  </label>
                  <span className="font-semibold text-[#172B2A] text-xs">
                    {includeTolls ? `₹${tollsAmount.toLocaleString("en-IN")}` : "Excluded"}
                  </span>
                </div>
                {includeTolls && (
                  <input
                    type="range"
                    min={1000}
                    max={8000}
                    step={100}
                    value={tollsAmount}
                    onChange={(e) => setTollsAmount(Number(e.target.value))}
                    className="w-full accent-[#075E54] cursor-pointer"
                  />
                )}
              </div>

              {/* Total Quotation Summary */}
              <div className="p-3.5 rounded-xl bg-[#DDF7ED]/40 border border-[#075E54]/20 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold text-[#075E54] uppercase tracking-wider block">
                    Total Binding Quotation
                  </span>
                  <span className="text-xs text-[#718096] font-normal">
                    Per passenger share: ₹{perPersonFare.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-lg sm:text-xl font-bold text-[#075E54]">
                    ₹{totalQuote.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Terms & Operator Note */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[#172B2A] text-xs sm:text-sm">
                <span className="w-5 h-5 rounded-full bg-[#075E54] text-white flex items-center justify-center text-[11px]">
                  3
                </span>
                <span>Terms & Fleet Note</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSaveTemplateInput((v) => !v)}
                className="text-[11px] font-semibold text-[#075E54] hover:underline cursor-pointer"
              >
                {showSaveTemplateInput ? "Cancel" : "+ Save as Template"}
              </button>
            </div>

            {/* Quote Template chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-[#718096] font-medium">Templates:</span>
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F7F8FA] border border-[#E5EAF0] pl-2.5 pr-1.5 py-0.5 text-[10px] font-medium text-[#172B2A]"
                >
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="hover:text-[#075E54] cursor-pointer"
                  >
                    {tpl.name}
                  </button>
                  {!tpl.built_in && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tpl.id)}
                      aria-label={`Delete template ${tpl.name}`}
                      className="text-slate-400 hover:text-red-600 cursor-pointer px-0.5"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            {showSaveTemplateInput && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveCurrentTemplate()}
                  placeholder="Template name (e.g. Golden Triangle SUV)"
                  className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-[#E5EAF0] bg-white text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                />
                <button
                  type="button"
                  onClick={handleSaveCurrentTemplate}
                  className="px-3 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            )}

            {/* Lock Validity */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#172B2A] block">
                Quotation Lock Validity
              </label>
              <select
                value={validityHours}
                onChange={(e) => setValidityHours(Number(e.target.value))}
                className="w-full text-xs bg-white border border-[#E5EAF0] rounded-lg p-2 font-medium text-[#172B2A] focus:outline-none focus:border-[#075E54]"
              >
                <option value={24}>24 Hours Locked Price</option>
                <option value={48}>48 Hours Locked Price (Recommended)</option>
                <option value={72}>72 Hours Locked Price</option>
              </select>
            </div>

            {/* Note to Organizer */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-xs">
                <label className="font-medium text-[#172B2A]">
                  Note to Organizer {tripRequest.traveler_name}
                </label>
                <span className="text-[11px] text-[#718096]">Visible in traveler app</span>
              </div>
              <textarea
                rows={3}
                value={operatorNote}
                onChange={(e) => setOperatorNote(e.target.value)}
                className="w-full text-xs p-2.5 border border-[#E5EAF0] rounded-xl focus:outline-none focus:border-[#075E54] font-normal text-[#172B2A] bg-white"
                placeholder="Describe your vehicle cleanliness, driver experience, or amenities..."
              />
            </div>
          </div>

          {/* Action Bar */}
          <div className="pt-2 space-y-2.5">
            {showcaseMode && (!user || profile?.role !== "operator" || profile?.verified === false) ? (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                <span>
                  <strong>Demo Showcase Mode active:</strong> Submit without login (saved locally in browser &amp; badged <em>Demo Showcase</em>).
                </span>
              </div>
            ) : !user ? (
              <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E5EAF0] text-[11px] text-[#475569] flex items-center justify-between gap-2">
                <span>Running a live SEVA First demo?</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowcaseModeEnabled(true);
                    showToast("Demo Showcase Mode enabled for this browser.", "info");
                  }}
                  className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer shrink-0"
                >
                  Enable Showcase
                </button>
              </div>
            ) : null}

            <div className="text-[11px] text-[#718096] flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#075E54]" />
              Binding quote: 100% honest pricing guarantee. No hidden surcharges.
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSavedDraft(true);
                  setTimeout(() => setSavedDraft(false), 2000);
                }}
                className="w-1/3 py-2.5 border border-[#E5EAF0] bg-white hover:bg-[#F7F8FA] text-[#718096] hover:text-[#172B2A] font-medium text-xs rounded-xl transition-colors cursor-pointer"
              >
                {savedDraft ? "Saved!" : "Save Draft"}
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={
                  isSubmitting ||
                  (!showcaseMode && (vehicles.length === 0 || profile?.verified === false))
                }
                className={`flex-1 py-2.5 active:scale-[0.99] text-white font-medium text-xs sm:text-sm rounded-xl shadow-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer ${
                  showcaseMode && (!user || profile?.role !== "operator" || profile?.verified === false)
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-[#075E54] hover:bg-[#064e46]"
                }`}
              >
                {isSubmitting ? (
                  <span>Sending to Traveler Console...</span>
                ) : (
                  <>
                    <span>
                      {showcaseMode && (!user || profile?.role !== "operator" || profile?.verified === false)
                        ? `Send Demo Quote ₹${totalQuote.toLocaleString("en-IN")}`
                        : `Send Binding Quotation ₹${totalQuote.toLocaleString("en-IN")}`}
                    </span>
                    <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </div>
  );
}

