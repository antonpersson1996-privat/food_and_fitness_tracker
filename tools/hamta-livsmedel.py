"""
Hämtar Livsmedelsverkets livsmedelsdatabas och sparar en liten version
med det appen behöver: namn, kcal, protein, fett och kolhydrater per 100 g.

Kör:  python3 tools/hamta-livsmedel.py
Det skapar data/livsmedel.json. Tar några minuter, eftersom varje
livsmedels näringsvärden hämtas för sig (drygt 2 600 anrop).

Källa: Livsmedelsverkets livsmedelsdatabas, licens CC BY 4.0
https://www.livsmedelsverket.se/om-oss/psidata/livsmedelsdatabasen
"""

import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

BASE = "https://dataportal.livsmedelsverket.se/livsmedel/api/v1"
OUT = Path(__file__).resolve().parent.parent / "data" / "livsmedel.json"


def get_json(url, attempts=3):
    # Försök igen några gånger, så att ett enstaka nätverksfel inte stoppar hela körningen.
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                return json.load(response)
        except OSError:
            if attempt == attempts - 1:
                raise
            time.sleep(2 * (attempt + 1))


def nutrients(number):
    """Returnerar (kcal, protein, fett, kolhydrater) per 100 g för ett livsmedel."""
    values = get_json(f"{BASE}/livsmedel/{number}/naringsvarden?sprak=1")

    def value(code, unit=None):
        for v in values:
            if v["euroFIRkod"] == code and (unit is None or v["enhet"].lower() == unit):
                return None if v["varde"] is None else round(v["varde"], 1)
        return None

    return value("ENERC", "kcal"), value("PROT"), value("FAT"), value("CHO")


def main():
    foods = get_json(f"{BASE}/livsmedel?offset=0&limit=5000&sprak=1")["livsmedel"]
    print(f"{len(foods)} livsmedel, hämtar näringsvärden …")

    # Sex anrop åt gången: snabbare, men utan att belasta Livsmedelsverket för hårt.
    with ThreadPoolExecutor(max_workers=6) as pool:
        values = list(pool.map(lambda f: nutrients(f["nummer"]), foods))

    rows = [[f["nummer"], f["namn"], *v] for f, v in zip(foods, values)]
    rows.sort(key=lambda r: r[0])

    data = {
        "source": "Livsmedelsverkets livsmedelsdatabas",
        "license": "CC BY 4.0",
        "fetched": date.today().isoformat(),
        "columns": ["nummer", "namn", "kcal", "protein", "fett", "kolhydrater"],
        "foods": rows,
    }
    OUT.parent.mkdir(exist_ok=True)
    # En rad per livsmedel: liten fil, men ändå läsbar och lätt att jämföra i git.
    lines = ",\n".join("    " + json.dumps(r, ensure_ascii=False) for r in rows)
    header = json.dumps({k: v for k, v in data.items() if k != "foods"}, ensure_ascii=False, indent=2)
    OUT.write_text(header[:-2] + ',\n  "foods": [\n' + lines + "\n  ]\n}\n", encoding="utf-8")
    json.loads(OUT.read_text(encoding="utf-8"))  # kontrollera att filen är giltig JSON
    print(f"Sparade {len(rows)} livsmedel i {OUT}")


if __name__ == "__main__":
    main()
