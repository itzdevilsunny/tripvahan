"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface LeafletStopMarker {
  name: string;
  coords: [number, number];
  distance_from_pickup_km?: number;
  leg_distance_km?: number;
  leg_duration?: string;
}

export interface LeafletMapInnerProps {
  originCoords: [number, number] | null;
  destinationCoords: [number, number] | null;
  stopCoords: LeafletStopMarker[];
  geometry: Array<[number, number]>;
  originLabel: string;
  destinationLabel: string;
  totalDistanceKm?: number | null;
}

function createPinIcon(label: string, bg: string, border: string) {
  return L.divIcon({
    className: "tripvahan-map-pin",
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${bg};color:#fff;border:2.5px solid ${border};box-shadow:0 2px 6px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;font-family:system-ui,sans-serif;">${label}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
  });
}

export default function LeafletMapInner({
  originCoords,
  destinationCoords,
  stopCoords,
  geometry,
  originLabel,
  destinationLabel,
  totalDistanceKm,
}: LeafletMapInnerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = originCoords || [28.6139, 77.209];
    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 6,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: Array<[number, number]> = [];

    if (originCoords) {
      L.marker(originCoords, {
        icon: createPinIcon("P", "#075E54", "#ffffff"),
      })
        .bindPopup(`<strong>Pickup:</strong> ${originLabel}`)
        .addTo(group);
      boundsPoints.push(originCoords);
    }

    stopCoords.forEach((stop, index) => {
      const distLine =
        typeof stop.distance_from_pickup_km === "number"
          ? `<br/><span style="color:#475569;font-size:11px;">+${stop.distance_from_pickup_km} km from pickup${
              typeof stop.leg_distance_km === "number"
                ? ` · Leg: ${stop.leg_distance_km} km`
                : ""
            }${stop.leg_duration ? ` (${stop.leg_duration})` : ""}</span>`
          : "";
      L.marker(stop.coords, {
        icon: createPinIcon(String(index + 1), "#D97706", "#ffffff"),
      })
        .bindPopup(`<strong>Stop ${index + 1}:</strong> ${stop.name}${distLine}`)
        .addTo(group);
      boundsPoints.push(stop.coords);
    });

    if (destinationCoords) {
      const totalLine =
        typeof totalDistanceKm === "number" && totalDistanceKm > 0
          ? `<br/><span style="color:#475569;font-size:11px;">Total road distance: ${totalDistanceKm} km</span>`
          : "";
      L.marker(destinationCoords, {
        icon: createPinIcon("D", "#DC2626", "#ffffff"),
      })
        .bindPopup(`<strong>Destination:</strong> ${destinationLabel}${totalLine}`)
        .addTo(group);
      boundsPoints.push(destinationCoords);
    }

    if (geometry.length > 1) {
      L.polyline(geometry, {
        color: "#075E54",
        weight: 4,
        opacity: 0.9,
      }).addTo(group);
    } else if (originCoords && destinationCoords) {
      const fallbackPoints: Array<[number, number]> = [
        originCoords,
        ...stopCoords.map((s) => s.coords),
        destinationCoords,
      ];
      L.polyline(fallbackPoints, {
        color: "#64748B",
        weight: 3,
        dashArray: "6 8",
        opacity: 0.8,
      }).addTo(group);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [34, 34] });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 10);
    }
  }, [
    originCoords,
    destinationCoords,
    stopCoords,
    geometry,
    originLabel,
    destinationLabel,
    totalDistanceKm,
  ]);

  return (
    <div
      ref={containerRef}
      className="w-full h-56 sm:h-64 rounded-2xl overflow-hidden border border-[#E5EAF0] z-0"
      aria-label="Interactive OpenStreetMap route preview"
    />
  );
}
