"""
Räknar ut kalorier och protein för appens maträtter.

Varje rätt nedan är en lista med ingredienser och hur många gram av var
och en som går åt till EN portion. Ingrediensnamnen är exakt de namn som
står i Livsmedelsverkets databas (data/livsmedel.json), så värdena blir
lika noggranna som databasen.

Kör:  python3 tools/bygg-ratter.py
Det skapar data/ratter.json, som appen läser när den ger matförslag.

Vill du lägga till en egen rätt: kopiera en rad i DISHES, byt namn,
ingredienser och gram, och kör skriptet igen. Hittar skriptet inte ett
namn skriver det ut liknande namn i databasen som du kan välja bland.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# (namn på rätten, måltider den passar till, [(ingrediens, gram per portion), ...])
DISHES = [
    # --- Frukost ---
    ("Havregrynsgröt med mjölk och banan", ["frukost"], [
        ("Havregryn fullkorn", 60), ("Mjölk fett 3% berikad", 200), ("Banan", 100)]),
    ("Kvarg med blåbär och müsli", ["frukost", "mellanmål"], [
        ("Kvarg naturell fett 0,2%", 250), ("Blåbär frysvara", 100),
        ("Frukostflingor müsli fullkorn m. bär", 40)]),
    ("Ägg, rågbröd och filmjölk", ["frukost"], [
        ("Ägg kokt", 120), ("Bröd fullkorn råg fibrer ca 7%", 70), ("Smör fett 80%", 5),
        ("Filmjölk fett 3% berikad", 200)]),
    ("Yoghurt med müsli och äpple", ["frukost", "mellanmål"], [
        ("Yoghurt naturell fett 3% berikad", 250), ("Frukostflingor müsli fullkorn m. bär", 50),
        ("Äpple m. skal", 150)]),
    ("Äggröra med knäckebröd och tomat", ["frukost", "lunch"], [
        ("Äggröra", 150), ("Hårt bröd fullkorn råg fibrer ca 14% typ rutknäcke", 30),
        ("Ost hårdost fett 17%", 20), ("Tomat", 100)]),

    # --- Lunch och middag ---
    ("Kyckling med ris och broccoli", ["lunch", "middag"], [
        ("Kyckling bröstfilé färsk stekt u. skinn", 150), ("Ris jasmin kokt m. salt", 200),
        ("Broccoli", 150), ("Rapsolja", 5)]),
    ("Lax med potatis och grönsaker", ["lunch", "middag"], [
        ("Lax odlad Norge fjordlax rå", 150), ("Potatis kokt u. salt", 250),
        ("Broccoli", 100), ("Morot", 80)]),
    ("Spagetti och köttfärssås", ["lunch", "middag"], [
        ("Köttfärssås nöt", 250), ("Pasta kokt m. salt", 200), ("Ost hårdost fett 17%", 15)]),
    ("Tacos med nötfärs", ["middag"], [
        ("Nöt färs stekt tacokryddad", 120), ("Bröd vitt vetetortilla", 80), ("Tomat", 80),
        ("Gurka", 50), ("Gräddfil fett 12%", 30), ("Ost hårdost fett 26%", 20)]),
    ("Torsk med potatismos och morötter", ["lunch", "middag"], [
        ("Torsk stekt", 160), ("Potatismos hemlagad", 250), ("Morot", 100)]),
    ("Fläskfilé med ugnsrostad sötpotatis", ["middag"], [
        ("Gris fläskfilé skiva stekt", 150), ("Sötpotatis ugnsstekt m. olja salt", 250),
        ("Broccoli", 120)]),
    ("Linsgryta med ris", ["lunch", "middag"], [
        ("Röda linser konserv. u. lag", 200), ("Ris jasmin kokt m. salt", 150),
        ("Spenat färsk", 50), ("Lök gul", 50), ("Rapsolja", 10),
        ("Yoghurt naturell fett 3% berikad", 50)]),
    ("Kycklingwok med nudlar", ["lunch", "middag"], [
        ("Kyckling bröstfilé färsk stekt u. skinn", 130), ("Nudlar äggnudlar kokta m. salt", 200),
        ("Wokgrönsaker Asiatiska wokade m. rapsolja", 200), ("Sojasås", 15)]),
    ("Pastasallad med tonfisk och kikärtor", ["lunch"], [
        ("Tonfisk i olja konserv. avrunnen", 80), ("Pasta kokt m. salt", 150),
        ("Kikärtor konserv. u. lag", 80), ("Tomat", 80), ("Gurka", 80), ("Paprika röd", 50)]),
    ("Halloumi med bulgur och rotfrukter", ["lunch", "middag"], [
        ("Ost halloumi stekt eller grillad", 80), ("Bulgur kokt u. salt fullkorn", 200),
        ("Ugnsrostade grönsaker rotfrukter", 150), ("Hummus kikärtsröra", 30)]),
    ("Falukorv med makaroner", ["middag"], [
        ("Korv falukorv ugnsstekt", 120), ("Pasta kokt m. salt", 200), ("Gurka", 50)]),
    ("Pannbiff med potatis och lingon", ["middag"], [
        ("Pannbiff blandfärs stekt", 150), ("Potatis kokt u. salt", 200),
        ("Lingonsylt", 20), ("Gurka", 50)]),
    ("Burrito bowl med kyckling och bönor", ["lunch", "middag"], [
        ("Kyckling bröstfilé färsk stekt u. skinn", 100), ("Svarta bönor konserv. u. lag", 100),
        ("Ris jasmin kokt m. salt", 150), ("Avokado", 50), ("Majskolv kokt", 50),
        ("Tomatsalsa kall", 50)]),
    ("Tofuwok med ris", ["lunch", "middag"], [
        ("Tofu fast", 200), ("Ris jasmin kokt m. salt", 150),
        ("Wokgrönsaker Asiatiska wokade m. rapsolja", 200), ("Sojasås", 15)]),
    ("Kalkonmacka med ost", ["lunch", "mellanmål"], [
        ("Bröd fullkorn råg fibrer ca 7%", 80), ("Kalkon rökt", 60),
        ("Ost hårdost fett 17%", 20), ("Tomat", 50), ("Gurka", 30)]),

    # --- Mellanmål ---
    ("Banan med jordnötssmör", ["mellanmål"], [
        ("Banan", 120), ("Jordnötssmör", 20)]),
    ("Kvarg med blåbär", ["mellanmål"], [
        ("Kvarg naturell fett 0,2%", 200), ("Blåbär frysvara", 80)]),
    ("Kokta ägg och knäckebröd", ["mellanmål", "frukost"], [
        ("Ägg kokt", 120), ("Hårt bröd fullkorn råg fibrer ca 14% typ rutknäcke", 20),
        ("Smör fett 80%", 5)]),
]


def main():
    db = json.loads((ROOT / "data" / "livsmedel.json").read_text(encoding="utf-8"))
    # Raderna är [nummer, namn, kcal, protein, fett, kolhydrater].
    by_name = {row[1].strip(): row for row in db["foods"]}

    missing = False
    dishes = []
    for name, meals, ingredients in DISHES:
        kcal = protein = 0.0
        for ingredient, grams in ingredients:
            row = by_name.get(ingredient)
            if row is None:
                missing = True
                first = ingredient.split()[0].lower()
                close = [n for n in by_name if n.lower().startswith(first)][:8]
                print(f'Hittar inte "{ingredient}" (i {name}). Liknande: {close}', file=sys.stderr)
                continue
            kcal += (row[2] or 0) * grams / 100
            protein += (row[3] or 0) * grams / 100
        dishes.append({
            "name": name,
            "meals": meals,
            "kcal": round(kcal),
            "protein": round(protein, 1),
            "ingredients": [f"{grams} g {ingredient}" for ingredient, grams in ingredients],
        })

    if missing:
        sys.exit("Rätta namnen ovan och kör igen.")

    out = {
        "source": "Uträknat från Livsmedelsverkets livsmedelsdatabas (CC BY 4.0)",
        "dishes": dishes,
    }
    (ROOT / "data" / "ratter.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for d in dishes:
        print(f'{d["kcal"]:>5} kcal {d["protein"]:>5} g protein  {d["name"]}')


if __name__ == "__main__":
    main()
