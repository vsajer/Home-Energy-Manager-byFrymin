"""One question to Google's Gemini with the person's own key, through the Interactions API."""

import json

URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
REVISION = "2026-05-20"
MODEL = "gemini-3.8-flash"
SCHEMA = {"type": "object", "required": ["advice"], "properties": {
    "advice": {"type": "string"}, "setting": {"type": "string"}, "value": {"type": "number"}, "why": {"type": "string"}}}


def request(question, schema=SCHEMA):
    # Nothing is kept on Google's side after the answer.
    return {"model": MODEL, "input": question, "store": False,
            "response_format": {"type": "text", "mime_type": "application/json", "schema": schema}}


def reply(body):
    """The answer of the model as a dict; raises ValueError when there is none."""
    for step in reversed(body.get("steps") or []):
        if step.get("type") == "model_output":
            text = "".join(part.get("text", "") for part in step.get("content") or [] if part.get("type") == "text")
            return json.loads(text)
    raise ValueError("Gemini returned no answer")


async def ask(session, key, question, schema=SCHEMA):
    headers = {"x-goog-api-key": key, "Api-Revision": REVISION}
    async with session.post(URL, json=request(question, schema), headers=headers) as response:
        response.raise_for_status()
        return reply(await response.json())
