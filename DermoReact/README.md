# DermoReact: AI-Powered Dermatological Assistant

DermoReact is a full-stack, AI-powered web platform designed to assist in the preliminary analysis, tracking, and educational understanding of dermatological conditions. It leverages a deep learning model to classify skin lesions, provides interpretability via Grad-CAM heatmaps, and offers a comprehensive suite of clinical tools including a Holistic Risk Profile and printable patient reports.

**Disclaimer:** *This application is for educational and research purposes only and does not provide clinical diagnoses. Always consult a certified dermatologist.*

---

## 🚀 Features & Modules

### 1. 🤖 AI Disease Classification (Core Engine)
- **Deep Learning Model**: Utilizes a custom-trained Keras/TensorFlow CNN (`cifar_model.h5`) capable of identifying 7 distinct skin conditions (e.g., Melanoma, Basal Cell Carcinoma, Benign Keratosis).
- **Grad-CAM Localization**: Enhances interpretability by generating visual heatmaps indicating which parts of the lesion the AI focused on to make its prediction.
- **Immediate Diagnostics**: Returns AI confidence scores alongside general medical advice, symptom descriptions, and common treatments pulled from a backend medical knowledge base.

### 2. ⚖️ Lesion Comparison Engine
- Allows users to upload two images (e.g., past vs. present) for side-by-side analysis.
- Computes pixel-level deltas for Redness, Intensity, and Contrast, alongside AI predictions for both images, to generate a similarity score and change analysis.

### 3. 📈 Holistic Risk Profile 
- A comprehensive, dynamic screening tool that calculates long-term dermatological risk.
- **Weighted Factors**: Users input data such as Age, Fitzpatrick Skin Type, Daily Sun Exposure, Family History, Immunostatus, Lifetime Sunburns, and Protective Clothing habits.
- **AI Integration**: The algorithm factors in the active AI prediction confidence to adjust the patient's final risk score (0-100).

### 4. 🖨️ Advanced Clinical Tools
- **PDF Report Generation**: Compiles the patient's demographic data, AI diagnosis, heatmaps, recommended medications (custom-tailored to the detection), and prevention strategies into a clean, print-ready document.

### 5. 📚 Integrated Medical Encyclopedia
- A built-in "Help" module featuring complete reference guides for all 7 detectable skin conditions, detailing symptoms, malignancy status, and standard of care.

### 6. 🔐 Authentication & Security
- **Firebase Integration**: Secure user onboarding via Google Sign-In.
- **User Persistence**: Profile data is carried throughout the session to personalize clinical reports.

### 7. 📬 Direct Support Integration
- Secure, functional contact form allowing users to send feedback directly to the engineering team.
- **Backend Dispatch**: Form submissions trigger a `POST` request to the backend, which dispatches an email using `smtplib` without requiring the user to open a local desktop client.

---

## 🛠️ Technology Stack

### Frontend (User Interface)
- **Framework**: React 19 + Vite
- **Styling**: Tailwind CSS (Leveraging Glassmorphism, animations, and dynamic gradients for a premium UX)
- **Icons**: Heroicons
- **Routing & State**: React Hooks context management 

### Backend (API Engine)
- **Framework**: FastAPI (Python 3.9+)
- **Machine Learning**: TensorFlow / Keras, NumPy, Pillow (PIL)
- **Data Manipulation**: Pandas
- **Integration**: `smtplib` for email dispatch, `io`/`base64` for image conversion.

---

## 🏗️ System Architecture

The project consists of two distinct web services:
1. **The React Client (`frontend/`)**: Renders the UI, manages user state, handles webcam/file uploads, and makes RESTful `fetch` calls.
2. **The Python Server (`backend/`)**: Receives encoded image data via `UploadFile`, runs inference against the TensorFlow '.h5' model, generates Grad-CAM overlays, evaluates symptom trees, and returns consolidated JSON responses.

---

## 🌐 Deployment & Hosting Readiness

The repository is built for distinct deployment pipelines:
- **Backend (`requirements.txt`, `runtime.txt`)**: Production-ready for PaaS services like Render or Railway. Exposes endpoints via `uvicorn /api/*`.
- **Frontend (`package.json`, `vite.config.js`)**: Production-ready for Vercel. Configured with a `VITE_API_URL` environment variable for seamless scaling from Localhost proxy to Live Server fetching.

---

## 👨‍💻 Development Team

- **Lead ML & Backend**: Ashwineuma K R
- **Frontend & UI/UX**: Thenmalar S
