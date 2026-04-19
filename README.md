# AuraAir | Atmospheric Precision 🌍🌬️

AuraAir is a comprehensive web application designed to predict and monitor the Air Quality Index (AQI) in real-time. It combines live atmospheric data from leading climate APIs with cutting-edge AI image analysis to give users extensive insights into air quality anywhere in the world.

## 🚀 Features & Functions

The application is structured into three primary pages:

### 1. Dashboard (Real-Time Monitoring)
- **Live AQI Gauge:** Displays the Air Quality Index for a selected city or the user's current location, dynamically colored according to safety thresholds (Good, Moderate, Unhealthy, etc.).
- **Pollutant Breakdown:** Detailed metrics for major pollutants (PM2.5, PM10, O3, NO2, SO2, CO).
- **Weather Metrics:** Real-time data including Temperature, Humidity, Wind Speed, Pressure, and Dew Point.
- **Health Guide:** Contextual health and safety advice based on the current AQI level.
- **Geolocation:** Quickly lookup AQI using native browser geolocation.

### 2. World Cities
- **Global Coverage Grid:** A multi-city tracker for major cities globally (e.g., Delhi, London, Tokyo, New York).
- **Quick Filters:** Filter the list of cities based on current status (Good, Moderate, Unhealthy).
- **Add City:** Functionality to search and add any world city to the dashboard dynamically.

### 3. Image Predictor (AI Vision Engine)
- **Image-to-AQI:** Allows users to upload or drag-and-drop a sky or cityscape photo to estimate the AQI.
- **Visual Analysis:** Analyzes the image for metrics like Brightness, Saturation, Haze Index, and Clarity Score.
- **Cross-Reference:** Users can cross-reference the AI’s visual prediction against actual real-time API data for a specific city. 

---

## 🧠 Models Used

The project relies on a hybrid AI architecture, found within the `js/ml/` and `js/predictions/` directories. Here is the breakdown:

1. **Machine Learning (ML) Model (`ml_model.js`)**
   - **How it works:** Relies on superficial image characteristics like brightness and saturation. Dimmer, desaturated, or heavily tinted skies often correlate with higher particulate matter.
2. **Deep Learning (DL) Model (`cnn_model.js`, `dl_model.js`)**
   - **How it works:** A simulated Convolutional Neural Network (CNN) logic that analyzes deeper structural features in the image, such as constructing color histograms and computing a Haze Index.
3. **Sequence/Time-Series Model (`lstm_model.js`)**
   - **How it works:** While primarily image-focused, Long Short-Term Memory (LSTM) models are typically structured to handle sequential data (e.g., forecasting AQI based on past historical weather data).
4. **Rule-Based Model (`rule_based.js`)**
   - **How it works:** Acts as a heuristic safety net. Provides baseline estimates formulated on well-known atmospheric and visual rules if advanced models fail or lack confidence.
5. **Ensemble Model (`ensemble_model.js`)**
   - **How it works:** Acts as the central brain. It takes the individual predictions from the ML, DL, and Rule-Based models, weights them based on confidence, and synthesizes a final, highly accurate overall AQI Prediction. 

---

## ⚙️ How It Works

### Frontend Architecture
AuraAir is built completely with vanilla HTML5, CSS3, and JavaScript, ensuring a perfectly lightweight, lightning-fast application footprint. No heavy frameworks (React/Vue/Angular) are used. 

### Data Flow & APIs
The application leverages multiple Air Quality and Weather data providers through a smart fallback chain managed in `js/api/openweathermap.js`:
- **Open-Meteo:** Acts as the robust, always-available free fallback for weather and fundamental AQI data.
- **WAQI (World Air Quality Index):** Provides advanced coverage (especially in regions like India) when a free token is provided.
- **OpenWeatherMap:** Bolsters geolocation and detailed pollution data.

Users open the **API Settings** modal to add their own WAQI token or OWM key to bypass rate limits and improve data accuracy.

### Execution Flow for Image Prediction
1. A user uploads an image. 
2. A hidden HTML5 `<canvas>` object draws the image and extracts pixel Data (`ImageData`).
3. The raw image data is passed to `window.EnsembleModel.predict(imageData)`.
4. Visual statistics (haze, brightness) are isolated.
5. The model outputs an object containing the expected AQI, health advice, and confidence scores.
6. The Javascript updates the UI’s dynamic gauges and layout bars using CSS transitions.
