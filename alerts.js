/**
 * Alerts Module - Threshold Management & Notification System
 */
const AlertsModule = (() => {
  const STORAGE_KEY = 'aqi_alerts';

  function getAlerts() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
  }

  function saveAlerts(alerts) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(alerts));
  }

  function addAlert(config) {
    const alerts = getAlerts();
    const alert = {
      id: Date.now().toString(),
      city: config.city || 'Any',
      threshold: config.threshold || 100,
      condition: config.condition || 'above', // 'above' | 'below'
      notifyType: config.notifyType || 'toast', // 'toast' | 'sound' | 'both'
      enabled: true,
      label: config.label || `AQI ${config.condition || 'above'} ${config.threshold}`,
      createdAt: new Date().toISOString(),
      triggeredCount: 0,
      lastTriggered: null,
    };
    alerts.push(alert);
    saveAlerts(alerts);
    return alert;
  }

  function removeAlert(id) {
    const alerts = getAlerts().filter(a => a.id !== id);
    saveAlerts(alerts);
  }

  function toggleAlert(id) {
    const alerts = getAlerts();
    const alert = alerts.find(a => a.id === id);
    if (alert) { alert.enabled = !alert.enabled; saveAlerts(alerts); }
  }

  function updateAlert(id, changes) {
    const alerts = getAlerts();
    const idx = alerts.findIndex(a => a.id === id);
    if (idx !== -1) { alerts[idx] = { ...alerts[idx], ...changes }; saveAlerts(alerts); }
  }

  /**
   * Check all active alerts against current AQI
   */
  function checkAlerts(currentAQI, city = '') {
    const alerts = getAlerts();
    const triggered = [];

    alerts.forEach(alert => {
      if (!alert.enabled) return;
      const cityMatch = alert.city === 'Any' || alert.city.toLowerCase() === city.toLowerCase();
      if (!cityMatch) return;

      const isAbove = alert.condition === 'above' && currentAQI > alert.threshold;
      const isBelow = alert.condition === 'below' && currentAQI < alert.threshold;

      if (isAbove || isBelow) {
        triggered.push(alert);
        // Update trigger count
        updateAlert(alert.id, {
          triggeredCount: alert.triggeredCount + 1,
          lastTriggered: new Date().toISOString(),
        });
        fireNotification(alert, currentAQI);
      }
    });

    return triggered;
  }

  function fireNotification(alert, aqi) {
    const message = `⚠️ AQI Alert: ${aqi} for ${alert.city} (${alert.condition} ${alert.threshold})`;
    
    if (alert.notifyType === 'toast' || alert.notifyType === 'both') {
      if (window.showToast) {
        window.showToast(message, 'warning');
      }
    }

    if ((alert.notifyType === 'sound' || alert.notifyType === 'both') && typeof AudioContext !== 'undefined') {
      playAlertBeep();
    }

    // Browser notification if permission granted
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('AuraAir AQI Alert', { body: message, icon: 'favicon.png' });
    }
  }

  function playAlertBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.5);
    } catch {}
  }

  async function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
      return await Notification.requestPermission();
    }
    return Notification.permission;
  }

  return {
    getAlerts, addAlert, removeAlert, toggleAlert, updateAlert,
    checkAlerts, requestNotificationPermission,
  };
})();

window.AlertsModule = AlertsModule;
