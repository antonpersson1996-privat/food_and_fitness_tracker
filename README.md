# Kostkoll

En egen app för att logga mat, kalorier, protein och vikt, byggd som en
webbapp som kan läggas på hemskärmen i iPhone. Projektet är också ett sätt
att lära sig koda, så koden är kommenterad på svenska.

## Plan

1. **Grunden** (klar i denna version): mål, dagligt kalori- och proteinmål,
   matloggning i gram eller portion, viktlogg.
2. **Livsmedel**: streckkodsskanning med mängd (klar), Livsmedelsverkets
   databas och matförslag utifrån vad du har kvar av dagen.
3. **Hälsodata**: import av export från Apple Health (steg, förbrända kalorier).
4. **Kvittoskanning**.

## Filerna

| Fil | Vad den gör |
| --- | --- |
| `index.html` | Sidans innehåll och struktur: flikar, formulär, knappar. |
| `style.css` | Utseendet: färger, avstånd, mobilanpassning, mörkt läge. |
| `app.js` | Logiken: sparar data, räknar ut mål och ritar upp sidan. |
| `data-io.js` | Export och import av all data som en JSON-fil. |
| `barcode.js` | Kameran och streckkodsläsaren, och uppslag i Open Food Facts. |
| `manifest.webmanifest` | Gör att appen kan installeras på hemskärmen. |
| `icon.svg`, `icon-180.png` | Appikonen. |

Ingen byggprocess eller installation behövs: det är vanlig HTML, CSS och
JavaScript som webbläsaren läser direkt.

## Köra appen på datorn

Öppna `index.html` i en webbläsare, eller starta en liten lokal server i mappen:

```bash
python3 -m http.server 8000
```

och gå till http://localhost:8000.

## Streckkoder

Tryck **Skanna streckkod** under Logga. Kameran läser koden, och appen hämtar
namn, kcal och protein per 100 g från [Open Food Facts](https://world.openfoodfacts.org),
en öppen produktdatabas som vem som helst kan bidra till. Du skriver sedan in
hur många gram du åt.

- Safari på iPhone har ingen inbyggd streckkodsläsare, så appen laddar
  biblioteket [barcode-detector](https://www.npmjs.com/package/barcode-detector)
  första gången du skannar. Det kräver internet.
- Kameran fungerar bara på https-sidor, alltså på GitHub Pages men inte när
  du öppnar `index.html` direkt som fil.
- Saknas varan i databasen fyller du i värdena från förpackningen en gång.
  Appen kommer ihåg streckkoden och använder dina värden nästa gång.
- Går kameran inte att använda kan du skriva in numret under streckkoden.

## Export och import

Under Profil → **Din data** finns **Exportera**, som sparar all data (profil,
matlogg och vikter) som en JSON-fil via dela-menyn i iPhone, till exempel i
Filer eller iCloud Drive. **Importera** läser tillbaka en sådan fil. Filen
kontrolleras först, och appen frågar innan den ersätter något.

Filen har fältet `schemaVersion` (just nu 1) som talar om vilket format den
har. Den går bra att öppna i Claude Code, till exempel för att analysera
vad du ätit eller rätta många rader på en gång.

## Var sparas datan?

I webbläsarens `localStorage` på enheten du använder. Det enda som skickas
iväg är streckkoden när du slår upp en vara i Open Food Facts. Det betyder också att datan i telefonen och datan på datorn
är separata, och att den försvinner om du rensar webbplatsdata i Safari.

## Hur målen räknas ut

- **Grundförbränning** enligt Mifflin–St Jeor.
- **Underhållsbehov** = grundförbränning × aktivitetsnivå.
- **Kalorimål**: −500 kcal för att gå ner (ca −0,5 kg/vecka), ±0 för att
  behålla, +300 för att gå upp.
- **Proteinmål**: 2,0 g/kg när du går ner, 1,6 g/kg när du behåller och
  1,8 g/kg när du går upp.

Det är uppskattningar. Följ hur vikten faktiskt rör sig under några veckor
och justera aktivitetsnivån om det inte stämmer.

## Lära sig med koden

Bra sätt att börja experimentera:

1. Ändra `--green` i `style.css` och ladda om, så ser du hur CSS-variabler fungerar.
2. Ändra `GOAL_ADJUSTMENT` i `app.js` till −300 och se hur målet ändras.
3. Lägg till en ny måltid, t.ex. "kvällsmål", i både `index.html` och
   `MEAL_ORDER` i `app.js`.
4. Öppna utvecklarverktygen i webbläsaren (Cmd+Alt+I på Mac), gå till
   Console och skriv `state` för att se all sparad data.
