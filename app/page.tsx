"use client";

import React, { useState, useEffect } from "react";
import Header from "@/components/Header";
import BottomNav, { TabType } from "@/components/BottomNav";
import PlanTripView, { InitialCircuit } from "@/components/traveller/PlanTripView";
import CabOffersView from "@/components/traveller/CabOffersView";
import BookingModal from "@/components/traveller/BookingModal";
import BookingsView from "@/components/traveller/BookingsView";
import ExploreView from "@/components/traveller/ExploreView";
import TripRequestsMarketplace from "@/components/operator/TripRequestsMarketplace";
import QuoteSubmitterModal from "@/components/operator/QuoteSubmitterModal";
import PartnerHubView from "@/components/operator/PartnerHubView";
import AdminVerificationDashboard from "@/components/admin/AdminVerificationDashboard";
import { Booking, Quotation, TripRequest, UserRole } from "@/lib/types";
import { dataService } from "@/lib/dataService";
import { useAuth } from "@/lib/authContext";
import { SavedTripDraft, deleteTripDraft } from "@/lib/tripDrafts";
import AuthModal from "@/components/common/AuthModal";
import DraggableAiButton from "@/components/common/DraggableAiButton";
import PwaInstallBanner from "@/components/common/PwaInstallBanner";
import QuickJumpModal from "@/components/common/QuickJumpModal";
import AiTripPlannerModal, { TransferredAiPlan } from "@/components/traveller/AiTripPlannerModal";
import { CheckCircle2 } from "lucide-react";

export default function Home() {
  const { user, profile, role: authRole, switchActiveRole } = useAuth();
  const [role, setRole] = useState<UserRole>("traveller");
  const [currentTab, setCurrentTab] = useState<TabType>("explore");
  const [loadedDraft, setLoadedDraft] = useState<SavedTripDraft | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Selection states
  const [activeTrip, setActiveTrip] = useState<TripRequest | null>(null);
  const [selectedCircuit, setSelectedCircuit] = useState<InitialCircuit | null>(null);
  const [selectedQuoteForBooking, setSelectedQuoteForBooking] = useState<Quotation | null>(null);
  const [quoteTargetTrip, setQuoteTargetTrip] = useState<TripRequest | null>(null);

  // Modals
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showQuoteSubmitterModal, setShowQuoteSubmitterModal] = useState(false);
  const [showAiAssistantModal, setShowAiAssistantModal] = useState(false);

  // Dynamic counts from database
  const [offersCount, setOffersCount] = useState(0);
  const [requestsCount, setRequestsCount] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const refreshCounts = async () => {
    const trips = await dataService.getTripRequests();
    setRequestsCount(trips.length);
    if (!activeTrip && trips.length > 0) {
      setActiveTrip(trips[0]);
    }
    const quotes = await dataService.getQuotations(activeTrip?.id);
    setOffersCount(quotes.length);
  };

  useEffect(() => {
    refreshCounts();
  }, [activeTrip?.id]);

  useEffect(() => {
    if (authRole) {
      setRole(authRole);
      if (authRole === "operator") {
        setCurrentTab((prev) =>
          prev === "plan" || prev === "offers" ? "requests" : prev
        );
      } else if (authRole === "traveller") {
        setCurrentTab((prev) =>
          prev === "requests" || prev === "partner_hub" ? "offers" : prev
        );
      }
    }
  }, [authRole]);

  // Handle Role change
  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    switchActiveRole(newRole);
    if (newRole === "traveller") {
      if (currentTab === "requests" || currentTab === "partner_hub") {
        setCurrentTab("offers");
      }
    } else if (newRole === "operator") {
      if (currentTab === "plan" || currentTab === "offers") {
        setCurrentTab("requests");
      }
    }
  };

  // Traveler publishes trip
  const handleTripPublished = (newTrip: TripRequest) => {
    setActiveTrip(newTrip);
    setSelectedCircuit(null);
    refreshCounts();
    showToast(
      `Trip request #${newTrip.trip_code} published! Verified fleet partners are now discovering your itinerary.`
    );
    setCurrentTab("offers");
  };

  // Traveler selects quote
  const handleSelectQuotation = (quotation: Quotation) => {
    setSelectedQuoteForBooking(quotation);
    setShowBookingModal(true);
  };

  // Traveler confirms booking
  const handleBookingConfirmed = (booking: Booking) => {
    refreshCounts();
    showToast(`Booking ${booking.booking_code} confirmed! Fleet partner dispatched.`);
    setShowBookingModal(false);
    setSelectedQuoteForBooking(null);
    setCurrentTab("bookings");
  };

  // Operator clicks "Review & Quote" on a trip request
  const handleSelectTripForQuote = (trip: TripRequest) => {
    setQuoteTargetTrip(trip);
    setShowQuoteSubmitterModal(true);
  };

  // Operator submits quotation
  const handleQuotationSubmitted = (quote: Quotation) => {
    setShowQuoteSubmitterModal(false);
    refreshCounts();
    showToast(
      `Quotation ₹${quote.total_quote.toLocaleString("en-IN")} submitted to traveler console!`
    );
  };

  // Traveler picks circuit from Explore
  const handleSelectCircuitFromExplore = (circuit: InitialCircuit) => {
    setSelectedCircuit(circuit);
    setCurrentTab("plan");
  };

  // Handle plan transferred from the global draggable AI Assistant button
  const handleAiPlanTransfer = (plan: TransferredAiPlan) => {
    setRole("traveller");
    switchActiveRole("traveller");
    setShowAiAssistantModal(false);
    const today = new Date();
    const start = new Date(today.getTime() + 2 * 86400000);
    const end = new Date(start.getTime() + Math.max(0, (plan.days_count || 1) - 1) * 86400000);
    const iso = (d: Date) => d.toISOString().split("T")[0];
    setLoadedDraft({
      id: `ai-transfer-${Date.now()}`,
      title: `${plan.origin} → ${plan.destination}`,
      origin: plan.origin,
      destination: plan.destination,
      stops: plan.stops || [],
      circuit_type: plan.circuit_type || "Multi-day circuit",
      distance_km: plan.distance_km || 0,
      start_date: iso(start),
      end_date: iso(end),
      duration: plan.duration || `${plan.days_count || 1}D`,
      pickup_time: "08:00",
      pickup_address: plan.origin,
      adults_count: plan.adults_count || plan.travellers_count || 4,
      children_count: plan.children_count || 0,
      seniors_count: plan.seniors_count || 0,
      luggage_bags: plan.luggage_bags || 4,
      target_budget: plan.target_budget || 0,
      amenities: plan.amenities || [],
      updated_at: new Date().toISOString(),
    });
    setCurrentTab("plan");
    showToast(`Draft applied: ${plan.origin} → ${plan.destination}. Review and submit to get quotes.`);
  };

  // One-click Rebook from a completed or cancelled booking (fresh dates, zero stale booking/payment/driver IDs)
  const handleRebookBooking = async (booking: Booking) => {
    const trips = await dataService.getTripRequests().catch(() => []);
    const matchedTrip = trips.find((t) => t.id === booking.trip_request_id);

    const parts = String(booking.circuit_title || "")
      .split(/\s*(?:→|->)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    const origin = matchedTrip?.origin || parts[0] || "";
    const destination = matchedTrip?.destination || parts[parts.length - 1] || "";
    const stops =
      matchedTrip?.stops && matchedTrip.stops.length > 0
        ? [...matchedTrip.stops]
        : parts.length > 2
        ? parts.slice(1, -1)
        : [];

    const dayMatch = String(matchedTrip?.duration || booking.duration || "").match(/(\d+)\s*[dD]/);
    const days = dayMatch ? Math.max(1, parseInt(dayMatch[1], 10)) : 3;
    const today = new Date();
    const start = new Date(today.getTime() + 2 * 86400000);
    const end = new Date(start.getTime() + Math.max(0, days - 1) * 86400000);
    const iso = (d: Date) => d.toISOString().split("T")[0];

    const inferredPax =
      matchedTrip?.travellers_count ||
      (booking.per_person_amount > 0
        ? Math.max(1, Math.round(booking.total_amount / booking.per_person_amount))
        : 4);

    const rebookDraft: SavedTripDraft = {
      id: `rebook-${Date.now()}`,
      title: `Rebook: ${origin} → ${destination}`,
      origin,
      destination,
      stops,
      circuit_type: matchedTrip?.circuit_type || "Multi-day circuit",
      duration: matchedTrip?.duration || booking.duration || `${days} Days`,
      distance_km: matchedTrip?.distance_km || 0,
      start_date: iso(start),
      end_date: iso(end),
      pickup_time: matchedTrip?.pickup_time || "08:00",
      pickup_address: matchedTrip?.pickup_address || origin,
      adults_count: matchedTrip?.adults_count || inferredPax,
      children_count: matchedTrip?.children_count || 0,
      seniors_count: matchedTrip?.seniors_count || 0,
      luggage_bags: matchedTrip?.luggage_bags ?? 2,
      target_budget: matchedTrip?.target_budget || booking.total_amount || 0,
      amenities: matchedTrip?.amenities ? [...matchedTrip.amenities] : [],
      updated_at: new Date().toISOString(),
    };

    setRole("traveller");
    switchActiveRole("traveller");
    setLoadedDraft(rebookDraft);
    setCurrentTab("plan");
    showToast(`Rebooked from previous trip (${origin} → ${destination}). Review dates & publish.`);
  };

  // Load saved draft from Settings into Plan Trip
  const handleLoadDraft = (draft: SavedTripDraft) => {
    setRole("traveller");
    switchActiveRole("traveller");
    setLoadedDraft(draft);
    setCurrentTab("plan");
  };

  // Submit saved draft directly as a Trip Query (authenticated)
  const handleSubmitDraft = async (draft: SavedTripDraft) => {
    if (!user) {
      setLoadedDraft(draft);
      setCurrentTab("plan");
      showToast("Please sign in to submit your saved trip query — draft loaded into Plan Trip.");
      setShowAuthModal(true);
      return;
    }
    try {
      const pax = Math.max(
        1,
        (draft.adults_count || 0) + (draft.children_count || 0) + (draft.seniors_count || 0)
      );
      const newTrip = await dataService.createTripRequest({
        traveler_id: user.id,
        traveler_name: profile?.full_name || user?.email?.split("@")[0] || "Group Traveller",
        circuit_title: draft.title || `${draft.origin} → ${draft.destination}`,
        origin: draft.origin,
        destination: draft.destination,
        stops: draft.stops || [],
        circuit_type: draft.circuit_type || "Multi-day circuit",
        distance_km: draft.distance_km || 0,
        start_date: draft.start_date,
        end_date: draft.end_date,
        duration: draft.duration,
        pickup_time: draft.pickup_time,
        pickup_address: draft.pickup_address,
        travellers_count: pax,
        adults_count: draft.adults_count || pax,
        children_count: draft.children_count || 0,
        seniors_count: draft.seniors_count || 0,
        luggage_bags: draft.luggage_bags || 0,
        matched_vehicle_class: pax <= 4 ? "Executive Sedan" : pax <= 7 ? "Innova Crysta / SUV" : "Tempo Traveller",
        indicative_budget_min: Math.round((draft.target_budget || 15000) * 0.9),
        indicative_budget_max: Math.round((draft.target_budget || 15000) * 1.1),
        target_budget: draft.target_budget || 15000,
        amenities: draft.amenities || [],
      });
      deleteTripDraft(draft.id);
      handleTripPublished(newTrip);
    } catch (err: any) {
      showToast(err?.message || "Failed to submit trip query from draft.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col text-[#172B2A] selection:bg-[#DDF7ED] selection:text-[#075E54]">
      {/* Sticky Header with Admin-only Notifications, Settings & Auth */}
      <Header
        currentRole={role}
        onRoleChange={handleRoleChange}
        currentTab={currentTab}
        onTabChange={(tab) => setCurrentTab(tab)}
        offersCount={user ? offersCount : 0}
        requestsCount={requestsCount}
        onLoadDraft={handleLoadDraft}
        onSubmitDraft={handleSubmitDraft}
        unreadCount={0}
      />

      {/* Floating Action Toast */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] bg-[#172B2A] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-top-4 duration-300">
          <CheckCircle2 className="w-5 h-5 text-[#DDF7ED] shrink-0" />
          <p className="text-xs font-normal leading-snug flex-1">{toastMessage}</p>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main View Area */}
      <main className="flex-1 w-full">
        {/* Traveller Views */}
        {role === "traveller" && (
          <>
            {currentTab === "explore" && (
              <ExploreView
                onSelectCircuit={handleSelectCircuitFromExplore}
                onOpenAiPlanner={() => setCurrentTab("plan")}
              />
            )}

            {currentTab === "plan" && (
              <PlanTripView
                onPublished={handleTripPublished}
                initialCircuit={selectedCircuit}
                onClearInitialCircuit={() => setSelectedCircuit(null)}
                onNavigateTab={(tab) => setCurrentTab(tab)}
                loadedDraft={loadedDraft}
                onClearLoadedDraft={() => setLoadedDraft(null)}
              />
            )}

            {currentTab === "offers" && (
              <CabOffersView
                tripRequest={activeTrip}
                onSelectQuotation={handleSelectQuotation}
                onPlanNewTrip={() => setCurrentTab("plan")}
              />
            )}

            {currentTab === "bookings" && (
              <BookingsView
                onPlanNewTrip={() => setCurrentTab("plan")}
                onRebookBooking={handleRebookBooking}
              />
            )}

            {/* Fallback if user clicked operator tab while in traveler mode */}
            {currentTab === "requests" && (
              <TripRequestsMarketplace onSelectForQuote={handleSelectTripForQuote} />
            )}
            {currentTab === "partner_hub" && <PartnerHubView />}
          </>
        )}

        {/* Operator / Fleet Partner Views */}
        {role === "operator" && (
          <>
            {currentTab === "requests" && (
              <TripRequestsMarketplace onSelectForQuote={handleSelectTripForQuote} />
            )}

            {currentTab === "partner_hub" && <PartnerHubView />}

            {currentTab === "explore" && (
              <ExploreView onSelectCircuit={handleSelectCircuitFromExplore} />
            )}

            {currentTab === "offers" && (
              <CabOffersView
                tripRequest={activeTrip}
                onSelectQuotation={handleSelectQuotation}
                onPlanNewTrip={() => setCurrentTab("plan")}
              />
            )}

            {currentTab === "plan" && (
              <PlanTripView
                onPublished={handleTripPublished}
                initialCircuit={selectedCircuit}
                onClearInitialCircuit={() => setSelectedCircuit(null)}
                onNavigateTab={(tab) => setCurrentTab(tab)}
                loadedDraft={loadedDraft}
                onClearLoadedDraft={() => setLoadedDraft(null)}
              />
            )}

            {currentTab === "bookings" && (
              <BookingsView
                onPlanNewTrip={() => setCurrentTab("plan")}
                onRebookBooking={handleRebookBooking}
              />
            )}
          </>
        )}

        {/* Admin Verification Dashboard */}
        {role === "admin" && (
          <AdminVerificationDashboard />
        )}
      </main>

      {/* Booking Review & Lock Modal */}
      <BookingModal
        quotation={selectedQuoteForBooking}
        onClose={() => {
          setShowBookingModal(false);
          setSelectedQuoteForBooking(null);
        }}
        onBookingConfirmed={handleBookingConfirmed}
      />

      {/* Operator Quotation Submitter Modal */}
      <QuoteSubmitterModal
        tripRequest={quoteTargetTrip}
        onClose={() => {
          setShowQuoteSubmitterModal(false);
          setQuoteTargetTrip(null);
        }}
        onQuotationSubmitted={handleQuotationSubmitted}
      />

      {/* Fixed Bottom Navigation Bar (Hidden in Admin Console) */}
      {role !== "admin" && (
        <BottomNav
          currentTab={currentTab}
          onTabChange={(tab) => setCurrentTab(tab)}
          role={role}
          offersCount={user ? offersCount : 0}
          requestsCount={requestsCount}
        />
      )}

      {/* Global Draggable Round Trip Assistant Button */}
      {role !== "admin" && (
        <DraggableAiButton
          onClick={() => setShowAiAssistantModal(true)}
          label="Plan My Trip"
        />
      )}

      {/* Global Tripvahan Assistant Modal */}
      <AiTripPlannerModal
        isOpen={showAiAssistantModal}
        onClose={() => setShowAiAssistantModal(false)}
        onTransferToForm={handleAiPlanTransfer}
        onNavigateTab={(tab) => {
          setShowAiAssistantModal(false);
          setCurrentTab(tab);
        }}
        activeTripContext={
          activeTrip
            ? {
                origin: activeTrip.origin,
                destination: activeTrip.destination,
                stops: activeTrip.stops || [],
                distance_km: activeTrip.distance_km || 0,
                duration: activeTrip.duration,
                travellers_count: activeTrip.travellers_count,
                target_budget: activeTrip.target_budget,
              }
            : undefined
        }
      />

      {/* Installable PWA Prompt & Ctrl+K Quick Jump */}
      <PwaInstallBanner />
      <QuickJumpModal onNavigate={(tab) => setCurrentTab(tab)} />

      {/* Auth Modal triggered when submitting a draft while logged out */}
      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </div>
  );
}
