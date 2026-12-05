// Finds the Yandex Music ID of a track, including tracks Yandex hid or cut out of albums.
//
//   node tools/find-id.mjs "Исполнитель" "Название трека"
//
// Needs Node 18+, no dependencies, no Yandex account.
import {find} from './yandex.mjs';

const [artist, title] = process.argv.slice(2);
if (!artist || !title) {
  console.error('Использование: node tools/find-id.mjs "Исполнитель" "Название трека"');
  process.exit(1);
}
const list = await find(artist, title);
if (!list.length) { console.log('Ничего не нашлось. Проверьте написание или поищите трек на music.yandex.ru.'); process.exit(2); }
for (const t of list) {
  console.log(`${t.id}  ${t.artists} — ${t.title}  ${t.hidden ? '[скрыт в Яндексе]' : '[играет в Яндексе]'}` +
    (t.album ? `  альбом «${t.album.title}» (${t.album.id})` : ''));
}
console.log(`\nФайл кладите в tracks/ под именем <ID>.mp3, например tracks/${list[0].id}.mp3`);
