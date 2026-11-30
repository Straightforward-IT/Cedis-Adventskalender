# Die Weihnachtsstraße

Ein Adventskalender zum Spazierengehen: 24 echte Boxen mit QR-Code und dazu eine verschneite
3D-Straße mit 24 Häusern. Jeden Tag wacht ein weiteres Haus auf. Der QR-Code der Box ist der
Schlüssel zur Haustür – dahinter wartet ein Minispiel und danach die Überraschung in der Box.

```
QR-Code scannen → Haus entdecken → Selfie → Tür geht auf → Minispiel → Belohnung → Box öffnen
```

## Was schon da ist

- **Die Straße** (three.js): 24 Häuser, die aus einer Saat gewürfelt werden – Dachform, Farben,
  Fenster, Lichterketten, Deko und Schnee. Jedes Gerät sieht dieselbe Straße. Wischen läuft die
  Straße entlang, „Zum Baum schauen“ (oder zwei Finger) dreht den Blick bis zum Weihnachtsbaum.
  Beim Blick zurück führt die Straße hinter dem Schild weiter (`frontend/src/scene/forestRoad.ts`):
  an Laternen vorbei in Kurven einen bewaldeten Hang hinauf, bis sie zwischen den Tannen verschwindet.
- **Der Weihnachtsmarkt** (`frontend/src/scene/market*.ts`): Hinter dem offenen Tor steht der Baum
  mitten auf einem Markt. Wischen führt im Kreis um den Baum – Station für Station: Glühweinstand,
  Kinderkarussell, Lebkuchenbude, Santas Schlitten auf der Bühne, „Sterne & Kugeln“,
  Erinnerungswand (alle Selfies der 24 Tage) und Erzgebirge-Bude. Dazu Riesenrad, eine Eisenbahn um
  den Baum, ein Lichterzelt vom Wipfel zu den Masten und Wichtel, die über den Markt schlendern.
  Immer da sind die Marktbewohner: ein Eichhörnchen, das im Baum herumturnt, eines, das am
  Glühweinstand auf seinen Kakao wartet, eine graue Katze auf der Erzgebirge-Theke und eine
  schwarz-weiße in der Kugelkiste. Antippen holt Buden, Fahrgeschäfte und Gäste heran (Karussell, Bahn und Riesenrad drehen dann
  schneller; der Baum lässt den Stern aufblitzen). Wer unterwegs geholfen hat, trifft alte Bekannte:
  Rentiere (Haus 2), Mondstaub-Mann im Riesenrad (5), Eichhörnchen im Karussell (6), Wichtel hinter
  der Wand (9), Santa (11) und die Katze auf den Geschenken (12). Bis zum 24. schläft der Markt.
- **Freischaltung**: Haus _n_ öffnet am _n_. Dezember um 0 Uhr Berliner Zeit und bleibt offen.
  Künftige Häuser sind zu sehen, schlafen aber noch (dunkle Fenster, gedimmte Lichter).
- **QR-Code als Schlüssel**: per Handykamera (öffnet die App direkt am richtigen Haus) oder mit
  dem Scanner in der App. Notfalls lässt sich der Code unter dem QR-Code abtippen.
- **Selfie**: wird vor dem Eintreten aufgenommen und hängt danach im Kranz am Haus.
- **Schnee-o-Meter**: Schneewahrscheinlichkeit für heute in Hamburg.
- **Minispiele**: In Haus 1 wohnt die Weihnachtsbäckerei: fünf Kuchen nach Vorlage an einer
  Backstraße aus Form, Creme, Glasur und Dekoration zusammensetzen. Ohne Zeitdruck, mit
  Korrekturmöglichkeit und gespeichertem Zwischenstand. Die anderen Häuser zeigen vorerst
  einen Platzhalter (siehe [Minispiel hinzufügen](#minispiel-hinzufügen)).

## Aufbau

```
backend/     API (Node, Express, TypeScript)      → Heroku
frontend/    App (Vite, React, three.js)          → Cloudflare Worker
scripts/     Startet beides zusammen für die Entwicklung
```

Eine Datenbank gibt es nicht: Die 24 Schlüssel werden aus einem Geheimnis (`QR_SECRET`)
abgeleitet, und alles Persönliche – aufgeschlossene Häuser, Spielstände, Selfies – liegt nur im
Browser des jeweiligen Geräts (localStorage und IndexedDB). Selfies verlassen das Gerät nie.

## Loslegen

Voraussetzung ist Node.js 24.

```sh
npm run setup   # installiert Backend und Frontend
npm run dev     # startet beide
```

Die App läuft dann unter <http://localhost:5180>, die API unter <http://localhost:2412>.

### Dev-Preview: Spiele und Screens direkt testen

Unter <http://localhost:5180/dev> gibt es eine Übersicht mit direkten Links zu allen Screens
und den 24 Spielplätzen. Die Vorschau verwendet dieselben Komponenten wie die App, läuft ohne
Backend und startet mit Beispieldaten. Datum und QR-Freischaltung sind vorbereitet; Fortschritt,
Spielstände und Selfies bleiben nur im Arbeitsspeicher dieses Aufrufs. Die echten Browserdaten
werden weder gelesen noch verändert. Neuladen oder „Zurücksetzen“ startet die jeweilige Vorschau neu.

| Route | Vorschau |
| ----- | -------- |
| `/dev/street` | Straße mit allen freigeschalteten Häusern |
| `/dev/house/1` | Hauskarte; mit `?status=locked`, `available`, `unlocked` oder `completed` |
| `/dev/scanner/1` | QR-Scanner und manuelle Codeeingabe |
| `/dev/selfie/1` | Selfie aufnehmen, bestätigen und ins Haus eintreten |
| `/dev/game/1` | Minispiel; `?completed=true` simuliert einen erneuten Besuch |
| `/dev/reward/1` | Belohnung und erneutes Spielen |
| `/dev/tree` | Offenes Tor und Weihnachtsbaum |

Die Tagesnummer kann jeweils von **1 bis 24** gewählt werden; Tag 24 ist das Tor. Über die
Auswahlleiste lassen sich Screen, Tag und Zustand wechseln. Beim Minispiel kann außerdem ein
gespeicherter Spielstand als JSON geladen werden. Neue Registry-Einträge erscheinen automatisch
in der Übersicht; noch nicht belegte Tage sind als Platzhalter markiert.

Der Testschlüssel im Scanner lautet **`ABCDEFGHJK`** (QR-Inhalt für Tag 1: `1.ABCDEFGHJK`).
Andere Schlüssel zeigen den Fehlerfall. Die Kamera wird tatsächlich verwendet; auf dem Handy
ist dafür HTTPS erforderlich (siehe Tunnel unten). Belohnungen und Wetterdaten sind Beispieldaten.
Selfies werden in der Vorschau nicht dauerhaft gespeichert.

**Erstes Spiel:** Unter <http://localhost:5180/dev/game/1> lässt sich die Weihnachtsbäckerei direkt
spielen. Die Pfeile bewegen den Kuchen zur nächsten bzw. vorherigen Station. Bereits erreichte
Stationen können auch direkt angewählt werden. Erst an der Abgabe wird mit der Vorlage verglichen;
falsche Zutaten können korrigiert werden. Nach fünf passenden Kuchen öffnet der Abschlussknopf die
Belohnung. „Kuchen neu beginnen“ setzt nur den aktuellen Kuchen zurück. „Noch einmal spielen“ startet
eine neue Runde; auch eine unterbrochene Wiederholung lässt sich fortsetzen. In der normalen App
wird der Zwischenstand auf dem Gerät gespeichert; in der Dev-Vorschau gilt weiterhin die oben
beschriebene Isolation.

Die Routen sind im lokalen Vite-Dev-Server aktiv – und **vorerst auch im veröffentlichten
Build**: `frontend/vite.config.ts` setzt `VITE_DEV_PREVIEW=true` als Standard, damit `/dev` in
Produktion erreichbar ist. Zum Abschalten die Zeile dort löschen oder beim Bauen
`VITE_DEV_PREVIEW=false` setzen (in Cloudflare als Build-Variable). Die Vorschau speichert nichts
und fragt das Backend nicht – echte Türen öffnen weiterhin nur die QR-Codes.

Lokal ausprobieren:

```sh
VITE_DEV_PREVIEW=true npm --prefix frontend run build
npm --prefix frontend run preview
```

Dann `/dev` unter der ausgegebenen Vorschau-Adresse öffnen. Bei Hosting auf einem anderen
Server muss dieser die SPA-Einstiegsdatei auch für `/dev/...` ausliefern (der Cloudflare Worker
macht das über `not_found_handling`). `npm run preview` allein aktiviert die Routen eines normalen Builds nicht.

### Den Advent vorspulen

Vor dem 1. Dezember schlafen alle Häuser. Zum Ausprobieren `backend/.env` anlegen (Vorlage:
`backend/.env.example`) und ein Datum vortäuschen:

```ini
DEBUG_DATE=2026-12-12
```

### Schlüssel zum Testen

Auf `http://localhost:5180/` einen Kalender anlegen und in dessen Verwaltung den Druckbogen öffnen –
die Plättchen passen zum lokalen Server (ohne `QR_SECRET` gilt ein Entwicklungs-Geheimnis). Zum
Scannen den Bogen auf dem Bildschirm zeigen und mit dem Handy abfilmen, oder die drei Ziffern
unten auf einem Plättchen über „Code eintippen“ eingeben.

### Auf dem Handy testen

Browser geben die Kamera nur auf HTTPS-Seiten frei. Am einfachsten geht das mit einem Tunnel:

```sh
npx cloudflared tunnel --url http://localhost:5180
```

## Konfiguration

**Backend** (Umgebungsvariablen, lokal in `backend/.env`):

| Variable        | Bedeutung                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------- |
| `MONGODB_URI`   | MongoDB-Atlas-Verbindung inkl. Datenbankname (`…mongodb.net/adventskalender?…`). In Produktion Pflicht. Lokal ohne Angabe: Kalender nur im Arbeitsspeicher. |
| `TURNSTILE_SECRET` | Optional: Cloudflare-Turnstile-Geheimnis – schützt das Anlegen neuer Kalender vor Bots. |
| `LEGACY_CALENDAR_ID` | ID des bisherigen Einzel-Kalenders (Standard `weihnachtsstrasse`, leer = keiner).      |
| `LEGACY_RECIPIENT_NAME` | Optional: Name im Titel des bisherigen Kalenders.                                   |
| `QR_SECRET`     | Geheimnis, aus dem die 24 QR-Schlüssel (für alle Kalender gleich) stammen. In Produktion Pflicht, mindestens 16 Zeichen. **Nie ändern** – sonst passt kein gedruckter Code mehr. |
| `CALENDAR_YEAR` | Jahr des Kalenders (Standard: 2026).                                                        |
| `FRONTEND_URL`  | Adresse der App – steht in den QR-Codes und ist als Herkunft für API-Aufrufe erlaubt.       |
| `CORS_ORIGINS`  | Optional: weitere erlaubte Herkünfte, kommagetrennt.                                        |
| `REWARDS_JSON`  | Optional: Belohnungstexte des bisherigen Kalenders, z. B. `{"1":"In Box 1 wartet etwas Süßes!"}`. Neue Kalender pflegen ihre Texte in der Verwaltung. |
| `DEBUG_DATE`    | Nur zum Testen: tut so, als wäre heute dieses Datum (`JJJJ-MM-TT`).                         |
| `PORT`          | Port der API (lokal 2412, Heroku setzt ihn selbst).                                         |

**Frontend** (beim Bauen):

| Variable       | Bedeutung                                                                    |
| -------------- | ---------------------------------------------------------------------------- |
| `VITE_API_URL` | Adresse des Backends auf Heroku. Lokal leer lassen – Vite leitet `/api` um.  |
| `VITE_PUBLIC_URL` | Feste öffentliche Adresse (`https://adventskalender.bleck.it`) – steht in Links und QR-Codes. Ohne Angabe: die gerade geöffnete Adresse. |
| `VITE_TURNSTILE_SITEKEY` | Optional: öffentlicher Turnstile-Schlüssel (passend zu `TURNSTILE_SECRET`). |
| `VITE_LEGACY_CALENDAR_ID` | Optional, wie `LEGACY_CALENDAR_ID` (Standard `weihnachtsstrasse`). |

## Mehrere Kalender

Auf der Startseite (`/`) richtet man Schritt für Schritt eine Straße für jemanden ein – die 3D-Straße
läuft im Hintergrund mit, und jeder Schritt zeigt sie aus einem anderen Blickwinkel: Name, Gruß,
Ort fürs Schnee-o-Meter, Modus, Zusammenfassung. Danach gibt es zwei Links:

| Seite | Adresse | Wofür |
| --- | --- | --- |
| Kalender | `/c/<id>` | Für die beschenkte Person. Die zufällige ID ist der Zugang. |
| Verwaltung | `/c/<id>/verwalten#<schlüssel>` | Nur für die schenkende Person: Texte, Ort, Modus, Belohnungen. |
| Druckbogen | `/c/<id>/druckbogen#<schlüssel>` | Die 24 QR-Codes zum Ausdrucken. |

- **Plättchen statt QR-Codes:** Jede Box trägt ein 2,5-cm-Plättchen im Stil der App – dunkelblauer
  Nachthimmel, cremefarbener Rand, 4 × 4 abgerundete Quadrate in Rot, Grün, Gold und Creme
  (`frontend/src/lib/doorPattern.ts`).
  - Die vier Ecken sind immer Rot (oben links), Grün (oben rechts), Gold (unten rechts) und Creme
    (unten links): Daran erkennt der Scanner, wie herum das Plättchen gehalten wird, und gleicht die
    Farben an das Licht im Raum an.
  - Die 12 übrigen Felder sind das Muster: genau dreimal jede Farbe. Die 24 Muster unterscheiden sich
    in mindestens 6 Feldern; der Server ordnet ein gelesenes Muster dem nächsten zu und verzeiht bis
    zu 2 falsch gelesene Felder.
  - Muster und dreistellige Ziffern-Codes (klein unten auf dem Plättchen, zum Abtippen) stammen aus
    `QR_SECRET` – für alle Kalender gleich. `QR_SECRET` darf deshalb nie geändert werden.
  - Gescannt wird **in der App** („Code scannen“). Der Druckbogen liegt in der Verwaltung jedes
    Kalenders (in Farbe, 100 % Skalierung, 7 × 4 auf A4).
- **Alte QR-Codes** des ersten Kalenders gelten weiter: In der App gescannt (`zxing-wasm`), oder
  mit der Kamera-App (`/?k=…`), dann öffnet sich das Haus im Kalender, der auf dem Gerät zuletzt
  offen war.
- **Modus „Mit Plättchen & Boxen“**: Ein Haus öffnet erst mit seinem gescannten Code.
  **„Nur digital“**: Das Datum genügt. Der Modus lässt sich jederzeit umstellen.
- **Fortschritt** liegt lokal und wird mit dem Server abgeglichen (Vereinigung, nichts geht
  verloren) – so geht es auf einem zweiten Gerät weiter. Selfies bleiben auf dem Gerät.
- **Schnee-o-Meter**: Ort des Kalenders, oder auf Knopfdruck der eigene Standort (auf ca. 1 km
  gerundet, nur für die Wetterabfrage).
- **Bisheriger Kalender**: heißt jetzt `/c/weihnachtsstrasse` und braucht keine Datenbank. Geräte
  mit altem Fortschritt werden automatisch dorthin geleitet. Wer auf so einem Gerät die
  Startseite sehen will: `/?neu`.

## Veröffentlichen

Beide Dienste bauen aus demselben Git-Repository
(`https://github.com/Straightforward-IT/Cedis-Adventskalender`). Veröffentlicht wird mit:

```sh
./scripts/deploy.sh "Was sich geändert hat"
```

Das Skript prüft Lint, Tests und Build, committet **alles** im Arbeitsordner, pusht nach GitHub
(Cloudflare baut daraufhin das Frontend) und nach Heroku (Backend) und fragt zum Schluss
`/healthz` des Backends ab. Halbfertiges also vorher fertig machen oder beiseitelegen.

| Teil     | Dienst             | Adresse                                                    |
| -------- | ------------------ | ---------------------------------------------------------- |
| Backend  | Heroku `cedis-adventskalender` (EU) | https://cedis-adventskalender-2500ece77636.herokuapp.com |
| Frontend | Cloudflare Worker `cedis-adventskalender` | `*.workers.dev`, später `adventskalender.bleck.it` |

### Backend auf Heroku

Schon eingerichtet. Für einen neuen Rechner reicht:

```sh
heroku login
heroku git:remote -a cedis-adventskalender
```

So wurde die App angelegt:

```sh
heroku create cedis-adventskalender --region eu
heroku config:set QR_SECRET="$(openssl rand -base64 32)" CALENDAR_YEAR=2026 \
  MONGODB_URI="mongodb+srv://<user>:<passwort>@<cluster>.mongodb.net/adventskalender?retryWrites=true&w=majority" \
  FRONTEND_URL=https://adventskalender.bleck.it \
  CORS_ORIGINS="https://adventskalender.bleck.it,https://cedis-adventskalender.*.workers.dev,https://*-cedis-adventskalender.*.workers.dev"
```

MongoDB Atlas: Unter *Network Access* muss `0.0.0.0/0` erlaubt sein – Heroku-Dynos haben keine
festen IP-Adressen. Ohne Freigabe bricht der TLS-Handshake mit „tlsv1 alert internal error“ ab.
Ist die Datenbank nicht erreichbar, läuft der bisherige Kalender trotzdem weiter.

Heroku baut von der Wurzel des Repositorys: `heroku-postbuild` in der `package.json` kompiliert
das Backend, die `Procfile` startet es. In `CORS_ORIGINS` steht `*` für genau einen Namensteil
ohne Punkt – so passen die workers.dev-Adresse und die Vorschau-Builds von Cloudflare.

### Frontend auf Cloudflare (Workers mit statischen Assets)

`frontend/wrangler.jsonc` beschreibt den Worker: Er liefert `dist/` aus, unbekannte Pfade
bekommen `index.html`. In Cloudflare unter *Workers & Pages → Anwendung erstellen → Repository
importieren* einstellen:

| Einstellung                          | Wert                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------ |
| Projektname                          | `cedis-adventskalender` (wie `name` in `wrangler.jsonc`)                 |
| Build-Befehl                         | `npm run build`                                                          |
| Bereitstellungsbefehl                | `npx wrangler deploy`                                                    |
| Pfad (Erweiterte Einstellungen)      | `frontend`                                                               |
| Build-Variable                       | `VITE_API_URL=https://cedis-adventskalender-2500ece77636.herokuapp.com`  |

`VITE_API_URL` ist eine **Build**-Variable: Vite schreibt sie beim Bauen in die App.
Danach unter *Einstellungen → Domains & Routen* `adventskalender.bleck.it` hinzufügen.

Probelauf ohne Hochladen: `cd frontend && npm run build && npx wrangler deploy --dry-run`.

### Plättchen für die Boxen drucken

Der Druckbogen in der Verwaltung (`/c/<id>/druckbogen#…`) zeigt die 24 Plättchen. Weil sie für alle
Kalender gleich sind, passt der Bogen aus jedem Kalender. In Farbe mit 100 % Skalierung drucken
und an der feinen Linie ausschneiden. Ein neues `QR_SECRET` würde jedes gedruckte Plättchen
ungültig machen.

## Minispiel hinzufügen

Ein Minispiel ist eine React-Komponente, die im Inneren eines Hauses gezeichnet wird. Sie bekommt
`MinigameProps` (`frontend/src/minigames/types.ts`) und meldet mit `onComplete()`, dass sie gelöst
ist – danach erscheint die Belohnung. Verlieren oder Zeitdruck gibt es nicht; mit `saveState`
merkt sich ein Spiel seinen Zwischenstand, damit man später weiterspielen kann.

```tsx
// frontend/src/minigames/games/Quiz.tsx
import type { MinigameProps } from '../types.ts'

export default function Quiz({ onComplete }: MinigameProps) {
  return (
    <div>
      <h3>Wie viele Rentiere ziehen den Schlitten?</h3>
      <button className="button" onClick={onComplete}>
        Neun
      </button>
    </div>
  )
}
```

Dann in `frontend/src/minigames/registry.ts` einem Haus zuweisen:

```ts
const games: Partial<Record<number, MinigameDefinition>> = {
  1: { title: 'Rentier-Quiz', load: () => import('./games/Quiz.tsx') },
}
```

Jedes Spiel wird erst geladen, wenn sein Haus betreten wird.

## Befehle

| Befehl          | Wirkung                                             |
| --------------- | --------------------------------------------------- |
| `npm run dev`   | Backend und Frontend für die Entwicklung starten    |
| `npm test`      | Tests beider Teile                                  |
| `npm run lint`  | Code prüfen (oxlint)                                |
| `npm run build` | Beide Teile bauen (inklusive Typprüfung)            |

## Gut zu wissen

- **Fortschritt wird mit dem Server abgeglichen** – auf einem zweiten Handy geht es weiter. Nur Selfies bleiben auf dem Gerät.
  Safari auf dem iPhone räumt außerdem die Daten von Seiten auf, die sieben Tage lang nicht besucht
  wurden – dann genügt ein erneuter Scan.
- **Die Straße ändern:** `STREET_SEED` in `frontend/src/scene/houseSpec.ts` würfelt alle 24 Häuser neu.
- **Wetterdaten** stammen von [Open-Meteo](https://open-meteo.com/). Die Schneewahrscheinlichkeit
  ist der Anteil der 40 Modellläufe des ICON-Ensembles, in denen es heute in Hamburg schneit.
