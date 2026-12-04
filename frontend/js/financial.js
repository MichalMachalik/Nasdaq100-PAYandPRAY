// Pure computations shared by the browser renderers; inputs remain governed by rules.json.
export function adjustNewsScore(base, ageMs, windowMs, referenceMs, weight) {
    const normalizedAge = Math.max(0, Math.min(ageMs, windowMs));
    const previousAgeFactor = Math.pow(0.5, normalizedAge / referenceMs);
    return Math.round(base * (1 - weight * (1 - previousAgeFactor)));
}
export function terminalDownsidePct(annualVolPct, months, z25) {
    const sigma = annualVolPct / 100, years = months / 12;
    return 100 * (1 - Math.exp(-0.5 * sigma * sigma * years + z25 * sigma * Math.sqrt(years)));
}
// Treat external JSON as unknown, not as a trustworthy TypeScript assertion.
function record(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? value : null;
}
export function matchingTranslation(row, key) {
    const source = record(row);
    const pair = record(record(source?.translations)?.[key]);
    return typeof source?.[key] === 'string' && pair?.cs === source[key] &&
        typeof pair?.en === 'string' && pair.en.trim() ? pair.en : null;
}
