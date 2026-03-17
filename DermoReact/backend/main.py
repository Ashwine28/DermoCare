import sys
import os

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import io
import base64
from PIL import Image
import numpy as np
import tensorflow as tf

# Import functions from the original app (which we'll copy into utils.py)
try:
    from utils import (
        load_keras_model, 
        predict_and_explain, 
        make_gradcam_heatmap, 
        get_preliminary_diagnostics, 
        get_disease_formulations, 
        decode_labels,
        compare_lesion_images
    )
except ImportError as e:
    print(f"Warning: Could not import utils: {e}")

app = FastAPI(title="DermoReact API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variables
model = None
LABELS = []

@app.on_event("startup")
def load_resources():
    global model, LABELS
    try:
        model = load_keras_model("cifar_model.h5")
        LABELS = decode_labels(7, "labels.json")
        print("Model and labels loaded successfully.")
    except Exception as e:
        print(f"Error loading model or labels on startup: {e}")

@app.post("/api/predict")
async def predict(file: UploadFile = File(...)):
    global model, LABELS
    if not model:
        raise HTTPException(status_code=500, detail="Model is not loaded")
    
    contents = await file.read()
    try:
        img_pil = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid image file")

    # Predict
    preds, top_idx = predict_and_explain(model, img_pil, top_k=3)
    
    # Generate Heatmap
    try:
        heatmap_arr = make_gradcam_heatmap(model, img_pil, class_idx=top_idx[0])
        # Convert heatmap to base64
        heatmap_pil = Image.fromarray(heatmap_arr)
        buffered = io.BytesIO()
        heatmap_pil.save(buffered, format="PNG")
        heatmap_b64 = base64.b64encode(buffered.getvalue()).decode("utf-8")
        heatmap_uri = f"data:image/png;base64,{heatmap_b64}"
    except Exception as e:
        print(f"Error generating heatmap: {e}")
        heatmap_uri = None

    # Get diagnostics and formulations
    top_pred_name = LABELS[top_idx[0]] if top_idx[0] < len(LABELS) else f"Class_{top_idx[0]}"
    diagnostics = get_preliminary_diagnostics(top_pred_name)
    creams_df, tablets_df, severity = get_disease_formulations(top_pred_name)
    
    results = []
    for i in top_idx:
        label = LABELS[i] if i < len(LABELS) else f"Class_{i}"
        confidence = float(preds[i])
        results.append({
            "label": label,
            "confidence": confidence
        })
    
    return JSONResponse({
        "predictions": results,
        "heatmap_base64": heatmap_uri,
        "diagnostics": diagnostics,
        "formulations": {
            "severity": severity,
            "creams": creams_df.to_dict(orient="records") if creams_df is not None else [],
            "tablets": tablets_df.to_dict(orient="records") if tablets_df is not None else []
        }
    })

@app.post("/api/compare")
async def compare_images(file1: UploadFile = File(...), file2: UploadFile = File(...)):
    global model, LABELS
    if not model:
        raise HTTPException(status_code=500, detail="Model is not loaded")

    contents_a = await file1.read()
    contents_b = await file2.read()
    try:
        img_a = Image.open(io.BytesIO(contents_a)).convert("RGB")
        img_b = Image.open(io.BytesIO(contents_b)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid image file(s)")
        
    # Get predictions for both images
    preds_a, top_idx_a = predict_and_explain(model, img_a, top_k=1)
    label_a = LABELS[top_idx_a[0]] if top_idx_a[0] < len(LABELS) else f"Class_{top_idx_a[0]}"
    
    preds_b, top_idx_b = predict_and_explain(model, img_b, top_k=1)
    label_b = LABELS[top_idx_b[0]] if top_idx_b[0] < len(LABELS) else f"Class_{top_idx_b[0]}"

    results = compare_lesion_images(img_a, img_b)
    
    # Calculate a mock similarity score based on the deltas
    delta_total = abs(results["delta_intensity"]) + abs(results["delta_redness"]) + abs(results["delta_contrast"])
    similarity = float(max(0.0, 1.0 - (delta_total * 3)))

    return JSONResponse({
        "model_1": {"prediction": label_a},
        "model_2": {"prediction": label_b},
        "similarity_score": similarity,
        "analysis": results["diagnosis"],
        "detailed_comparison": results
    })

@app.get("/api/health")
def health_check():
    return {"status": "ok"}

from pydantic import BaseModel
import smtplib
from email.mime.text import MIMEText

class ContactRequest(BaseModel):
    name: str
    email: str
    message: str

@app.post("/api/contact")
async def contact(request: ContactRequest):
    smtp_email = os.environ.get("SMTP_EMAIL")
    smtp_password = os.environ.get("SMTP_PASSWORD")
    target_email = "ashwineuma.bt22@bitsathy.ac.in"
    
    msg_content = f"Name: {request.name}\nEmail: {request.email}\n\nMessage:\n{request.message}"
    
    if not smtp_email or not smtp_password:
        print("\n" + "="*50)
        print("MOCK EMAIL SEND (Missing SMTP_EMAIL or SMTP_PASSWORD env vars)")
        print(f"To: {target_email}")
        print(msg_content)
        print("="*50 + "\n")
        return {"status": "success", "message": "Email logged to console (configure SMTP to send really).", "mocked": True}
        
    try:
        msg = MIMEText(msg_content)
        msg['Subject'] = f"DermoReact Support Request - {request.name}"
        msg['From'] = smtp_email
        msg['To'] = target_email

        server = smtplib.SMTP('smtp.gmail.com', 587)
        server.starttls()
        server.login(smtp_email, smtp_password)
        server.send_message(msg)
        server.quit()
        return {"status": "success", "message": "Email sent successfully"}
    except Exception as e:
        print(f"Error sending email: {e}")
        raise HTTPException(status_code=500, detail=str(e))
