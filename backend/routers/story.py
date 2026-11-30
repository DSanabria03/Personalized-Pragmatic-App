"""
Story API: the frontend calls these while the child plays a story.

    GET  /api/stories?language=en                    therapist only: every story with its exercises (scenes)
                                                     and their hidden meaning (the "Activities" page)
    GET  /api/stories/{story_id}?language=en         story + scenes, WITHOUT the correct answers
    POST /api/stories/{story_id}/narrate             Pip tells what happens in a scene
    POST /api/stories/{story_id}/check               child picked an option -> right or not, Pip's action, the
                                                     customer's reaction (instant, no LLM, nothing saved)
    POST /api/stories/{story_id}/answer              the same + Pip's sentence (LLM), and the answer is saved
    POST /api/stories/{story_id}/start               a logged-in child starts playing -> run_id
    POST /api/stories/{story_id}/finish              Pip celebrates at the end + the results ("Great job" screen)
    POST /api/stories/{story_id}/hint                the scene's clue for the Hint button (nothing saved): fixed text,
                                                     or for observer stories a new clue by the LLM each time

The exercise screen of observer stories (Figma "Exercise 1", the face in the question bar is the actor):
    POST /api/stories/{story_id}/setup               the narrator sets the scene (top of the screen)
    POST /api/stories/{story_id}/describe            the actor describes what is happening (question bar, after the
                                                     story), or one picture (option_id)
    POST /api/stories/{story_id}/intro               the chosen picture: the narrator's "Tommaso says:" + his line
    POST /api/stories/{story_id}/review              "Review the answer": right or not + the actor's sentence,
                                                     and the answer is saved (like /answer)

If a child is logged in (Authorization: Bearer <token>), every answer is saved (SQLite, database.py) and the
results count for their progress and the therapist's dashboard. Pip also uses the child's name.
Answers of guests (nobody logged in) are not saved: every attempt in the database belongs to a child.

Stories live in data/stories/<story_id>.json. Text there can be a plain string or {"en": "...", "it": "..."}.
"pip_role" (story or scene) says which character Pip plays, e.g. the waiter or one of the customers.
"mode": "observer" (optional): Pip is the storyteller and watches with the child, and another character, the
scene's "actor" (e.g. Tommaso), does what the child chose and says the option's "actor_says" line.
"characters" (optional): the voice of each character, {"Elena": {"voice": "female"}, "Tommaso": {"voice": "male"}}
(see routers/tts.py). A character that isn't listed gets a boy's voice.
"""

import json
import random
import re
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import AfterValidator, BaseModel, Field

from dependencies import CurrentTherapist, OptionalUser
from services import llm_service, progress

router = APIRouter(prefix="/api/stories", tags=["stories"])

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
STORIES_DIR = DATA_DIR / "stories"
STORY_ID = re.compile(r"[a-z0-9_]{1,64}")   # file names in data/stories (no "/" or "..")
MAX_TRIES_BEFORE_REVEAL = 3


# ---------- helpers ----------
def pick(value, lang):
    """Get the text in the right language (falls back to English)."""
    if isinstance(value, dict):
        return value.get(lang) or value.get("en") or next(iter(value.values()), "")
    return value


def check_language(lang: str) -> str:
    if lang not in llm_service.LANGUAGES:
        raise HTTPException(400, f"language must be one of {list(llm_service.LANGUAGES)}")
    return lang


def load_story(story_id: str) -> dict:
    path = STORIES_DIR / f"{story_id}.json"
    if not STORY_ID.fullmatch(story_id) or not path.is_file():
        raise HTTPException(404, f"Story '{story_id}' not found")
    return json.loads(path.read_text(encoding="utf-8"))


def localized_scene(scene: dict, lang: str) -> dict:
    """Scene in one language, including the correct answer (backend only!)."""
    options = []
    for o in scene["options"]:
        reaction = o.get("reaction") or {}
        options.append({
            "id": o["id"],
            "text": pick(o["text"], lang),
            "image": o.get("image"),
            "animation": o.get("animation"),          # future: GIF/video of Pip doing this action
            "actor_says": pick(o.get("actor_says", ""), lang),   # observer stories: what the actor says
            "preview": pick(o.get("preview", ""), lang),         # shown while hovering: what starts to happen
            # the exercise screen of observer stories (Figma "Exercise 1"): what the picture shows, and the
            # prepared sentences for when the LLM is not available
            "picture": pick(o.get("picture", ""), lang),
            "picture_fallback": pick(o.get("picture_fallback", ""), lang),
            "intro_fallback": pick(o.get("intro_fallback", ""), lang),
            "review_lines": pick(o.get("review_lines") or [], lang),   # said when this picture doesn't fit
            "reaction": {                              # how the customer reacts when Pip does this
                "emotion": reaction.get("emotion", "neutral"),
                "description": pick(reaction.get("description", ""), lang),
                "says": pick(reaction.get("says", ""), lang),
            },
        })
    return {
        "id": scene["id"],
        "speaker": scene["speaker"],
        "actor": scene.get("actor", ""),           # observer stories: who does what the child chose
        "listener": pick(scene.get("listener", ""), lang),
        "situation": pick(scene["situation"], lang),
        "quote": pick(scene["quote"], lang),
        "question": pick(scene["question"], lang),
        "image": scene.get("image"),
        "options": options,
        "correct": scene["correct"],
        "correct_text": next(o["text"] for o in options if o["id"] == scene["correct"]),
        "hidden_meaning": pick(scene["hidden_meaning"], lang),
        "hint": pick(scene.get("hint", ""), lang),
        "hints": pick(scene.get("hints") or [], lang),                  # prepared hints, one after the other
        "picture": pick(scene.get("picture", ""), lang),                # what the big picture at the top shows
        "congratulation": pick(scene.get("congratulation", ""), lang),  # prepared sentence for the right picture
        "after_right_action": pick(scene.get("after_right_action", ""), lang),
        "answer_words": pick(scene.get("answer_words") or [], lang),
    }


def pip_role(story: dict, raw_scene: dict, lang: str) -> str:
    """Which character Pip plays: the scene's own pip_role if it has one, otherwise the story's."""
    return pick(raw_scene.get("pip_role") or story.get("pip_role") or "a helper in the story", lang)


def is_observer(story: dict) -> bool:
    """Observer story: Pip watches with the child, another character acts (see the top of this file)."""
    return story.get("mode") == "observer"


def find_scene(story: dict, scene_id: str) -> tuple[int, dict]:
    for i, scene in enumerate(story["scenes"]):
        if scene["id"] == scene_id:
            return i, scene
    raise HTTPException(404, f"Scene '{scene_id}' not found in story '{story['id']}'")


def logged_in_child(user: dict | None) -> dict | None:
    """The child who is playing, if the browser sent a child's login token."""
    return user["child"] if user and user["role"] == "child" else None


def child_name_for(child: dict | None, fallback: str | None) -> str | None:
    return llm_service.clean_name(child["name"] if child else fallback)


# ---------- request / response shapes ----------
# Names sent by the browser end up in the LLM's instructions: keep only a safe short name.
PipName = Annotated[str, AfterValidator(lambda name: llm_service.clean_name(name) or "Pip")]
ChildName = Annotated[str | None, AfterValidator(llm_service.clean_name)]
RunId = Annotated[int, Field(ge=0, lt=2**63)]    # SQLite can't take bigger numbers

class NarrateRequest(BaseModel):
    scene_id: str
    language: str = "en"
    pip_name: PipName = "Pip"
    child_name: ChildName = None   # only used when no child is logged in (otherwise the name comes from the account)


class AnswerRequest(BaseModel):
    scene_id: str
    child_answer: str          # option id, e.g. "C"
    attempt: int = Field(default=1, ge=1, le=20)   # 1 = first try on this scene
    language: str = "en"
    pip_name: PipName = "Pip"
    child_code: str | None = None   # old: guests only (logged-in children are known from their token)
    child_name: ChildName = None
    run_id: RunId | None = None     # from /start, links the answer to this play-through


class StartRequest(BaseModel):
    language: str = "en"


class SceneResult(BaseModel):
    scene_id: str
    attempts: int = 0
    solved: bool = False


class FinishRequest(BaseModel):
    language: str = "en"
    pip_name: PipName = "Pip"
    child_name: ChildName = None
    solved_scene_ids: list[str] = []
    run_id: RunId | None = None
    results: list[SceneResult] = []   # for guests; for logged-in children the database is used


# ---------- endpoints ----------
@router.get("")
def list_stories(_therapist: CurrentTherapist, language: str = "en"):
    """For the therapist's "Activities" page: what each exercise shows and the meaning the child should find."""
    lang = check_language(language)
    stories = []
    for path in sorted(STORIES_DIR.glob("*.json")):
        story = load_story(path.stem)
        exercises = []
        for raw in story["scenes"]:
            s = localized_scene(raw, lang)
            exercises.append({k: s[k] for k in ("id", "speaker", "situation", "quote", "question", "hidden_meaning")})
        stories.append({"id": story["id"], "category": story.get("category"), "title": pick(story["title"], lang),
                        "setting": pick(story["setting"], lang), "exercises": exercises})
    return {"stories": stories}


@router.get("/{story_id}")
def get_story(story_id: str, language: str = "en"):
    lang = check_language(language)
    story = load_story(story_id)
    scenes = []
    for raw in story["scenes"]:
        s = localized_scene(raw, lang)
        public = {k: s[k] for k in ("id", "speaker", "actor", "listener", "situation", "quote", "question", "image")}
        # options without reactions: a happy reaction would give the answer away in the browser
        public["options"] = [{k: o[k] for k in ("id", "text", "image", "preview")} for o in s["options"]]
        scenes.append(public)
    return {
        "id": story["id"],
        "category": story.get("category"),
        "title": pick(story["title"], lang),
        "setting": pick(story["setting"], lang),
        "mode": story.get("mode", "pip_acts"),
        "language": lang,
        # whose voice each character has (Pip's own voice is separate): {"Elena": {"voice": "female"}, ...}
        "characters": {name: {"voice": c.get("voice", "male")} for name, c in (story.get("characters") or {}).items()},
        "scenes": scenes,          # no "correct" here, so it can't be peeked at in the browser
    }


class WelcomeRequest(BaseModel):
    language: str = "en"
    pip_name: PipName = "Pip"
    child_name: ChildName = None


@router.post("/{story_id}/welcome")
def welcome(story_id: str, req: WelcomeRequest, user: OptionalUser):
    """Welcome screen before the story: Pip says hello and thanks the child for being there (LLM, with a
    prepared sentence if the LLM is not available). Says nothing about the scene, so nothing is given away."""
    lang = check_language(req.language)
    story = load_story(story_id)
    first = story["scenes"][0]
    speech = llm_service.welcome(
        lang, req.pip_name, pip_role(story, first, lang), pick(story["title"], lang), pick(story["setting"], lang),
        child_name=child_name_for(logged_in_child(user), req.child_name),
    )
    return {"story_id": story["id"], "welcome": speech, "title": pick(story["title"], lang)}


@router.post("/{story_id}/narrate")
def narrate(story_id: str, req: NarrateRequest, user: OptionalUser):
    lang = check_language(req.language)
    story = load_story(story_id)
    index, raw = find_scene(story, req.scene_id)
    scene = localized_scene(raw, lang)
    previous = localized_scene(story["scenes"][index - 1], lang) if index > 0 else None
    speech = llm_service.narrate_scene(
        lang, req.pip_name, pip_role(story, raw, lang), pick(story["setting"], lang), scene, previous,
        is_first=(index == 0), child_name=child_name_for(logged_in_child(user), req.child_name),
        observer=is_observer(story),
    )
    return {"scene_id": scene["id"], "narration": speech, "speaker": scene["speaker"],
            "listener": scene["listener"], "quote": scene["quote"]}


def evaluate(story_id: str, req: AnswerRequest):
    """The part of an answer that comes from the story file, no LLM: is it right, what Pip does,
    how the customer reacts. Fast, so the screen can show it while Pip's sentence is still being written."""
    lang = check_language(req.language)
    story = load_story(story_id)
    _, raw = find_scene(story, req.scene_id)
    scene = localized_scene(raw, lang)

    picked = next((o for o in scene["options"] if o["id"] == req.child_answer), None)
    if picked is None:
        raise HTTPException(400, f"Option '{req.child_answer}' does not exist in scene '{scene['id']}'")

    is_correct = req.child_answer == scene["correct"]      # the code decides, not the LLM
    if is_correct:
        outcome = "correct"
    elif req.attempt >= MAX_TRIES_BEFORE_REVEAL:
        outcome = "reveal"
    elif req.attempt == MAX_TRIES_BEFORE_REVEAL - 1:
        outcome = "hint"
    else:
        outcome = "retry"
    scene_done = outcome in ("correct", "reveal")

    result = {
        "is_correct": is_correct,
        "outcome": outcome,                  # correct | retry | hint | reveal
        "scene_done": scene_done,            # true -> show "Continue"
        "correct_answer": scene["correct"] if scene_done else None,
        "hidden_meaning": scene["hidden_meaning"] if scene_done else None,
        # what Pip does and how the customer reacts (shown and spoken before Pip's sentence)
        "action": {
            "text": picked["text"] if is_observer(story) else llm_service.as_pip(picked["text"], req.pip_name),
            "image": picked["image"],
            "animation": picked["animation"],
        },
        "reaction": {"speaker": scene["speaker"], **picked["reaction"]},
        # observer stories: the actor (e.g. Tommaso) does the chosen option and says this line first
        "actor": {"name": scene["actor"], "says": picked["actor_says"]} if is_observer(story) else None,
        # for the pause after the first try: helps the therapist / grown-up talk it through with the child
        "for_grown_up": {"hint": scene["hint"], "hidden_meaning": scene["hidden_meaning"]} if outcome == "retry" else None,
    }
    return lang, story, raw, scene, picked, result


@router.post("/{story_id}/check")
def check(story_id: str, req: AnswerRequest):
    """Instant answer without Pip's sentence (nothing is saved). The screen calls this and /answer at the
    same time: it shows Pip's action and the customer's reaction right away, and Pip's sentence when it's ready."""
    return evaluate(story_id, req)[-1]


@router.post("/{story_id}/answer")
def answer(story_id: str, req: AnswerRequest, user: OptionalUser):
    lang, story, raw, scene, picked, result = evaluate(story_id, req)
    child = logged_in_child(user)
    is_correct, outcome = result["is_correct"], result["outcome"]

    speech = llm_service.react_to_answer(
        lang, req.pip_name, pip_role(story, raw, lang), scene, picked["text"], outcome, req.attempt,
        reaction=picked["reaction"]["description"],
        child_name=child_name_for(child, req.child_name),
        observer=is_observer(story),
    )

    if child:   # saved for the child's progress and the therapist's dashboard
        progress.record_attempt(child["id"], req.run_id, story_id, scene["id"], lang, req.child_answer,
                                is_correct, req.attempt, outcome, speech)

    return {**result, "speech": speech}      # the same as /check, plus Pip's sentence


@router.post("/{story_id}/start")
def start(story_id: str, req: StartRequest, user: OptionalUser):
    """A logged-in child starts the story: creates a 'run' so all answers of this play-through belong together."""
    lang = check_language(req.language)
    load_story(story_id)
    child = logged_in_child(user)
    if not child:
        return {"run_id": None, "child": None}
    return {"run_id": progress.start_run(child["id"], story_id, lang), "child": {"name": child["name"]}}


@router.post("/{story_id}/finish")
def finish(story_id: str, req: FinishRequest, user: OptionalUser):
    lang = check_language(req.language)
    story = load_story(story_id)
    child = logged_in_child(user)
    total = len(story["scenes"])

    # The results of this play-through (numbers for the "Great job" screen)
    summary, before, after = None, None, None
    if child and req.run_id:
        before = progress.child_progress(child["id"], lang)
        summary = progress.finish_run(child["id"], req.run_id, total)
        after = progress.child_progress(child["id"], lang)
    if summary is None:
        summary = progress.summarize([r.model_dump() for r in req.results], total)

    solved_ids = req.solved_scene_ids or [r.scene_id for r in req.results if r.solved]
    meanings = [localized_scene(s, lang)["hidden_meaning"] for s in story["scenes"]
                if not solved_ids or s["id"] in solved_ids]
    role = pick(story.get("pip_role") or "a helper in the story", lang)
    speech = llm_service.finish_story(lang, req.pip_name, role, pick(story["title"], lang), meanings,
                                      child_name=child_name_for(child, req.child_name),
                                      observer=is_observer(story))

    result = {"speech": speech, "summary": summary, "progress": after, "new_badges": [], "level_up": False}
    if before and after:
        had = {b["id"] for b in before["badges"] if b["earned"]}
        result["new_badges"] = [b for b in after["badges"] if b["earned"] and b["id"] not in had]
        result["level_up"] = after["level"] > before["level"]
    return result


ShortText = Annotated[str, Field(max_length=400)]


class HintRequest(BaseModel):
    scene_id: str
    language: str = "en"
    previous: list[ShortText] = Field(default=[], max_length=10)   # hints already given: the next one is different


@router.post("/{story_id}/hint")
def hint(story_id: str, req: HintRequest):
    """The scene's clue for the Hint button. Fixed text from the story file (never the answer); observer stories
    ask the LLM for a new clue each time, with the story's prepared hints (one after the other) as fallback."""
    lang = check_language(req.language)
    story = load_story(story_id)
    _, raw = find_scene(story, req.scene_id)
    scene = localized_scene(raw, lang)
    if not is_observer(story):
        return {"scene_id": raw["id"], "hint": scene["hint"]}
    prepared = scene["hints"] or [scene["hint"]]
    fallback = prepared[len(req.previous) % len(prepared)]
    speech = llm_service.give_hint(lang, scene, scene["picture"], fallback, req.previous)
    return {"scene_id": raw["id"], "hint": speech}


# ---------- the exercise screen of observer stories ----------
class SceneRequest(BaseModel):
    scene_id: str
    language: str = "en"


class PictureRequest(BaseModel):
    scene_id: str
    option_id: str
    language: str = "en"


class DescribeRequest(BaseModel):
    scene_id: str
    option_id: str | None = None   # None: the whole scene (the question bar, after the story)
    language: str = "en"


def picture_of(story_id: str, req: PictureRequest):
    lang = check_language(req.language)
    story = load_story(story_id)
    _, raw = find_scene(story, req.scene_id)
    scene = localized_scene(raw, lang)
    option = next((o for o in scene["options"] if o["id"] == req.option_id), None)
    if option is None:
        raise HTTPException(400, f"Option '{req.option_id}' does not exist in scene '{scene['id']}'")
    return lang, scene, option


@router.post("/{story_id}/setup")
def setup(story_id: str, req: SceneRequest):
    """The narrator sets the scene in 2 sentences (top of the screen), before the speaker's own sentence."""
    lang = check_language(req.language)
    story = load_story(story_id)
    _, raw = find_scene(story, req.scene_id)
    scene = localized_scene(raw, lang)
    text = llm_service.setup_scene(lang, pick(story["setting"], lang), scene, scene["picture"])
    return {"scene_id": scene["id"], "setup": text}


@router.post("/{story_id}/describe")
def describe(story_id: str, req: DescribeRequest):
    """The actor (the face in the question bar) describes, from the outside, what is happening in the scene
    (no option_id) or in one picture. Never says if a picture is right."""
    if req.option_id is None:
        lang = check_language(req.language)
        _, raw = find_scene(load_story(story_id), req.scene_id)
        scene = localized_scene(raw, lang)
        text = llm_service.describe_picture(lang, scene, scene["picture"] or scene["situation"], scene["situation"],
                                            forbidden=llm_service.answer_phrases(scene))
        return {"option_id": None, "description": text}
    lang, scene, option = picture_of(story_id, PictureRequest(**req.model_dump()))
    facts = option["picture"] or option["preview"] or option["text"]
    fallback = option["picture_fallback"] or option["preview"] or option["text"]
    # nobody helps in the pictures that don't fit: the description must not say so
    forbidden = [] if option["id"] == scene["correct"] else llm_service.HELP_WORDS[lang]
    return {"option_id": option["id"],
            "description": llm_service.describe_picture(lang, scene, facts, fallback, forbidden=forbidden)}


@router.post("/{story_id}/intro")
def intro(story_id: str, req: PictureRequest):
    """The picture the child chose: the narrator's short introduction ("Tommaso keeps drawing and says:") and
    the actor's line from the story file."""
    lang, scene, option = picture_of(story_id, req)
    facts = option["picture"] or option["text"]
    actor = scene["actor"] or scene["speaker"]
    fallback = option["intro_fallback"] or (f"{actor} dice:" if lang == "it" else f"{actor} says:")
    return {"option_id": option["id"],
            "intro": llm_service.card_intro(lang, scene, facts, fallback),
            "name": actor, "says": option["actor_says"]}


@router.post("/{story_id}/review")
def review(story_id: str, req: AnswerRequest, user: OptionalUser):
    """"Review the answer": is the chosen picture right? The actor congratulates (LLM) or says one of the picture's
    prepared lines. The answer is saved like /answer, so it counts for the child's progress."""
    lang, _story, _raw, scene, _picked, result = evaluate(story_id, req)
    child = logged_in_child(user)
    is_correct = result["is_correct"]
    picked_raw = next(o for o in scene["options"] if o["id"] == req.child_answer)
    if is_correct:
        fallback = scene["congratulation"] or scene["hidden_meaning"]
        speech = llm_service.congratulate(lang, scene, scene["picture"], fallback,
                                          child_name=child_name_for(child, req.child_name))
    else:
        lines = picked_raw["review_lines"] or [llm_service.FALLBACK_OBSERVER[lang]["retry"].format(
            speaker=scene["speaker"])]
        speech = random.choice(lines)
    if child:   # saved for the child's progress and the therapist's dashboard
        progress.record_attempt(child["id"], req.run_id, story_id, scene["id"], lang, req.child_answer,
                                is_correct, req.attempt, result["outcome"], speech)
    return {
        "is_correct": is_correct,
        "outcome": result["outcome"],
        "scene_done": is_correct,              # a picture that doesn't fit is locked, the child tries another one
        "correct_answer": scene["correct"] if is_correct else None,
        "hidden_meaning": scene["hidden_meaning"] if is_correct else None,
        "name": scene["actor"] or scene["speaker"],
        "speech": speech,
    }
