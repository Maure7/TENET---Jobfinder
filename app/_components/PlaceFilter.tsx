"use client";

import { MapPin } from "lucide-react";
import type { Place } from "@/lib/places";

/** Filtro por localidade: país inteiro ou uma cidade, com contagem. Vazio = todas. */
export function PlaceFilter({ places, value, onChange }: { places: Place[]; value: string; onChange: (v: string) => void }) {
  const tree = new Map<string, { n: number; cities: Map<string, number> }>();
  for (const p of places) {
    if (!p.country) continue;
    const t = tree.get(p.country) ?? { n: 0, cities: new Map() };
    t.n++;
    if (p.city) t.cities.set(p.city, (t.cities.get(p.city) ?? 0) + 1);
    tree.set(p.country, t);
  }
  const countries = [...tree].sort((a, b) => b[1].n - a[1].n);
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <MapPin size={16} />
      <select aria-label="Localidade" title={"Localidade\nMostra só o que é do estado ou país escolhido."} className="field !w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Todas as localidades ({places.length})</option>
        {countries.map(([country, t]) => (
          <optgroup key={country} label={country}>
            <option value={country}>
              {country}, tudo ({t.n})
            </option>
            {[...t.cities].sort((a, b) => b[1] - a[1]).map(([city, n]) => (
              <option key={city} value={`${country}|${city}`}>
                {city} ({n})
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
