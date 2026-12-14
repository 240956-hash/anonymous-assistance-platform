"""Vectors from multilingual-e5-small, computed locally with fastembed (AAP-45).

No external API: the model is downloaded once from Hugging Face and runs on
the CPU. It is the 8-bit quantized ONNX export of the same model (Xenova,
118 MB); the full-precision file is 470 MB and does not leave room in the
512 MB of the Render plan. e5 models expect the prefixes «query: » for
questions and «passage: » for law texts.
"""

from __future__ import annotations

import os
from functools import lru_cache

from fastembed import TextEmbedding
from fastembed.common.model_description import ModelSource, PoolingType

MODEL = "Xenova/multilingual-e5-small"
MODEL_FILE = "onnx/model_quantized.onnx"
DIMENSIONS = 384


@lru_cache(maxsize=1)
def _model() -> TextEmbedding:
    TextEmbedding.add_custom_model(
        model=MODEL,
        pooling=PoolingType.MEAN,
        normalization=True,
        sources=ModelSource(hf=MODEL),
        dim=DIMENSIONS,
        model_file=MODEL_FILE,
    )
    # MODEL_CACHE_DIR keeps the model inside the deploy on Render, so it is
    # downloaded at build time, not on the first question. One thread keeps
    # memory within the 512 MB plan.
    return TextEmbedding(MODEL, cache_dir=os.environ.get("MODEL_CACHE_DIR"), threads=1)


def embed_passages(texts: list[str]) -> list[list[float]]:
    return [vector.tolist() for vector in _model().embed([f"passage: {t}" for t in texts])]


def embed_query(question: str) -> list[float]:
    return next(iter(_model().embed([f"query: {question}"]))).tolist()
