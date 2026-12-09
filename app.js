/*
  app.js är appens "hjärna". Här finns tre delar:

  1. DATA      – hur vi sparar och läser profil, mat och vikt i telefonen.
  2. BERÄKNING – formlerna för kaloribehov och protein.
  3. GRÄNSSNITT – kod som läser formulären och ritar upp sidan.

  Tips när du läser: börja längst ner i filen (init), där allt startar,
  och följ sedan funktionerna uppåt.
*/

// "use strict" gör att webbläsaren säger ifrån om vissa vanliga misstag.
"use strict";

/* =====================================================================
   1. DATA
   ===================================================================== */

// Nyckeln som allt sparas under i webbläsarens lagring (localStorage).
// "v1" gör det lätt att byta format senare utan att blanda ihop gammal data.
const STORAGE_KEY = "kostkoll-v1";

// Så här ser datan ut när ingenting är sparat än.
const emptyState = {
  profile: null, // { sex, age, height, weight, activity, goal }
  foods: [],     // en rad per sak du ätit
  weights: [],   // { date, kg }
};

// localStorage kan bara spara text, så vi gör om objektet till JSON-text
// när vi sparar (JSON.stringify) och tillbaka till objekt när vi läser (JSON.parse).
function loadState() {
  const text = localStorage.getItem(STORAGE_KEY);
  if (!text) return structuredClone(emptyState);
  try {
    return { ...structuredClone(emptyState), ...JSON.parse(text) };
  } catch {
    // Om texten av någon anledning är trasig börjar vi om hellre än att krascha.
    return structuredClone(emptyState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// "state" är hela appens minne medan den är öppen.
let state = loadState();

// Ett enkelt unikt id, så att vi kan ta bort rätt rad senare.
function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* =====================================================================
   DATUM-HJÄLP
   Vi sparar datum som text "ÅÅÅÅ-MM-DD" i telefonens lokala tid.
   (toISOString() skulle ge UTC-tid, och då hamnar sena middagar på fel dag.)
   ===================================================================== */

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function todayKey() {
  return toDateKey(new Date());
}

// Flytta ett datum ett antal dagar framåt (positivt) eller bakåt (negativt).
function shiftDateKey(key, days) {
  const [y, m, d] = key.split("-").map(Number);
  return toDateKey(new Date(y, m - 1, d + days));
}

function formatDayLabel(key) {
  if (key === todayKey()) return "Idag";
  if (key === shiftDateKey(todayKey(), -1)) return "Igår";
  const [y, m, d] = key.split("-").map(Number);
  const text = new Date(y, m - 1, d).toLocaleDateString("sv-SE", {
    weekday: "long", day: "numeric", month: "short",
  });
  return text[0].toUpperCase() + text.slice(1); // "måndag" → "Måndag"
}

/* =====================================================================
   2. BERÄKNING
   ===================================================================== */

/*
  Grundförbränning (BMR) enligt Mifflin–St Jeor, en vanlig och ganska
  träffsäker formel. Det är vad kroppen gör av med i vila under ett dygn.
    Man:    10 × vikt + 6,25 × längd − 5 × ålder + 5
    Kvinna: 10 × vikt + 6,25 × längd − 5 × ålder − 161
*/
function calcBmr(p) {
  const base = 10 * p.weight + 6.25 * p.height - 5 * p.age;
  return p.sex === "kvinna" ? base - 161 : base + 5;
}

// Hur mycket vi lägger till eller drar ifrån beroende på mål.
// −500 kcal/dag ger ungefär −0,5 kg i veckan. +300 ger en lugn uppgång.
const GOAL_ADJUSTMENT = { lose: -500, maintain: 0, gain: 300 };

// Proteinmål i gram per kilo kroppsvikt. Högre när man går ner,
// för att behålla musklerna.
const PROTEIN_PER_KG = { lose: 2.0, maintain: 1.6, gain: 1.8 };

function calcGoals(p) {
  if (!p) return null;
  const bmr = calcBmr(p);
  const maintenance = bmr * Number(p.activity); // totalt behov inklusive rörelse
  const kcal = Math.round(maintenance + GOAL_ADJUSTMENT[p.goal]);
  const protein = Math.round(p.weight * PROTEIN_PER_KG[p.goal]);
  return { bmr: Math.round(bmr), maintenance: Math.round(maintenance), kcal, protein };
}

// Räkna ut kcal och protein för en matrad, beroende på hur den loggades.
function calcFoodValues(f) {
  if (f.mode === "gram") {
    return {
      kcal: (f.grams * f.kcalPer100) / 100,
      protein: (f.grams * f.proteinPer100) / 100,
    };
  }
  return { kcal: f.kcal, protein: f.protein };
}

// Summera allt som ätits en viss dag.
function totalsForDay(dateKey) {
  return state.foods
    .filter((f) => f.date === dateKey)
    .reduce(
      (sum, f) => ({ kcal: sum.kcal + f.kcal, protein: sum.protein + f.protein }),
      { kcal: 0, protein: 0 }
    );
}

/* =====================================================================
   3. GRÄNSSNITT
   ===================================================================== */

// En kort hjälpfunktion: $("#id") hämtar ett element från sidan.
const $ = (selector) => document.querySelector(selector);

// Vilken dag som visas på "Idag"-fliken (kan bläddras bakåt).
let shownDay = todayKey();
// Vilket datum som var "idag" senast vi kollade, så att vi märker när dygnet slår om.
let lastTodayKey = shownDay;

/*
  En hemskärmsapp kan ligga öppen i bakgrunden över natten. När man öppnar den
  igen på morgonen ska "Idag" verkligen vara idag, annars loggas frukosten på gårdagen.
*/
function handleDayChange() {
  const today = todayKey();
  if (today === lastTodayKey) return;
  if (shownDay === lastTodayKey) shownDay = today;
  const weightForm = $("#weight-form");
  if (weightForm.elements.date.value === lastTodayKey) weightForm.elements.date.value = today;
  weightForm.elements.date.max = today;
  lastTodayKey = today;
  renderToday();
  renderWeights(); // "Idag"/"Igår" i viktlistan
}

// Läs ett tal ur ett formulärfält. Tomt fält ger 0. Tillåter "2,5" med komma.
function readNumber(form, name) {
  const raw = String(form.elements[name].value).replace(",", ".");
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
}

/* ---------- Flikar ---------- */

function showView(viewId) {
  document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== viewId));
  document.querySelectorAll(".tabbar button").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === viewId)
  );
  window.scrollTo(0, 0);
}

/* ---------- Idag-vyn ---------- */

const MEAL_ORDER = ["frukost", "lunch", "middag", "mellanmål"];

function renderToday() {
  $("#day-label").textContent = formatDayLabel(shownDay);
  // Man kan inte bläddra in i framtiden.
  $("#next-day").disabled = shownDay >= todayKey();

  const goals = calcGoals(state.profile);
  const totals = totalsForDay(shownDay);
  $("#no-profile").hidden = Boolean(goals);

  $("#kcal-eaten").textContent = Math.round(totals.kcal);
  $("#protein-eaten").textContent = Math.round(totals.protein);
  $("#kcal-goal").textContent = goals ? goals.kcal : "–";
  $("#protein-goal").textContent = goals ? goals.protein : "–";

  if (goals) {
    const left = goals.kcal - Math.round(totals.kcal);
    $("#kcal-left-number").textContent = Math.abs(left);
    $("#kcal-left").textContent = left >= 0
      ? (shownDay === todayKey() ? "kcal kvar idag" : "kcal kvar den dagen")
      : "kcal över målet";
    setScale(totals.kcal / goals.kcal);
    setBar($("#protein-bar"), totals.protein, goals.protein);
  } else {
    $("#kcal-left-number").textContent = "–";
    $("#kcal-left").textContent = "Fyll i profilen för att få ett mål";
    setScale(0);
    setBar($("#protein-bar"), 0, 1);
  }

  // Rita upp måltiderna. Vi bygger elementen med createElement och
  // textContent i stället för att klistra in HTML-text. Då kan ett matnamn
  // aldrig råka tolkas som kod.
  const container = $("#meal-list");
  container.replaceChildren();
  const foodsToday = state.foods.filter((f) => f.date === shownDay);
  $("#empty-day").hidden = foodsToday.length > 0;

  for (const meal of MEAL_ORDER) {
    const items = foodsToday.filter((f) => f.meal === meal);
    if (items.length === 0) continue;

    const section = document.createElement("section");
    const head = document.createElement("div");
    head.className = "meal-head";
    const h3 = document.createElement("h3");
    h3.textContent = meal;
    const sum = document.createElement("span");
    sum.className = "amount";
    sum.textContent = `${Math.round(items.reduce((s, f) => s + f.kcal, 0))} kcal`;
    head.append(h3, sum);

    const ul = document.createElement("ul");
    ul.className = "list";
    for (const f of items) {
      const size = f.mode === "gram" ? `${f.grams} g` : "Portion";
      ul.append(
        makeListItem({
          name: f.name,
          detail: `${size}, ${Math.round(f.protein)} g protein`,
          amount: `${Math.round(f.kcal)} kcal`,
          onDelete: () => deleteFood(f.id),
        })
      );
    }
    section.append(head, ul);
    container.append(section);
  }

  renderSuggestions(goals, totals);
}

/* ---------- Matförslag ---------- */

let suggestionCounter = 0;

async function renderSuggestions(goals, totals) {
  const section = $("#suggestions");
  const kcalLeft = goals ? goals.kcal - totals.kcal : 0;
  // Räkna upp direkt, så att ett äldre anrop som väntar på rätterna inte ritar över.
  const myCounter = ++suggestionCounter;
  // Förslag bara för idag, med profil, och när det finns något kvar att äta.
  if (!goals || shownDay !== todayKey() || kcalLeft < 150) {
    section.hidden = true;
    return;
  }

  let dishes;
  try {
    dishes = await loadDishes();
  } catch {
    section.hidden = true; // utan rätter (t.ex. inget nät första gången) visas inget
    return;
  }
  if (myCounter !== suggestionCounter) return;

  const meal = guessMeal();
  const mealsLeft = meal === "mellanmål" ? 1 : mealsLeftToday(new Date().getHours());
  const picks = suggestDishes(dishes, {
    kcalLeft,
    proteinLeft: goals.protein - totals.protein,
    mealsLeft,
    meal,
    goal: state.profile.goal,
    eatenNames: state.foods.filter((f) => f.date === shownDay).map((f) => f.name),
  });

  $("#suggestions-title").textContent = `Förslag till ${meal}`;
  const list = $("#suggestion-list");
  list.replaceChildren();
  for (const p of picks) {
    const li = document.createElement("li");
    const info = document.createElement("div");
    info.className = "info";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = p.dish.name;
    const detail = document.createElement("span");
    detail.className = "detail";
    detail.textContent = `${formatPortions(p.factor)}, ${Math.round(p.protein)} g protein`;
    info.append(name, detail);

    const amount = document.createElement("span");
    amount.className = "amount";
    amount.textContent = `${Math.round(p.kcal)} kcal`;

    const add = document.createElement("button");
    add.type = "button";
    add.className = "add";
    add.textContent = "Logga";
    add.setAttribute("aria-label", `Logga ${p.dish.name}`);
    add.addEventListener("click", () => logSuggestion(p, meal));

    li.append(info, amount, add);
    list.append(li);
  }
  section.hidden = picks.length === 0;
}

// Loggar ett förslag som en portion, med kalorierna för den föreslagna portionsstorleken.
function logSuggestion(pick, meal) {
  handleDayChange(); // ifall dygnet slagit om medan appen var öppen
  const name = pick.factor === 1
    ? pick.dish.name
    : `${pick.dish.name} (${formatPortions(pick.factor)})`;
  state.foods.push({
    id: makeId(),
    date: todayKey(),
    meal,
    name,
    mode: "portion",
    kcal: Math.round(pick.kcal),
    protein: Math.round(pick.protein * 10) / 10,
  });
  saveState();
  renderToday();
}

/*
  Flytta vågens visare och fyll bågen. "ratio" är hur stor del av målet
  man ätit: 0 = inget, 1 = precis målet. Över 1 stannar visaren vid slutet
  och allt blir rött.
*/
function setScale(ratio) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const angle = -90 + clamped * 180;
  $("#scale-needle").style.transform = `rotate(${angle}deg)`;
  // Mellanrummet är 200 (mer än hela bågen) så att strecket inte upprepas.
  $("#scale-fill").style.strokeDasharray = `${clamped * 100} 200`;
  // Ett streck med längden 0 ritas ändå som en prick med runda ändar, så dölj det.
  $("#scale-fill").style.visibility = clamped > 0 ? "visible" : "hidden";
  $(".scale").classList.toggle("over", ratio > 1);
}

// Rita vågens skalstreck en gång: ett streck var 5:e procent, längre var 25:e.
function drawScaleTicks() {
  const g = $("#scale-ticks");
  const ns = "http://www.w3.org/2000/svg"; // SVG-element behöver sitt eget "namespace"
  for (let pct = 0; pct <= 100; pct += 5) {
    const rad = Math.PI - (pct / 100) * Math.PI; // från vänster (180°) till höger (0°)
    const major = pct % 25 === 0;
    const r1 = 92, r2 = major ? 102 : 98;
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", 110 + r1 * Math.cos(rad));
    line.setAttribute("y1", 110 - r1 * Math.sin(rad));
    line.setAttribute("x2", 110 + r2 * Math.cos(rad));
    line.setAttribute("y2", 110 - r2 * Math.sin(rad));
    if (major) line.classList.add("major");
    g.append(line);
  }
}

// Sätt bredden på en stapel (används för protein).
function setBar(el, value, goal) {
  el.style.width = `${Math.min(100, (value / goal) * 100)}%`;
}

// Bygger en rad i en lista: namn, detaljtext, ett värde till höger och en ta-bort-knapp.
function makeListItem({ name, detail, amount, onDelete }) {
  const li = document.createElement("li");
  const info = document.createElement("div");
  info.className = "info";
  const nameEl = document.createElement("span");
  nameEl.className = "name";
  nameEl.textContent = name;
  const detailEl = document.createElement("span");
  detailEl.className = "detail";
  detailEl.textContent = detail;
  info.append(nameEl, detailEl);

  const amountEl = document.createElement("span");
  amountEl.className = "amount";
  amountEl.textContent = amount;

  const del = document.createElement("button");
  del.type = "button";
  del.className = "delete";
  del.setAttribute("aria-label", `Ta bort ${name}`);
  del.textContent = "✕";
  del.addEventListener("click", onDelete);

  li.append(info, amountEl, del);
  return li;
}

function deleteFood(id) {
  state.foods = state.foods.filter((f) => f.id !== id);
  saveState();
  renderToday();
}

/* ---------- Logga mat ---------- */

// Gissa måltid utifrån klockan, så att man oftast slipper välja.
function guessMeal() {
  const h = new Date().getHours();
  if (h < 10) return "frukost";
  if (h < 14) return "lunch";
  if (h >= 17 && h < 21) return "middag";
  return "mellanmål";
}

// Visa rätt fält beroende på om man valt "Gram" eller "Portion".
function updateModeFields() {
  const form = $("#food-form");
  const mode = form.elements.mode.value;
  $("#gram-fields").hidden = mode !== "gram";
  $("#portion-fields").hidden = mode !== "portion";
  updateFoodPreview();
}

// Visa direkt hur mycket det blir, medan man skriver.
function updateFoodPreview() {
  const form = $("#food-form");
  $("#food-preview").classList.remove("error");
  if (form.elements.mode.value !== "gram") {
    $("#food-preview").textContent = "";
    return;
  }
  const v = calcFoodValues({
    mode: "gram",
    grams: readNumber(form, "grams"),
    kcalPer100: readNumber(form, "kcalPer100"),
    proteinPer100: readNumber(form, "proteinPer100"),
  });
  $("#food-preview").textContent =
    v.kcal > 0 ? `Blir ${Math.round(v.kcal)} kcal och ${Math.round(v.protein)} g protein` : "";
}

/*
  "Kända livsmedel": allt du loggat i gram sparas med sina värden per 100 g.
  Skriver du samma namn igen fylls värdena i automatiskt.
*/
function knownFoods() {
  const byName = new Map();
  for (const f of state.foods) {
    if (f.mode === "gram") byName.set(f.name.toLowerCase(), f);
  }
  return byName;
}

/* ---------- Sök livsmedel ----------
   Medan du skriver i "Vad åt du?" visas träffar: först mat du loggat
   förut, sedan Livsmedelsverkets databas. Ett tryck fyller i värdena.
*/

let searchTimer = null;
let searchCounter = 0; // så att ett gammalt, långsamt svar inte skriver över ett nyare

function hideFoodResults() {
  // Stoppa väntande sökningar, så att de inte visar träffar igen efteråt.
  clearTimeout(searchTimer);
  searchCounter++;
  $("#food-results").hidden = true;
  $("#food-results").replaceChildren();
}

function scheduleFoodSearch() {
  clearTimeout(searchTimer);
  // Vänta tills man slutat skriva en kort stund, så vi inte söker på varje bokstav.
  searchTimer = setTimeout(runFoodSearch, 150);
}

async function runFoodSearch() {
  const query = $("#food-form").elements.name.value.trim();
  if (query.length < 2) return hideFoodResults();
  const myCounter = ++searchCounter;

  const words = normalize(query).split(" ").filter(Boolean);
  const own = [...knownFoods().values()]
    .filter((f) => words.every((w) => normalize(f.name).includes(w)))
    .slice(0, 3)
    .map((f) => ({
      name: f.name, kcal: f.kcalPer100, protein: f.proteinPer100,
      barcode: f.barcode, source: "Loggad förut",
    }));

  let slv = [];
  try {
    const ownNames = new Set(own.map((f) => f.name.toLowerCase()));
    slv = (await searchFoodDb(query, 8))
      .filter((f) => !ownNames.has(f.name.toLowerCase())) // visa inte samma mat två gånger
      .slice(0, 8 - own.length)
      .map((f) => ({
        name: f.name, kcal: f.kcal, protein: f.protein ?? 0, source: "Livsmedelsverket",
      }));
  } catch {
    // Kunde inte ladda databasen (t.ex. utan nät). Då visas bara din egen mat.
  }
  if (myCounter !== searchCounter) return; // en nyare sökning har hunnit starta

  const results = [...own, ...slv];
  const list = $("#food-results");
  list.replaceChildren();
  for (const r of results) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "result";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = r.name;
    const detail = document.createElement("span");
    detail.className = "detail";
    detail.textContent =
      `${Math.round(r.kcal)} kcal, ${String(Math.round(r.protein * 10) / 10).replace(".", ",")} g protein per 100 g (${r.source})`;
    btn.append(name, detail);
    btn.addEventListener("click", () => chooseFood(r));
    li.append(btn);
    list.append(li);
  }
  list.hidden = results.length === 0;
}

function chooseFood(food) {
  const form = $("#food-form");
  form.elements.name.value = food.name;
  form.elements.mode.value = "gram";
  form.elements.kcalPer100.value = food.kcal;
  form.elements.proteinPer100.value = Math.round(food.protein * 10) / 10;
  form.elements.barcode.value = food.barcode || "";
  hideFoodResults();
  updateModeFields();
  form.elements.grams.focus();
}

function autofillFromKnown() {
  const form = $("#food-form");
  const match = knownFoods().get(form.elements.name.value.trim().toLowerCase());
  if (!match) return;
  form.elements.mode.value = "gram";
  form.elements.kcalPer100.value = match.kcalPer100;
  form.elements.proteinPer100.value = match.proteinPer100;
  updateModeFields();
}

function handleFoodSubmit(event) {
  // Hindra webbläsaren från att ladda om sidan, vilket är standard för formulär.
  event.preventDefault();
  handleDayChange(); // ifall dygnet slagit om medan appen var öppen

  const form = event.target;
  const mode = form.elements.mode.value;

  const food = {
    id: makeId(),
    date: shownDay, // loggar på dagen som visas, så du kan efterregistrera igår
    meal: form.elements.meal.value,
    name: form.elements.name.value.trim(),
    mode,
  };
  // Kom ihåg streckkoden, så känner appen igen varan nästa gång den skannas.
  if (form.elements.barcode.value) food.barcode = form.elements.barcode.value;

  if (mode === "gram") {
    food.grams = readNumber(form, "grams");
    food.kcalPer100 = readNumber(form, "kcalPer100");
    food.proteinPer100 = readNumber(form, "proteinPer100");
    if (food.grams <= 0 || food.kcalPer100 <= 0 || food.proteinPer100 < 0) {
      alertInline("Fyll i mängd och kcal per 100 g (inga negativa tal).");
      return;
    }
  } else {
    food.kcal = readNumber(form, "kcal");
    food.protein = readNumber(form, "protein");
    if (food.kcal <= 0 || food.protein < 0) {
      alertInline("Fyll i hur många kcal portionen var (inga negativa tal).");
      return;
    }
  }

  // Räkna ut och spara totalen direkt på raden, så går resten av appen snabbt.
  Object.assign(food, calcFoodValues(food));

  state.foods.push(food);
  saveState();

  form.reset();
  $("#scan-status").textContent = "";
  form.elements.meal.value = guessMeal();
  updateModeFields();
  hideFoodResults();
  renderToday();
  showView("view-today");
}

// Visa ett felmeddelande under formuläret, i rött.
function alertInline(message) {
  $("#food-preview").textContent = message;
  $("#food-preview").classList.add("error");
}

/* ---------- Streckkod ----------
   Själva kameran och databasen finns i barcode.js. Här kopplar vi ihop
   dem med formuläret.
*/

let activeScan = null;

function openScanner() {
  const dialog = $("#scanner");
  $("#scanner-message").textContent = "Rikta kameran mot streckkoden.";
  $("#scanner-message").classList.remove("error");
  $("#manual-barcode").reset();
  dialog.showModal();

  activeScan = startScanning($("#scanner-video"));
  activeScan.done
    .then((code) => {
      if (code) handleBarcode(code);
    })
    .catch((err) => {
      // Kameran gick inte att använda. Rutan får vara kvar så att man kan skriva numret.
      $("#scanner-message").textContent = err.message || "Skannern kunde inte starta. Skriv in numret i stället.";
      $("#scanner-message").classList.add("error");
    });
}

function closeScanner() {
  if (activeScan) activeScan.stop();
  activeScan = null;
  if ($("#scanner").open) $("#scanner").close();
}

// Har du loggat varan förut (med samma streckkod) använder vi dina egna värden.
function findFoodByBarcode(code) {
  for (let i = state.foods.length - 1; i >= 0; i--) {
    const f = state.foods[i];
    if (f.barcode === code && f.mode === "gram") return f;
  }
  return null;
}

async function handleBarcode(code) {
  closeScanner();
  const form = $("#food-form");
  const status = $("#scan-status");
  status.classList.remove("error");
  form.elements.barcode.value = code;
  form.elements.mode.value = "gram";
  updateModeFields();

  const known = findFoodByBarcode(code);
  if (known) {
    form.elements.name.value = known.name;
    form.elements.kcalPer100.value = known.kcalPer100;
    form.elements.proteinPer100.value = known.proteinPer100;
    status.textContent = `${known.name}, från det du loggat tidigare. Skriv hur många gram du åt.`;
    form.elements.grams.focus();
    updateFoodPreview();
    return;
  }

  status.textContent = `Söker efter ${code}…`;
  try {
    const product = await lookupProduct(code);
    if (!product) {
      status.textContent =
        "Varan finns inte i Open Food Facts. Fyll i namn och värden från förpackningen, så kommer appen ihåg dem nästa gång.";
      form.elements.name.focus();
      return;
    }
    form.elements.name.value = product.name;
    form.elements.kcalPer100.value = product.kcalPer100 ?? "";
    form.elements.proteinPer100.value = product.proteinPer100 ?? "";
    const missing = product.kcalPer100 == null || product.proteinPer100 == null;
    status.textContent = missing
      ? `${product.name}. Några näringsvärden saknas, fyll i dem från förpackningen.`
      : `${product.name}. Skriv hur många gram du åt.`;
    (missing ? form.elements.kcalPer100 : form.elements.grams).focus();
    updateFoodPreview();
  } catch (err) {
    status.textContent = err.message;
    status.classList.add("error");
  }
}

/* ---------- Profil ---------- */

function fillProfileForm() {
  const p = state.profile;
  if (!p) return;
  const form = $("#profile-form");
  for (const key of ["sex", "age", "height", "weight", "activity", "goal"]) {
    form.elements[key].value = p[key];
  }
}

function renderGoalResult() {
  const goals = calcGoals(state.profile);
  const dl = $("#goal-result");
  dl.replaceChildren();
  if (!goals) return;
  const rows = [
    ["Grundförbränning", `${goals.bmr} kcal`],
    ["Underhållsbehov", `${goals.maintenance} kcal`],
    ["Ditt dagliga mål", `${goals.kcal} kcal, ${goals.protein} g protein`],
  ];
  for (const [label, value] of rows) {
    const row = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    row.append(dt, dd);
    dl.append(row);
  }
}

function handleProfileSubmit(event) {
  event.preventDefault();
  const form = event.target;
  // Textfält kontrolleras inte av webbläsaren (min/max gäller bara type="number"),
  // så vi kollar själva att talen är rimliga innan de används i formlerna.
  const limits = { age: [10, 110], height: [100, 250], weight: [30, 300] };
  for (const [name, [min, max]] of Object.entries(limits)) {
    const field = form.elements[name];
    const n = readNumber(form, name);
    field.setCustomValidity(n >= min && n <= max ? "" : `Ange ett värde mellan ${min} och ${max}.`);
  }
  if (!form.reportValidity()) return;
  state.profile = {
    sex: form.elements.sex.value,
    age: readNumber(form, "age"),
    height: readNumber(form, "height"),
    weight: readNumber(form, "weight"),
    activity: form.elements.activity.value,
    goal: form.elements.goal.value,
  };
  saveState();
  renderGoalResult();
  renderToday();
}

/* ---------- Vikt ---------- */

function renderWeights() {
  const list = $("#weight-list");
  list.replaceChildren();
  // Senaste först. localeCompare sorterar text, och ÅÅÅÅ-MM-DD sorteras rätt som text.
  const sorted = [...state.weights].sort((a, b) => b.date.localeCompare(a.date));
  sorted.forEach((w, i) => {
    const prev = sorted[i + 1];
    // Avrunda först, så att en liten skillnad inte visas som "-0.0" eller "+0.0".
    const diff = prev ? Math.round((w.kg - prev.kg) * 10) / 10 : 0;
    const diffText = prev ? `${diff > 0 ? "+" : ""}${diff.toFixed(1)} kg sedan förra` : "Första vägningen";
    list.append(
      makeListItem({
        name: formatDayLabel(w.date),
        detail: diffText,
        amount: `${w.kg.toFixed(1)} kg`,
        onDelete: () => {
          state.weights = state.weights.filter((x) => x !== w);
          // Tog vi bort den senaste vägningen? Låt profilen följa med till den näst senaste.
          if (i === 0 && prev && state.profile && state.profile.weight === w.kg) {
            state.profile.weight = prev.kg;
            fillProfileForm();
            renderGoalResult();
            renderToday();
          }
          saveState();
          renderWeights();
        },
      })
    );
  });
}

function handleWeightSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const date = form.elements.date.value;
  const kg = readNumber(form, "kg");
  form.elements.kg.setCustomValidity(kg >= 30 && kg <= 300 ? "" : "Ange vikten i kg, t.ex. 72,5.");
  form.elements.date.setCustomValidity(date && date <= todayKey() ? "" : "Välj ett datum som inte är i framtiden.");
  if (!form.reportValidity()) return;

  // En vägning per dag: ersätt om det redan finns en.
  state.weights = state.weights.filter((w) => w.date !== date);
  state.weights.push({ date, kg });

  // Senaste vikten uppdaterar profilen, så att kalorimålet följer med.
  const latest = [...state.weights].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (state.profile && latest.date === date) {
    state.profile.weight = kg;
    fillProfileForm();
    renderGoalResult();
  }

  saveState();
  form.elements.kg.value = "";
  renderWeights();
  renderToday();
}

/* ---------- Export och import ----------
   Själva filformatet och kontrollerna finns i data-io.js.
*/

// "1 matrad" men "2 matrader": väljer rätt form av ordet.
function count(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

function setDataStatus(message, isError = false) {
  $("#data-status").textContent = message;
  $("#data-status").classList.toggle("error", isError);
}

async function handleExport() {
  const fileName = `kostkoll-${todayKey()}.json`;
  const result = await deliverExport(buildExport(state), fileName);
  if (result === "shared") setDataStatus(`Exporterade ${fileName}.`);
  if (result === "downloaded") setDataStatus(`Laddade ner ${fileName}.`);
  if (result === "cancelled") setDataStatus("");
}

async function handleImportFile(event) {
  const file = event.target.files[0];
  event.target.value = ""; // så att samma fil kan väljas igen
  if (!file) return;

  const { problems, state: imported } = parseImport(await file.text());
  if (problems.length) {
    setDataStatus(`Importerade inget. ${problems.join(" ")}`, true);
    return;
  }

  // Import ersätter allt, så fråga först och visa vad som händer.
  const ok = window.confirm(
    `Ersätta din data (${count(state.foods.length, "matrad", "matrader")}, ` +
      `${count(state.weights.length, "vägning", "vägningar")}) med filens ` +
      `(${count(imported.foods.length, "matrad", "matrader")}, ` +
      `${count(imported.weights.length, "vägning", "vägningar")})?`
  );
  if (!ok) {
    setDataStatus("Importerade inget.");
    return;
  }

  state = imported;
  saveState();
  shownDay = todayKey();
  if (state.profile) fillProfileForm();
  else $("#profile-form").reset();
  renderGoalResult();
  hideFoodResults();
  renderWeights();
  renderToday();
  setDataStatus(
    `Importerade ${count(imported.foods.length, "matrad", "matrader")} och ` +
      `${count(imported.weights.length, "vägning", "vägningar")}.`
  );
}

/* =====================================================================
   START
   Allt nedan körs en gång när sidan laddas: vi kopplar ihop knappar och
   formulär med funktionerna ovan ("event listeners") och ritar upp sidan.
   ===================================================================== */

function init() {
  // Alla knappar med data-view byter flik: flikfältet och "Logga mat" när dagen är tom.
  document.querySelectorAll("button[data-view]").forEach((btn) =>
    btn.addEventListener("click", () => showView(btn.dataset.view))
  );
  drawScaleTicks();

  $("#prev-day").addEventListener("click", () => {
    shownDay = shiftDateKey(shownDay, -1);
    renderToday();
  });
  $("#next-day").addEventListener("click", () => {
    if (shownDay < todayKey()) shownDay = shiftDateKey(shownDay, 1);
    renderToday();
  });

  const foodForm = $("#food-form");
  foodForm.addEventListener("submit", handleFoodSubmit);
  foodForm.addEventListener("input", updateFoodPreview);
  foodForm.elements.name.addEventListener("change", autofillFromKnown);
  foodForm.elements.name.addEventListener("input", scheduleFoodSearch);
  foodForm.querySelectorAll('input[name="mode"]').forEach((r) =>
    r.addEventListener("change", updateModeFields)
  );
  foodForm.elements.meal.value = guessMeal();

  $("#scan-button").addEventListener("click", openScanner);

  $("#export-button").addEventListener("click", handleExport);
  $("#import-button").addEventListener("click", () => $("#import-file").click());
  $("#import-file").addEventListener("change", handleImportFile);
  $("#scanner-close").addEventListener("click", closeScanner);
  // Stängs rutan på annat sätt (t.ex. Esc-tangenten) ska kameran också stängas.
  $("#scanner").addEventListener("close", closeScanner);
  $("#manual-barcode").addEventListener("submit", (event) => {
    event.preventDefault();
    const code = event.target.elements.code.value.replace(/\D/g, ""); // bara siffror
    if (code.length >= 8) {
      handleBarcode(code);
    } else {
      $("#scanner-message").textContent = "Streckkoden har minst 8 siffror.";
      $("#scanner-message").classList.add("error");
    }
  });

  const profileForm = $("#profile-form");
  profileForm.addEventListener("submit", handleProfileSubmit);
  // Ta bort ett gammalt felmeddelande så fort man börjar rätta fältet.
  profileForm.addEventListener("input", (e) => e.target.setCustomValidity?.(""));
  const weightForm = $("#weight-form");
  weightForm.addEventListener("submit", handleWeightSubmit);
  weightForm.addEventListener("input", (e) => e.target.setCustomValidity?.(""));
  weightForm.elements.date.value = todayKey();
  weightForm.elements.date.max = todayKey();

  fillProfileForm();
  renderGoalResult();
  hideFoodResults();
  renderWeights();
  renderToday();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") handleDayChange();
  });

  // Utan profil är det första man behöver göra att fylla i den.
  if (!state.profile) showView("view-profile");
}

init();
