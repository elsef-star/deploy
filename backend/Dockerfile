FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .

RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
        torch==2.11.0+cpu torchvision==0.26.0+cpu \
    && pip install --no-cache-dir \
        numpy pillow transformers tokenizers safetensors huggingface_hub \
        ftfy emoji timm scikit-learn scipy \
        fastapi "uvicorn[standard]" python-multipart pydantic \
    && pip install --no-cache-dir --no-deps \
        git+https://github.com/Oghuz20/CrisisAlign.git

COPY main.py setup_assets.py ./
RUN python setup_assets.py

EXPOSE 7860

CMD uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860}
