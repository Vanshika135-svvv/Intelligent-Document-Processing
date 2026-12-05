import os
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from transformers import AutoProcessor, AutoModelForTokenClassification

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

    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)