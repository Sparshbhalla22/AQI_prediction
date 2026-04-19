/**
 * Ensemble Model
 * Combines ML (40%) + DL (60%) predictions with confidence scoring
 */
const EnsembleModel = (() => {
  function predict(imageData, width = 224) {
    const mlResult = window.MLModel.predict(imageData);
    const dlResult = window.DLModel.predict(imageData, width);
    const ruleResult = window.RuleBasedModel.predict(imageData);

    // Weighted average: 40% ML, 60% DL
    const baseAQI = 0.40 * mlResult.aqi + 0.60 * dlResult.aqi;

    // Apply rule-based adjustment (domain-specific delta)
    const adjustment = ruleResult.adjustment;
    const ensembleAQI = Math.round(Math.min(Math.max(baseAQI + adjustment, 5), 500));

    // Confidence: weighted geometric mean
    const confidence = Math.pow(
      Math.pow(mlResult.confidence, 0.4) *
      Math.pow(dlResult.confidence, 0.6),
      1
    );

    const label = getAQILabel(ensembleAQI);

    return {
      model: 'Ensemble',
      aqi: ensembleAQI,
      components: {
        ml: { aqi: mlResult.aqi, confidence: mlResult.confidence },
        dl: { aqi: dlResult.aqi, confidence: dlResult.confidence },
        rule: { adjustment: ruleResult.adjustment, flags: ruleResult.flags },
      },
      confidence: parseFloat(confidence.toFixed(3)),
      confidencePercent: Math.round(confidence * 100),
      label,
      healthAdvice: getHealthAdvice(ensembleAQI),
    };
  }

  return { predict };
})();

window.EnsembleModel = EnsembleModel;
