/**
 * Image Processing - Canvas API preprocessing & feature extraction
 * Handles image normalization for CNN (224x224 input)
 */
const ImageProcessor = (() => {
  const TARGET_SIZE = 224;

  /**
   * Load an image file and return a canvas with the image drawn
   */
  function loadImageToCanvas(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = TARGET_SIZE;
        canvas.height = TARGET_SIZE;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, TARGET_SIZE, TARGET_SIZE);
        URL.revokeObjectURL(url);
        resolve({ canvas, ctx, img });
      };
      img.onerror = reject;
      img.src = url;
    });
  }

  /**
   * Load from an HTMLImageElement or video frame
   */
  function elementToCanvas(element) {
    const canvas = document.createElement('canvas');
    canvas.width = TARGET_SIZE;
    canvas.height = TARGET_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(element, 0, 0, TARGET_SIZE, TARGET_SIZE);
    return { canvas, ctx };
  }

  /**
   * Get ImageData from canvas (normalized pixel array)
   */
  function getImageData(canvas) {
    const ctx = canvas.getContext('2d');
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  /**
   * Normalize pixel values: mean subtraction (ImageNet-like)
   * Returns Float32Array of shape [1, 224, 224, 3]
   */
  function normalizeForCNN(imageData) {
    const { data, width, height } = imageData;
    const normalized = new Float32Array(width * height * 3);
    const mean = [0.485, 0.456, 0.406];
    const std  = [0.229, 0.224, 0.225];

    let idx = 0;
    for (let i = 0; i < data.length; i += 4) {
      normalized[idx++] = (data[i]     / 255 - mean[0]) / std[0];
      normalized[idx++] = (data[i + 1] / 255 - mean[1]) / std[1];
      normalized[idx++] = (data[i + 2] / 255 - mean[2]) / std[2];
    }

    return normalized;
  }

  /**
   * Extract statistical features for LSTM input
   * Returns array of features useful for time-series data
   */
  function extractTimeSeriesFeatures(imageData) {
    const data = imageData.data;
    let sumR = 0, sumG = 0, sumB = 0, sumL = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      sumR += data[i];
      sumG += data[i + 1];
      sumB += data[i + 2];
      sumL += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count++;
    }

    const avgL = sumL / count;
    return {
      red_channel:   sumR / count / 255,
      green_channel: sumG / count / 255,
      blue_channel:  sumB / count / 255,
      luminance:     avgL / 255,
    };
  }

  /**
   * Resize and preprocess video frame for webcam
   */
  function processVideoFrame(videoElement) {
    const { canvas, ctx } = elementToCanvas(videoElement);
    const imageData = getImageData(canvas);
    return { canvas, imageData };
  }

  return {
    TARGET_SIZE,
    loadImageToCanvas,
    elementToCanvas,
    getImageData,
    normalizeForCNN,
    extractTimeSeriesFeatures,
    processVideoFrame,
  };
})();

window.ImageProcessor = ImageProcessor;
