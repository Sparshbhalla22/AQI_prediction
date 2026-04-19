/**
 * Deep Learning Model Simulation
 * Color histogram & RGB channel analysis for haze detection
 */
const DLModel = (() => {
  /**
   * Build a simplified color histogram (16 bins per channel)
   */
  function buildHistogram(imageData) {
    const BINS = 16;
    const r_hist = new Array(BINS).fill(0);
    const g_hist = new Array(BINS).fill(0);
    const b_hist = new Array(BINS).fill(0);
    const data = imageData.data;
    const count = data.length / 4;

    for (let i = 0; i < data.length; i += 4) {
      const ri = Math.floor(data[i] / 256 * BINS);
      const gi = Math.floor(data[i + 1] / 256 * BINS);
      const bi = Math.floor(data[i + 2] / 256 * BINS);
      r_hist[Math.min(ri, BINS - 1)]++;
      g_hist[Math.min(gi, BINS - 1)]++;
      b_hist[Math.min(bi, BINS - 1)]++;
    }

    // Normalize
    r_hist.forEach((_, i) => { r_hist[i] /= count; g_hist[i] /= count; b_hist[i] /= count; });

    return { r_hist, g_hist, b_hist };
  }

  /**
   * Analyze RGB channels for haze signature
   * Haze: elevated R and G with reduced B separation, mid-range dominance
   */
  function analyzeChannels(imageData) {
    const data = imageData.data;
    let sumR = 0, sumG = 0, sumB = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      sumR += data[i];
      sumG += data[i + 1];
      sumB += data[i + 2];
      count++;
    }

    const avgR = sumR / count;
    const avgG = sumG / count;
    const avgB = sumB / count;

    // Haze index: high when R ≈ G ≈ B (grey wash) and values are mid-range
    const channelSpread = Math.abs(avgR - avgG) + Math.abs(avgG - avgB) + Math.abs(avgR - avgB);
    const midnessFactor = 1 - Math.abs((avgR + avgG + avgB) / 3 - 128) / 128;
    const hazeIndex = midnessFactor * (1 - channelSpread / 255);

    return { avgR, avgG, avgB, hazeIndex, channelSpread };
  }

  /**
   * Simulate CNN feature extraction: look at high-frequency patterns
   * Hazy images tend to have reduced spatial frequency (blurry)
   */
  function estimateClarity(imageData, width) {
    const data = imageData.data;
    let edgeSum = 0;
    let sampleCount = 0;

    // Sample pixels and compute rough local contrast (edge proxy)
    for (let i = 4; i < data.length - 4; i += 16) {
      const curr = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const prev = 0.299 * data[i - 4] + 0.587 * data[i - 3] + 0.114 * data[i - 2];
      edgeSum += Math.abs(curr - prev);
      sampleCount++;
    }

    const avgEdge = edgeSum / sampleCount;
    // Normalize: low edge → hazy, high edge → clear
    const clarityScore = Math.min(1, avgEdge / 30);
    return clarityScore;
  }

  function predict(imageData, width = 224) {
    const hist = buildHistogram(imageData);
    const channels = analyzeChannels(imageData);
    const clarity = estimateClarity(imageData, width);

    // Compute haze intensity (0=clear, 1=very hazy)
    const hazeIntensity = (channels.hazeIndex * 0.4 + (1 - clarity) * 0.6);

    // Map to AQI
    const rawAQI = hazeIntensity * 420 + 8;
    const aqi = Math.round(Math.min(Math.max(rawAQI, 5), 500));

    return {
      model: 'DL',
      aqi,
      hazeIndex: channels.hazeIndex.toFixed(3),
      clarity: clarity.toFixed(3),
      channelAvg: {
        r: Math.round(channels.avgR),
        g: Math.round(channels.avgG),
        b: Math.round(channels.avgB),
      },
      confidence: computeConfidence(hazeIntensity, clarity),
      label: getAQILabel(aqi),
    };
  }

  function computeConfidence(hazeIntensity, clarity) {
    // More confident at extremes (very clear or very hazy)
    const extremeness = Math.abs(hazeIntensity - 0.5) * 2;
    return Math.min(0.97, 0.55 + extremeness * 0.4);
  }

  return { predict };
})();

window.DLModel = DLModel;
