/**
 * Rule-Based Model
 * Domain-specific adjustments: sky visibility, haze, darkness, dust storms, contrast
 */
const RuleBasedModel = (() => {
  function analyzeSkyVisibility(imageData) {
    // Top 30% of image ~ sky zone
    // If this region is desaturated + bright → visible sky
    // If foggy/hazy → low saturation, mid brightness
    const data = imageData.data;
    const heightFraction = 0.3;
    const skyPixels = Math.floor((data.length / 4) * heightFraction);

    let sumSat = 0, sumBright = 0;
    let skyCount = 0;

    for (let i = 0; i < skyPixels * 4; i += 4) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const light = (max + min) / 2;
      const sat = max !== min
        ? (light > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min))
        : 0;
      sumSat += sat;
      sumBright += light;
      skyCount++;
    }

    if (!skyCount) return { skyVisible: true, skyScore: 0.8 };

    const avgSat = sumSat / skyCount;
    const avgBright = sumBright / skyCount;

    // Clear sky: high saturation (blue), high brightness
    // Hazy sky: low saturation, uniform grey
    const skyScore = avgSat * 0.5 + avgBright * 0.5;

    return {
      skyVisible: skyScore > 0.4,
      skyScore,
      avgSaturation: avgSat,
      avgBrightness: avgBright,
    };
  }

  function detectHaze(imageData) {
    // Haze = low contrast in mid-range brightness zone
    const data = imageData.data;
    let midRangeCount = 0, totalCount = 0;

    for (let i = 0; i < data.length; i += 4) {
      const bright = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (bright > 100 && bright < 200) midRangeCount++;
      totalCount++;
    }

    const midRangeRatio = midRangeCount / totalCount;
    // High mid-range ratio → haze likely
    return midRangeRatio > 0.6;
  }

  function detectDarkness(imageData) {
    const data = imageData.data;
    let darkCount = 0, total = 0;

    for (let i = 0; i < data.length; i += 4) {
      const bright = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (bright < 60) darkCount++;
      total++;
    }

    return darkCount / total > 0.5;
  }

  function detectDustStorm(imageData) {
    // Dust storms: orange/red-shifted, low contrast
    const data = imageData.data;
    let orangeCount = 0, total = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // Orange-biased: R significantly > G > B
      if (r > 150 && r > g * 1.15 && g > b * 1.1) orangeCount++;
      total++;
    }

    return orangeCount / total > 0.35;
  }

  function measureContrast(imageData) {
    const data = imageData.data;
    let minV = 255, maxV = 0;

    for (let i = 0; i < data.length; i += 4) {
      const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    return (maxV - minV) / 255;
  }

  function predict(imageData) {
    const sky = analyzeSkyVisibility(imageData);
    const hazeDetected = detectHaze(imageData);
    const dark = detectDarkness(imageData);
    const dust = detectDustStorm(imageData);
    const contrast = measureContrast(imageData);

    let adjustment = 0;
    const flags = [];

    // Clear sky visibility bonus
    if (sky.skyVisible && sky.skyScore > 0.65) {
      adjustment -= 15;
      flags.push('Clear sky detected');
    }

    // Haze penalty
    if (hazeDetected) {
      adjustment += 35;
      flags.push('Haze detected');
    }

    // Darkness handling (night shots unreliable - slight penalty)
    if (dark) {
      adjustment += 10;
      flags.push('Low-light image');
    }

    // Dust storm  
    if (dust) {
      adjustment += 80;
      flags.push('Dust storm / smoke');
    }

    // Low contrast → pollution obscuring details
    if (contrast < 0.3) {
      adjustment += 25;
      flags.push('Low contrast (reduced visibility)');
    } else if (contrast > 0.7) {
      adjustment -= 10;
      flags.push('High contrast (clear scene)');
    }

    return {
      model: 'Rule-Based',
      adjustment: Math.round(adjustment),
      flags,
      analysis: {
        skyScore: sky.skyScore.toFixed(3),
        hazeDetected,
        darkScene: dark,
        dustStorm: dust,
        contrast: contrast.toFixed(3),
      },
    };
  }

  return { predict };
})();

window.RuleBasedModel = RuleBasedModel;
