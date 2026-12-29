/** Localidade em dois níveis (país e cidade) a partir dos textos livres guardados nas empresas e vagas. */
export interface Place {
  country: string;
  city: string;
}

/** "Campinas e região metropolitana" e "Campinas (SP)" viram a mesma cidade; região igual ao país vira cidade vazia. */
export function parsePlace(country?: string | null, region?: string | null): Place {
  const c = (country ?? "").trim();
  const city = (region ?? "")
    .replace(/\(.*?\)/g, "")
    .replace(/ e região metropolitana.*/i, "")
    .split(",")[0]
    .trim();
  return { country: c, city: city.toLowerCase() === c.toLowerCase() ? "" : city };
}

/** Valor do filtro: "" (todas), "Brasil" ou "Brasil|Campinas". */
export function matchesPlace(p: Place, filter: string): boolean {
  if (!filter) return true;
  const [country, city] = filter.split("|");
  return p.country === country && (!city || p.city === city);
}
