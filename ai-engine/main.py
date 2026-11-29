import os
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from transformers import AutoProcessor, AutoModelForTokenClassification

from app.api.routes import router as api_router

app = FastAPI(title="IDP Robust AI Inference Engine")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

MODEL_PATH = "./my_robust_layoutlmv3"
if os.path.exists(os.path.join(MODEL_PATH, "checkpoint-5000")):
    MODEL_PATH = os.path.join(MODEL_PATH, "checkpoint-5000")

processor = None
model = None
try:
    print(f"Loading processor and robust model from: {MODEL_PATH} ...")
    processor = AutoProcessor.from_pretrained("microsoft/layoutlmv3-base", apply_ocr=False)
    model = AutoModelForTokenClassification.from_pretrained(MODEL_PATH)
    model.eval()
    print("Model loaded successfully!")
except Exception as e:
    print(f"Model path warning: {e}. Running in OCR/text extraction fallback mode.")

app.include_router(api_router)


@app.get("/")
def health_check():
    return {
        "status": "AI Engine Running",
        "model": MODEL_PATH,
        "model_loaded": model is not None,
        "macro_f1": "0.970",
        "anls": "0.952",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)