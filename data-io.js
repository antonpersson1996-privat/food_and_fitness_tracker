/*
  data-io.js: export och import av all data som en JSON-fil.

  JSON är textformatet som appen redan använder i localStorage. En exporterad
  fil ser ut ungefär så här:

    {
      "app": "kostkoll",
      "schemaVersion": 1,
      "exportedAt": "2026-12-09T21:30:00.000Z",
      "profile": { "sex": "man", "age": 30, ... },
      "foods":   [ { "date": "2026-12-09", "name": "Havregryn", "kcal": 222, ... } ],
      "weights": [ { "date": "2026-12-09", "kg": 84.2 } ]
    }

  "schemaVersion" talar om vilket format filen har. Ändrar vi formatet i
  framtiden höjer vi numret, så att en gammal fil kan kännas igen och
  översättas i stället för att läsas fel.
*/

"use strict";

const SCHEMA_VERSION = 1;

/* =====================================================================
   EXPORT
   ===================================================================== */

// Bygger själva filinnehållet. Indrag (2 mellanslag) gör filen lätt att läsa.
function buildExport(appState) {
  const data = {
    app: "kostkoll",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile: appState.profile,
    foods: appState.foods,
    weights: appState.weights,
  };
  return JSON.stringify(data, null, 2);
}

/*
  Lämnar ut filen. På iPhone öppnas dela-menyn, så att du kan spara i Filer,
  iCloud Drive eller skicka med mejl. Där det inte går (t.ex. på en dator)
  laddas filen ner i stället.
  Returnerar "shared", "downloaded" eller "cancelled".
*/
async function deliverExport(json, fileName) {
  const file = new File([json], fileName, { type: "application/json" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Kostkoll-data" });
      return "shared";
    } catch (err) {
      // AbortError = man stängde dela-menyn. Det är inget fel.
      if (err.name === "AbortError") return "cancelled";
      // Annars försöker vi med nedladdning nedan.
    }
  }

  // Nedladdning: skapa en tillfällig länk till filen och "klicka" på den.
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}

/* =====================================================================
   IMPORT
   Allt som läses från en fil kontrolleras noga innan det används, eftersom
   en trasig eller fel fil annars skulle kunna förstöra din sparade data.
   ===================================================================== */

const isNumber = (v) => typeof v === "number" && Number.isFinite(v);
const isDateKey = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const MEALS = ["frukost", "lunch", "middag", "mellanmål"];

/*
  Läser texten från en fil och returnerar { state, problems }.
  Om "problems" inte är tom ska filen inte användas.
*/
function parseImport(text) {
  const problems = [];
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { problems: ["Filen är inte giltig JSON."] };
  }

  if (!data || typeof data !== "object" || data.app !== "kostkoll") {
    return { problems: ["Filen kommer inte från Kostkoll."] };
  }
  if (data.schemaVersion !== SCHEMA_VERSION) {
    return {
      problems: [`Filen har format ${data.schemaVersion}, men appen läser format ${SCHEMA_VERSION}.`],
    };
  }
  if (!Array.isArray(data.foods)) problems.push("Matloggen saknas.");
  if (!Array.isArray(data.weights)) problems.push("Viktloggen saknas.");
  if (problems.length) return { problems };

  const p = data.profile;
  if (p !== null && p !== undefined) {
    const ok =
      ["man", "kvinna"].includes(p.sex) &&
      isNumber(p.age) && p.age >= 10 && p.age <= 110 &&
      isNumber(p.height) && p.height >= 100 && p.height <= 250 &&
      isNumber(p.weight) && p.weight >= 30 && p.weight <= 300 &&
      ["1.2", "1.375", "1.55", "1.725", "1.9"].includes(String(p.activity)) &&
      ["lose", "maintain", "gain"].includes(p.goal);
    if (!ok) problems.push("Profilen har ogiltiga värden.");
  }

  data.foods.forEach((f, i) => {
    const ok =
      f && typeof f.id === "string" &&
      isDateKey(f.date) &&
      MEALS.includes(f.meal) &&
      typeof f.name === "string" && f.name.trim() !== "" &&
      ["gram", "portion"].includes(f.mode) &&
      isNumber(f.kcal) && f.kcal >= 0 &&
      isNumber(f.protein) && f.protein >= 0 &&
      (f.mode !== "gram" ||
        (isNumber(f.grams) && isNumber(f.kcalPer100) && isNumber(f.proteinPer100))) &&
      (f.barcode === undefined || typeof f.barcode === "string");
    if (!ok) problems.push(`Matrad ${i + 1} är ogiltig.`);
  });

  data.weights.forEach((w, i) => {
    if (!w || !isDateKey(w.date) || !isNumber(w.kg) || w.kg < 30 || w.kg > 300) {
      problems.push(`Vägning ${i + 1} är ogiltig.`);
    }
  });

  // Visa högst fem problem, annars blir meddelandet oläsligt.
  if (problems.length > 5) problems.splice(5, problems.length - 5, `…och fler fel.`);

  return {
    problems,
    state: { profile: p ?? null, foods: data.foods, weights: data.weights },
  };
}
