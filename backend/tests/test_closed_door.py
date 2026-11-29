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
    assert r["actor"] == {"name": "Tommaso", "says": "I think tomorrow at school they'll have us draw savanna animals!"}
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


def test_hint_button(client, no_llm):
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


# ---------- the exercise screen from the prototype (Figma "Exercise 1"): Tommaso is the face in the question bar
def post(client, path, **body):
    return client.post(f"/api/stories/{STORY}/{path}", json={"scene_id": SCENE, **body})


@pytest.mark.parametrize("language", ["en", "it"])
def test_setup_without_llm_is_the_situation(client, no_llm, language):
    r = post(client, "setup", language=language).json()
    story = client.get(f"/api/stories/{STORY}?language={language}").json()
    assert r["setup"] == story["scenes"][0]["situation"]


@pytest.mark.parametrize("option", ["A", "B", "C"])
def test_each_picture_has_a_description_and_an_intro(client, no_llm, option):
    d = post(client, "describe", option_id=option).json()
    assert d["option_id"] == option and len(d["description"]) > 20
    i = post(client, "intro", option_id=option).json()
    assert i["intro"].endswith("says:") and i["name"] == "Tommaso" and i["says"]


def test_intro_in_italian_ends_with_dice(client, no_llm):
    assert post(client, "intro", option_id="B", language="it").json()["intro"].endswith("dice:")


def test_intro_and_describe_reject_unknown_pictures(client):
    assert post(client, "describe", option_id="Z").status_code == 400
    assert post(client, "intro", option_id="Z").status_code == 400


def test_prepared_hints_come_one_after_the_other(client, no_llm):
    first = post(client, "hint", previous=[]).json()["hint"]
    second = post(client, "hint", previous=[first]).json()["hint"]
    assert first.startswith("Look at Elena's hands") and second != first
    assert post(client, "hint", previous=[first, second, "x"]).json()["hint"] == first   # round again


def test_review_wrong_picture_says_one_of_its_lines(client, no_llm):
    r = post(client, "review", child_answer="B", attempt=1).json()
    assert r["is_correct"] is False and r["scene_done"] is False and r["correct_answer"] is None
    assert r["name"] == "Tommaso"
    assert r["speech"] in ["Maybe he didn't realize her hands are full!",
                           "Hmm, Tommaso is so busy drawing... maybe he didn't notice Elena needs help!"]


def test_review_right_picture_congratulates(client, no_llm):
    r = post(client, "review", child_answer="C", attempt=2, language="it").json()
    assert r["is_correct"] is True and r["scene_done"] is True and r["correct_answer"] == "C"
    assert r["speech"].startswith("Bravissimo, hai aiutato Elena")


def test_review_is_saved_for_a_logged_in_child(client, no_llm):
    from tests.conftest import make_child, make_therapist
    therapist = make_therapist()
    child = make_child(therapist["therapist"]["id"])
    token = client.post("/api/auth/child-login", json={"code": child["code"]}).json()["token"]
    auth = {"Authorization": f"Bearer {token}"}
    run = client.post(f"/api/stories/{STORY}/start", json={"language": "en"}, headers=auth).json()["run_id"]
    for answer, attempt in (("A", 1), ("C", 2)):
        client.post(f"/api/stories/{STORY}/review", headers=auth,
                    json={"scene_id": SCENE, "child_answer": answer, "attempt": attempt, "run_id": run})
    done = client.post(f"/api/stories/{STORY}/finish", headers=auth,
                       json={"language": "en", "run_id": run, "solved_scene_ids": [SCENE]}).json()
    assert done["summary"]["solved"] == 1


def test_the_llm_answers_are_checked(monkeypatch):
    """A description in first person or an intro that doesn't end with 'says:' is not used."""
    answers = iter(['{"speech": "I see Tommaso drawing. We wait."}', '{"speech": "I see it."}'])

    class Reply:
        def __init__(self, content):
            self.message = type("M", (), {"content": content})()
    monkeypatch.setattr(llm_service._client, "chat", lambda **_k: Reply(next(answers)))
    scene = {"speaker": "Elena", "actor": "Tommaso"}
    assert llm_service.describe_picture("en", scene, "facts", "prepared") == "prepared"

    answers = iter(['{"speech": "Tommaso taps his pencil says:"}', '{"speech": "Tommaso smiles and says:"}'])
    assert llm_service.card_intro("en", scene, "facts", "prepared") == "Tommaso smiles and says:"


def test_a_hint_that_names_the_answer_is_not_used(monkeypatch):
    """Seen with qwen2.5:3b: "So Tommaso should open the door for her." gives the answer away."""
    class Reply:
        def __init__(self, content):
            self.message = type("M", (), {"content": content})()
    answers = iter(['{"speech": "Elena cannot reach the handle. So Tommaso should open it for her?"}',
                    '{"speech": "Look at her hands. What could a friend do?"}'])
    monkeypatch.setattr(llm_service._client, "chat", lambda **_k: Reply(next(answers)))
    scene = {"speaker": "Elena", "actor": "Tommaso", "situation": "", "correct_text": "Tommaso opens the door.",
             "hint": "", "answer_words": ["open the door", "opens the door"]}
    assert llm_service.give_hint("en", scene, "picture", "prepared") == "Look at her hands. What could a friend do?"


def test_tommaso_does_not_call_the_child_tommaso(monkeypatch):
    class Reply:
        def __init__(self, content):
            self.message = type("M", (), {"content": content})()
    answers = iter(['{"speech": "Great job, Tommaso! You helped Elena."}', '{"speech": "Great job! You helped Elena."}'])
    monkeypatch.setattr(llm_service._client, "chat", lambda **_k: Reply(next(answers)))
    scene = {"speaker": "Elena", "actor": "Tommaso", "situation": "", "correct_text": "x", "hidden_meaning": "y"}
    assert llm_service.congratulate("en", scene, "picture", "prepared") == "Great job! You helped Elena."


def test_a_hint_never_says_the_right_action(monkeypatch):
    """Seen with qwen2.5:3b: "A helpful friend would open the door for her." is the answer, even without a name."""
    class Reply:
        def __init__(self, content):
            self.message = type("M", (), {"content": content})()
    answers = iter(['{"speech": "Her hands are full. A helpful friend would open the door for her?"}',
                    '{"speech": "Her hands are full. Which friend notices it?"}'])
    monkeypatch.setattr(llm_service._client, "chat", lambda **_k: Reply(next(answers)))
    scene = {"speaker": "Elena", "actor": "Tommaso", "situation": "", "correct_text": "Tommaso opens the door.",
             "hint": "", "answer_words": ["open the door", "opens the door"]}
    assert llm_service.give_hint("en", scene, "picture", "prepared") == "Her hands are full. Which friend notices it?"


@pytest.mark.parametrize("language", ["en", "it"])
def test_describe_the_whole_scene_for_the_question_bar(client, no_llm, language):
    r = post(client, "describe", language=language).json()
    story = client.get(f"/api/stories/{STORY}?language={language}").json()
    assert r["option_id"] is None and r["description"] == story["scenes"][0]["situation"]


def test_the_scene_description_never_says_the_answer(monkeypatch):
    class Reply:
        def __init__(self, content):
            self.message = type("M", (), {"content": content})()
    answers = iter(['{"speech": "Elena has many boxes. Tommaso could open the door for her."}',
                    '{"speech": "Elena has many boxes. Tommaso is drawing next to her."}'])
    monkeypatch.setattr(llm_service._client, "chat", lambda **_k: Reply(next(answers)))
    scene = {"speaker": "Elena", "actor": "Tommaso", "correct_text": "x", "answer_words": ["open the door"]}
    assert llm_service.describe_picture("en", scene, "facts", "prepared", forbidden=llm_service.answer_phrases(scene)) \
        == "Elena has many boxes. Tommaso is drawing next to her."
