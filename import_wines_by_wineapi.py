
import argparse
import base64
import json
import logging
import os
import re
import time

from difflib import SequenceMatcher
from pathlib import Path

import requests

from dotenv import load_dotenv
from openai import OpenAI
from PIL import Image


# ============================================================
# CONFIGURATION
# ============================================================

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4.1-mini")

WINEAPI_KEY = os.getenv("WINEAPI_KEY")
WINEAPI_BASE_URL = os.getenv(
    "WINEAPI_BASE_URL",
    "https://api.wineapi.io"
).rstrip("/")

IMAGE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp"
}

MAX_IMAGE_SIZE = 2000

API_TIMEOUT = 45

WINEAPI_MIN_MATCH_SCORE = 0.60

REQUEST_DELAY = 1.0

ROOT_DIR = Path(__file__).parent / "wines"

LOG_FILE = Path(__file__).parent / "import_log.csv"


# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler()
    ]
)

logger = logging.getLogger("wine-importer")


# ============================================================
# OPENAI CLIENT
# ============================================================

if not OPENAI_API_KEY:
    raise RuntimeError(
        "OPENAI_API_KEY fehlt in der .env-Datei."
    )

openai_client = OpenAI(
    api_key=OPENAI_API_KEY
)


# ============================================================
# JSON SCHEMA FOR IMAGE RECOGNITION
# ============================================================

WINE_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "properties": {

        "name": {
            "type": "string"
        },

        "year": {
            "type": ["integer", "null"]
        },

        "country": {
            "type": ["string", "null"]
        },

        "origin": {
            "type": ["string", "null"]
        },

        "grape": {
            "type": "array",
            "items": {
                "type": "string"
            }
        },

        "type": {
            "type": ["string", "null"]
        },

        "producer": {
            "type": ["string", "null"]
        },

        "quality": {
            "type": ["string", "null"]
        },

        "description": {
            "type": ["string", "null"]
        }

    },

    "required": [
        "name",
        "year",
        "country",
        "origin",
        "grape",
        "type",
        "producer",
        "quality",
        "description"
    ]
}


# ============================================================
# IMAGE PREPARATION
# ============================================================

def prepare_image(image_path: Path) -> str:
    """
    Reads an image, resizes it if necessary and returns
    a base64 data URL for OpenAI.
    """

    with Image.open(image_path) as image:

        image = image.convert("RGB")

        image.thumbnail(
            (MAX_IMAGE_SIZE, MAX_IMAGE_SIZE)
        )

        import io

        buffer = io.BytesIO()

        image.save(
            buffer,
            format="JPEG",
            quality=90
        )

        encoded = base64.b64encode(
            buffer.getvalue()
        ).decode("utf-8")

    return f"data:image/jpeg;base64,{encoded}"


# ============================================================
# AI IMAGE RECOGNITION
# ============================================================

def analyze_wine_image(image_path: Path) -> dict:
    """
    Uses OpenAI Vision to identify the wine from the
    complete bottle photograph.

    Only information visible on the label should be returned.
    """

    logger.info(
        "Analysiere Bild mit OpenAI: %s",
        image_path.name
    )

    image_url = prepare_image(image_path)

    prompt = """
    You are an expert wine label recognition system.

    Analyze the provided photograph of a wine bottle.

    Identify the wine using the visible label.

    Extract the following information:

    - Full wine name
    - Vintage year
    - Country
    - Wine region or appellation
    - Grape varieties
    - Wine type
    - Producer / winery
    - Quality classification
    - Description, only if explicitly supported by the label

    Important rules:

    1. Read the actual bottle label carefully.
    2. Do not invent information.
    3. Never guess a vintage.
    4. If a field cannot be determined, return null.
    5. Grape varieties must be an array.
    6. Use English names for wine types:
       Red, White, Rose, Sparkling, Dessert, Fortified.
    7. Country should be in English.
    8. Preserve the original spelling of producer and wine.
    9. The name should contain the producer, wine name
       and vintage where identifiable.
    10. Do not infer a tasting description from the
        appearance of the bottle.
    11. Do not confuse a bottling year with a vintage.
    12. If the photograph does not show a recognizable
        wine bottle, return an empty name and null fields.

    Return only the structured result.
    """

    response = openai_client.responses.create(

        model=OPENAI_MODEL,

        input=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "input_text",
                        "text": prompt
                    },
                    {
                        "type": "input_image",
                        "image_url": image_url,
                        "detail": "high"
                    }
                ]
            }
        ],

        text={
            "format": {
                "type": "json_schema",
                "name": "wine_label",
                "strict": True,
                "schema": WINE_SCHEMA
            }
        }
    )

    result = json.loads(response.output_text)

    if not result.get("name", "").strip():
        raise ValueError(
            "Kein Wein auf dem Bild identifizierbar."
        )

    return result


# ============================================================
# WINEAPI CLIENT
# ============================================================

class WineAPI:

    def __init__(self):

        self.enabled = bool(WINEAPI_KEY)

        self.session = requests.Session()

        self.session.headers.update({
            "X-API-Key": WINEAPI_KEY or "",
            "Accept": "application/json"
        })

        if not self.enabled:
            logger.warning(
                "Kein WineAPI-Key vorhanden. "
                "Datenanreicherung wird übersprungen."
            )

    def request(self, endpoint, params=None):

        url = (
            WINEAPI_BASE_URL + endpoint
        )

        response = self.session.get(
            url,
            params=params,
            timeout=API_TIMEOUT
        )

        response.raise_for_status()

        return response.json()

    def search(self, wine_name):

        if not self.enabled:
            return []

        logger.info(
            "Suche bei WineAPI: %s",
            wine_name
        )

        try:

            result = self.request(
                "/wines/search",
                params={
                    "q": wine_name,
                    "limit": 10
                }
            )

            return result.get("results", [])

        except requests.RequestException as error:

            logger.warning(
                "WineAPI-Suche fehlgeschlagen: %s",
                error
            )

            return []

    def get_details(self, wine_id):

        if not self.enabled:
            return None

        try:

            return self.request(
                f"/wines/{wine_id}"
            )

        except requests.RequestException as error:

            logger.warning(
                "WineAPI-Detailabfrage fehlgeschlagen: %s",
                error
            )

            return None

    def identify(self, wine):

        """
        Searches WineAPI using the information extracted
        by OpenAI and retrieves the best matching wine.
        """

        if not self.enabled:
            return None

        query = wine.get("name", "")

        if not query:
            return None

        results = self.search(query)

        if not results:
            return None

        best_match = None
        best_score = 0.0

        for candidate in results:

            candidate_name = candidate.get(
                "name", ""
            )

            similarity = SequenceMatcher(
                None,
                normalize(query),
                normalize(candidate_name)
            ).ratio()

            api_confidence = candidate.get(
                "confidence", 0
            ) or 0

            score = max(
                similarity,
                min(float(api_confidence), 1.0)
            )

            if score > best_score:

                best_score = score
                best_match = candidate

        if not best_match:
            return None

        if best_score < WINEAPI_MIN_MATCH_SCORE:

            logger.info(
                "Kein ausreichend sicherer WineAPI-Treffer "
                "(Score %.2f).",
                best_score
            )

            return None

        logger.info(
            "WineAPI-Treffer: %s (Score %.2f)",
            best_match.get("name"),
            best_score
        )

        details = self.get_details(
            best_match.get("id")
        )

        if not details:
            return None

        return {
            "score": round(best_score, 3),
            "data": details
        }


# ============================================================
# STRING HELPERS
# ============================================================

def normalize(value):

    if not value:
        return ""

    value = str(value).lower()

    value = re.sub(
        r"[^a-z0-9äöüß ]",
        " ",
        value
    )

    return " ".join(value.split())


def first_not_none(*values):

    for value in values:

        if value is not None and value != "":
            return value

    return None


def parse_year(value):

    if value is None:
        return None

    try:

        year = int(value)

        if 1800 <= year <= 2100:
            return year

    except (ValueError, TypeError):
        pass

    return None


# ============================================================
# DATA ENRICHMENT
# ============================================================

def enrich_wine(wine, api_result):

    """
    Enriches the AI result with WineAPI information.

    The visual recognition has priority.
    WineAPI only fills missing fields.
    """

    if not api_result:
        return wine

    details = api_result["data"]

    winery = details.get("winery") or {}
    region = details.get("region") or {}

    grapes = details.get("grapes") or []

    wine["producer"] = first_not_none(
        wine.get("producer"),
        winery.get("name")
    )

    wine["origin"] = first_not_none(
        wine.get("origin"),
        region.get("name")
    )

    wine["country"] = first_not_none(
        wine.get("country"),
        region.get("country")
    )

    wine["year"] = first_not_none(
        wine.get("year"),
        parse_year(details.get("vintage"))
    )

    if not wine.get("grape"):

        wine["grape"] = [
            grape["name"]
            for grape in grapes
            if grape.get("name")
        ]

    wine["type"] = first_not_none(
        wine.get("type"),
        details.get("type")
    )

    wine["quality"] = first_not_none(
        wine.get("quality"),
        details.get("classification")
    )

    wine["description"] = first_not_none(
        wine.get("description"),
        details.get("description")
    )

    return wine


# ============================================================
# PRICE AND RATING
# ============================================================

def extract_price(details):

    """
    Uses an actual merchant price if available.
    Does not invent an average price.
    """

    prices = details.get("prices") or []

    for entry in prices:

        value = entry.get("price")
        currency = entry.get("currency")

        if value is not None:

            if currency:
                return f"{value} {currency}"

            return value

    return None


def extract_rating(details):

    rating = details.get("averageRating")

    if rating is None:
        return None

    try:
        return float(rating)
    except (ValueError, TypeError):
        return None


# ============================================================
# JSON GENERATION
# ============================================================

def create_json(wine, image_path, api_result=None):

    details = {}

    if api_result:
        details = api_result["data"]

    return {

        "name": wine.get("name"),

        "tasting_date": None,

        "image": image_path.name,

        "year": wine.get("year"),

        "country": wine.get("country"),

        "origin": wine.get("origin"),

        "grape": wine.get("grape") or [],

        "type": wine.get("type"),

        "producer": wine.get("producer"),

        "quality": wine.get("quality"),

        "price": extract_price(details),

        "rating": extract_rating(details),

        "audio": None,

        "video": None,

        "description": wine.get("description")

    }


# ============================================================
# EXISTING FILE CHECK
# ============================================================

def has_json(image_path):

    json_path = image_path.with_suffix(".json")

    return json_path.exists()


# ============================================================
# FILE DISCOVERY
# ============================================================

def find_images(root_dir):

    for path in sorted(root_dir.rglob("*")):

        if not path.is_file():
            continue

        if path.suffix.lower() not in IMAGE_EXTENSIONS:
            continue

        yield path


# ============================================================
# CSV LOG
# ============================================================

def write_log(image, status, wine_name="", match_score="",
              message=""):

    import csv

    file_exists = LOG_FILE.exists()

    with LOG_FILE.open(
        "a",
        newline="",
        encoding="utf-8"
    ) as file:

        writer = csv.writer(file)

        if not file_exists:

            writer.writerow([
                "image",
                "status",
                "wine",
                "wineapi_score",
                "message"
            ])

        writer.writerow([
            str(image),
            status,
            wine_name,
            match_score,
            message
        ])


# ============================================================
# PROCESS SINGLE IMAGE
# ============================================================

def process_image(image_path, wine_api, dry_run=False):

    logger.info(
        "Verarbeite: %s",
        image_path
    )

    if has_json(image_path):

        logger.info(
            "JSON existiert bereits. Überspringe."
        )

        return "skipped"

    try:

        # 1. AI image recognition

        wine = analyze_wine_image(
            image_path
        )

        # 2. WineAPI catalog search

        api_result = wine_api.identify(
            wine
        )

        # 3. Enrich missing information

        wine = enrich_wine(
            wine,
            api_result
        )

        # 4. Build final JSON

        data = create_json(
            wine,
            image_path,
            api_result
        )

        json_path = image_path.with_suffix(
            ".json"
        )

        # 5. Save JSON

        if not dry_run:

            # Exclusive creation prevents accidental
            # overwriting if another process created it.

            with json_path.open(
                "x",
                encoding="utf-8"
            ) as file:

                json.dump(
                    data,
                    file,
                    indent=2,
                    ensure_ascii=False
                )

                file.write("\n")

        score = (
            api_result["score"]
            if api_result
            else ""
        )

        write_log(
            image_path,
            "dry-run" if dry_run else "created",
            data["name"],
            score
        )

        logger.info(
            "JSON %s: %s",
            "vorbereitet" if dry_run else "erstellt",
            json_path
        )

        return "created"

    except FileExistsError:

        logger.warning(
            "JSON wurde zwischenzeitlich erstellt."
        )

        return "skipped"

    except Exception as error:

        logger.exception(
            "Fehler bei %s",
            image_path
        )

        write_log(
            image_path,
            "error",
            message=str(error)
        )

        return "error"


# ============================================================
# MAIN IMPORT
# ============================================================

def run_import(root_dir, dry_run=False, limit=None):

    if not root_dir.exists():

        raise FileNotFoundError(
            f"Ordner existiert nicht: {root_dir}"
        )

    wine_api = WineAPI()

    images = list(
        find_images(root_dir)
    )

    total = len(images)

    logger.info(
        "Gefundene Bilder: %s",
        total
    )

    created = 0
    skipped = 0
    errors = 0

    processed = 0

    for image_path in images:

        if limit and processed >= limit:
            break

        result = process_image(
            image_path,
            wine_api,
            dry_run=dry_run
        )

        processed += 1

        if result == "created":
            created += 1

        elif result == "skipped":
            skipped += 1

        elif result == "error":
            errors += 1

        time.sleep(REQUEST_DELAY)

    logger.info("=" * 50)

    logger.info(
        "Import abgeschlossen."
    )

    logger.info(
        "Verarbeitet: %s",
        processed
    )

    logger.info(
        "Erstellt: %s",
        created
    )

    logger.info(
        "Übersprungen: %s",
        skipped
    )

    logger.info(
        "Fehler: %s",
        errors
    )

    logger.info("=" * 50)


# ============================================================
# CLI
# ============================================================

def main():

    parser = argparse.ArgumentParser(
        description="Automatischer Wein-JSON-Importer"
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT_DIR,
        help="Wurzelverzeichnis der Weinbilder"
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Analysieren, aber keine JSON-Dateien schreiben"
    )

    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Maximale Anzahl zu verarbeitender Bilder"
    )

    args = parser.parse_args()

    run_import(
        root_dir=args.root,
        dry_run=args.dry_run,
        limit=args.limit
    )


if __name__ == "__main__":
    main()
