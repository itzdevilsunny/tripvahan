// Standard Google Open Location Code (Plus Code) encoder (Apache-2.0 algorithm).
// Produces full codes (e.g. "7JWVG5WQ+6PW") and short local codes (e.g. "G5WQ+6PW").

const CODE_ALPHABET = "23456789CFGHJMPQRVWX";
const SEPARATOR = "+";
const SEPARATOR_POSITION = 8;
const ENCODING_BASE = 20;
const PAIR_CODE_LENGTH = 10;
const LATITUDE_MAX = 90;
const LONGITUDE_MAX = 180;

function clipLatitude(latitude: number): number {
  return Math.min(Math.max(latitude, -LATITUDE_MAX), LATITUDE_MAX);
}

function normalizeLongitude(longitude: number): number {
  let lng = longitude;
  while (lng < -LONGITUDE_MAX) lng += 360;
  while (lng >= LONGITUDE_MAX) lng -= 360;
  return lng;
}

/**
 * Encodes a latitude/longitude pair into a 10-digit Plus Code (e.g. "7JWVG5WQ+6PW").
 */
export function encodePlusCode(latitude: number, longitude: number): string {
  let lat = clipLatitude(latitude);
  const lng = normalizeLongitude(longitude);

  if (lat === LATITUDE_MAX) {
    lat -= 0.000001;
  }

  // Shift to positive range [0, 180) and [0, 360)
  let adjLat = Math.floor(Math.round((lat + LATITUDE_MAX) * 8000)) / 8000;
  let adjLng = Math.floor(Math.round((lng + LONGITUDE_MAX) * 8000)) / 8000;

  let code = "";
  let latPlaceValue = 20;
  let lngPlaceValue = 20;

  for (let i = 0; i < PAIR_CODE_LENGTH / 2; i++) {
    const latDigit = Math.floor(adjLat / latPlaceValue);
    const lngDigit = Math.floor(adjLng / lngPlaceValue);
    adjLat -= latDigit * latPlaceValue;
    adjLng -= lngDigit * lngPlaceValue;
    code += CODE_ALPHABET[latDigit] + CODE_ALPHABET[lngDigit];
    latPlaceValue /= ENCODING_BASE;
    lngPlaceValue /= ENCODING_BASE;
    if (code.length === SEPARATOR_POSITION) {
      code += SEPARATOR;
    }
  }

  return code;
}

/**
 * Returns the short local Plus Code (last 8 chars incl. "+", e.g. "G5WQ+6PW")
 * suitable for pairing with a city/state name like "G5WQ+6PW New Delhi, Delhi".
 */
export function encodeShortPlusCode(latitude: number, longitude: number): string {
  const full = encodePlusCode(latitude, longitude);
  // Strip first 4 area characters (e.g. "7JWV" from "7JWVG5WQ+6PW" -> "G5WQ+6PW")
  return full.slice(4);
}
