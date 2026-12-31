"use client";

import { useEffect, useId, useState } from "react";
import { Field } from "./form";

type Suggestion = { label: string; name: string; postcode: string; city: string };

/**
 * Suggestions de la Base Adresse Nationale (service public, gratuit, sans clé).
 * Si le service ne répond pas, les champs restent de simples champs.
 */
export function AddressFields({ errors }: { errors: Record<string, string> }) {
  const list = useId();
  const [address, setAddress] = useState("");
  const [postcode, setPostcode] = useState("");
  const [city, setCity] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (query.trim().length < 5) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`https://data.geopf.fr/geocodage/search?limit=4&index=address&q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!response.ok) return;
        const data: { features: { properties: Suggestion }[] } = await response.json();
        setSuggestions(data.features.map((feature) => feature.properties));
      } catch {
        // Saisie manuelle.
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const choose = (suggestion: Suggestion) => {
    setAddress(suggestion.name);
    setPostcode(suggestion.postcode);
    setCity(suggestion.city);
    setSuggestions([]);
    setQuery("");
  };

  return (
    <>
      <div>
        <Field label="Numéro et rue" name="address" autoComplete="street-address" enterKeyHint="next" required error={errors.address} value={address} aria-controls={list}
          onChange={(event) => { setAddress(event.target.value); setQuery(event.target.value); if (event.target.value.trim().length < 5) setSuggestions([]); }} />
        {suggestions.length > 0 && (
          <ul id={list} className="mt-1 overflow-hidden rounded-md border border-input" aria-label="Adresses proposées">
            {suggestions.map((suggestion) => (
              <li key={suggestion.label} className="border-b last:border-b-0">
                <button type="button" className="min-h-12 w-full px-3 py-2 text-left active:bg-secondary" onClick={() => choose(suggestion)}>{suggestion.label}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Field label="Bâtiment, étage, digicode" name="address2" autoComplete="address-line2" enterKeyHint="next" error={errors.address2} />
      <div className="grid grid-cols-[8rem_1fr] gap-3">
        <Field label="Code postal" name="postcode" inputMode="numeric" autoComplete="postal-code" maxLength={5} enterKeyHint="next" required error={errors.postcode} value={postcode} onChange={(event) => setPostcode(event.target.value)} />
        <Field label="Ville" name="city" autoComplete="address-level2" enterKeyHint="next" required error={errors.city} value={city} onChange={(event) => setCity(event.target.value)} />
      </div>
    </>
  );
}
