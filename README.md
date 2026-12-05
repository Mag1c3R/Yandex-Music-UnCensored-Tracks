# Yandex-Music-UnCensored-Tracks (Mag1c3R)

Третий источник базы [Yandex-Music-UnCensored](https://github.com/Mag1c3R/Yandex-Music-UnCensored-Data) — рядом с [FckCensorData](https://github.com/Hazzz895/FckCensorData) и [FkCensorData](https://github.com/fcensor-data/FkCensorData). Сюда кладутся треки, которых нет в этих двух.

Каждый файл в папке `tracks/` — один трек Яндекс Музыки. Имя файла — ID трека в Яндексе и `.mp3`. Больше ничего не нужно: ни списка, ни названий. Название, исполнителя, обложку и место в альбоме сборщик базы берёт у Яндекса сам.

## Как добавить трек

### Проще всего: страница загрузки

**[mag1c3r.github.io/Yandex-Music-UnCensored-Tracks](https://mag1c3r.github.io/Yandex-Music-UnCensored-Tracks/)** — перетащите MP3, и всё остальное страница сделает сама: найдёт ID трека в Яндексе (по тегам файла или имени «Исполнитель - Название.mp3», включая скрытые треки), положит файл в `tracks/` и пересоберёт базу. Если подходит несколько треков, спросит, какой.

Яндекс отвечает серверам GitHub ошибкой 451, поэтому Action и сборщик базы обращаются к нему через прокси проекта на сервере в России (секреты `YMUC_PROXY_URL` и `YMUC_PROXY_KEY`). Если прокси недоступен, страница попросит ID, а название и место в альбоме мод узнает у Яндекса сам.

Страница работает только с вашим [fine-grained токеном GitHub](https://github.com/settings/personal-access-tokens/new): доступ к Yandex-Music-UnCensored-Tracks и Yandex-Music-UnCensored-Data, права *Contents* и *Actions* — Read and write. Токен хранится только в вашем браузере; без него страница ничего не может. Внутри: файл уходит в `inbox/`, а [Action](.github/workflows/inbox.yml) находит ID и переносит его в `tracks/<ID>.mp3`.

### Вручную

#### 1. Узнать ID трека

**Трек открывается в Яндекс Музыке.** Откройте его на [music.yandex.ru](https://music.yandex.ru) и посмотрите адрес: `music.yandex.ru/album/26478302/track/56920151` — ID трека последнее число, `56920151`.

**Трек скрыт или вырезан из альбома.** Его ID всё равно есть у Яндекса. Найдите его скриптом (нужен [Node.js](https://nodejs.org) 18+, вход в Яндекс не нужен):

```bash
node tools/find-id.mjs "Алёна Швец" "Мальчики не плачут"
```

Скрипт ищет обычным поиском и по всем альбомам исполнителя, включая треки, вырезанные из них:

```
56920151  алёна швец. — Мальчики не плачут  [скрыт в Яндексе]  альбом «Проволока из одуванчиков» (26478302)
```

#### 2. Положить файл в `tracks/`

Переименуйте mp3 в `<ID>.mp3`, например `56920151.mp3`.

**Через сайт GitHub:** откройте папку [`tracks`](tracks) → **Add file → Upload files** → перетащите файл → **Commit changes**.

**Через git:**

```bash
cp ~/Downloads/песня.mp3 tracks/56920151.mp3
git add tracks/56920151.mp3
git commit -m "Мальчики не плачут — алёна швец."
git push
```

#### 3. Дождаться базы

Сборщик в [Yandex-Music-UnCensored-Data](https://github.com/Mag1c3R/Yandex-Music-UnCensored-Data) проверяет этот репозиторий раз в 6 часов и добавляет ID новых треков в `extra.json`. Чтобы не ждать: **Data → Actions → Update index → Run workflow**.

После этого трек играет в YaMUC и в моде: в поиске, на своём месте в альбоме, в «Моей волне».

## Требования к файлу

- MP3, не больше 24 МБ.
- Имя — только цифры ID и `.mp3`. Файлы с другим именем сборщик пропускает.
- ID должен существовать в Яндекс Музыке (пусть и скрытый): иначе мод не узнает название и трек останется без него. Пропущенные файлы и причины видны в [`data/report.json`](https://github.com/Mag1c3R/Yandex-Music-UnCensored-Data/blob/main/data/report.json) базы.

## Ответственность

Сюда загружают только то, на что у загружающего есть право. Репозиторий не связан с Яндексом.
