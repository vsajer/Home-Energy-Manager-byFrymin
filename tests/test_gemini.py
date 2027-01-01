"""The request to Gemini and reading its answer."""

import pytest

from hem.gemini import refusal, reply, request


def test_the_request_asks_for_json_of_the_wanted_shape():
    body = request("Ahoj")
    assert body["contents"][0]["parts"][0]["text"] == "Ahoj"
    assert body["generationConfig"]["responseMimeType"] == "application/json"
    assert body["generationConfig"]["responseJsonSchema"]["required"] == ["advice"]


def test_the_answer_is_what_the_model_said_not_what_it_thought():
    body = {"candidates": [{"content": {"parts": [{"text": "hm", "thought": True}, {"text": '{"advice": '},
                                                  {"text": '"Dobré."}'}]}}]}
    assert reply(body) == {"advice": "Dobré."}
    with pytest.raises(ValueError):
        reply({"candidates": []})


def test_a_refusal_tells_the_reason_but_never_the_key():
    err = refusal(400, {"error": {"message": "API key secret123 not valid."}}, "secret123")
    assert (err.status, str(err)) == (400, "400 API key *** not valid.")
    assert str(refusal(503, None, "secret123")) == "503"
    assert str(refusal(400, [{"error": {"message": "No."}}], "secret123")) == "400 No."
