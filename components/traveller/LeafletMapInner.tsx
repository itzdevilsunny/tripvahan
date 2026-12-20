"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface LeafletMapInnerProps {
  originCoords: [number, number] | null;
  destinationCoords: [number, number] | null;
  stopCoords: Array<{ name: string; coords: [number, number] }>;
  geometry: Array<[number, number]>;
  originLabel: string;
  destinationLabel: string;
}

export default function LeafletMapInner({
  originCoords,
  destinationCoords,
  stopCoords,
  geometry,
  originLabel,
  destinationLabel,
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

    return () => {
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
      L.circleMarker(originCoords, {
        radius: 8,
        color: "#075E54",
        fillColor: "#075E54",
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(`<strong>Origin:</strong> ${originLabel}`)
        .addTo(group);
      boundsPoints.push(originCoords);
    }

    stopCoords.forEach((stop, index) => {
      L.circleMarker(stop.coords, {
        radius: 6,
        color: "#D97706",
        fillColor: "#F59E0B",
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(`<strong>Stop ${index + 1}:</strong> ${stop.name}`)
        .addTo(group);
      boundsPoints.push(stop.coords);
    });

    if (destinationCoords) {
      L.circleMarker(destinationCoords, {
        radius: 8,
        color: "#DC2626",
        fillColor: "#EF4444",
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(`<strong>Destination:</strong> ${destinationLabel}`)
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
      // Honest dashed connector when OSRM road geometry is unavailable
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
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [28, 28] });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 10);
    }
  }, [originCoords, destinationCoords, stopCoords, geometry, originLabel, destinationLabel]);

  return (
    <div
      ref={containerRef}
      className="w-full h-56 sm:h-64 rounded-2xl overflow-hidden border border-[#E5EAF0] z-0"
      aria-label="Interactive OpenStreetMap route preview"
    />
  );
}
