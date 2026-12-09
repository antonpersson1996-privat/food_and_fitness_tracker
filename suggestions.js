/*
  suggestions.js: förslag på maträtter till nästa måltid.

  Rätterna finns i data/ratter.json. Deras kalorier och protein är
  uträknade från Livsmedelsverkets värden för varje ingrediens (se
  tools/bygg-ratter.py), så de är lika noggranna som resten av appen.

  Tanken är enkel:
  1. Räkna ut hur mycket du har kvar idag, och dela på måltiderna som är kvar.
  2. För varje rätt: hur stor portion skulle ge rätt mängd kalorier?
  3. Ge rätterna poäng: nära kalorimålet och mycket protein är bäst.
*/

"use strict";

let dishesPromise = null;

function loadDishes() {
  if (!dishesPromise) {
    dishesPromise = fetch("data/ratter.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => data.dishes);
    dishesPromise.catch(() => (dishesPromise = null));
  }
  return dishesPromise;
}

// Hur många huvudmåltider som är kvar av dagen, ungefär.
function mealsLeftToday(hour) {
  if (hour < 10) return 3;
  if (hour < 15) return 2;
  return 1;
}

/*
  Returnerar de bästa rätterna för en måltid. Varje förslag har en
  portionsfaktor: 1 = en vanlig portion, 1.5 = en och en halv osv.

  options:
    kcalLeft, proteinLeft – vad som är kvar av dagens mål
    mealsLeft             – hur många måltider det ska räcka till
    meal                  – "frukost", "lunch", "middag" eller "mellanmål"
    goal                  – "lose", "maintain" eller "gain"
    eatenNames            – namn på det du redan ätit idag (föreslås inte igen)
*/
function suggestDishes(dishes, options) {
  const { kcalLeft, proteinLeft, mealsLeft, meal, goal, eatenNames = [] } = options;
  // Ett mellanmål ska vara mindre än en huvudmåltid.
  const share = meal === "mellanmål" ? 0.4 : 1;
  const kcalTarget = (kcalLeft / mealsLeft) * share;
  const proteinTarget = Math.max(0, (proteinLeft / mealsLeft) * share);
  // När man går ner i vikt ska portionen inte bli jättestor bara för att det finns kalorier kvar.
  const maxFactor = goal === "lose" ? 1.5 : 2;

  const scored = dishes
    .filter((d) => d.meals.includes(meal))
    .filter((d) => !eatenNames.some((n) => n === d.name || n.startsWith(`${d.name} (`)))
    .map((d) => {
      // Avrunda till närmaste kvarts portion, så det blir lätt att lägga upp.
      const raw = kcalTarget / d.kcal;
      const factor = Math.min(maxFactor, Math.max(0.5, Math.round(raw * 4) / 4));
      const kcal = d.kcal * factor;
      const protein = d.protein * factor;
      // Även minsta portionen blir för mycket: föreslå inte rätten alls.
      if (kcal > kcalLeft) return null;

      const kcalMiss = Math.abs(kcal - kcalTarget) / kcalTarget;          // 0 = perfekt
      const proteinMiss = proteinTarget > 0
        ? Math.max(0, proteinTarget - protein) / proteinTarget            // 0 = tillräckligt
        : 0;
      return { dish: d, factor, kcal, protein, score: kcalMiss + 0.8 * proteinMiss };
    })
    .filter(Boolean);

  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, 3);
}

// 1.5 → "1,5 portioner", 1 → "1 portion"
function formatPortions(factor) {
  const text = String(factor).replace(".", ",");
  return `${text} ${factor === 1 ? "portion" : "portioner"}`;
}
