"""One question to Google's Gemini with the person's own key, the way Home Assistant's own integration asks it."""

import json

# The light model Home Assistant recommends: it answers quickly and the free tier allows the most of it.
MODEL = "gemini-3.1-flash-lite"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
SCHEMA = {"type": "object", "required": ["advice"], "properties": {
    "advice": {"type": "string"}, "setting": {"type": "string"}, "value": {"type": "number"}, "why": {"type": "string"}}}


SPOKEN = {"type": "object", "required": ["text"], "properties": {"text": {"type": "string"}}}


PING = {"type": "object", "required": ["advice"], "properties": {"advice": {"type": "string"}}}


class GeminiError(Exception):
    """Google said no: the status and its reason, without the key."""

    def __init__(self, status, reason):
        super().__init__(f"{status} {reason}".strip())
        self.status = status


def refusal(status, body, key):
    """The reason out of Google's error, never repeating the key."""
    if isinstance(body, list) and body:
        body = body[0]
    error = body.get("error") if isinstance(body, dict) else None
    reason = str(error.get("message") or "") if isinstance(error, dict) else ""
    return GeminiError(status, reason.replace(key, "***")[:200])


def request(question, schema=SCHEMA):
    return {"contents": [{"role": "user", "parts": [{"text": question}]}],
            "generationConfig": {"responseMimeType": "application/json", "responseJsonSchema": schema}}


def reply(body):
    """The answer of the model as a dict; raises ValueError when there is none."""
    for candidate in body.get("candidates") or []:
        parts = (candidate.get("content") or {}).get("parts") or []
        # What the model only thought about is not its answer.
        if text := "".join(part.get("text", "") for part in parts if not part.get("thought")):
            return json.loads(text)
    raise ValueError("Gemini returned no answer")


async def ask(session, key, question, schema=SCHEMA):
    async with session.post(URL, json=request(question, schema), headers={"x-goog-api-key": key}) as response:
        if response.status >= 400:
            try:
                body = await response.json()
            except Exception:  # an error that is no JSON says only its status
                body = None
            raise refusal(response.status, body, key)
        return reply(await response.json())
