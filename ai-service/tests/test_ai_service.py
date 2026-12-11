import asyncio
import io
import json
import os
import tempfile
import unittest
from uuid import uuid4

from PIL import Image, ImageDraw

from app.core.config import settings
from app.main import app


def _make_sample_jpg(size=(700, 480)) -> bytes:
    img = Image.new("RGB", size, (248, 250, 252))
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, size[0] - 20, size[1] - 20], outline=(15, 23, 42), width=4)
    draw.text((40, 60), "GOVERNMENT POLYTECHNIC, MIRAJ", fill=(15, 23, 42))
    draw.text((40, 110), "Name: Sairaj Ghadage  Enrollment: 2103040", fill=(30, 41, 59))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88)
    return buf.getvalue()


def _make_sample_pdf() -> bytes:
    stream = "BT /F1 12 Tf 72 720 Td (GOVERNMENT POLYTECHNIC MIRAJ Sairaj Ghadage 2103040) Tj ET"
    return (
        b"%PDF-1.4\n1 0 obj<<>>endobj\n"
        + f"2 0 obj<< /Length {len(stream)} >>\nstream\n{stream}\nendstream\nendobj\n"
        .encode("latin-1")
        + b"%%EOF\n"
    )


def _encode_multipart(fields: dict[str, str], files: dict[str, tuple[str, bytes, str]]) -> tuple[bytes, str]:
    boundary = f"----CertiVerifyBoundary{uuid4().hex}"
    chunks: list[bytes] = []
    for key, val in fields.items():
        chunks.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{key}"\r\n\r\n'
                f"{val}\r\n"
            ).encode("utf-8")
        )
    for field, (filename, data, mime) in files.items():
        chunks.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
                f"Content-Type: {mime}\r\n\r\n"
            ).encode("utf-8")
            + data
            + b"\r\n"
        )
    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _asgi_request(
    method: str,
    full_path: str,
    *,
    body: bytes = b"",
    headers: list[tuple[bytes, bytes]] | None = None,
    include_secret: bool = True,
) -> tuple[int, dict]:
    path, _, query = full_path.partition("?")
    req_headers = list(headers or [])
    if include_secret and settings.INTERNAL_SECRET:
        req_headers.append((b"x-ai-secret", settings.INTERNAL_SECRET.encode("ascii")))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": query.encode("ascii"),
        "headers": req_headers,
        "client": ("127.0.0.1", 50000),
        "server": ("127.0.0.1", 8000),
    }

    sent = False
    status_code = 500
    response_chunks: list[bytes] = []

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = int(message["status"])
        elif message["type"] == "http.response.body":
            response_chunks.append(message.get("body", b""))

    asyncio.run(app(scope, receive, send))
    raw = b"".join(response_chunks)
    return status_code, json.loads(raw.decode("utf-8")) if raw else {}


def _post_json(path: str, payload: dict) -> tuple[int, dict]:
    body = json.dumps(payload).encode("utf-8")
    return _asgi_request(
        "POST",
        path,
        body=body,
        headers=[(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
    )


def _post_form(path: str, fields: dict[str, str], files: dict[str, tuple[str, bytes, str]]) -> tuple[int, dict]:
    body, ctype = _encode_multipart(fields, files)
    return _asgi_request(
        "POST",
        path,
        body=body,
        headers=[(b"content-type", ctype.encode()), (b"content-length", str(len(body)).encode())],
    )


class TestPythonAiService(unittest.TestCase):
    def test_health_and_internal_secret_gate(self):
        code, body = _asgi_request("GET", "/health", include_secret=False)
        self.assertEqual(code, 200)
        self.assertTrue(body["mlReady"])

        if settings.INTERNAL_SECRET:
            denied, _ = _asgi_request("GET", "/api/ml/status", include_secret=False)
            self.assertEqual(denied, 403)

        code2, body2 = _asgi_request("GET", "/api/py/health", include_secret=False)
        self.assertEqual(code2, 200)
        self.assertEqual(body2["service"], "certiverify-python-ai")

        code3, body3 = _asgi_request("GET", "/api/py_ai?__path=ml/status")
        self.assertEqual(code3, 200)
        self.assertEqual(body3["model_name"], "CertiVerifyRandomForest")

    def test_verify_analyze_image_and_pdf_and_extension_spoofing(self):
        jpg = _make_sample_jpg()
        code, body = _post_form(
            "/api/verify/analyze",
            {"student_name": "Sairaj Ghadage", "enrollment_no": "2103040"},
            {"file": ("id.jpg", jpg, "image/jpeg")},
        )
        self.assertEqual(code, 200, body)
        self.assertEqual(body["fraud"]["file_type"], "image")
        self.assertIsNotNone(body["fraud"]["phash"])
        self.assertTrue(body["fraud"]["ml"]["model_used"])

        # JPEG disguised as .pdf must still run image forensics (ELA + pHash), never PDF parser
        code_spoof, body_spoof = _post_form(
            "/api/verify/analyze",
            {"student_name": "Sairaj Ghadage", "enrollment_no": "2103040"},
            {"file": ("disguised.pdf", jpg, "application/pdf")},
        )
        self.assertEqual(code_spoof, 200, body_spoof)
        self.assertEqual(body_spoof["fraud"]["file_type"], "image")
        self.assertIsNotNone(body_spoof["fraud"]["phash"])

        pdf = _make_sample_pdf()
        code2, body2 = _post_form(
            "/api/py/verify/analyze",
            {"student_name": "Sairaj Ghadage", "enrollment_no": "2103040"},
            {"file": ("cert.pdf", pdf, "application/pdf")},
        )
        self.assertEqual(code2, 200, body2)
        self.assertEqual(body2["ocr"]["ocr_engine"], "pdf-stream-parser")
        self.assertEqual(body2["ocr"]["consistency_score"], 100.0)
        self.assertEqual(body2["fraud"]["ml"]["predicted_label"], 0)

    def test_rejects_spoofed_extension_by_magic_bytes(self):
        code, _ = _post_form(
            "/api/fraud/analyze",
            {},
            {"file": ("fake.jpg", b"<html>not an image</html>", "image/jpeg")},
        )
        self.assertEqual(code, 400)

    def test_assistant_classifier(self):
        code, body = _post_json(
            "/api/assistant/classify",
            {"question": "How long does bonafide certificate approval take?"},
        )
        self.assertEqual(code, 200)
        self.assertEqual(body["topic"], "time")

    def test_retrain_with_feedback_samples(self):
        import app.ml.predictor as predictor_mod

        prev_dir = os.environ.get("AI_ARTIFACTS_DIR")
        with tempfile.TemporaryDirectory() as tmp_dir:
            os.environ["AI_ARTIFACTS_DIR"] = tmp_dir
            predictor_mod._BUNDLE = None
            try:
                code, data = _post_json(
                    "/api/ml/retrain",
                    {
                        "use_existing_feedback": False,
                        "feedback_samples": [
                            {
                                "features": {"ela_mean": 4.2, "ela_max": 18.0, "ela_block_cv": 0.28, "noise_cv": 0.45, "ocr_checked": 1.0, "ocr_consistency": 1.0},
                                "label": 0,
                            },
                            {
                                "features": {"ela_mean": 22.0, "ela_max": 95.0, "ela_block_cv": 1.9, "noise_cv": 3.1, "has_editor_software": 1.0, "ocr_checked": 1.0, "ocr_consistency": 0.1},
                                "label": 1,
                            },
                        ],
                    },
                )
                self.assertEqual(code, 200, data)
                self.assertEqual(data["feedback_samples"], 2)
                self.assertEqual(data["total_samples"], 242)
            finally:
                if prev_dir is None:
                    os.environ.pop("AI_ARTIFACTS_DIR", None)
                else:
                    os.environ["AI_ARTIFACTS_DIR"] = prev_dir
                predictor_mod._BUNDLE = None


if __name__ == "__main__":
    unittest.main()
