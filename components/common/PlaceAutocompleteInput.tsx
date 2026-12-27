"use client";

import React, { useEffect, useRef, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";

interface PlaceSuggestion {
  name: string;
  subtitle: string;
  displayName: string;
  lat: number;
  lng: number;
}

interface PlaceAutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (place: PlaceSuggestion) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  iconClassName?: string;
  showIcon?: boolean;
  onEnter?: () => void;
}

export default function PlaceAutocompleteInput({
  value,
  onChange,
  onSelect,
  placeholder = "Search city or place...",
  ariaLabel,
  className = "",
  iconClassName = "w-4 h-4 text-[#075E54] absolute left-3 pointer-events-none",
  showIcon = true,
  onEnter,
}: PlaceAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/places-search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) {
          setSuggestions([]);
          return;
        }
        const json = await res.json();
        const rows = Array.isArray(json?.results) ? json.results : [];
        setSuggestions(rows);
        setOpen(rows.length > 0);
      } catch {
        // ignore abort or transient network error
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  const handlePick = (place: PlaceSuggestion) => {
    skipNextFetchRef.current = true;
    onChange(place.name);
    onSelect?.(place);
    setSuggestions([]);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <div className="relative flex items-center">
        {showIcon && <MapPin className={iconClassName} />}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
            } else if (e.key === "Enter" && onEnter && !open) {
              e.preventDefault();
              onEnter();
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          autoComplete="off"
          className={className}
        />
        {loading && (
          <Loader2 className="w-3.5 h-3.5 text-[#075E54] animate-spin absolute right-3 pointer-events-none" />
        )}
      </div>

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-xl border border-[#E5EAF0] shadow-xl max-h-60 overflow-y-auto py-1 divide-y divide-slate-100"
        >
          {suggestions.map((place) => (
            <li key={`${place.name}-${place.lat}-${place.lng}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handlePick(place);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#F0FAF6] flex items-start gap-2 transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#075E54] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#172B2A] block truncate">
                    {place.name}
                  </span>
                  {place.subtitle && (
                    <span className="text-[10px] text-[#718096] block truncate">
                      {place.subtitle}
                    </span>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
