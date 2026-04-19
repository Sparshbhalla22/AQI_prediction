/**
 * Webcam Module - Real-time camera feed processing
 */
const WebcamModule = (() => {
  let stream = null;
  let captureInterval = null;
  let isActive = false;
  const CAPTURE_INTERVAL_MS = 5000;

  async function start(videoEl, onPrediction) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720, facingMode: 'environment' },
      });
      videoEl.srcObject = stream;
      await videoEl.play();
      isActive = true;

      // Start periodic capture & predict
      captureInterval = setInterval(() => {
        if (!isActive) return;
        const { imageData } = window.ImageProcessor.processVideoFrame(videoEl);
        const result = window.EnsembleModel.predict(imageData);
        if (onPrediction) onPrediction(result);
      }, CAPTURE_INTERVAL_MS);

      return true;
    } catch (err) {
      console.error('Webcam error:', err);
      return false;
    }
  }

  function stop(videoEl) {
    isActive = false;
    if (captureInterval) { clearInterval(captureInterval); captureInterval = null; }
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    if (videoEl) { videoEl.srcObject = null; }
  }

  function captureFrame(videoEl) {
    const { imageData } = window.ImageProcessor.processVideoFrame(videoEl);
    return window.EnsembleModel.predict(imageData);
  }

  function isRunning() { return isActive; }

  return { start, stop, captureFrame, isRunning };
})();

window.WebcamModule = WebcamModule;
