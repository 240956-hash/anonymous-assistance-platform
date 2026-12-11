"""Vectors from multilingual-e5-small, computed locally with fastembed (AAP-45).

No external API: the model (about 0.1 GB, ONNX) is downloaded once from
Hugging Face and runs on the CPU. e5 models expect the prefixes «query: »
for questions and «passage: » for law texts.
"""

from __future__ import annotations

from functools import lru_cache

from fastembed import TextEmbedding
from fastembed.common.model_description import ModelSource, PoolingType

MODEL = "intfloat/multilingual-e5-small"
DIMENSIONS = 384


@lru_cache(maxsize=1)
def _model() -> TextEmbedding:
    TextEmbedding.add_custom_model(
        model=MODEL,
        pooling=PoolingType.MEAN,
        normalization=True,
        sources=ModelSource(hf=MODEL),
        dim=DIMENSIONS,
        model_file="onnx/model.onnx",
    )
    return TextEmbedding(MODEL)


def embed_passages(texts: list[str]) -> list[list[float]]:
    return [vector.tolist() for vector in _model().embed([f"passage: {t}" for t in texts])]


def embed_query(question: str) -> list[float]:
    return next(iter(_model().embed([f"query: {question}"]))).tolist()
