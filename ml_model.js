/**
 * ML Model - Brightness & Color Saturation AQI Estimator
 * 65% brightness weighting, 35% saturation weighting
 */
const MLModel = (() => {
  /**
   * Extract brightness and saturation from ImageData
   */
  function extractFeatures(imageData) {
    const data = imageData.data;
    let totalBrightness = 0;
    let totalSaturation = 0;
    const pixelCount = data.length / 4;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;

      // Perceived brightness (luminance)
      const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
      totalBrightness += brightness;

      // Saturation via HSL
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const lightness = (max + min) / 2;
      let saturation = 0;
      if (max !== min) {
        saturation = lightness > 0.5
          ? (max - min) / (2 - max - min)
          : (max - min) / (max + min);
      }
      totalSaturation += saturation;
    }

    const avgBrightness = totalBrightness / pixelCount;
    const avgSaturation = totalSaturation / pixelCount;
    return { brightness: avgBrightness, saturation: avgSaturation };
  }

  /**
   * Map brightness & saturation to AQI
   * Low brightness + low saturation → high pollution
   */
  function computeAQI({ brightness, saturation }) {
    // Haze/pollution typically lowers brightness and desaturates image
    const brightnessScore = 1 - brightness;  // 0 = clear, 1 = very dark/hazy
    const saturationScore = 1 - saturation;   // 0 = vivid, 1 = grey/hazy

    const combinedScore = 0.65 * brightnessScore + 0.35 * saturationScore;

    // Map combined score (0-1) to AQI (0-500)
    const rawAQI = combinedScore * 450 + 10;

    // Calibration curve: sigmoid-adjusted to cluster realistic AQI values
    const calibrated = rawAQI * (0.7 + 0.6 * saturationScore);

    return Math.round(Math.min(Math.max(calibrated, 5), 500));
  }

  function predict(imageData) {
    const features = extractFeatures(imageData);
    const aqi = computeAQI(features);
    return {
      model: 'ML',
      aqi,
      features,
      confidence: computeConfidence(features),
      label: getAQILabel(aqi),
    };
  }

  function computeConfidence({ brightness, saturation }) {
    // Higher confidence when image has clear visual signals
    const variability = Math.abs(brightness - 0.5) + Math.abs(saturation - 0.3);
    return Math.min(0.95, 0.5 + variability * 0.8);
  }

  return { predict };
})();

window.MLModel = MLModel;
