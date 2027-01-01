"""The request to Gemini and reading its answer."""

import pytest

from hem.gemini import reply, request


def test_the_request_keeps_nothing_at_google():
    body = request("Ahoj")
    assert body["input"] == "Ahoj" and body["store"] is False
    assert body["response_format"]["mime_type"] == "application/json"


def test_the_answer_is_the_last_output_of_the_model():
    body = {"steps": [{"type": "user_input"}, {"type": "thought"}, {"type": "model_output", "content": [
        {"type": "text", "text": '{"advice": '}, {"type": "text", "text": '"Dobré."}'}]}]}
    assert reply(body) == {"advice": "Dobré."}
    with pytest.raises(ValueError):
        reply({"steps": []})
