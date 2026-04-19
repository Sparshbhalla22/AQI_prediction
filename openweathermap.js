/**
 * AuraAir — Multi-Source AQI API
 *
 * Priority chain:
 *   1. WAQI (aqicn.org) — best global coverage, free token required
 *   2. OpenWeatherMap  — Geocoding → Air Pollution (free API key required)
 *   3. Open-Meteo     — completely free, no key, uses GeoNames for location
 *
 * OWM AQI scale (1-5) → US AQI conversion is approximate.
 */
const OpenWeatherAPI = (() => {

  /* ── Keys (persisted in localStorage) ─────────────────── */
  let WAQI_TOKEN = localStorage.getItem('waqi_token') || 'demo';
  let OWM_KEY    = localStorage.getItem('owm_api_key') || '';

  const WAQI_BASE = 'https://api.waqi.info';
  const OWM_BASE  = 'https://api.openweathermap.org';

  /* Simple in-memory cache (city → {data, ts}) */
  const cache = new Map();
  const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

  function setWAQIToken(t) { WAQI_TOKEN = t; localStorage.setItem('waqi_token', t); }
  function setOWMKey(k)    { OWM_KEY = k;    localStorage.setItem('owm_api_key', k); }
  function getWAQIToken()  { return WAQI_TOKEN; }
  function getOWMKey()     { return OWM_KEY; }

  /* ── AQI helpers ───────────────────────────────────────── */
  function getAQILabel(v) {
    if (!v || isNaN(v)) return 'Unknown';
    if (v <= 50)  return 'Good';
    if (v <= 100) return 'Moderate';
    if (v <= 150) return 'Sensitive';
    if (v <= 200) return 'Unhealthy';
    if (v <= 300) return 'Very Unhealthy';
    return 'Hazardous';
  }

  /**
   * Convert OWM AQI (1–5) to approximate US AQI number
   * OWM index: 1=Good(0-50), 2=Fair(51-100), 3=Moderate(101-150),
   *            4=Poor(151-200), 5=Very Poor(201-300)
   */
  function owmIndexToAQI(index, components) {
    // Use PM2.5 concentration for a more accurate US-AQI if available
    const pm25 = components?.pm2_5;
    if (pm25 != null) {
      return pm25ToUSAQI(pm25);
    }
    // Fallback: midpoint of OWM band
    const map = { 1: 25, 2: 75, 3: 125, 4: 175, 5: 250 };
    return map[index] ?? 75;
  }

  /**
   * US EPA breakpoints for PM2.5 → AQI
   */
  function pm25ToUSAQI(pm) {
    const bp = [
      [0,    12.0,  0,   50],
      [12.1, 35.4,  51,  100],
      [35.5, 55.4,  101, 150],
      [55.5, 150.4, 151, 200],
      [150.5,250.4, 201, 300],
      [250.5,350.4, 301, 400],
      [350.5,500.4, 401, 500],
    ];
    for (const [cLo, cHi, iLo, iHi] of bp) {
      if (pm >= cLo && pm <= cHi) {
        return Math.round(((iHi - iLo) / (cHi - cLo)) * (pm - cLo) + iLo);
      }
    }
    return Math.min(500, Math.round(pm * 2));
  }

  /* ── SOURCE 1: WAQI ────────────────────────────────────── */
  async function fetchFromWAQI(city) {
    const token = WAQI_TOKEN || 'demo';
    // Try direct city name first
    const url = `${WAQI_BASE}/feed/${encodeURIComponent(city)}/?token=${token}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`WAQI HTTP ${resp.status}`);
    const json = await resp.json();
    if (json.status !== 'ok') throw new Error(json.data || 'WAQI status not ok');

    const d = json.data;
    if (!d.aqi || isNaN(d.aqi)) throw new Error('WAQI returned invalid AQI');

    return {
      city: d.city?.name || city,
      aqi: Math.round(d.aqi),
      label: getAQILabel(d.aqi),
      dominantPollutant: d.dominantpol || null,
      pollutants: {
        pm25: d.iaqi?.pm25?.v ?? null,
        pm10: d.iaqi?.pm10?.v ?? null,
        o3:   d.iaqi?.o3?.v   ?? null,
        no2:  d.iaqi?.no2?.v  ?? null,
        so2:  d.iaqi?.so2?.v  ?? null,
        co:   d.iaqi?.co?.v   ?? null,
      },
      weather: {
        temperature: d.iaqi?.t?.v   ?? null,
        humidity:    d.iaqi?.h?.v   ?? null,
        pressure:    d.iaqi?.p?.v   ?? null,
        wind:        d.iaqi?.w?.v   ?? null,
        dew:         d.iaqi?.dew?.v ?? null,
      },
      station: d.city?.station || null,
      time: d.time?.s || new Date().toISOString(),
      attribution: d.attributions || [],
      source: `WAQI${token === 'demo' ? ' (demo)' : ''}`,
      _sourceOk: true,
    };
  }

  /* ── SOURCE 2: OpenWeatherMap ──────────────────────────── */
  async function fetchFromOWM(city) {
    if (!OWM_KEY) throw new Error('No OWM key');

    // Step 1: Geocode city
    const geoUrl = `${OWM_BASE}/geo/1.0/direct?q=${encodeURIComponent(city)}&limit=1&appid=${OWM_KEY}`;
    const geoResp = await fetch(geoUrl);
    if (!geoResp.ok) throw new Error(`OWM Geocode HTTP ${geoResp.status}`);
    const geoData = await geoResp.json();
    if (!geoData.length) throw new Error(`OWM: city "${city}" not found`);

    const { lat, lon, name, state, country } = geoData[0];
    const cityName = [name, state, country].filter(Boolean).join(', ');

    // Step 2: Current weather (for temp, humidity, wind, pressure)
    const wxUrl = `${OWM_BASE}/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${OWM_KEY}&units=metric`;
    const wxResp = await fetch(wxUrl);
    const wxData = wxResp.ok ? await wxResp.json() : null;

    // Step 3: Air Pollution
    const aqUrl = `${OWM_BASE}/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${OWM_KEY}`;
    const aqResp = await fetch(aqUrl);
    if (!aqResp.ok) throw new Error(`OWM AQ HTTP ${aqResp.status}`);
    const aqData = await aqResp.json();

    const aq = aqData.list?.[0];
    if (!aq) throw new Error('OWM: no AQ data');

    const c = aq.components || {};
    const aqi = owmIndexToAQI(aq.main?.aqi, c);

    // Determine dominant pollutant from highest normalized value
    const pollMap = { pm25: c.pm2_5, pm10: c.pm10, o3: c.o3, no2: c.no2, so2: c.so2, co: c.co / 1000 };
    const dominant = Object.entries(pollMap).sort((a,b) => (b[1]||0) - (a[1]||0))[0]?.[0] || null;

    return {
      city: cityName,
      aqi,
      label: getAQILabel(aqi),
      dominantPollutant: dominant,
      pollutants: {
        pm25: c.pm2_5  ?? null,
        pm10: c.pm10   ?? null,
        o3:   c.o3     ?? null,
        no2:  c.no2    ?? null,
        so2:  c.so2    ?? null,
        co:   c.co != null ? +(c.co / 1000).toFixed(3) : null, // µg/m³ → ppm approx
      },
      weather: {
        temperature: wxData?.main?.temp        ?? null,
        humidity:    wxData?.main?.humidity    ?? null,
        pressure:    wxData?.main?.pressure    ?? null,
        wind:        wxData?.wind?.speed       ?? null,
        dew:         wxData?.main?.temp != null && wxData?.main?.humidity != null
                       ? +dewPoint(wxData.main.temp, wxData.main.humidity).toFixed(1)
                       : null,
      },
      lat, lon,
      time: new Date(aq.dt * 1000).toISOString(),
      source: 'OpenWeatherMap',
      _sourceOk: true,
    };
  }

  /** Magnus formula dew point */
  function dewPoint(T, RH) {
    const a = 17.27, b = 237.7;
    const al = (a * T) / (b + T) + Math.log(RH / 100);
    return (b * al) / (a - al);
  }

  /* ── Predefined Coordinates for Fast Loading ────────────── */
  const CITY_COORDS = {
    'delhi': {lat: 28.61, lon: 77.23}, 'mumbai': {lat: 19.07, lon: 72.87},
    'bengaluru': {lat: 12.97, lon: 77.59}, 'chennai': {lat: 13.08, lon: 80.27},
    'kolkata': {lat: 22.57, lon: 88.36}, 'hyderabad': {lat: 17.38, lon: 78.48},
    'pune': {lat: 18.52, lon: 73.85}, 'ahmedabad': {lat: 23.02, lon: 72.57},
    'jaipur': {lat: 26.91, lon: 75.78}, 'surat': {lat: 21.17, lon: 72.83},
    'lucknow': {lat: 26.84, lon: 80.94},
    'beijing': {lat: 39.90, lon: 116.40}, 'shanghai': {lat: 31.23, lon: 121.47},
    'london': {lat: 51.50, lon: -0.12}, 'new york': {lat: 40.71, lon: -74.00},
    'tokyo': {lat: 35.67, lon: 139.65}, 'paris': {lat: 48.85, lon: 2.35},
    'sydney': {lat: -33.86, lon: 151.20}, 'dubai': {lat: 25.20, lon: 55.27},
    'singapore': {lat: 1.35, lon: 103.81}, 'los angeles': {lat: 34.05, lon: -118.24},
    'bangkok': {lat: 13.75, lon: 100.50}, 'jakarta': {lat: -6.20, lon: 106.81},
    'seoul': {lat: 37.56, lon: 126.97}, 'cairo': {lat: 30.04, lon: 31.23},
    'mexico city': {lat: 19.43, lon: -99.13}, 'são paulo': {lat: -23.55, lon: -46.63},
    'sao paulo': {lat: -23.55, lon: -46.63}, 'lagos': {lat: 6.52, lon: 3.37},
    'istanbul': {lat: 41.00, lon: 28.97}, 'greater noida, india': {lat: 28.47, lon: 77.50}
  };

  /* ── SOURCE 3: Open-Meteo + Nominatim (no key) ─────────── */
  async function fetchFromOpenMeteo(city) {
    let lat, lon, cityName;
    const cKey = city.toLowerCase().trim();
    if (CITY_COORDS[cKey]) {
      lat = CITY_COORDS[cKey].lat;
      lon = CITY_COORDS[cKey].lon;
      cityName = city;
    } else {
      // Geocode using Nominatim (OpenStreetMap)
      const geoUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city)}&format=json&limit=1`;
      const geoResp = await fetch(geoUrl, { headers: { 'Accept-Language': 'en' } });
      if (!geoResp.ok) throw new Error(`Nominatim HTTP ${geoResp.status}`);
      const geoData = await geoResp.json();
      if (!geoData.length) throw new Error(`Nominatim: "${city}" not found`);

      lat = geoData[0].lat;
      lon = geoData[0].lon;
      cityName = geoData[0].display_name.split(',').slice(0, 3).join(',').trim();
    }

    // Open-Meteo air quality
    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi&timezone=auto`;
    const aqResp = await fetch(aqUrl);
    if (!aqResp.ok) throw new Error(`Open-Meteo AQ HTTP ${aqResp.status}`);
    const aqData = await aqResp.json();

    const curr = aqData.current || {};
    const aqi = curr.us_aqi ?? pm25ToUSAQI(curr.pm2_5 ?? 30);

    // Weather from Open-Meteo weather API
    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,dew_point_2m`;
    const wxResp = await fetch(wxUrl);
    const wxData = wxResp.ok ? (await wxResp.json()).current : null;

    const pollMap = {
      pm25: curr.pm2_5,
      pm10: curr.pm10,
      o3:   curr.ozone,
      no2:  curr.nitrogen_dioxide,
      so2:  curr.sulphur_dioxide,
      co:   curr.carbon_monoxide != null ? +(curr.carbon_monoxide / 1000).toFixed(3) : null,
    };
    const dominant = Object.entries(pollMap).filter(([,v]) => v != null).sort((a,b) => (b[1]||0) - (a[1]||0))[0]?.[0] || null;

    return {
      city: cityName,
      aqi: Math.round(aqi),
      label: getAQILabel(aqi),
      dominantPollutant: dominant,
      pollutants: pollMap,
      weather: {
        temperature: wxData?.temperature_2m     ?? null,
        humidity:    wxData?.relative_humidity_2m ?? null,
        pressure:    wxData?.surface_pressure    ?? null,
        wind:        wxData?.wind_speed_10m      ?? null,
        dew:         wxData?.dew_point_2m        ?? null,
      },
      lat: +lat, lon: +lon,
      time: new Date().toISOString(),
      source: 'Open-Meteo (free)',
      _sourceOk: true,
    };
  }

  /* ── Main entry: try each source in order ──────────────── */
  async function getCityAQI(city) {
    if (!city) return null;

    // Check cache
    const key = city.toLowerCase().trim();
    const cached = cache.get(key);
    if (cached && Date.now() - cached.ts < CACHE_TTL) {
      console.log(`[AQI] Cache hit for "${city}"`);
      return cached.data;
    }

    let lastErr;

    // Try WAQI
    if (WAQI_TOKEN && WAQI_TOKEN !== 'demo') {
      try {
        console.log(`[AQI] Trying WAQI for "${city}"…`);
        const data = await fetchFromWAQI(city);
        cache.set(key, { data, ts: Date.now() });
        return data;
      } catch(e) {
        console.warn('[AQI] WAQI failed:', e.message);
        lastErr = e;
      }
    } else {
      console.log(`[AQI] Skipping WAQI because token is demo`);
    }

    // Try OWM
    if (OWM_KEY) {
      try {
        console.log(`[AQI] Trying OpenWeatherMap for "${city}"…`);
        const data = await fetchFromOWM(city);
        cache.set(key, { data, ts: Date.now() });
        return data;
      } catch(e) {
        console.warn('[AQI] OWM failed:', e.message);
        lastErr = e;
      }
    }

    // Try Open-Meteo (always free, no key)
    try {
      console.log(`[AQI] Trying Open-Meteo for "${city}"…`);
      const data = await fetchFromOpenMeteo(city);
      cache.set(key, { data, ts: Date.now() });
      return data;
    } catch(e) {
      console.warn('[AQI] Open-Meteo failed:', e.message);
      lastErr = e;
    }

    console.error('[AQI] All sources failed for:', city, lastErr);
    // Return null so caller can handle gracefully
    return null;
  }

  /* ── Geolocation: fetch by lat/lon ────────────────────── */
  async function getAQIByCoords(lat, lon) {
    // WAQI geo endpoint
    if (WAQI_TOKEN && WAQI_TOKEN !== 'demo') {
      try {
        const url = `${WAQI_BASE}/feed/geo:${lat};${lon}/?token=${WAQI_TOKEN}`;
      const resp = await fetch(url);
      const json = await resp.json();
      if (json.status === 'ok') {
        const d = json.data;
        const cityName = d.city?.name || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
        // Store in cache
        const cacheKey = cityName.toLowerCase().trim();
        const mapped = {
          city: cityName,
          aqi: Math.round(d.aqi),
          label: getAQILabel(d.aqi),
          dominantPollutant: d.dominantpol || null,
          pollutants: {
            pm25: d.iaqi?.pm25?.v ?? null,
            pm10: d.iaqi?.pm10?.v ?? null,
            o3:   d.iaqi?.o3?.v  ?? null,
            no2:  d.iaqi?.no2?.v ?? null,
            so2:  d.iaqi?.so2?.v ?? null,
            co:   d.iaqi?.co?.v  ?? null,
          },
          weather: {
            temperature: d.iaqi?.t?.v   ?? null,
            humidity:    d.iaqi?.h?.v   ?? null,
            pressure:    d.iaqi?.p?.v   ?? null,
            wind:        d.iaqi?.w?.v   ?? null,
            dew:         d.iaqi?.dew?.v ?? null,
          },
          time: d.time?.s || new Date().toISOString(),
          source: 'WAQI',
          _sourceOk: true,
        };
        cache.set(cacheKey, { data: mapped, ts: Date.now() });
        return mapped;
      }
    } catch(e) {
      console.warn('[AQI] WAQI geo failed:', e.message);
    }
  } else {
    console.log(`[AQI] Skipping WAQI geo because token is demo`);
  }

  // Fallback: Open-Meteo by coords
    try {
      const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi&timezone=auto`;
      const aqResp = await fetch(aqUrl);
      if (!aqResp.ok) throw new Error('Open-Meteo AQ failed');
      const aqData = await aqResp.json();
      const curr = aqData.current || {};
      const aqi = curr.us_aqi ?? pm25ToUSAQI(curr.pm2_5 ?? 30);

      const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,dew_point_2m`;
      const wxResp = await fetch(wxUrl);
      const wxData = wxResp.ok ? (await wxResp.json()).current : null;

      // Reverse geocode name
      let cityName = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
      try {
        const revUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`;
        const revResp = await fetch(revUrl, { headers: { 'Accept-Language': 'en' } });
        if (revResp.ok) {
          const revData = await revResp.json();
          const addr = revData.address;
          cityName = addr?.city || addr?.town || addr?.village || addr?.county || cityName;
        }
      } catch {}

      return {
        city: cityName,
        aqi: Math.round(aqi),
        label: getAQILabel(aqi),
        dominantPollutant: null,
        pollutants: {
          pm25: curr.pm2_5 ?? null,
          pm10: curr.pm10  ?? null,
          o3:   curr.ozone ?? null,
          no2:  curr.nitrogen_dioxide ?? null,
          so2:  curr.sulphur_dioxide  ?? null,
          co:   curr.carbon_monoxide != null ? +(curr.carbon_monoxide/1000).toFixed(3) : null,
        },
        weather: {
          temperature: wxData?.temperature_2m ?? null,
          humidity:    wxData?.relative_humidity_2m ?? null,
          pressure:    wxData?.surface_pressure ?? null,
          wind:        wxData?.wind_speed_10m   ?? null,
          dew:         wxData?.dew_point_2m     ?? null,
        },
        time: new Date().toISOString(),
        source: 'Open-Meteo',
        _sourceOk: true,
      };
    } catch(e) {
      console.error('[AQI] Geo fallback also failed:', e);
      return null;
    }
  }

  /* ── City search suggestions ───────────────────────────── */
  async function searchCities(query) {
    // Try WAQI search first
    try {
      const token = WAQI_TOKEN || 'demo';
      const url = `${WAQI_BASE}/search/?keyword=${encodeURIComponent(query)}&token=${token}`;
      const resp = await fetch(url);
      const json = await resp.json();
      if (json.status === 'ok' && json.data?.length) {
        return json.data.map(s => ({
          uid:  s.uid,
          name: s.station?.name || query,
          aqi:  typeof s.aqi === 'number' ? s.aqi : null,
        }));
      }
    } catch {}

    // Fallback: Nominatim
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=6&addressdetails=1`;
      const resp = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      const json = await resp.json();
      return json.map(r => ({
        name: [r.address?.city || r.address?.town || r.address?.village || r.name,
               r.address?.state, r.address?.country].filter(Boolean).join(', '),
        aqi: null,
      }));
    } catch {
      return [];
    }
  }

  /* clear cache (useful for force-sync) */
  function clearCache() { cache.clear(); }

  return {
    getCityAQI, getAQIByCoords, searchCities,
    setWAQIToken, setOWMKey, getWAQIToken, getOWMKey,
    clearCache,
    // legacy compat
    setAPIKey: setOWMKey, getAPIKey: getOWMKey,
  };
})();

window.OpenWeatherAPI = OpenWeatherAPI;
