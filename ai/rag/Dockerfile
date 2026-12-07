FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements-runtime.txt ./
RUN pip install --no-cache-dir -r requirements-runtime.txt
RUN useradd --uid 10001 --create-home rag
COPY production_server.py ./
COPY bloomnote_rag/ ./bloomnote_rag/
COPY documents/ ./documents/
USER rag
EXPOSE 8001
CMD ["python", "-m", "uvicorn", "production_server:create_app", "--factory", "--host", "0.0.0.0", "--port", "8001", "--workers", "1", "--no-access-log", "--no-server-header"]
