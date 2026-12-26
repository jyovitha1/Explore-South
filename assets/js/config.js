/**
 * Explore South - Configuration
 * -----------------------------------------
 * Weather & traffic integrations:
 *  - LIVE short-term forecasts are fetched from the backend proxy at
 *    /api/weather. The WeatherAPI key is set SERVER-SIDE only:
 *      edit server/config.json  (or set env WEATHER_API_KEY)
 *    It is never sent to the browser.
 *  - Without a server key, the app gracefully falls back to the curated
 *    seasonal climate data stored in /data/places.json.
 *  - Interactive maps use the Google Maps embed (no key required).
 */
window.ES_CONFIG = {
  weather: {
    provider: "weatherapi" // server proxy provider; key lives in server/config.json
  },
  maps: {
    embedTemplate: "https://www.google.com/maps?q={query}&z=13&output=embed"
  }
};
