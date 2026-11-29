"""The exercise "The closed door" (data/stories/the_closed_door.json): an "observer" story, where Pip is the
storyteller and Tommaso does what the child chose. Tests the endpoints that don't call the LLM, and Pip's
prepared sentences (the LLM is switched off here, so the tests are fast and always give the same result)."""

import pytest

from services import llm_service

STORY = "the_closed_door"
SCENE = "boxes_at_the_door"


@pytest.fixture
def no_llm(monkeypatch):
    """As if Ollama were not running: every LLM call fails, so Pip uses the prepared sentences."""
    def fail(**_kwargs):
        raise ConnectionError("no LLM in the tests")
    monkeypatch.setattr(llm_service._client, "chat", fail)


def check(client, option, attempt=1, language="en"):
    body = {"scene_id": SCENE, "child_answer": option, "attempt": attempt, "language": language, "pip_name": "Pip"}
    return client.post(f"/api/stories/{STORY}/check", json=body)


@pytest.mark.parametrize("language", ["en", "it"])
def test_story_for_the_browser_has_no_answers(client, language):
    story = client.get(f"/api/stories/{STORY}?language={language}").json()
    assert story["mode"] == "observer"
    scene = story["scenes"][0]
    assert scene["speaker"] == "Elena" and scene["actor"] == "Tommaso"
    assert scene["situation"] and scene["quote"]
    assert "correct" not in scene and "hidden_meaning" not in scene
    assert all(set(o) == {"id", "text", "image", "preview"} for o in scene["options"])  # no reactions, no lines
    assert all(o["preview"] for o in scene["options"])                              # hover text is there


def test_wrong_picture_tommaso_and_elena(client):
    r = check(client, "B").json()
    assert r["is_correct"] is False and r["outcome"] == "retry" and r["scene_done"] is False
    assert r["actor"] == {"name": "Tommaso", "says": "Look at my drawing, it's an animal!"}
    assert r["reaction"]["speaker"] == "Elena" and r["reaction"]["emotion"] == "sad"
    assert r["correct_answer"] is None                                           # not given away yet
    assert r["for_grown_up"]["hidden_meaning"]                                   # for the pause


def test_right_picture(client):
    r = check(client, "C").json()
    assert r["is_correct"] is True and r["outcome"] == "correct" and r["scene_done"] is True
    assert r["correct_answer"] == "C"
    assert r["action"]["text"] == "Tommaso opens the door for Elena."            # not changed into "Pip ..."


def test_third_try_reveals(client):
    assert check(client, "A", attempt=2).json()["outcome"] == "hint"
    assert check(client, "A", attempt=3).json()["outcome"] == "reveal"


def test_italian_lines(client):
    r = check(client, "C", language="it").json()
    assert r["actor"]["says"] == "Ci penso io! Vai pure prima che cada tutto!"


def test_hint_button(client):
    r = client.post(f"/api/stories/{STORY}/hint", json={"scene_id": SCENE, "language": "en"})
    assert r.status_code == 200
    assert "Elena's hands" in r.json()["hint"]
    assert "open the door" not in r.json()["hint"]                               # a clue, not the answer


def test_hint_unknown_scene(client):
    assert client.post(f"/api/stories/{STORY}/hint", json={"scene_id": "nope"}).status_code == 404


def test_restaurant_story_still_has_pip_acting(client):
    body = {"scene_id": "ready_to_order", "child_answer": "A", "language": "en", "pip_name": "Pip"}
    r = client.post("/api/stories/the_secret_message/check", json=body).json()
    assert r["actor"] is None
    assert r["action"]["text"].startswith("Pip ")


def test_pip_without_llm_talks_about_elena(client, no_llm):
    narration = client.post(f"/api/stories/{STORY}/narrate",
                            json={"scene_id": SCENE, "language": "en", "pip_name": "Pip"}).json()["narration"]
    assert "Elena" in narration and "open the door" not in narration
    body = {"scene_id": SCENE, "child_answer": "A", "attempt": 1, "language": "en", "pip_name": "Pip"}
    speech = client.post(f"/api/stories/{STORY}/answer", json=body).json()["speech"]
    assert "Elena" in speech and "open the door" not in speech


def test_observer_prompt():
    prompt = llm_service.system_prompt("en", "Pip", "the storyteller", observer=True)
    assert "together with the child" in prompt and "unless you are told what happens now" in prompt
    assert "you do now" not in prompt


def test_welcome_screen_greets_without_giving_the_story_away(client, no_llm):
    for lang, hello in (("en", "Thank you for being here"), ("it", "Grazie di essere qui")):
        data = client.post(f"/api/stories/{STORY}/welcome", json={"language": lang, "pip_name": "Pip"}).json()
        assert hello in data["welcome"]
        assert "door" not in data["welcome"].lower() and "porta" not in data["welcome"].lower()
        assert data["title"]
    named = client.post(f"/api/stories/{STORY}/welcome",
                        json={"language": "en", "pip_name": "Pip", "child_name": "Sofia"}).json()
    assert "Sofia" in named["welcome"]


def test_found_secret_messages_in_progress(no_llm):
    from services import progress

    attempts = [
        {"story_id": STORY, "scene_id": SCENE, "is_correct": 0, "attempt_number": 1, "outcome": "retry",
         "created_at": "2026-11-27 10:00:00"},
        {"story_id": STORY, "scene_id": SCENE, "is_correct": 1, "attempt_number": 2, "outcome": "correct",
         "created_at": "2026-11-27 10:01:00"},
        {"story_id": "no_such_story", "scene_id": "x", "is_correct": 1, "attempt_number": 1, "outcome": "correct",
         "created_at": "2026-11-27 10:02:00"},
    ]
    found = progress._found_secrets(attempts, "it")
    assert len(found) == 1
    assert found[0]["how"] == "second_try" and found[0]["category"] == "hidden_requests"
    assert "Elena" in found[0]["meaning"] and found[0]["quote"]
    assert progress._scenes_by_category()["hidden_requests"]
