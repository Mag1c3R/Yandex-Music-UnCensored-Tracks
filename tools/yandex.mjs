// Finding Yandex Music track IDs, including tracks Yandex hid or cut out of albums.
// No dependencies, no Yandex account. Used by tools/find-id.mjs and tools/inbox.mjs.
// Yandex answers foreign servers (GitHub's included) with 451. In the Action the API is read through
// the project's proxy on a Russian server (YMUC_PROXY_URL, YMUC_PROXY_KEY); locally, directly.
const PROXY = /^https:\/\/[^/]+\/$/.test(process.env.YMUC_PROXY_URL || '') ? process.env.YMUC_PROXY_URL : '';
export const reachable = !!PROXY || !process.env.GITHUB_ACTIONS;
const API = PROXY || 'https://api.music.yandex.net/';
const headers = PROXY ? {'X-YMUC-Key': process.env.YMUC_PROXY_KEY || ''} : {'X-Yandex-Music-Client': 'YandexMusicAndroid/24023621', 'User-Agent': 'ymuc-tracks'};

export const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function api(path, form) {
  if (form) path += '?' + new URLSearchParams(form).toString().replace(/%2C/g, ',');   // GET only: the proxy passes nothing else
  const r = await fetch(API + path, {headers, signal: AbortSignal.timeout(15000)});
  if (!r.ok) throw new Error(`Яндекс ответил ${r.status} на ${path.split('?')[0]}`);
  return (await r.json()).result;
}

const view = (t, album) => ({
  id: String(t.id),
  title: t.version ? `${t.title} (${t.version})` : t.title,
  artists: (t.artists || []).map(a => a.name).join(', '),
  hidden: t.available === false,
  album: album ? {id: String(album.id), title: album.title} : t.albums?.[0] ? {id: String(t.albums[0].id), title: t.albums[0].title} : null,
});

/** One track by its ID, or null when Yandex has no such ID. */
export async function track(id) {
  const [t] = (await api('tracks', {'track-ids': String(id)})) || [];
  return t && t.title ? view(t) : null;
}

/** Tracks matching artist and title: ordinary search plus every album of the artist, gaps included. */
export async function find(artistQuery, titleQuery) {
  const title = norm(titleQuery), artist = norm(artistQuery);
  const sameArtist = name => { const n = norm(name); return n && artist && (n.includes(artist) || artist.includes(n)); };
  const fits = t => norm(t.title).includes(title) && (!artist || (t.artists || []).some(a => sameArtist(a.name)));
  const found = new Map();
  const keep = (t, album) => { if (t?.title && fits(t) && !found.has(String(t.id))) found.set(String(t.id), view(t, album)); };

  const search = await api(`search?type=all&page=0&text=${encodeURIComponent(`${artistQuery} ${titleQuery}`.trim())}`);
  for (const t of search?.tracks?.results || []) keep(t);

  const artists = (search?.artists?.results || []).filter(a => sameArtist(a.name)).slice(0, 2);
  for (const a of artists) {
    const albums = (await api(`artists/${a.id}/direct-albums?page-size=500`))?.albums || [];
    for (const album of albums) {
      const full = await api(`albums/${album.id}/with-tracks`).catch(() => null);
      const list = (full?.volumes || []).flat();
      for (const t of list) keep(t, album);
      const ids = list.map(t => Number(t.id)).filter(Number.isSafeInteger).sort((x, y) => x - y);
      if (ids.length < 2) continue;
      const have = new Set(ids), gaps = [];
      for (let n = ids[0] - 3; n <= ids[ids.length - 1] + 3 && gaps.length < 300; n++) if (!have.has(n)) gaps.push(n);
      if (gaps.length) for (const t of (await api('tracks', {'track-ids': gaps.join(',')}).catch(() => [])) || []) keep(t, album);
    }
  }
  // Exact title first, then hidden tracks (the ones a source is for), then the rest.
  const score = t => (norm(t.title) === title ? 0 : 2) + (t.hidden ? 0 : 1);
  return [...found.values()].sort((x, y) => score(x) - score(y));
}

/** The one track an upload means, or why it is not clear. */
export function choose(list, titleQuery) {
  // Only an exact title is taken without asking; anything looser goes back to the page as a choice.
  const exact = list.filter(t => norm(t.title) === norm(titleQuery));
  if (exact.length === 1) return {pick: exact[0]};
  const hidden = exact.filter(t => t.hidden);
  if (hidden.length === 1) return {pick: hidden[0]};
  return {candidates: list.slice(0, 12)};
}

/** "https://music.yandex.ru/album/1/track/56920151", "56920151" -> "56920151". */
export function idFrom(text) {
  const s = String(text || '').trim();
  return /\/track\/(\d{1,20})/.exec(s)?.[1] || (/^\d{1,20}$/.test(s) ? s : '');
}
