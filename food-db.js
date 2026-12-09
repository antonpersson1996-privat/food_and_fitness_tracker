/*
  food-db.js: sök bland livsmedel.

  Livsmedelsverkets livsmedelsdatabas har näringsvärden för drygt 2 600
  livsmedel. Vi har sparat namn, kcal, protein, fett och kolhydrater per
  100 g i filen data/livsmedel.json, så att sökningen går snabbt och
  fungerar utan Livsmedelsverkets server.

  Källa: Livsmedelsverkets livsmedelsdatabas, licens CC BY 4.0.
*/

"use strict";

let foodDbPromise = null;

// Laddar filen första gången den behövs. Sedan återanvänds samma svar.
function loadFoodDb() {
  if (!foodDbPromise) {
    foodDbPromise = fetch("data/livsmedel.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) =>
        // Varje rad i filen är [nummer, namn, kcal, protein, fett, kolhydrater].
        data.foods.map(([id, name, kcal, protein, fat, carbs]) => ({
          id, name, kcal, protein, fat, carbs,
          search: normalize(name),
        }))
      );
    foodDbPromise.catch(() => (foodDbPromise = null)); // försök igen nästa gång
  }
  return foodDbPromise;
}

// Gemener och bara bokstäver/siffror, så att "Kyckling, filé" hittas med "kyckling file".
function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[éèê]/g, "e")
    .replace(/[àâ]/g, "a")
    .replace(/ô/g, "o")
    .replace(/ü/g, "u")
    .replace(/[^a-z0-9åäö]+/g, " ")
    .trim();
}

/*
  Söker efter livsmedel där alla sökord finns med. Träffar där namnet
  börjar med första ordet kommer först, sedan kortare namn (de är oftast
  "rena" livsmedel som "Ägg" i stället för "Ägg kokt med majonnäs").
*/
async function searchFoodDb(query, max = 8) {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const foods = await loadFoodDb();

  const hits = foods.filter((f) => f.kcal > 0 && words.every((w) => f.search.includes(w)));
  hits.sort((a, b) => {
    const aStart = a.search.startsWith(words[0]) ? 0 : 1;
    const bStart = b.search.startsWith(words[0]) ? 0 : 1;
    return aStart - bStart || a.name.length - b.name.length;
  });
  return hits.slice(0, max);
}
