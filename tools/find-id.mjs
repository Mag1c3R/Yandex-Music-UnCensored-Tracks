// Finds the Yandex Music ID of a track, including tracks Yandex hid or cut out of albums.
//
//   node tools/find-id.mjs "Исполнитель" "Название трека"
//
// Needs Node 18+, no dependencies, no Yandex account. Prints matching IDs with
// whether Yandex still plays the track (available) and the album it was on.
const [artistQuery, titleQuery] = process.argv.slice(2);
if (!artistQuery || !titleQuery) {
  console.error('Использование: node tools/find-id.mjs "Исполнитель" "Название трека"');
  process.exit(1);
}
const API = 'https://api.music.yandex.net/';
const headers = {'X-Yandex-Music-Client': 'YandexMusicAndroid/24023621', 'User-Agent': 'ymuc-find-id'};
const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
async function api(path, form) {
  const r = await fetch(API + path, form
    ? {method: 'POST', headers: {...headers, 'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(form)}
    : {headers});
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return (await r.json()).result;
}
const title = norm(titleQuery), artist = norm(artistQuery);
const fits = t => norm(t.title).includes(title) && (t.artists || []).some(a => norm(a.name).includes(artist) || artist.includes(norm(a.name)));
const found = new Map();
const keep = (t, album) => { if (fits(t) && !found.has(String(t.id))) found.set(String(t.id), {t, album}); };

// 1. Ordinary search.
const search = await api(`search?type=all&page=0&text=${encodeURIComponent(artistQuery + ' ' + titleQuery)}`);
for (const t of search?.tracks?.results || []) keep(t, t.albums?.[0]);

// 2. The artist's albums: tracks cut out of an album keep their ID in the album's ID range.
const artistHit = (search?.artists?.results || []).find(a => norm(a.name).includes(artist) || artist.includes(norm(a.name)));
if (artistHit) {
  const albums = (await api(`artists/${artistHit.id}/direct-albums?page-size=500`))?.albums || [];
  for (const album of albums) {
    const full = await api(`albums/${album.id}/with-tracks`);
    const ids = (full?.volumes || []).flat().map(t => Number(t.id)).filter(Number.isSafeInteger).sort((a, b) => a - b);
    for (const t of (full?.volumes || []).flat()) keep(t, album);
    if (ids.length < 2) continue;
    const have = new Set(ids), gaps = [];
    for (let n = ids[0] - 3; n <= ids[ids.length - 1] + 3 && gaps.length < 300; n++) if (!have.has(n)) gaps.push(n);
    if (!gaps.length) continue;
    for (const t of await api('tracks', {'track-ids': gaps.join(',')}) || []) keep(t, album);
  }
}

if (!found.size) { console.log('Ничего не нашлось. Проверьте написание или поищите трек на music.yandex.ru.'); process.exit(2); }
for (const [id, {t, album}] of found) {
  const who = (t.artists || []).map(a => a.name).join(', ');
  console.log(`${id}  ${who} — ${t.title}  ${t.available === false ? '[скрыт в Яндексе]' : '[играет в Яндексе]'}` +
    (album ? `  альбом «${album.title}» (${album.id})` : ''));
}
console.log('\nФайл кладите в tracks/ под именем <ID>.mp3, например tracks/' + [...found.keys()][0] + '.mp3');
