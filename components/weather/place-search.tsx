"use client";

import * as React from "react";
import { Crosshair, Loader2, MapPin, LocateFixed, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { fetchJson, useGeocode, type LatLon } from "@/hooks/use-queries";
import type { GeoPlace } from "@/lib/types";
import { cn, joinParts } from "@/lib/utils";
import { SKY_CONTROL } from "@/components/weather/styles";

interface Props {
  onSelect: (p: GeoPlace | null) => void;
  /** True when a searched place (not the detected location) is showing. */
  custom: boolean;
  /** The visitor's own location: nearby matches rank first. */
  near?: LatLon | null;
  className?: string;
}

/** Accessible place search (WAI-ARIA combobox + listbox). */
export function PlaceSearch({ onSelect, custom, near, className }: Props) {
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const listId = React.useId();
  const { data, isFetching, isError, debounced } = useGeocode(q, near);
  const results = debounced === q.trim() ? data ?? [] : [];
  const showList = open && q.trim().length >= 2 && debounced === q.trim();

  React.useEffect(() => setActive(0), [data]);

  React.useEffect(() => {
    if (showList) document.getElementById(listId + "-" + active)?.scrollIntoView({ block: "nearest" });
  }, [showList, active, listId]);

  // GPS callbacks cannot be cancelled. Ignore them once a newer choice wins.
  const pending = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => pending.current?.abort(), []);
  const cancelLocation = () => {
    pending.current?.abort();
    pending.current = null;
    setLocating(false);
    setGeoError(null);
  };

  const pick = (p: GeoPlace | null) => {
    cancelLocation();
    onSelect(p);
    setQ("");
    setOpen(false);
  };

  // Precise location from the device (GPS / Wi-Fi), far closer than IP geolocation.
  const [locating, setLocating] = React.useState(false);
  const [geoError, setGeoError] = React.useState<string | null>(null);
  const locate = () => {
    setGeoError(null);
    if (!("geolocation" in navigator)) {
      setGeoError("This browser can't share its location. Search for your town instead.");
      return;
    }
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    const { signal } = request;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (signal.aborted) return;
        // ~1 km is plenty for weather and keeps the exact position private.
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lon = Math.round(pos.coords.longitude * 100) / 100;
        let place: GeoPlace = { id: `gps:${lat},${lon}`, name: "Your location", admin1: null, country: null, countryCode: null, latitude: lat, longitude: lon, timezone: null, kind: "Precise", precise: true };
        try {
          const { result } = await fetchJson<{ result: GeoPlace | null }>(`/api/geocode?reverse=1&lat=${lat}&lon=${lon}`, signal);
          if (result) place = result;
        } catch {
          /* keep the unnamed point: the weather is still for the right place */
        }
        if (!signal.aborted) pick(place);
      },
      (err) => {
        if (signal.aborted) return;
        pending.current = null;
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? "Location access is blocked. Allow it in your browser's site settings, or search for your town."
            : "Couldn't get a location fix. Try again, or search for your town.",
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 5 * 60_000 },
    );
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.max(0, Math.min(results.length - 1, i + 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && showList && results[active]) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape") {
      // First Escape closes the list (and stops the browser clearing the search field), a second one clears it.
      if (showList) {
        e.preventDefault();
        setOpen(false);
      } else setQ("");
    }
  };

  return (
    <div className={cn("relative flex items-center gap-2", className)}>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute z-10 start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          role="combobox"
          aria-label="Search any country, province, district, city or village for its weather and local time"
          aria-expanded={showList}
          aria-controls={showList ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={80}
          placeholder="Find a place"
          value={q}
          onChange={(e) => {
            cancelLocation();
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={cn(
            SKY_CONTROL,
            "h-10 w-full appearance-none rounded-control ps-10 pe-3 not-placeholder-shown:pe-10 text-[16px] placeholder:text-muted-foreground sm:text-sm [&::-webkit-search-cancel-button]:hidden",
          )}
        />
        {isFetching ? (
          <Loader2 className="absolute end-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden="true" />
        ) : q ? (
          <button
            type="button"
            aria-label="Clear search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setQ("")}
            className="absolute end-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}

        {showList ? (
          <ul
            id={listId}
            role="listbox"
            aria-label="Matching places"
            className="absolute inset-x-0 top-12 z-30 max-h-[min(22rem,60dvh)] overflow-auto overscroll-contain rounded-[var(--radius-tile)] border border-border bg-surface p-1.5 text-foreground shadow-[var(--popover-shadow)]"
          >
            {results.map((r, i) => (
              <li
                key={r.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(r)}
                onMouseEnter={() => setActive(i)}
                className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-[calc(var(--radius-tile)-0.375rem)] px-3 py-2 text-sm", i === active && "bg-accent")}
              >
                <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{joinParts([r.admin1, r.country]) || " "}</span>
                </span>
                {r.kind ? <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[0.7rem] font-medium text-muted-foreground">{r.kind}</span> : null}
              </li>
            ))}
            {!isFetching && results.length === 0 ? (
              <li role="presentation" className="px-3 py-3 text-sm text-muted-foreground">
                {isError ? "Search isn't responding. Try again in a moment." : `No places match "${debounced}". Check the spelling or try a nearby city.`}
              </li>
            ) : null}
          </ul>
        ) : null}
        <p className="sr-only" aria-live="polite">
          {showList && !isFetching ? (results.length ? `${results.length} ${results.length === 1 ? "place" : "places"} found. Use the arrow keys to choose.` : isError ? "Search isn't responding." : "No places found.") : ""}
        </p>
      </div>
      <Button
        variant="surface"
        size="icon"
        onClick={locate}
        disabled={locating}
        aria-label={locating ? "Finding your precise location" : "Use my precise location"}
        data-tip="Use my precise location (GPS / Wi-Fi)"
      >
        {locating ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Crosshair aria-hidden="true" />}
      </Button>
      {custom ? (
        <Button variant="surface" size="icon" onClick={() => pick(null)} aria-label="Back to the location from my connection" data-tip="Back to the location from my connection">
          <LocateFixed aria-hidden="true" />
        </Button>
      ) : null}
      {geoError ? (
        <p role="alert" className="absolute end-0 top-full z-30 mt-2 max-w-xs rounded-[var(--radius-tile)] border border-border bg-surface px-3 py-2 text-xs text-foreground shadow-[var(--popover-shadow)]">
          {geoError}
          <button type="button" onClick={() => setGeoError(null)} className="ms-2 font-medium underline underline-offset-2">
            Dismiss
          </button>
        </p>
      ) : null}
    </div>
  );
}
