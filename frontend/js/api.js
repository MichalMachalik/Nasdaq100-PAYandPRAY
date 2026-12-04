const lastFetch = new Map();
export async function fetchJSON(path, replay = false) {
    if (replay) {
        const saved = lastFetch.get(path);
        if (!saved?.ok)
            throw Error(path + ': no successful cached response');
        return saved.data;
    }
    try {
        const options = { cache: 'no-store' };
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function')
            options.signal = AbortSignal.timeout(15000);
        const response = await fetch('./' + path + '?t=' + Date.now(), options);
        if (!response.ok)
            throw Error(path + ': HTTP ' + response.status);
        const data = await response.json();
        lastFetch.set(path, { ok: true, data });
        return data;
    }
    catch (error) {
        lastFetch.set(path, { ok: false });
        throw error;
    }
}
