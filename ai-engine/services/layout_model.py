import os
from typing import Any
from PIL import Image

MODEL_DIR = os.getenv("LAYOUTLM_MODEL_PATH", "./my_robust_layoutlmv3")

_processor = None
_model = None
_load_attempted = False


def _load_layoutlm():
    """Lazy-load LayoutLMv3 processor and token classification model safely."""
    global _processor, _model, _load_attempted
    if _load_attempted:
        return _processor, _model
    _load_attempted = True

    if not os.path.isdir(MODEL_DIR):
        print(f"LayoutLMv3 folder not found at {MODEL_DIR}. Using OCR/text fallback.")
        return None, None

    try:
        from transformers import AutoProcessor, AutoModelForTokenClassification

        load_source = MODEL_DIR if os.path.exists(os.path.join(MODEL_DIR, "preprocessor_config.json")) or os.path.exists(os.path.join(MODEL_DIR, "processor_config.json")) else "microsoft/layoutlmv3-base"
        _processor = AutoProcessor.from_pretrained(load_source, apply_ocr=False)
        _model = AutoModelForTokenClassification.from_pretrained(MODEL_DIR)
        _model.eval()
        print(f"Loaded LayoutLMv3 model from {MODEL_DIR}")
    except Exception as exc:
        print(f"LayoutLMv3 load warning ({MODEL_DIR}): {exc}. Using OCR/text fallback.")
        _processor = None
        _model = None

    return _processor, _model


def get_model_status() -> dict[str, Any]:
    _, model = _load_layoutlm()
    return {
        "model_path": MODEL_DIR,
        "model_loaded": model is not None,
    }


def predict_layout_entities(
    pil_img: Image.Image | None,
    words: list[str],
    bboxes: list[list[int]],
) -> list[dict[str, Any]]:
    """Run LayoutLMv3 token classification over OCR words and 0-1000 boxes."""
    if pil_img is None or not words or not bboxes:
        return []

    processor, model = _load_layoutlm()
    if processor is None or model is None:
        return []

    try:
        import torch

        max_tokens = min(len(words), len(bboxes), 350)
        sub_words = words[:max_tokens]
        sub_boxes = bboxes[:max_tokens]

        encoding = processor(
            pil_img.convert("RGB"),
            sub_words,
            boxes=sub_boxes,
            truncation=True,
            padding="max_length",
            max_length=512,
            return_tensors="pt",
        )

        with torch.no_grad():
            outputs = model(**encoding)
            probs = torch.softmax(outputs.logits, dim=-1)
            confidences, pred_ids = torch.max(probs, dim=-1)

        word_ids = encoding.word_ids(batch_index=0)
        id2label = getattr(model.config, "id2label", {}) or {}
        entities: list[dict[str, Any]] = []

        seen_word_indices: set[int] = set()
        for token_idx, w_idx in enumerate(word_ids):
            if w_idx is None or w_idx in seen_word_indices or w_idx >= len(sub_words):
                continue
            seen_word_indices.add(w_idx)

            label_id = int(pred_ids[0][token_idx].item())
            score = float(confidences[0][token_idx].item())
            raw_label = str(id2label.get(label_id, f"LABEL_{label_id}"))
            clean_label = raw_label.replace("B-", "").replace("I-", "").replace("S-", "").upper()

            if clean_label in ("O", "OTHER", "NONE", ""):
                continue

            entities.append({
                "label": clean_label,
                "text": sub_words[w_idx],
                "bbox": sub_boxes[w_idx],
                "confidence": round(score, 4),
            })

        return entities
    except Exception as exc:
        print(f"LayoutLMv3 inference warning: {exc}")
        return []