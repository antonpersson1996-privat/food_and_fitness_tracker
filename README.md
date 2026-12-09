# Kostkoll

En egen app för att logga mat, kalorier, protein och vikt, byggd som en
webbapp som kan läggas på hemskärmen i iPhone. Projektet är också ett sätt
att lära sig koda, så koden är kommenterad på svenska.

## Plan

1. **Grunden** (klar i denna version): mål, dagligt kalori- och proteinmål,
   matloggning i gram eller portion, viktlogg.
2. **Livsmedel**: Livsmedelsverkets databas, streckkodsskanning med mängd,
   och matförslag utifrån vad du har kvar av dagen.
3. **Hälsodata**: import av export från Apple Health (steg, förbrända kalorier).
4. **Kvittoskanning**.

## Filerna

| Fil | Vad den gör |
| --- | --- |
| `index.html` | Sidans innehåll och struktur: flikar, formulär, knappar. |
| `style.css` | Utseendet: färger, avstånd, mobilanpassning, mörkt läge. |
| `app.js` | Logiken: sparar data, räknar ut mål och ritar upp sidan. |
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

## Var sparas datan?

I webbläsarens `localStorage` på enheten du använder. Inget skickas till
någon server. Det betyder också att datan i telefonen och datan på datorn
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
