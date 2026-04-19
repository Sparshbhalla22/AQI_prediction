/**
 * Prediction History Module - Storage & Display
 */
const HistoryModule = (() => {
  const STORAGE_KEY = 'aqi_prediction_history';
  const MAX_ENTRIES = 200;

  function getHistory() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
  }

  function saveHistory(history) {
    // Keep most recent MAX_ENTRIES
    const trimmed = history.slice(-MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  }

  function addEntry(entry) {
    const history = getHistory();
    const record = {
      id: Date.now().toString(),
      timestamp: new Date().toISOString(),
      source: entry.source || 'Image Upload', // 'Image Upload' | 'Webcam' | 'Live City' | 'Forecast'
      city: entry.city || null,
      imageName: entry.imageName || null,
      aqi: entry.aqi,
      label: entry.label || getAQILabel(entry.aqi),
      model: entry.model || 'Ensemble',
      confidence: entry.confidence || null,
      pollutants: entry.pollutants || null,
      weather: entry.weather || null,
      details: entry.details || null,
    };
    history.push(record);
    saveHistory(history);
    return record;
  }

  function clearHistory() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function getBySource(source) {
    return getHistory().filter(h => h.source === source);
  }

  function getStats() {
    const history = getHistory();
    if (!history.length) return null;

    const aqiValues = history.map(h => h.aqi);
    return {
      total: history.length,
      avgAQI: Math.round(aqiValues.reduce((a, b) => a + b, 0) / aqiValues.length),
      maxAQI: Math.max(...aqiValues),
      minAQI: Math.min(...aqiValues),
      lastUpdated: history[history.length - 1]?.timestamp,
    };
  }

  function exportCSV() {
    const history = getHistory();
    const headers = ['ID', 'Timestamp', 'Source', 'City', 'AQI', 'Label', 'Model', 'Confidence'];
    const rows = history.map(h => [
      h.id, h.timestamp, h.source, h.city || '', h.aqi, h.label, h.model, (h.confidence || '').toString()
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aqi_history_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return { getHistory, addEntry, clearHistory, getBySource, getStats, exportCSV };
})();

window.HistoryModule = HistoryModule;
