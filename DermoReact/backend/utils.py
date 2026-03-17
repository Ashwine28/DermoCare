class StreamlitMock:
    class SessionState(dict):
        def __getattr__(self, name):
            return self.get(name, None)
        def __setattr__(self, name, value):
            self[name] = value

    session_state = SessionState()
    
    # Context manager support
    def __enter__(self):
        return self
        
    def __exit__(self, exc_type, exc_val, exc_tb):
        pass

    def __getattr__(self, name):
        if name == 'session_state':
            return self.session_state
        if name == 'sidebar':
            return self
        
        def mock_func(*args, **kwargs):
            if name == 'columns':
                count = args[0] if args else 1
                if isinstance(count, (list, tuple)):
                    count = len(count)
                return [StreamlitMock() for _ in range(int(count))]
            return self

        # If accessed as a property instead of a method (e.g. st.write), return a callable mock
        mock_func.__getattr__ = lambda *a, **kw: mock_func
        mock_func.__getitem__ = lambda *a, **kw: mock_func
        mock_func.__enter__ = lambda *a, **kw: mock_func
        mock_func.__exit__ = lambda *a, **kw: None
        return mock_func
        
    def __getitem__(self, key):
        return self

st = StreamlitMock()

class ComponentsMock:
    def __getattr__(self, name):
        return lambda *args, **kwargs: None

components = ComponentsMock()
from PIL import Image, ImageOps
import numpy as np
import tensorflow as tf
from tensorflow.keras.models import load_model
from tensorflow.keras.layers import Conv2D
import io
import json
import os
import base64
import tempfile
import re
import warnings
import textwrap
from contextlib import redirect_stderr
from io import StringIO
import sqlite3
import pandas as pd
import matplotlib.pyplot as plt
import plotly.graph_objects as go

# Suppress TensorFlow warnings about unknown custom layers
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'
warnings.filterwarnings('ignore', category=UserWarning)
tf.get_logger().setLevel('ERROR')

st.set_page_config(page_title="AI Dermatological Diagnosis Tool", layout="wide", initial_sidebar_state="expanded")

model = None

# ---------------------------
# Helper functions (UNCHANGED)
# ---------------------------

def load_keras_model(path="cifar_model.h5"):
    if not os.path.exists(path):
        st.error(f"Model file not found at {path}. Please upload or place your .h5 model at that path.")
        raise FileNotFoundError(path)
    
    custom_objects = {}
    
    try:
        from compat import get_fallbacks_for_unknown_layer
        cast_fallback = get_fallbacks_for_unknown_layer("Custom>CastToFloat32")
        custom_objects.update(cast_fallback)
    except Exception:
        pass
    
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        old_level = tf.get_logger().level
        tf.get_logger().setLevel('ERROR')
        f = StringIO()
        try:
            with redirect_stderr(f):
                if custom_objects:
                    model = load_model(path, custom_objects=custom_objects)
                else:
                    model = load_model(path)
            tf.get_logger().setLevel(old_level)
            return model
        except Exception as e:
            tf.get_logger().setLevel(old_level)
            msg = str(e)
            m = re.search(r"Unknown layer: '([^']+)'", msg)
            if m:
                unknown_name = m.group(1)
                try:
                    from compat import get_fallbacks_for_unknown_layer
                    keys = get_fallbacks_for_unknown_layer(unknown_name)
                except Exception:
                    raise
                custom_objects.update(keys)
                try:
                    with warnings.catch_warnings():
                        warnings.simplefilter("ignore")
                        old_level = tf.get_logger().level
                        tf.get_logger().setLevel('ERROR')
                        f = StringIO()
                        with redirect_stderr(f):
                            model = load_model(path, custom_objects=custom_objects)
                        tf.get_logger().setLevel(old_level)
                        try:
                            st.session_state['compat_fallback_used'] = True
                            st.session_state['compat_fallback_name'] = unknown_name
                        except Exception:
                            pass
                        return model
                except Exception as ee:
                    tf.get_logger().setLevel(old_level)
                    st.error(f"Fallback load also failed: {ee}")
                    raise
            raise


def find_last_conv_layer(model):
    for layer in reversed(model.layers):
        if isinstance(layer, Conv2D) or 'conv' in layer.name.lower():
            return layer.name
    raise ValueError("No convolutional layer found in the model. Grad-CAM requires at least one conv layer.")


def preprocess_pil(img: Image.Image, target_size, channels_first=False):
    if img.mode != "RGB":
        img = img.convert("RGB")
    try:
        resample_filter = Image.Resampling.LANCZOS
    except Exception:
        resample_filter = getattr(Image, 'LANCZOS', getattr(Image, 'ANTIALIAS', None))
    if resample_filter is not None:
        img = ImageOps.fit(img, target_size, method=resample_filter)
    else:
        img = ImageOps.fit(img, target_size)
    arr = np.array(img).astype(np.float32) / 255.0
    if channels_first:
        arr = np.transpose(arr, (2,0,1))
    arr = np.expand_dims(arr, axis=0)
    return arr


def get_model_input_size(model):
    input_shape = model.input_shape
    if input_shape is None:
        raise ValueError("Model input shape is None")
    if len(input_shape) == 4:
        if input_shape[1] is None:
            h = w = 224
            c = 3
            channels_first = False
        elif input_shape[1] == 3:
            channels_first = True
            c = input_shape[1]
            h = input_shape[2]
            w = input_shape[3]
        else:
            channels_first = False
            h = input_shape[1]
            w = input_shape[2]
    else:
        h = w = 224
        channels_first = False
    if h is None or w is None:
        h = w = 224
    return (int(h), int(w)), channels_first


def decode_labels(num_classes, labels_path="labels.json"):
    candidates = [labels_path]
    if os.path.basename(labels_path).lower() == 'labels.json':
        candidates.append(os.path.join(os.path.dirname(labels_path) or '.', 'lables.json'))
    for p in candidates:
        if os.path.exists(p):
            try:
                with open(p, 'r') as f:
                    labels = json.load(f)
                if isinstance(labels, list) and len(labels) == num_classes:
                    return labels
            except Exception:
                continue
    return [f"class_{i}" for i in range(num_classes)]


def get_preliminary_diagnostics(disease_name):
    """Returns unique, disease-specific diagnostic information for each of the 7 skin conditions."""
    # Normalize disease name for case-insensitive matching
    disease_name_normalized = disease_name.strip()
    
    diagnostics = {
        "Actinic keratoses": {
            "severity": "Pre-cancerous - Requires Monitoring",
            "description": "Actinic keratoses (AKs) are rough, scaly patches that develop on sun-damaged skin over many years. These lesions are considered precancerous because approximately 5-10% can progress to squamous cell carcinoma if left untreated. They typically appear on areas frequently exposed to UV radiation such as the face, scalp, ears, hands, and forearms.",
            "symptoms": [
                "Rough, sandpaper-like texture when touched",
                "Flat or slightly raised patches (1-3 cm diameter)",
                "Pink, red, brown, or flesh-colored appearance",
                "May feel tender or itchy in some cases",
                "Multiple lesions often present simultaneously",
                "Commonly found on face, scalp, ears, and hands"
            ],
            "medical_advice": "Schedule a dermatology appointment within 2-4 weeks for a professional evaluation. Depending on the lesion's progression, your doctor may recommend cryotherapy, topical 5-Fluorouracil, or photodynamic therapy to safely remove the precancerous cells.",
            "prevention": "Begin daily use of a broad-spectrum SPF 30+ sunscreen, reapplying every two hours when outdoors. Wear protective clothing and wide-brimmed hats to minimize UV exposure, and conduct regular full-body skin examinations every 6-12 months.",
            "urgency": "Moderate Priority - Schedule appointment within 2-4 weeks"
        },
        "Basal cell carcinoma": {
            "severity": "Malignant - Non-Metastatic Skin Cancer",
            "description": "Basal cell carcinoma (BCC) is the most common form of skin cancer, accounting for approximately 80% of all skin cancers. While it rarely metastasizes, it can cause significant local tissue destruction if untreated. BCC typically grows slowly and appears most commonly on sun-exposed areas, particularly the face and neck. Early treatment has a 95%+ cure rate.",
            "symptoms": [
                "Pearly, translucent, or waxy bump with visible blood vessels",
                "Flat, flesh-colored or brown scar-like lesion",
                "Bleeding or scabbing sore that heals and returns repeatedly",
                "Raised border with central indentation (ulceration)",
                "Pink growth with slightly elevated, rolled edges",
                "Most common on face, ears, neck, scalp, and shoulders"
            ],
            "medical_advice": "URGENT: Schedule a dermatology consultation within 1-2 weeks. Do not delay treatment, as early intervention prevents local tissue destruction. Treatment options include Mohs micrographic surgery, standard excision, cryotherapy, or targeted topical medications based on the tumor's specific subtype.",
            "prevention": "Strictly protect the affected area from UV rays, particularly during the healing process. Continue to use broad-spectrum sunscreen daily. Schedule regular follow-up appointments every 6 months for the first 2 years, as individuals with one BCC are at high risk for developing others.",
            "urgency": "High Priority - Consult dermatologist within 1-2 weeks"
        },
        "Benign keratosis-like lesions": {
            "severity": "Benign - Non-Cancerous Growth",
            "description": "Benign keratosis-like lesions (seborrheic keratoses) are extremely common, non-cancerous skin growths that typically appear in middle-aged and older adults. These lesions are completely harmless and do not require treatment unless they become irritated or cosmetically bothersome. They are often mistaken for warts or moles but have a characteristic 'stuck-on' appearance.",
            "symptoms": [
                "Waxy, scaly, or slightly raised patches with distinct borders",
                "Brown, black, tan, or yellow-brown coloration",
                "Stuck-on or pasted appearance to the skin surface",
                "Rough, velvety, or warty texture",
                "Size ranges from very small to over 2.5 cm",
                "Commonly appear on face, chest, shoulders, and back",
                "May become itchy or irritated if rubbed by clothing"
            ],
            "medical_advice": "No medical treatment is strictly required, as these are harmless growths. However, if the lesion becomes irritated by clothing or is cosmetically bothersome, a dermatologist can easily remove it using cryotherapy (freezing), curettage, or laser therapy.",
            "prevention": "These lesions are largely tied to genetics and natural aging, making direct prevention difficult. Avoid picking or scratching at the growths to prevent irritation and possible secondary bacterial infections. An annual routine skin check-up is sufficient for monitoring.",
            "urgency": "Low Priority - Routine check-up recommended (non-urgent)"
        },
        "Dermatofibroma": {
            "severity": "Benign - Harmless Skin Nodule",
            "description": "Dermatofibroma is a common, benign fibrous skin tumor that typically appears as a firm, raised nodule. These growths are completely harmless and are thought to develop from minor skin trauma such as insect bites or scratches. The characteristic 'dimple sign' (indentation when pinched) helps distinguish it from other lesions. Dermatofibromas are most common on the legs but can appear anywhere.",
            "symptoms": [
                "Firm, raised, button-like nodule (usually 0.5-1.5 cm)",
                "Brown, reddish-brown, or purple-brown coloration",
                "Classic 'dimple sign' - indents when pinched from sides",
                "Slight itching or tenderness in some cases",
                "Most commonly found on legs, especially lower legs",
                "Can also appear on arms, trunk, or other body areas",
                "Usually single, but multiple lesions can occur"
            ],
            "medical_advice": "Treatment is entirely optional since dermatofibromas do not become cancerous. If the nodule causes discomfort when shaving or wearing tight clothing, surgical excision is a definitive option, though it will leave a permanent scar.",
            "prevention": "Because dermatofibromas often trigger from minor skin trauma, promptly treating insect bites, preventing severe scratching, and avoiding minor cuts may help prevent new lesions. Keep your skin adequately moisturized.",
            "urgency": "Low Priority - Routine check-up recommended (non-urgent)"
        },
        "Melanocytic nevi": {
            "severity": "Benign - Monitor for Changes (ABCDE Rule)",
            "description": "Melanocytic nevi (common moles) are benign clusters of melanocytes that appear as pigmented spots on the skin. Most people have 10-40 moles, and the majority are harmless. However, some atypical moles (dysplastic nevi) have a slightly higher risk of developing into melanoma. Regular monitoring using the ABCDE rule is essential for early detection of any concerning changes.",
            "symptoms": [
                "Round or oval-shaped with well-defined borders",
                "Uniform color throughout (brown, tan, black, or skin-colored)",
                "Smooth, even borders (regular moles)",
                "Typically less than 6mm in diameter (size of pencil eraser)",
                "May be flat (junctional), raised (compound), or dome-shaped (intradermal)",
                "Can appear anywhere on the body",
                "May darken during pregnancy or with sun exposure"
            ],
            "medical_advice": "For typical moles, no intervention is needed. If you notice a mole exhibiting rapid growth, bleeding, or color changes, schedule an immediate professional evaluation. Dermatologists can perform mole mapping or excisional biopsies for any suspicious nevi.",
            "prevention": "Perform a monthly self-examination using the ABCDE rule (Asymmetry, Border, Color, Diameter, Evolution). Document your moles with photos to track changes over time, and aggressively protect your skin from intense UV exposure using SPF 30+ sunscreen to minimize the risk of a mole turning dysplastic.",
            "urgency": "Low-Moderate Priority - Routine monitoring with annual professional exam"
        },
        "Melanoma": {
            "severity": "MALIGNANT - High-Risk Skin Cancer - IMMEDIATE ATTENTION REQUIRED",
            "description": "Melanoma is the most dangerous form of skin cancer, capable of spreading (metastasizing) to other organs if not detected and treated early. While it accounts for only about 1% of skin cancers, it causes the majority of skin cancer deaths. Early-stage melanoma has a 98% 5-year survival rate, but this drops significantly if it spreads. Immediate medical attention is critical.",
            "symptoms": [
                "ASYMMETRY: One half doesn't match the other half",
                "BORDER: Irregular, ragged, notched, or blurred edges",
                "COLOR: Multiple colors (brown, black, tan, red, white, blue) in one lesion",
                "DIAMETER: Larger than 6mm (but can be smaller when first detected)",
                "EVOLVING: Changing in size, shape, color, or elevation over weeks/months",
                "New mole appearing after age 30",
                "Itching, bleeding, or ulceration in existing mole",
                "May appear as dark streak under fingernail or toenail"
            ],
            "medical_advice": "EMERGENCY: Act immediately. Schedule a dermatology appointment today, mentioning that an AI screening indicated potential melanoma. Standard medical procedure dictates an urgent wide surgical excision, followed by a sentinel lymph node biopsy depending on tumor depth. Delaying treatment by even a few weeks significantly reduces survival rates.",
            "prevention": "Post-treatment, patients will require rigorous full-body skin examinations every 3-6 months for life. Extreme UV protection is mandatory—avoid all tanning beds and intense midday sun. First-degree family members should also undergo immediate full-body screenings and consider genetic counseling due to the hereditary nature of some melanomas.",
            "urgency": "URGENT - Consult dermatologist IMMEDIATELY (within 1-3 days)"
        },
        "Vascular lesions": {
            "severity": "Benign - Blood Vessel Abnormalities",
            "description": "Vascular lesions are benign growths or malformations involving blood vessels in the skin. This category includes various types such as hemangiomas (strawberry marks), cherry angiomas, port-wine stains, and spider angiomas. Most are harmless and present from birth or develop during childhood, though some may appear in adulthood. They are typically cosmetic concerns rather than medical problems.",
            "symptoms": [
                "Red, pink, purple, or blue-red coloration",
                "May be flat (macular) or raised (papular/nodular)",
                "Blanches (turns white) when pressed and releases",
                "Can appear anywhere on the body",
                "Size varies from tiny dots to large patches",
                "Cherry angiomas: Small, bright red bumps (common in adults)",
                "Hemangiomas: Raised, bright red lesions (common in infants)",
                "Port-wine stains: Flat, purple-red patches (present at birth)"
            ],
            "medical_advice": "Treatment is optional unless the lesion bleeds frequently or obscures vision (if near the eye in infants). Cosmetic removal is highly effective using pulsed-dye laser therapy, cryotherapy, or surgical excision depending on the depth and size of the vascular malformation.",
            "prevention": "There is no definitive way to prevent vascular anomalies as they are largely determined by genetics or vascular biology. Protect known lesions from friction or trauma to prevent spontaneous bleeding, and maintain standard skin hydration.",
            "urgency": "Low Priority - Routine check-up recommended (non-urgent)"
        }
    }
    
    # Case-insensitive matching with fallback
    for key in diagnostics.keys():
        if disease_name_normalized.lower() == key.lower():
            return diagnostics[key]
    
    # If exact match not found, return default
    return {
        "severity": "Unknown - Requires Professional Evaluation",
        "description": f"Diagnostic information for '{disease_name}' is not available in the system. Please consult a dermatologist for proper evaluation and diagnosis.",
        "symptoms": [
            "Professional medical evaluation required",
            "Consult healthcare provider for accurate diagnosis"
        ],
        "medical_advice": "Do not self-diagnose based on an unrecognized result. Please schedule an immediate appointment with a board-certified dermatologist and present both the clinical imagery and your full medical history for evaluation.",
        "prevention": "Until diagnosed, avoid prolonged sun exposure, refrain from applying harsh chemical exfoliants to the affected area, and monitor the lesion for rapid changes in color, size, or structural symmetry.",
        "urgency": "Consult healthcare provider for proper diagnosis"
    }


def get_disease_formulations(disease_name):
    """Returns unique medicinal formulations (creams and tablets) for each disease based on severity levels."""
    import pandas as pd
    
    # Normalize disease name for case-insensitive matching
    disease_name_normalized = disease_name.strip()
    
    formulations_db = {
        "Actinic keratoses": {
            "mild": {
                "creams": [
                    {"name": "5-Fluorouracil 5% Cream", "active_ingredient": "5-FU 5%", "frequency": "Apply twice daily", "duration": "2-4 weeks", "unique_id": "AK-MILD-CREAM-001"},
                    {"name": "Imiquimod 5% Cream", "active_ingredient": "Imiquimod 5%", "frequency": "Apply 3x per week", "duration": "8-16 weeks", "unique_id": "AK-MILD-CREAM-002"},
                    {"name": "Diclofenac Sodium 3% Gel", "active_ingredient": "Diclofenac 3%", "frequency": "Apply twice daily", "duration": "60-90 days", "unique_id": "AK-MILD-CREAM-003"}
                ],
                "tablets": [
                    {"name": "Nicotinamide 500mg", "dosage": "500mg twice daily", "duration": "12 months", "purpose": "Prevent new AKs", "unique_id": "AK-MILD-TAB-001"},
                    {"name": "Vitamin D3 2000 IU", "dosage": "2000 IU daily", "duration": "Ongoing", "purpose": "Immune support", "unique_id": "AK-MILD-TAB-002"}
                ]
            },
            "moderate": {
                "creams": [
                    {"name": "5-Fluorouracil 5% Cream + Tretinoin 0.05%", "active_ingredient": "5-FU 5% + Tretinoin", "frequency": "Apply at night", "duration": "3-6 weeks", "unique_id": "AK-MOD-CREAM-001"},
                    {"name": "Ingenol Mebutate 0.015% Gel", "active_ingredient": "Ingenol Mebutate", "frequency": "Single application", "duration": "2-3 days treatment", "unique_id": "AK-MOD-CREAM-002"},
                    {"name": "Photodynamic Therapy (ALA) Cream", "active_ingredient": "Aminolevulinic acid", "frequency": "As directed by physician", "duration": "1-2 sessions", "unique_id": "AK-MOD-CREAM-003"}
                ],
                "tablets": [
                    {"name": "Acitretin 25mg", "dosage": "25mg daily", "duration": "3-6 months", "purpose": "Reduce AK formation", "unique_id": "AK-MOD-TAB-001"},
                    {"name": "Nicotinamide 500mg + Zinc 25mg", "dosage": "Twice daily", "duration": "12 months", "purpose": "Prevent progression", "unique_id": "AK-MOD-TAB-002"}
                ]
            },
            "severe": {
                "creams": [
                    {"name": "5-Fluorouracil 5% + Hydrocortisone 1%", "active_ingredient": "5-FU 5% + HC 1%", "frequency": "Apply twice daily", "duration": "4-6 weeks", "unique_id": "AK-SEV-CREAM-001"},
                    {"name": "Imiquimod 5% + Tazarotene 0.1%", "active_ingredient": "Imiquimod + Tazarotene", "frequency": "Alternate days", "duration": "12-16 weeks", "unique_id": "AK-SEV-CREAM-002"}
                ],
                "tablets": [
                    {"name": "Acitretin 25-50mg", "dosage": "25-50mg daily", "duration": "6-12 months", "purpose": "Systemic treatment", "unique_id": "AK-SEV-TAB-001"},
                    {"name": "Isotretinoin 10mg", "dosage": "10mg daily", "duration": "6 months", "purpose": "Prevent new lesions", "unique_id": "AK-SEV-TAB-002"}
                ]
            }
        },
        "Basal cell carcinoma": {
            "mild": {
                "creams": [
                    {"name": "Imiquimod 5% Cream", "active_ingredient": "Imiquimod 5%", "frequency": "Apply 5x per week", "duration": "6-12 weeks", "unique_id": "BCC-MILD-CREAM-001"},
                    {"name": "5-Fluorouracil 5% Cream", "active_ingredient": "5-FU 5%", "frequency": "Apply twice daily", "duration": "3-6 weeks", "unique_id": "BCC-MILD-CREAM-002"},
                    {"name": "Ingenol Mebutate 0.05% Gel", "active_ingredient": "Ingenol Mebutate", "frequency": "As directed", "duration": "2-3 days", "unique_id": "BCC-MILD-CREAM-003"}
                ],
                "tablets": [
                    {"name": "Vismodegib 150mg", "dosage": "150mg daily", "duration": "Until progression", "purpose": "Hedgehog pathway inhibitor", "unique_id": "BCC-MILD-TAB-001"},
                    {"name": "Sonidegib 200mg", "dosage": "200mg daily", "duration": "As prescribed", "purpose": "Advanced BCC treatment", "unique_id": "BCC-MILD-TAB-002"}
                ]
            },
            "moderate": {
                "creams": [
                    {"name": "Imiquimod 5% + Tretinoin 0.1%", "active_ingredient": "Imiquimod + Tretinoin", "frequency": "Alternate application", "duration": "8-16 weeks", "unique_id": "BCC-MOD-CREAM-001"},
                    {"name": "5-FU 5% + Calcipotriol 0.005%", "active_ingredient": "5-FU + Calcipotriol", "frequency": "Twice daily", "duration": "4-8 weeks", "unique_id": "BCC-MOD-CREAM-002"}
                ],
                "tablets": [
                    {"name": "Vismodegib 150mg", "dosage": "150mg daily", "duration": "Until progression", "purpose": "Systemic treatment", "unique_id": "BCC-MOD-TAB-001"},
                    {"name": "Cemiplimab Injection", "dosage": "350mg IV every 3 weeks", "duration": "Until progression", "purpose": "Immunotherapy", "unique_id": "BCC-MOD-TAB-002"}
                ]
            },
            "severe": {
                "creams": [
                    {"name": "Post-surgical Imiquimod 5%", "active_ingredient": "Imiquimod 5%", "frequency": "Post-op application", "duration": "6-12 weeks", "unique_id": "BCC-SEV-CREAM-001"}
                ],
                "tablets": [
                    {"name": "Vismodegib 150mg", "dosage": "150mg daily", "duration": "Long-term", "purpose": "Metastatic BCC", "unique_id": "BCC-SEV-TAB-001"},
                    {"name": "Sonidegib 200mg", "dosage": "200mg daily", "duration": "As prescribed", "purpose": "Locally advanced BCC", "unique_id": "BCC-SEV-TAB-002"},
                    {"name": "Cemiplimab 350mg", "dosage": "350mg IV q3w", "duration": "Until progression", "purpose": "Advanced/metastatic", "unique_id": "BCC-SEV-TAB-003"}
                ]
            }
        },
        "Benign keratosis-like lesions": {
            "mild": {
                "creams": [
                    {"name": "Salicylic Acid 17% Solution", "active_ingredient": "Salicylic acid 17%", "frequency": "Apply twice daily", "duration": "2-4 weeks", "unique_id": "BKL-MILD-CREAM-001"},
                    {"name": "Lactic Acid 12% Cream", "active_ingredient": "Lactic acid 12%", "frequency": "Apply daily", "duration": "4-6 weeks", "unique_id": "BKL-MILD-CREAM-002"},
                    {"name": "Urea 40% Cream", "active_ingredient": "Urea 40%", "frequency": "Apply twice daily", "duration": "2-3 weeks", "unique_id": "BKL-MILD-CREAM-003"}
                ],
                "tablets": []
            },
            "moderate": {
                "creams": [
                    {"name": "Tretinoin 0.05% Cream", "active_ingredient": "Tretinoin 0.05%", "frequency": "Apply at night", "duration": "6-12 weeks", "unique_id": "BKL-MOD-CREAM-001"},
                    {"name": "Cryotherapy + Tazarotene 0.1%", "active_ingredient": "Tazarotene 0.1%", "frequency": "Post-cryo application", "duration": "4-8 weeks", "unique_id": "BKL-MOD-CREAM-002"}
                ],
                "tablets": []
            },
            "severe": {
                "creams": [
                    {"name": "Tretinoin 0.1% + Hydroquinone 4%", "active_ingredient": "Tretinoin + Hydroquinone", "frequency": "Apply at night", "duration": "8-12 weeks", "unique_id": "BKL-SEV-CREAM-001"},
                    {"name": "Laser Resurfacing + Tretinoin 0.05%", "active_ingredient": "Tretinoin 0.05%", "frequency": "Post-procedure", "duration": "6-8 weeks", "unique_id": "BKL-SEV-CREAM-002"}
                ],
                "tablets": []
            }
        },
        "Dermatofibroma": {
            "mild": {
                "creams": [
                    {"name": "Triamcinolone Acetonide 0.1% Cream", "active_ingredient": "Triamcinolone 0.1%", "frequency": "Apply twice daily", "duration": "2-4 weeks", "unique_id": "DF-MILD-CREAM-001"},
                    {"name": "Hydrocortisone 1% Cream", "active_ingredient": "Hydrocortisone 1%", "frequency": "Apply daily", "duration": "2-3 weeks", "unique_id": "DF-MILD-CREAM-002"}
                ],
                "tablets": [
                    {"name": "Antihistamine (Cetirizine 10mg)", "dosage": "10mg daily", "duration": "As needed for itching", "purpose": "Relieve pruritus", "unique_id": "DF-MILD-TAB-001"}
                ]
            },
            "moderate": {
                "creams": [
                    {"name": "Clobetasol Propionate 0.05% Cream", "active_ingredient": "Clobetasol 0.05%", "frequency": "Apply twice daily", "duration": "2-4 weeks", "unique_id": "DF-MOD-CREAM-001"},
                    {"name": "Intralesional Triamcinolone 10mg/ml", "active_ingredient": "Triamcinolone injection", "frequency": "Monthly injection", "duration": "1-3 sessions", "unique_id": "DF-MOD-CREAM-002"}
                ],
                "tablets": [
                    {"name": "Antihistamine (Fexofenadine 180mg)", "dosage": "180mg daily", "duration": "As needed", "purpose": "Control itching", "unique_id": "DF-MOD-TAB-001"}
                ]
            },
            "severe": {
                "creams": [
                    {"name": "Post-surgical Mupirocin 2%", "active_ingredient": "Mupirocin 2%", "frequency": "Apply to wound", "duration": "7-10 days", "unique_id": "DF-SEV-CREAM-001"}
                ],
                "tablets": [
                    {"name": "Antibiotic (Cephalexin 500mg)", "dosage": "500mg twice daily", "duration": "7-10 days", "purpose": "Post-surgical prophylaxis", "unique_id": "DF-SEV-TAB-001"}
                ]
            }
        },
        "Melanocytic nevi": {
            "mild": {
                "creams": [
                    {"name": "Hydroquinone 4% Cream", "active_ingredient": "Hydroquinone 4%", "frequency": "Apply twice daily", "duration": "3-6 months", "unique_id": "MN-MILD-CREAM-001"},
                    {"name": "Azelaic Acid 20% Cream", "active_ingredient": "Azelaic acid 20%", "frequency": "Apply twice daily", "duration": "3-6 months", "unique_id": "MN-MILD-CREAM-002"},
                    {"name": "Vitamin C 20% Serum", "active_ingredient": "L-Ascorbic acid 20%", "frequency": "Apply in morning", "duration": "Ongoing", "unique_id": "MN-MILD-CREAM-003"}
                ],
                "tablets": [
                    {"name": "Vitamin D3 2000 IU", "dosage": "2000 IU daily", "duration": "Ongoing", "purpose": "Immune support", "unique_id": "MN-MILD-TAB-001"}
                ]
            },
            "moderate": {
                "creams": [
                    {"name": "Tretinoin 0.05% + Hydroquinone 4%", "active_ingredient": "Tretinoin + Hydroquinone", "frequency": "Apply at night", "duration": "3-6 months", "unique_id": "MN-MOD-CREAM-001"},
                    {"name": "Kojic Acid 2% + Arbutin 2%", "active_ingredient": "Kojic acid + Arbutin", "frequency": "Apply twice daily", "duration": "3-6 months", "unique_id": "MN-MOD-CREAM-002"}
                ],
                "tablets": [
                    {"name": "Tranexamic Acid 250mg", "dosage": "250mg twice daily", "duration": "3-6 months", "purpose": "Reduce pigmentation", "unique_id": "MN-MOD-TAB-001"}
                ]
            },
            "severe": {
                "creams": [
                    {"name": "Triple Combination Cream (Tretinoin + Hydroquinone + Fluocinolone)", "active_ingredient": "Tretinoin 0.05% + HQ 4% + Fluocinolone", "frequency": "Apply at night", "duration": "3-6 months", "unique_id": "MN-SEV-CREAM-001"}
                ],
                "tablets": [
                    {"name": "Tranexamic Acid 500mg", "dosage": "500mg twice daily", "duration": "6 months", "purpose": "Systemic depigmentation", "unique_id": "MN-SEV-TAB-001"}
                ]
            }
        },
        "Melanoma": {
            "mild": {
                "creams": [],
                "tablets": [
                    {"name": "Adjuvant Immunotherapy (Pembrolizumab)", "dosage": "200mg IV every 3 weeks", "duration": "12 months", "purpose": "Stage IIB/IIC adjuvant", "unique_id": "MEL-MILD-TAB-001"},
                    {"name": "Nivolumab 240mg", "dosage": "240mg IV every 2 weeks", "duration": "12 months", "purpose": "Adjuvant treatment", "unique_id": "MEL-MILD-TAB-002"}
                ]
            },
            "moderate": {
                "creams": [],
                "tablets": [
                    {"name": "Pembrolizumab 200mg", "dosage": "200mg IV q3w", "duration": "Until progression", "purpose": "Stage III/IV treatment", "unique_id": "MEL-MOD-TAB-001"},
                    {"name": "Nivolumab + Ipilimumab", "dosage": "Nivo 1mg/kg + Ipi 3mg/kg IV", "duration": "4 cycles then Nivo alone", "purpose": "Advanced melanoma", "unique_id": "MEL-MOD-TAB-002"},
                    {"name": "Dabrafenib + Trametinib", "dosage": "Dabrafenib 150mg BID + Trametinib 2mg daily", "duration": "Until progression", "purpose": "BRAF-mutant melanoma", "unique_id": "MEL-MOD-TAB-003"}
                ]
            },
            "severe": {
                "creams": [],
                "tablets": [
                    {"name": "Pembrolizumab 200mg", "dosage": "200mg IV q3w", "duration": "Until progression", "purpose": "First-line metastatic", "unique_id": "MEL-SEV-TAB-001"},
                    {"name": "Nivolumab + Ipilimumab", "dosage": "Combination therapy", "duration": "As prescribed", "purpose": "High-risk metastatic", "unique_id": "MEL-SEV-TAB-002"},
                    {"name": "T-VEC (Talimogene laherparepvec)", "dosage": "Intralesional injection", "duration": "As prescribed", "purpose": "Injectable immunotherapy", "unique_id": "MEL-SEV-TAB-003"},
                    {"name": "Dabrafenib + Trametinib", "dosage": "Targeted therapy", "duration": "Until progression", "purpose": "BRAF V600 mutation", "unique_id": "MEL-SEV-TAB-004"}
                ]
            }
        },
        "Vascular lesions": {
            "mild": {
                "creams": [
                    {"name": "Timolol 0.5% Gel", "active_ingredient": "Timolol 0.5%", "frequency": "Apply twice daily", "duration": "3-6 months", "unique_id": "VL-MILD-CREAM-001"},
                    {"name": "Propranolol 1% Cream", "active_ingredient": "Propranolol 1%", "frequency": "Apply twice daily", "duration": "3-6 months", "unique_id": "VL-MILD-CREAM-002"}
                ],
                "tablets": [
                    {"name": "Propranolol 2-3mg/kg/day", "dosage": "2-3mg/kg divided BID", "duration": "6-12 months", "purpose": "Infantile hemangioma", "unique_id": "VL-MILD-TAB-001"}
                ]
            },
            "moderate": {
                "creams": [
                    {"name": "Timolol 0.5% + Laser Therapy", "active_ingredient": "Timolol 0.5%", "frequency": "Post-laser application", "duration": "3-6 months", "unique_id": "VL-MOD-CREAM-001"},
                    {"name": "Pulsed Dye Laser + Topical Timolol", "active_ingredient": "Combination therapy", "frequency": "As directed", "duration": "Multiple sessions", "unique_id": "VL-MOD-CREAM-002"}
                ],
                "tablets": [
                    {"name": "Propranolol 3-4mg/kg/day", "dosage": "3-4mg/kg divided TID", "duration": "6-12 months", "purpose": "Moderate hemangiomas", "unique_id": "VL-MOD-TAB-001"}
                ]
            },
            "severe": {
                "creams": [
                    {"name": "Post-surgical Antibiotic Ointment", "active_ingredient": "Mupirocin 2%", "frequency": "Apply to wound", "duration": "7-10 days", "unique_id": "VL-SEV-CREAM-001"}
                ],
                "tablets": [
                    {"name": "Propranolol 3-4mg/kg/day", "dosage": "3-4mg/kg divided TID", "duration": "12-18 months", "purpose": "Large/complicated hemangiomas", "unique_id": "VL-SEV-TAB-001"},
                    {"name": "Prednisolone 2mg/kg/day", "dosage": "2mg/kg daily", "duration": "4-8 weeks taper", "purpose": "Rapidly growing lesions", "unique_id": "VL-SEV-TAB-002"}
                ]
            }
        }
    }
    
    # Determine severity level based on disease
    severity_map = {
        "Actinic keratoses": "moderate",  # Pre-cancerous
        "Basal cell carcinoma": "moderate",  # Cancerous but low risk
        "Benign keratosis-like lesions": "mild",  # Benign
        "Dermatofibroma": "mild",  # Benign
        "Melanocytic nevi": "mild",  # Benign but monitor
        "Melanoma": "severe",  # High risk cancer
        "Vascular lesions": "mild"  # Benign
    }
    
    # Case-insensitive matching
    matched_disease = None
    for key in formulations_db.keys():
        if disease_name_normalized.lower() == key.lower():
            matched_disease = key
            break
    
    if not matched_disease:
        return None, None
    
    severity_level = severity_map.get(matched_disease, "mild")
    formulations = formulations_db[matched_disease].get(severity_level, formulations_db[matched_disease]["mild"])
    
    # Create DataFrames for creams and tablets
    creams_df = None
    tablets_df = None
    
    if formulations["creams"]:
        creams_df = pd.DataFrame(formulations["creams"])
        creams_df.index = range(1, len(creams_df) + 1)
    
    if formulations["tablets"]:
        tablets_df = pd.DataFrame(formulations["tablets"])
        tablets_df.index = range(1, len(tablets_df) + 1)
    
    return creams_df, tablets_df, severity_level


def predict_and_explain(model, img_pil: Image.Image, top_k=3):
    target_size, channels_first = get_model_input_size(model)
    x = preprocess_pil(img_pil, target_size, channels_first)
    preds = model.predict(x)
    preds = preds.flatten() if preds.ndim == 2 and preds.shape[0] == 1 else preds
    if preds.ndim > 1:
        preds = preds[0]
    if np.max(preds) > 1.0 or np.min(preds) < 0:
        try:
            preds = tf.nn.softmax(preds).numpy()
        except Exception:
            pass
    top_idx = preds.argsort()[-top_k:][::-1]
    return preds, top_idx


def make_gradcam_heatmap(model, img_pil: Image.Image, class_idx=None):
    last_conv_layer_name = find_last_conv_layer(model)
    target_size, channels_first = get_model_input_size(model)
    x = preprocess_pil(img_pil, target_size, channels_first)

    grad_model = tf.keras.models.Model(
        [model.inputs], [model.get_layer(last_conv_layer_name).output, model.output]
    )

    try:
        with tf.GradientTape() as tape:
            conv_outputs, predictions = grad_model(x)

            if isinstance(predictions, (list, tuple)):
                predictions = predictions[0]
            if isinstance(conv_outputs, (list, tuple)):
                conv_outputs = conv_outputs[0]

            if class_idx is None:
                class_idx = int(tf.argmax(predictions[0]).numpy())
            else:
                if isinstance(class_idx, (list, tuple, np.ndarray)):
                    class_idx = int(class_idx[0])
                elif hasattr(class_idx, 'numpy'):
                    class_idx = int(class_idx.numpy())
                else:
                    class_idx = int(class_idx)

            predictions = tf.convert_to_tensor(predictions)
            loss = predictions[:, class_idx]
    except Exception as e:
        try:
            st.error(f"Grad-CAM setup failed: {e}")
            st.write({
                'predictions_type': type(predictions).__name__ if 'predictions' in locals() else 'NA',
                'conv_outputs_type': type(conv_outputs).__name__ if 'conv_outputs' in locals() else 'NA',
                'class_idx': repr(class_idx)
            })
        except Exception:
            pass
        raise
    
    grads = tape.gradient(loss, conv_outputs)
    pooled_grads = tf.reduce_mean(grads, axis=(0,1,2))

    conv_outputs = conv_outputs[0]
    heatmap = tf.reduce_sum(conv_outputs * pooled_grads, axis=-1)

    heatmap = tf.maximum(heatmap, 0) / (tf.math.reduce_max(heatmap) + 1e-8)
    heatmap = heatmap.numpy()

    heatmap_img = Image.fromarray(np.uint8(255 * heatmap))
    try:
        resample_filter = Image.Resampling.BILINEAR
    except Exception:
        resample_filter = getattr(Image, 'BILINEAR', None)
    if resample_filter is not None:
        heatmap_img = heatmap_img.resize(img_pil.size, resample=resample_filter)
    else:
        heatmap_img = heatmap_img.resize(img_pil.size)
    return np.array(heatmap_img).astype(np.uint8)


def overlay_heatmap_on_image(img_pil: Image.Image, heatmap_arr, alpha=0.4):
    heatmap_pil = Image.fromarray(heatmap_arr).convert("L")
    heatmap_rgb = Image.merge("RGB", [heatmap_pil, Image.new('L', heatmap_pil.size), Image.new('L', heatmap_pil.size)])
    overlay = Image.blend(img_pil.convert('RGB'), heatmap_rgb.resize(img_pil.size), alpha=alpha)
    return overlay


# ---------------------------
# Image comparison helpers
# ---------------------------

def _extract_lesion_features(img: Image.Image) -> dict:
    resized = img.resize((224, 224))
    arr = np.array(resized).astype(np.float32) / 255.0
    mean_intensity = float(arr.mean())
    redness = float(arr[:, :, 0].mean())
    greenness = float(arr[:, :, 1].mean())
    blueness = float(arr[:, :, 2].mean())
    chroma = redness - blueness
    contrast = float(arr.std())
    return {
        "mean_intensity": mean_intensity,
        "redness": redness,
        "greenness": greenness,
        "blueness": blueness,
        "chroma": chroma,
        "contrast": contrast
    }


def _infer_skin_type(mean_intensity: float) -> str:
    if mean_intensity < 0.35:
        return "Dry / Dehydrated"
    if mean_intensity > 0.65:
        return "Oily / Seborrheic"
    return "Balanced / Combination"


def compare_lesion_images(img_a: Image.Image, img_b: Image.Image) -> dict:
    stats_a = _extract_lesion_features(img_a)
    stats_b = _extract_lesion_features(img_b)

    delta_intensity = stats_b["mean_intensity"] - stats_a["mean_intensity"]
    delta_redness = stats_b["redness"] - stats_a["redness"]
    delta_contrast = stats_b["contrast"] - stats_a["contrast"]

    appearance_notes = []
    if abs(delta_redness) > 0.02:
        direction = "more flushed" if delta_redness > 0 else "less erythematous"
        appearance_notes.append(f"Follow-up lesion appears {direction} ({delta_redness*100:.1f}% Δ redness).")
    if abs(delta_intensity) > 0.03:
        direction = "brighter" if delta_intensity > 0 else "darker"
        appearance_notes.append(f"Overall tone is {direction} with {delta_intensity*100:.1f}% change in mean intensity.")
    if abs(delta_contrast) > 0.02:
        descriptor = "more patterned" if delta_contrast > 0 else "smoother"
        appearance_notes.append(f"Texture signature is {descriptor} ({delta_contrast*100:.1f}% Δ texture).")
    if not appearance_notes:
        appearance_notes.append("Surface appearance remains largely consistent between visits.")

    if delta_redness > 0.06:
        trend = "Increased erythema / possible flare‑up."
    elif delta_redness < -0.06:
        trend = "Reduced erythema — responding to therapy."
    else:
        trend = "Stable vascular activity."

    if delta_contrast > 0.03:
        morphology = "Lesion texture becoming more irregular."
    elif delta_contrast < -0.03:
        morphology = "Surface texture has softened / evened out."
    else:
        morphology = "Texture remains comparable between visits."

    if delta_redness > 0.08 and delta_contrast > 0.04:
        diagnosis = "Findings suggest active inflammation; consider reassessing therapy."
    elif delta_redness < -0.05 and delta_contrast < -0.03:
        diagnosis = "Appearance improving; continue current regimen with monitoring."
    else:
        diagnosis = "No major change detected; maintain observation schedule."

    skin_type = _infer_skin_type(stats_b["mean_intensity"])
    formulations = {
        "Dry / Dehydrated": [
            "Ceramide-rich emollient twice daily",
            "Humectant serum (hyaluronic acid) before moisturizer",
            "Non-foaming cleanser to preserve skin barrier"
        ],
        "Oily / Seborrheic": [
            "Lightweight niacinamide gel",
            "Salicylic acid spot formulation for congestion",
            "Oil-free SPF to avoid comedogenic load"
        ],
        "Balanced / Combination": [
            "Peptide-infused moisturizer for maintenance",
            "Azelaic acid 10% for tone refinement",
            "Gentle antioxidant serum (vitamin C) each morning"
        ]
    }

    formulation_bundle = {
        "title": f"{skin_type} protocol",
        "headline": formulations[skin_type][0],
        "support": formulations[skin_type][1:],
        "usage": "Apply morning & evening on cleansed skin unless otherwise directed."
    }

    return {
        "baseline": stats_a,
        "followup": stats_b,
        "delta_intensity": delta_intensity,
        "delta_redness": delta_redness,
        "delta_contrast": delta_contrast,
        "trend": trend,
        "morphology": morphology,
        "diagnosis": diagnosis,
        "skin_type": skin_type,
        "formulations": formulations[skin_type],
        "appearance_notes": appearance_notes,
        "formulation_bundle": formulation_bundle,
        "preliminary_diagnosis": diagnosis
    }


def generate_personalized_formulation(skin_type, irritants, focus_area, routine_goal, lifestyle):
    skin_descriptor = {
        "Dry / Dehydrated": "Creamy amino-acid cleanser + barrier mist.",
        "Oily / Seborrheic": "Micro-foaming, pH-balanced gel cleanse.",
        "Balanced / Combination": "Enzyme polish on T-zone, hydrating gel elsewhere."
    }.get(skin_type, "Derm-approved balanced cleanse.")
    
    focus_map = {
        "Pigmentation control": "AM serum: Azelaic acid 15% + stabilized vitamin C.",
        "Texture refinement": "Night treatment: Retinal 0.1% layered with peptides.",
        "Inflammation calming": "Spot therapy: 2% colloidal oatmeal mask + green tea mist.",
        "Barrier repair": "Occlusive seal: Ceramide balm under humidified mask."
    }
    
    goal_map = {
        "Rapid correction": "Introduce actives every other night for 2 weeks, then daily.",
        "Steady maintenance": "Alternate active and recovery nights for balanced tolerance.",
        "Event ready": "Condense actives to AM routine for 7 days, keep PM minimal.",
        "Derm follow-up prep": "Document lesion photos every 48h for review."
    }
    
    lifestyle_map = {
        "Outdoor heavy": "Reapply mineral SPF every 2 hours during exposure.",
        "Desk bound": "Add blue-light shield mist at midday.",
        "Shift work": "Use melatonin-infused mask after night shifts.",
        "Traveling": "Pack mini hydrating ampoules for flights."
    }
    
    if not irritants:
        irritant_note = "No declared sensitivities — standard derm-grade actives cleared."
    else:
        irritant_note = f"Avoid: {', '.join(irritants)}; formulations remain hypoallergenic."
    
    steps = [
        f"Cleanse & Prep · {skin_descriptor}",
        focus_map.get(focus_area, "Target serum: Multi-pathway antioxidant concentrate."),
        f"Goal Strategy · {goal_map.get(routine_goal, 'Maintain consistent AM/PM cadence.')}",
        lifestyle_map.get(lifestyle, "Keep hydration tablets handy to stabilize barrier."),
        "Daily SPF · Broad-spectrum 50+ with infrared shields."
    ]
    
    usage = "AM: Cleanse → Target serum → Moisturize → SPF. PM: Double cleanse → Treatment → Barrier seal."
    
    return {
        "title": f"Personalized Protocol · {skin_type}",
        "note": irritant_note,
        "steps": steps,
        "usage": usage
    }


def render_html_block(markup: str, height: int = 500, scrolling: bool = False):
    html_str = textwrap.dedent(markup).strip()
    components.html(html_str, height=height, scrolling=scrolling)

# ---------------------------
# ENHANCED UI - ProStruct Style
# ---------------------------

st.markdown("""
<style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
    
    * {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    
    #MainMenu, footer, header {visibility: hidden;}
    .stDeployButton {display: none;}
    
    .stApp {
        background: #f5f7fa;
    }
    
    .main .block-container {
        padding: 1.5rem 2rem;
        max-width: 1600px;
    }
    
    /* Sidebar */
    [data-testid="stSidebar"] {
        background: #ffffff;
        border-right: 1px solid #e5e9f2;
    }
    
    [data-testid="stSidebar"] > div:first-child {
        padding-top: 1.5rem;
    }
    
    .sidebar-title {
        font-size: 0.75rem;
        font-weight: 700;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        margin-bottom: 1rem;
        padding-left: 0.5rem;
    }
    
    .sidebar-note {
        background: #f8fafc;
        padding: 1rem;
        border-radius: 8px;
        font-size: 0.85rem;
        color: #475569;
        line-height: 1.5;
        margin-bottom: 1rem;
    }
    
    .disclaimer-box {
        background: #fff7ed;
        border: 1px solid #fdba74;
        border-radius: 10px;
        padding: 1.2rem;
        color: #9a3412;
        font-size: 0.85rem;
        line-height: 1.6;
        margin-top: 1.5rem;
    }
    
    /* Header Banner */
    .header-banner {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        padding: 2.5rem 3rem;
        border-radius: 16px;
        margin-bottom: 1.5rem;
        box-shadow: 0 8px 32px rgba(102, 126, 234, 0.3);
    }
    
    .header-banner h1 {
        color: #ffffff;
        font-size: 2.25rem;
        font-weight: 800;
        margin: 0 0 0.5rem 0;
        display: flex;
        align-items: center;
        gap: 0.75rem;
    }
    
    .header-banner p {
        color: rgba(255,255,255,0.95);
        font-size: 1rem;
        margin: 0;
        line-height: 1.6;
        max-width: 900px;
    }
    
    /* Feature Grid */
    .feature-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 1rem;
        margin-bottom: 1.5rem;
    }
    
    .feature-card {
        background: #ffffff;
        border: 2px solid #e5e9f2;
        border-radius: 12px;
        padding: 1.25rem;
        transition: all 0.3s ease;
        cursor: pointer;
    }
    
    .feature-card:hover {
        border-color: #667eea;
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(102, 126, 234, 0.15);
    }
    
    .feature-icon {
        font-size: 1.75rem;
        margin-bottom: 0.5rem;
    }
    
    .feature-title {
        font-size: 1rem;
        font-weight: 700;
        color: #667eea;
        margin-bottom: 0.25rem;
    }
    
    .feature-desc {
        font-size: 0.85rem;
        color: #64748b;
    }
    
    /* Segmented Tabs */
    div[data-testid="stSegmentedControl"] {
        background: #f8fafc;
        padding: 0.35rem;
        border-radius: 14px;
        border: 1px solid #e2e8f0;
        margin-bottom: 1.5rem;
        box-shadow: inset 0 1px 3px rgba(15, 23, 42, 0.04);
    }
    
    div[data-testid="stSegmentedControl"] button {
        border-radius: 12px;
        border: none;
        font-weight: 600;
        color: #475569;
        transition: background 0.05s ease, color 0.05s ease, transform 0.05s ease;
        padding: 0.65rem 1.1rem;
    }
    
    div[data-testid="stSegmentedControl"] button[aria-checked="true"] {
        background: linear-gradient(120deg, #5f72ff 0%, #7f53ac 100%);
        color: #fff;
        box-shadow: 0 6px 18px rgba(96, 119, 255, 0.25);
        transform: translateY(-1px);
    }
    
    div[data-testid="stSegmentedControl"] button[aria-checked="false"]:hover {
        color: #5f72ff;
        background: rgba(99,102,241,0.08);
    }
    
    /* Main Content Card */
    .content-card {
        background: #ffffff;
        border: 1px solid #e5e9f2;
        border-radius: 14px;
        padding: 2rem;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
        margin-bottom: 1.5rem;
    }
    
    .section-header {
        font-size: 1.4rem;
        font-weight: 700;
        color: #1e293b;
        margin: 0 0 1.5rem 0;
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    
    /* Upload Zone */
    .upload-area {
        border: 2px dashed #cbd5e1;
        border-radius: 12px;
        padding: 2rem;
        background: #f8fafc;
        text-align: center;
        transition: all 0.3s ease;
        margin-bottom: 1rem;
    }
    
    .upload-area:hover {
        border-color: #667eea;
        background: #f1f5f9;
    }
    
    /* Status Badge */
    .status-badge {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.5rem 1rem;
        background: #d1fae5;
        color: #065f46;
        border-radius: 6px;
        font-size: 0.85rem;
        font-weight: 600;
        margin: 1rem 0;
    }
    
    /* Buttons */
    .stButton > button {
        border-radius: 10px;
        font-weight: 600;
        transition: all 0.15s ease;
        border: none;
    }
    
    .stButton > button[kind="primary"] {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
        padding: 0.75rem 1.5rem;
    }
    
    .stButton > button[kind="primary"]:hover {
        transform: translateY(-1px);
        box-shadow: 0 5px 16px rgba(102, 126, 234, 0.35);
    }
    
    .stButton > button[kind="secondary"] {
        background: #f1f5f9;
        color: #475569;
        border: 1px solid #e2e8f0;
    }
    
    .stButton > button[kind="secondary"]:hover {
        background: #e2e8f0;
    }
    
    /* Results */
    .result-header {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        padding: 2rem;
        border-radius: 12px;
        text-align: center;
        margin: 2rem 0;
        box-shadow: 0 8px 24px rgba(102, 126, 234, 0.25);
    }
    
    .result-header h2 {
        color: #ffffff;
        font-size: 2rem;
        font-weight: 800;
        margin: 0 0 0.5rem 0;
    }
    
    .result-header p {
        color: rgba(255,255,255,0.95);
        font-size: 1.5rem;
        margin: 0;
        font-weight: 600;
    }
    
    /* Diagnostic Cards */
    .diagnostic-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 1rem;
    }
    
    .diagnostic-panel {
        background: linear-gradient(135deg, rgba(99,102,241,0.12) 0%, rgba(56,189,248,0.12) 100%);
        border: 1px solid rgba(99,102,241,0.35);
        border-radius: 16px;
        padding: 1.3rem;
        box-shadow: 0 12px 32px rgba(15,23,42,0.08);
        backdrop-filter: blur(6px);
    }
    
    .diagnostic-panel h4 {
        margin: 0 0 0.6rem 0;
        font-size: 1rem;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }
    
    .insight-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.35rem 0.9rem;
        border-radius: 999px;
        background: rgba(15,118,110,0.12);
        color: #0f766e;
        font-size: 0.75rem;
        font-weight: 600;
    }
    
    .symptom-grid {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    
    .symptom-grid li {
        padding: 0.75rem;
        border-radius: 12px;
        background: #fff;
        color: #1e293b;
        font-weight: 500;
        display: flex;
        gap: 0.75rem;
        align-items: center;
        box-shadow: 0 4px 12px rgba(15,23,42,0.07);
    }
    
    .symptom-grid li span {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: rgba(99,102,241,0.15);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #5b21b6;
        font-weight: 700;
    }
    
    /* Metrics */
    [data-testid="stMetricValue"] {
        font-size: 2rem;
        font-weight: 800;
        color: #667eea;
    }
    
    [data-testid="stMetricLabel"] {
        font-size: 0.85rem;
        color: #64748b;
        font-weight: 600;
    }
    
    /* Expander */
    .streamlit-expanderHeader {
        background: #f8fafc;
        border-radius: 12px;
        font-weight: 600;
        color: #1e293b;
        border: 1px solid #e5e9f2;
        box-shadow: 0 8px 20px rgba(15,23,42,0.05);
    }
    
    .streamlit-expanderHeader:hover {
        background: #eef2ff;
        border-color: #c7d2fe;
    }
    
    /* Images */
    .stImage {
        border-radius: 12px;
        overflow: hidden;
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    }
    
    /* Download Button */
    .stDownloadButton > button {
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
        color: white;
        border: none;
        border-radius: 10px;
        padding: 0.75rem 1.5rem;
        font-weight: 600;
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
    }
    
    .stDownloadButton > button:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 20px rgba(16, 185, 129, 0.4);
    }
    
    /* Responsive */
    @media (max-width: 1200px) {
        .feature-grid {
            grid-template-columns: repeat(2, 1fr);
        }
    }
    
    @media (max-width: 768px) {
        .feature-grid {
            grid-template-columns: 1fr;
        }
        
        .header-banner {
            padding: 2rem;
        }
        
        .header-banner h1 {
            font-size: 1.75rem;
        }
    }
    
    .status-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 1rem;
        margin: 1.5rem 0;
    }
    
    .status-card {
        background: #ffffff;
        border: 1px solid #e5e9f2;
        border-radius: 12px;
        padding: 1rem 1.2rem;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
    }
    
    .status-label {
        display: block;
        font-size: 0.8rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #94a3b8;
        margin-bottom: 0.4rem;
    }
    
    .status-value {
        font-size: 1.2rem;
        font-weight: 700;
        color: #0f172a;
    }
    
    .clinical-card {
        display: flex;
        gap: 1rem;
        background: linear-gradient(135deg, rgba(102, 126, 234, 0.18) 0%, rgba(16, 185, 129, 0.18) 100%);
        border: 1px solid transparent;
        border-radius: 18px;
        padding: 1.5rem;
        margin: 1rem 0 1.5rem 0;
        align-items: center;
        box-shadow: 0 24px 40px rgba(79,70,229,0.18);
    }
    
    .clinical-icon {
        width: 52px;
        height: 52px;
        border-radius: 14px;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.5rem;
        color: #6366f1;
        box-shadow: 0 12px 24px rgba(99, 102, 241, 0.22);
    }
    
    .clinical-card h4 {
        margin: 0 0 0.3rem 0;
        font-size: 1.1rem;
        color: #0f172a;
    }
    
    .clinical-card p {
        margin: 0;
        color: #475569;
        line-height: 1.7;
    }
    
    .prediction-shell {
        width: 100%;
        margin-bottom: 1.5rem;
    }
    
    .prediction-pane {
        border-radius: 20px;
        padding: 2rem;
        border: 1px solid #e5e9f2;
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
        background: #ffffff;
    }
    
    .prediction-pane.left-pane {
        background: linear-gradient(135deg, #5f72ff 0%, #9b58ff 100%);
        color: #ffffff;
        border: none;
    }
    
    .prediction-pane.left-pane h3 {
        color: #ffffff;
    }
    
    .prediction-pane.left-pane p,
    .prediction-pane.left-pane label {
        color: rgba(255, 255, 255, 0.92);
    }
    
    .prediction-pane.left-pane .stFileUploader,
    .prediction-pane.left-pane .stCameraInput {
        background: rgba(255, 255, 255, 0.12);
        border-radius: 14px;
        padding: 1rem;
        margin-bottom: 1rem;
    }
    
    .prediction-pane.right-pane {
        background: #ffffff;
        border: 1px solid #e5e9f2;
    }
    
    .mini-disease-card {
        background: #ffffff;
        border-radius: 16px;
        padding: 1rem 1.2rem;
        border: 1px solid #e2e8f0;
        box-shadow: 0 14px 26px rgba(15,23,42,0.08);
        min-height: 120px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
    }
    
    .mini-disease-card h5 {
        margin: 0;
        font-size: 1rem;
        color: #0f172a;
    }
    
    .mini-disease-card span {
        font-size: 0.8rem;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.08em;
    }
    
    .mini-disease-card strong {
        font-size: 1.6rem;
        color: #5f72ff;
    }
    
    .research-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: 1.2rem;
    }
    
    .research-card {
        border-radius: 18px;
        padding: 1.5rem;
        background: radial-gradient(circle at top right, rgba(99,102,241,0.25), transparent), #0f172a;
        color: #f8fafc;
        position: relative;
        overflow: hidden;
        min-height: 220px;
        box-shadow: 0 24px 60px rgba(15,23,42,0.4);
        text-decoration: none;
        display: block;
        transition: transform 0.3s ease, box-shadow 0.3s ease;
    }
    
    .research-card:before {
        content: "";
        position: absolute;
        width: 120px;
        height: 120px;
        border-radius: 50%;
        background: rgba(59,130,246,0.35);
        top: -40px;
        right: -40px;
        filter: blur(2px);
    }
    
    .research-card h4 {
        margin: 0 0 0.5rem 0;
        font-size: 1.2rem;
        letter-spacing: 0.02em;
    }
    
    .learning-layout {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        gap: 1.2rem;
    }
    
    .learning-card {
        border-radius: 18px;
        padding: 1.5rem;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        box-shadow: 0 20px 40px rgba(15,23,42,0.08);
        position: relative;
        overflow: hidden;
        transition: transform 0.3s ease, box-shadow 0.3s ease;
    }
    
    .learning-card .floating-badge {
        position: absolute;
        top: 1rem;
        right: 1rem;
        background: rgba(59, 130, 246, 0.12);
        color: #1d4ed8;
        padding: 0.35rem 0.8rem;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
    }
    
    .personalize-panel {
        border-radius: 18px;
        padding: 1.5rem;
        background: linear-gradient(140deg, rgba(56,189,248,0.15), rgba(99,102,241,0.18));
        border: 1px solid rgba(59,130,246,0.35);
        box-shadow: 0 25px 40px rgba(59,130,246,0.25);
    }
    
    .glow-button button {
        background: linear-gradient(120deg, #14b8a6, #0ea5e9);
        border: none;
        box-shadow: 0 14px 30px rgba(14,165,233,0.35);
    }
    
    .glow-button button:hover {
        transform: translateY(-1px);
    }
</style>
""", unsafe_allow_html=True)
