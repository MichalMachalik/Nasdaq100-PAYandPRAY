// Locale replay uses the last transport outcome, never another HTTP request.
type FetchOutcome = { ok: true; data: unknown } | { ok: false };
const lastFetch = new Map<string, FetchOutcome>();

export async function fetchJSON(path: string, replay = false): Promise<unknown> {
    if (replay) {
        const saved = lastFetch.get(path);
        if (!saved?.ok) throw Error(path + ': no successful cached response');
        return saved.data;
    }
    try {
        const options: RequestInit = { cache: 'no-store' };
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') options.signal = AbortSignal.timeout(15000);
        const response = await fetch('./' + path + '?t=' + Date.now(), options);
        if (!response.ok) throw Error(path + ': HTTP ' + response.status);
        const data: unknown = await response.json();
        lastFetch.set(path, { ok: true, data });
        return data;
    } catch (error) {
        lastFetch.set(path, { ok: false });
        throw error;
    }
}
