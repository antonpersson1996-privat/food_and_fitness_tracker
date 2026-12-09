/*
  barcode.js sköter två saker:

  1. SKANNA – öppna kameran och leta efter en streckkod i bilden.
  2. SLÅ UPP – fråga Open Food Facts (en öppen, gratis produktdatabas)
     vad produkten heter och hur mycket kalorier och protein den har.

  app.js anropar funktionerna här när man trycker på "Skanna streckkod".
*/

"use strict";

/* =====================================================================
   1. SKANNA
   ===================================================================== */

/*
  Webbläsare kan ha en inbyggd streckkodsläsare som heter BarcodeDetector.
  Chrome på Android har den, men Safari på iPhone har den inte. Då laddar
  vi in en ersättare som gör samma sak ("ponyfill"). Den bygger på ZXing,
  ett känt bibliotek för streckkoder, och laddas bara första gången man skannar.
  Versionen är låst så att appen inte plötsligt ändrar beteende.
*/
const PONYFILL_URL =
  "https://fastly.jsdelivr.net/npm/barcode-detector@3.2.5/dist/es/ponyfill.min.js";

// Streckkoderna som finns på matförpackningar.
const FOOD_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

let detectorPromise = null;

function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      if ("BarcodeDetector" in window) {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        if (FOOD_FORMATS.every((f) => supported.includes(f))) {
          return new window.BarcodeDetector({ formats: FOOD_FORMATS });
        }
      }
      // import() laddar en JavaScript-fil från nätet när den behövs.
      const { BarcodeDetector } = await import(PONYFILL_URL);
      return new BarcodeDetector({ formats: FOOD_FORMATS });
    })();
    // Gick det fel (t.ex. inget nät) får nästa försök börja om från början.
    detectorPromise.catch(() => (detectorPromise = null));
  }
  return detectorPromise;
}

/*
  Startar kameran i <video>-elementet och letar efter en streckkod några
  gånger i sekunden. Returnerar ett objekt med:
    - done:  ett "löfte" (Promise) som blir klart med koden när en hittas
    - stop(): stänger kameran, t.ex. när man trycker Avbryt
*/
function startScanning(video) {
  let stream = null;
  let stopped = false;
  let timer = null;

  function stop() {
    stopped = true;
    clearTimeout(timer);
    if (stream) stream.getTracks().forEach((t) => t.stop()); // släck kameralampan
    video.srcObject = null;
  }

  const done = (async () => {
    // Kameran fungerar bara på https-sidor (som GitHub Pages) eller localhost.
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Kameran kan inte användas här. Skriv in numret i stället.");
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 } }, // bakre kameran
        audio: false,
      });
    } catch {
      throw new Error("Appen fick inte använda kameran. Tillåt kameran i Safari, eller skriv in numret.");
    }
    if (stopped) return stop();
    video.srcObject = stream;
    await video.play();

    const detector = await getDetector();

    // Vi ritar av videobilden på en osynlig "canvas" och låter läsaren titta på den.
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    return new Promise((resolve, reject) => {
      async function tick() {
        if (stopped) return resolve(null);
        try {
          if (video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);
            const codes = await detector.detect(canvas);
            if (codes.length > 0 && !stopped) {
              stop();
              return resolve(codes[0].rawValue);
            }
          }
        } catch (err) {
          stop();
          return reject(err);
        }
        timer = setTimeout(tick, 200); // fem försök i sekunden räcker och sparar batteri
      }
      tick();
    });
  })();

  return { done, stop };
}

/* =====================================================================
   2. SLÅ UPP
   ===================================================================== */

/*
  Frågar Open Food Facts om en streckkod. "fields" gör att vi bara får
  de uppgifter vi behöver, så att svaret blir litet och snabbt.
  Returnerar { name, kcalPer100, proteinPer100 } eller null om produkten saknas.
*/
async function lookupProduct(code) {
  const url =
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json` +
    "?fields=product_name,product_name_sv,brands,nutriments";

  let data;
  try {
    const response = await fetch(url);
    if (response.status === 404) return null; // produkten finns inte i databasen
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
  } catch {
    throw new Error("Kunde inte nå produktdatabasen. Kolla att du har internet.");
  }
  if (data.status !== 1 || !data.product) return null;

  const p = data.product;
  const n = p.nutriments || {};
  // Vissa produkter har bara energi i kJ. 1 kcal = 4,184 kJ.
  let kcal = n["energy-kcal_100g"];
  if (kcal == null && n["energy-kj_100g"] != null) kcal = n["energy-kj_100g"] / 4.184;
  if (kcal == null && n.energy_100g != null) kcal = n.energy_100g / 4.184; // energy_100g är alltid kJ

  const name = (p.product_name_sv || p.product_name || "").trim();
  const brand = (p.brands || "").split(",")[0].trim();

  return {
    name: brand && name && !name.toLowerCase().includes(brand.toLowerCase())
      ? `${name} (${brand})`
      : name || brand || `Vara ${code}`,
    kcalPer100: kcal != null ? Math.round(kcal * 10) / 10 : null,
    proteinPer100: n.proteins_100g != null ? Math.round(n.proteins_100g * 10) / 10 : null,
  };
}
