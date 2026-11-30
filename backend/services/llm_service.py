"""
Pip's voice: everything that talks to the LLM lives here.

Pip PLAYS A CHARACTER inside the story (set by "pip_role" in the story file, e.g. the waiter at the
restaurant; a single scene can override it, e.g. Pip as one of the customers). Pip speaks in first person
and the child is Pip's helper: together they figure out what the other characters really mean.

Pip's jobs (from the tutors' feedback):
  1. Storyteller  - introduces the story and links the scenes ("Oh look, another table needs me!")
  2. Explainer    - after the answer, says what the customer really meant and what Pip does now
  3. Motivator    - thanks the child, encourages, gives clues; never says "wrong" or "mistake"

What Pip does NOT do: decide if an answer is correct. The story JSON says which option is correct and
routers/story.py checks it in code. The LLM only gets the correct answer when it may explain it.

How we keep a small model on track:
  - instructions are short plain sentences, not code
  - every job comes with one full example conversation from a DIFFERENT story (the toy shop),
    so the model copies the style but not the content
  - check_speech() throws away answers that invent dialogue, give the answer away or are too long;
    the model gets one more try, then Pip uses a prepared sentence

The LLM runs locally in Ollama (https://ollama.com). If Ollama is not running, every function returns
a prepared sentence instead, so the game never freezes.

Settings (environment variables / .env):
    OLLAMA_HOST       default http://localhost:11434 (in Docker: http://ollama:11434)
    LLM_MODEL         default qwen2.5:3b (fast enough on a MacBook Air)
    LLM_THINK         optional "false" for models that "think" before answering (e.g. Qwen) -> faster
    LLM_TIMEOUT       seconds to wait for each answer of the model, default 15 (then Pip uses a prepared sentence)

warm_up() is called when the server starts: it loads the model into Ollama's memory in the background, so the
child's first sentence doesn't wait for that (loading takes 10-30 s on a laptop without a graphics card).
"""

import json
import os
import re
import time

from ollama import Client
from pydantic import BaseModel

OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
LLM_MODEL = os.getenv("LLM_MODEL", "qwen2.5:3b")
LLM_THINK = os.getenv("LLM_THINK")            # None = don't send the option at all
LLM_TIMEOUT = float(os.getenv("LLM_TIMEOUT", "15"))
WARM_UP_TIMEOUT = 180   # loading the model can take much longer than one answer

LANGUAGES = {"en": "English", "it": "Italian"}

_client = Client(host=OLLAMA_HOST, timeout=LLM_TIMEOUT)


def warm_up():
    """Loads the model into Ollama's memory (a request with an empty prompt only loads it, it writes nothing).
    Runs in the background when the server starts; if Ollama is off, Pip simply uses the prepared sentences."""
    started = time.monotonic()
    try:
        Client(host=OLLAMA_HOST, timeout=WARM_UP_TIMEOUT).generate(model=LLM_MODEL, prompt="")
    except Exception as error:   # Ollama off, model not downloaded...
        print(f"[llm] could not load {LLM_MODEL} ({type(error).__name__}: {error})")
        return
    print(f"[llm] {LLM_MODEL} is ready ({time.monotonic() - started:.1f} s)")


class PipSays(BaseModel):
    """The only thing the LLM is allowed to return."""
    speech: str


def system_prompt(lang: str, pip_name: str, role: str, observer: bool = False) -> str:
    if observer:   # Pip watches the story together with the child; another character acts
        together = ("You watch the other characters together with the child. They sometimes say things in an "
                    "indirect way, and together you find out what they really want.")
        solving = "unless you are told what happens now"
    else:          # Pip plays a character and does what the child suggests
        together = ("The other characters sometimes say things in an indirect way, and the child helps you "
                    "understand what they really want.")
        solving = "unless you are told what you do now"
    return f"""You are {pip_name}. In this story you are {role}. You talk to a child aged 6 to 10 who is your helper.
You always speak as {pip_name} in first person ("I", "me", "my"). You never speak as another character.
{together}

Rules:
- Speak {LANGUAGES[lang]} only.
- Short, simple, warm sentences for a small child. Respect the maximum number of sentences.
- Never invent words for other characters. Never use quotation marks.
- Never describe anyone solving the problem, {solving}.
- Never say "wrong", "mistake", "incorrect" or "bad".
- Only talk about the story. No emojis. Your words are read aloud.
Answer with JSON: {{"speech": "what you say"}}"""


# ---------- one example conversation per job, from a different story (the toy shop) ----------
EXAMPLES = {
    "intro": (
        "Start the story. Greet the child, say who you are, and ask the child to be your helper today. "
        "Then say what you see. End by saying we should listen to what the customer says to you. Maximum 4 sentences.\n"
        "Place: the toy shop\nWhat you see: Anna is standing next to the teddy bears and looking at the price.\nCustomer: Anna",
        "Hi friend, I'm Pip and today I work in the toy shop! Will you be my helper? "
        "Look, Anna is standing next to the teddy bears and looking at the price. Let's listen to what she says to me.",
    ),
    "next": (
        "Continue the story. Thank your helper for the last help, then notice someone new who needs you. "
        "Say what you see. End by saying we should listen to what the customer says to you. Maximum 3 sentences.\n"
        "What happened before: Pip wrapped the teddy bear and Anna went home happy.\n"
        "What you see now: A boy is standing at the puzzle shelf. The puzzle box is too high for him.\nCustomer: Leo",
        "Thanks to you, Anna went home with her teddy bear! Oh, look, Leo is standing at the puzzle shelf "
        "and the box is very high. Let's listen to what he says to me.",
    ),
    "correct": (
        "Your helper gave you the right idea. Talk to your helper with \"you\". Thank them happily, say what the customer really meant, "
        "and say what you do now. Maximum 3 sentences.\n"
        "Customer: Anna\nAnna said to you: This teddy bear is so soft.\n"
        "You did your helper's idea, and then: Anna smiles.\n"
        "What Anna really meant: I would like to buy this teddy bear.\n"
        "What you do now: Pip wraps the teddy bear for Anna.",
        "Yes, thank you, helper! Anna wasn't only talking about how soft it is, she wanted to buy the teddy bear. "
        "I'm wrapping it for her right now!",
    ),
    "retry": (
        "Your helper's idea does not fit yet. You already did it and saw how the customer reacted. "
        "Talk to your helper with \"you\": notice the customer's reaction kindly, then ask ONE simple question "
        "about what the customer really wants. Do not give the answer. Maximum 2 sentences.\n"
        "Customer: Anna\nAnna said to you: This teddy bear is so soft.\n"
        "You did your helper's idea, and then: Anna looks sad.\n"
        "Your helper's idea: Pip puts the teddy bear back on the shelf.",
        "Oh, Anna looks sad now. Why do you think she told me the teddy bear is so soft? What could she want?",
    ),
    "hint": (
        "Your helper tried again and it still does not fit. Talk to your helper with \"you\". Encourage them and give the clue in your own words. "
        "Do not give the answer. Maximum 2 sentences.\n"
        "Customer: Anna\nAnna said to you: This teddy bear is so soft.\n"
        "You did your helper's idea, and then: Anna looks confused.\nClue: Anna keeps hugging the teddy bear.",
        "You're thinking so hard, thank you! Here's a clue: Anna keeps hugging the teddy bear, what could she want?",
    ),
    "reveal": (
        "Your helper tried many times. Talk to your helper with \"you\". Say kindly that we figured it out together, say what the customer really meant "
        "and what you do now, and thank them for trying so hard. Maximum 3 sentences.\n"
        "Customer: Anna\nAnna said to you: This teddy bear is so soft.\n"
        "You did your helper's idea, and then: Anna looks confused.\n"
        "What Anna really meant: I would like to buy this teddy bear.\nWhat you do now: Pip wraps the teddy bear for Anna.",
        "We figured it out together! Anna really wanted to buy the teddy bear, so I'm wrapping it for her. "
        "Thank you for trying so hard!",
    ),
    "finish": (
        "The story is over. Talk to your helper with \"you\" and thank them for being a great helper, remember what the customers really meant, "
        "and say that people sometimes ask for things without saying them directly. Maximum 3 sentences.\n"
        "What the customers really meant: Anna wanted to buy the teddy bear; Leo needed help to reach the puzzle.",
        "What a busy day in the toy shop! Thanks to you, Anna got her teddy bear and Leo got his puzzle, "
        "even though they didn't say it directly. You're the best helper!",
    ),
}


# Observer stories ("mode": "observer" in the story file): Pip is the storyteller and watches the story with the
# child; another character (the "actor", e.g. Tommaso) does what the child chose. Same toy shop, other roles.
EXAMPLES_OBSERVER = {
    "welcome": (
        "The child just opened the game. Say hello warmly, say who you are, thank the child for being here, "
        "and say that together you will look at a little story and find a secret message. Do not tell the story "
        "yet. Maximum 3 sentences.\nStory: The teddy bear\nPlace: the toy shop",
        "Hi friend, I'm Pip! Thank you for being here with me today. Let's look at a little story in the toy shop "
        "together and find its secret message!",
    ),
    "intro": (
        "Start the story. You already said hello, so do not greet again. Say where we are and what you see, "
        "like a storyteller. End by saying we should listen to what the speaker says. Maximum 4 sentences.\n"
        "Place: the toy shop\nWhat you see: Anna is standing at the shelf and the teddy bear is up high. "
        "Leo is reading a comic next to her.\nSpeaker: Anna",
        "Our story starts in the toy shop. Look, Anna is standing at the shelf and the teddy bear is up high, "
        "while Leo reads his comic. Let's listen to what Anna says.",
    ),
    "next": (
        "Continue the story. Thank your helper, then say what you see now. End by saying we should listen to what "
        "the speaker says. Maximum 3 sentences.\n"
        "What happened before: Leo took the teddy bear down and Anna went home happy.\n"
        "What you see now: Leo drops all his marbles on the floor.\nSpeaker: Leo",
        "Thanks to you, Anna got her teddy bear! Oh no, now Leo dropped all his marbles. Let's listen to what he says.",
    ),
    "correct": (
        "Your helper chose the right idea. Talk to your helper with \"you\". Praise them happily, say what the "
        "speaker really meant, and say what happens now. Maximum 3 sentences.\n"
        "Speaker: Anna\nAnna said: I can never reach that teddy bear!\n"
        "Your helper chose: Leo takes the teddy bear down for Anna.\nThen: Anna smiles.\n"
        "What Anna really meant: Can you help me get the teddy bear?\n"
        "What happens now: Leo gives Anna the teddy bear.",
        "Yes, well done! Anna wasn't only saying that the shelf is high, she was asking for help. "
        "Now Leo gives her the teddy bear!",
    ),
    "retry": (
        "Your helper's idea does not fit yet. You saw how the speaker reacted. Talk to your helper with \"you\": "
        "notice the reaction kindly, then ask ONE simple question about what the speaker really wants. "
        "Do not give the answer. Maximum 2 sentences.\n"
        "Speaker: Anna\nAnna said: I can never reach that teddy bear!\n"
        "Your helper chose: Leo keeps reading his comic.\nThen: Anna looks sad.",
        "Oh, Anna looks a bit sad now. Why do you think she said the teddy bear is so high up?",
    ),
    "hint": (
        "Your helper tried again and it still does not fit. Talk to your helper with \"you\". Encourage them and "
        "give the clue in your own words. Do not give the answer. Maximum 2 sentences.\n"
        "Speaker: Anna\nAnna said: I can never reach that teddy bear!\n"
        "Then: Anna looks confused.\nClue: Anna is stretching her arms, but she is too small.",
        "You're thinking so hard, thank you! Here's a clue: Anna is stretching her arms, but she is too small.",
    ),
    "reveal": (
        "Your helper tried many times. Talk to your helper with \"you\". Say kindly that we figured it out together, "
        "say what the speaker really meant and what happens now, and thank them for trying so hard. "
        "Maximum 3 sentences.\n"
        "Speaker: Anna\nAnna said: I can never reach that teddy bear!\n"
        "What Anna really meant: Can you help me get the teddy bear?\n"
        "What happens now: Leo gives Anna the teddy bear.",
        "We figured it out together! Anna was asking for help, so Leo takes the teddy bear down for her. "
        "Thank you for trying so hard!",
    ),
    "finish": (
        "The story is over. Talk to your helper with \"you\" and thank them, remember what the characters really "
        "meant, and say that people sometimes ask for help without saying it directly. Maximum 3 sentences.\n"
        "What the characters really meant: Anna wanted help to get the teddy bear.",
        "What a great story! Anna asked for help without saying it directly, and you found out. "
        "You are a real secret-message detective!",
    ),
}


# ---------- checking what the model wrote ----------
def _sentences(text: str) -> int:
    return len([s for s in re.split(r"[.!?]+", text) if s.strip()])


# words from the toy-shop examples: if they show up, the model copied the example instead of the story
EXAMPLE_WORDS = ["anna", "leo", "teddy", "toy shop", "puzzle", "negozio di giocattoli", "orsacchiotto",
                 "comic", "fumetto", "marbles", "biglie"]
# Pip must talk TO the child, never ABOUT the child
ABOUT_THE_CHILD = ["the child", "the kid", "il bambino", "la bambina", "il bimbo", "la bimba"]


DEFAULT_PIP = "Pip"
# "I'm Milly", "I am Milly", "sono Milly", "mi chiamo Milly": the name Pip gives itself
# ("ci sono Mike" = "there is Mike", not Pip's name)
SAYS_OWN_NAME = re.compile(r"\b(?:I'm|I am|my name is|(?<![Cc]i )sono|mi chiamo)\s+([A-ZÀ-Ý][\w'-]*)")


def with_pip_name(text: str, pip_name: str) -> str:
    """The examples and the story files say "Pip". If the child chose another Pip (e.g. MILO), use that name
    everywhere, otherwise the small model mixes the two names up ("Thanks for helping Pip and Mike")."""
    if not text or pip_name == DEFAULT_PIP:
        return text
    return re.sub(rf"\b{DEFAULT_PIP}\b", pip_name, text)


def wrong_name(speech: str, pip_name: str) -> str | None:
    """Pip calls itself by another name, or says "Pip" although the child chose another one."""
    for name in SAYS_OWN_NAME.findall(speech):
        if name.lower() != pip_name.lower():
            return name
    if pip_name != DEFAULT_PIP and re.search(rf"\b{DEFAULT_PIP}\b", speech):
        return DEFAULT_PIP
    return None


def check_speech(speech: str, max_sentences: int, forbidden: list[str], required: list[str] = (),
                 pip_name: str = DEFAULT_PIP) -> str | None:
    """Returns a reason if the answer is not usable, or None if it's fine."""
    if not speech:
        return "empty"
    other = wrong_name(speech, pip_name)
    if other:
        return f"uses the wrong name for Pip: {other!r}"
    lower = speech.lower()
    for word in EXAMPLE_WORDS:
        if re.search(rf"\b{re.escape(word)}\b", lower):
            return f"copied the example: {word!r}"
    for phrase in ABOUT_THE_CHILD:
        if phrase in lower:
            return f"talks about the child instead of to the child: {phrase!r}"
    for name in required:
        if name.lower() not in lower:
            return f"does not mention {name}"
    if any(mark in speech for mark in ['"', "“", "”", "«", "»"]) or re.search(r"(^|\s)'[A-Z]", speech):
        return "contains quoted dialogue"
    if _sentences(speech) > max_sentences + 1:
        return "too long"
    for phrase in forbidden:
        if phrase and phrase.lower() in lower:
            return f"gives away or repeats: {phrase!r}"
    return None


def _chat(messages, fallback, max_sentences, forbidden=(), required=(), name=DEFAULT_PIP, extra_check=None):
    """Send the conversation to the model and check what it wrote. Two tries, then the prepared sentence.
    extra_check(speech) can return one more reason to reject the answer (or None)."""
    kwargs = {}
    if LLM_THINK is not None:
        kwargs["think"] = LLM_THINK.lower() == "true"
    for temperature in (0.6, 0.3):
        try:
            response = _client.chat(
                model=LLM_MODEL,
                messages=messages,
                format=PipSays.model_json_schema(),   # forces {"speech": "..."}
                options={"temperature": temperature},
                **kwargs,
            )
            speech = PipSays.model_validate_json(response.message.content).speech.strip()
        except Exception as error:  # Ollama off, model not downloaded, timeout, odd output...
            print(f"[llm] using fallback sentence ({type(error).__name__}: {error})")
            return fallback
        problem = check_speech(speech, max_sentences, list(forbidden), list(required), name)
        if problem is None and extra_check:
            problem = extra_check(speech)
        if problem is None:
            return speech
        print(f"[llm] answer rejected ({problem}): {speech}")
    print("[llm] using fallback sentence after 2 rejected answers")
    return fallback


def _ask(lang, pip_name, role, job, text, fallback, max_sentences, forbidden=(), required=(), observer=False):
    """Ask the model what Pip says. Two tries, then the prepared sentence."""
    # Everything the model reads (and the prepared sentence) uses the chosen Pip's name, never "Pip" + another name.
    examples = EXAMPLES_OBSERVER if observer else EXAMPLES
    example_question, example_answer = (with_pip_name(part, pip_name) for part in examples[job])
    text, fallback, role = (with_pip_name(part, pip_name) for part in (text, fallback, role))
    messages = [
        {"role": "system", "content": system_prompt(lang, pip_name, role, observer)},
        {"role": "user", "content": example_question},
        {"role": "assistant", "content": json.dumps({"speech": example_answer})},
        {"role": "user", "content": text + f"\nAnswer in {LANGUAGES[lang]}."},
    ]
    return _chat(messages, fallback, max_sentences, forbidden, required, pip_name)


# ---------- Prepared sentences for when the LLM is not available ----------
FALLBACK = {
    "en": {
        "intro": "Hi, I'm {pip}, {role}! Will you be my helper today?",
        "next": "Thank you, helper! Oh, look, someone else needs me.",
        "listen": "Let's listen to what {speaker} says to me.",
        "correct": "Yes, thank you for helping me! {meaning}",
        "retry": "Hmm, I'm not sure that's what {speaker} wants. What does {speaker} really mean?",
        "hint": "Here is a little clue: {hint}",
        "reveal": "Let's figure it out together! {meaning}",
        "finish": "Thank you for helping me today! You understood all the secret messages.",
    },
    "it": {
        "intro": "Ciao, sono {pip}, {role}! Vuoi essere il mio aiutante oggi?",
        "next": "Grazie, aiutante! Oh, guarda, qualcun altro ha bisogno di me.",
        "listen": "Ascoltiamo cosa mi dice {speaker}.",
        "correct": "Sì, grazie per avermi aiutato! {meaning}",
        "retry": "Mmm, non sono sicuro che {speaker} voglia questo. Cosa vuole dire davvero {speaker}?",
        "hint": "Ecco un piccolo indizio: {hint}",
        "reveal": "Scopriamolo insieme! {meaning}",
        "finish": "Grazie per avermi aiutato oggi! Hai capito tutti i messaggi segreti.",
    },
}


def clean_name(name: str | None) -> str | None:
    """Keep only a safe first name (letters, spaces, - and '), max 20 characters."""
    if not name:
        return None
    name = re.sub(r"[^\w\s'-]", "", name, flags=re.UNICODE).strip()[:20]
    return name or None


def _with_name(text: str, child_name: str | None) -> str:
    if child_name:
        return text + f"\nYour helper's name: {child_name}. Use the name once, in a natural way."
    return text


def as_pip(option_text: str, pip_name: str) -> str:
    """'The waiter brings them the bill.' -> 'Pip brings them the bill.' so the idea is about Pip."""
    for waiter in ("The waiter", "the waiter", "Il cameriere", "il cameriere"):
        option_text = option_text.replace(waiter, pip_name)
    return option_text


def _answer_words(scene) -> list[str]:
    """Phrases that would give the answer away before the child chose.
    Best: the story file lists them ("answer_words"). Otherwise: words taken from the right option."""
    if scene.get("answer_words"):
        return list(scene["answer_words"])
    words = re.findall(r"[\w']+", scene["correct_text"].lower())
    skip = {"the", "a", "an", "to", "of", "and", "or", "if", "is", "are", "them", "they", "waiter", "il", "la",
            "lo", "le", "i", "gli", "un", "una", "di", "e", "o", "se", "cameriere", "per", "al", "il", "the", "table",
            "tavolo", "brings", "porta", "asks", "chiede", "customers", "clienti",
            "sono", "essere", "loro"}
    names = {scene.get("speaker", "").lower(), scene.get("actor", "").lower()}   # the characters may be named
    return [w for w in words if w not in skip and w not in names and len(w) > 3]


# Observer stories: Pip watches with the child, the "actor" (e.g. Tommaso) does what the child chose.
FALLBACK_OBSERVER = {
    "en": {
        "welcome": "Hi, I'm {pip}! Thank you for being here with me today. Let's look at a little story together "
                   "and find its secret message!",
        "intro": "Our story begins. Look!",
        "next": "Thank you, helper! Oh, look, something new is happening.",
        "listen": "Let's listen to what {speaker} says.",
        "correct": "Yes, well done! {meaning}",
        "retry": "Hmm, look at {speaker}. Is that what {speaker} really needs?",
        "hint": "Here is a little clue: {hint}",
        "reveal": "Let's figure it out together! {meaning}",
        "finish": "Thank you for watching the story with me! You understood the secret message.",
    },
    "it": {
        "welcome": "Ciao, sono {pip}! Grazie di essere qui con me oggi. Guardiamo insieme una piccola storia e "
                   "scopriamo il suo messaggio segreto!",
        "intro": "La nostra storia comincia. Guarda!",
        "next": "Grazie, aiutante! Oh, guarda, sta succedendo qualcosa di nuovo.",
        "listen": "Ascoltiamo cosa dice {speaker}.",
        "correct": "Sì, bravissimo! {meaning}",
        "retry": "Mmm, guarda {speaker}. È davvero quello di cui ha bisogno {speaker}?",
        "hint": "Ecco un piccolo indizio: {hint}",
        "reveal": "Scopriamolo insieme! {meaning}",
        "finish": "Grazie per aver guardato la storia con me! Hai capito il messaggio segreto.",
    },
}


# ---------- Pip's jobs ----------
def narrate_scene(lang, pip_name, role, setting, scene, previous_scene=None, is_first=False, child_name=None,
                  observer=False):
    """Storyteller: Pip sets up the scene before the child hears the other character.
    The other character's exact sentence (quote) is NOT generated: the frontend shows/speaks it from the JSON."""
    f = (FALLBACK_OBSERVER if observer else FALLBACK)[lang]
    examples = EXAMPLES_OBSERVER if observer else EXAMPLES
    label = "Speaker" if observer else "Customer"
    listen = f["listen"].format(speaker=scene["speaker"])
    if is_first:
        job, max_s = "intro", 4
        text = (examples["intro"][0].split("\n")[0] + "\n"
                f"Place: {setting}\nWhat you see: {scene['situation']}\n{label}: {scene['speaker']}")
        intro = f["intro"].format(pip=pip_name, role=role)
        if child_name:
            intro = intro.replace("Hi,", f"Hi {child_name},", 1).replace("Ciao,", f"Ciao {child_name},", 1)
        fallback = intro + " " + scene["situation"] + " " + listen
    else:
        job, max_s = "next", 3
        text = (examples["next"][0].split("\n")[0] + "\n"
                f"What happened before: {previous_scene['after_right_action']}\n"
                f"What you see now: {scene['situation']}\n{label}: {scene['speaker']}")
        fallback = f["next"] + " " + scene["situation"] + " " + listen
    forbidden = _answer_words(scene) + [scene["quote"][:25]]
    text = _with_name(text, child_name)
    return _ask(lang, pip_name, role, job, text, fallback, max_s, forbidden, required=[scene["speaker"]],
                observer=observer)


def react_to_answer(lang, pip_name, role, scene, picked_text, outcome, attempt, child_name=None, reaction="",
                    observer=False):
    """Explainer + motivator. outcome is one of: "correct", "retry", "hint", "reveal"."""
    f = (FALLBACK_OBSERVER if observer else FALLBACK)[lang]
    examples = EXAMPLES_OBSERVER if observer else EXAMPLES
    instruction = examples[outcome][0].split("\n")[0]
    if observer:
        who = f"Speaker: {scene['speaker']}\n{scene['speaker']} said: {scene['quote']}\n"
        if outcome != "hint":
            who += f"Your helper chose: {picked_text}\n"
        if reaction:
            who += f"Then: {reaction}\n"
        now = f"What happens now: {scene['after_right_action']}"
    else:
        who = f"Customer: {scene['speaker']}\n{scene['speaker']} said to you: {scene['quote']}\n"
        if reaction:
            who += f"You did your helper's idea, and then: {reaction}\n"
        now = f"What you do now: {scene['after_right_action']}"
    forbidden = []
    if outcome == "correct":
        text = instruction + "\n" + who + f"What {scene['speaker']} really meant: {scene['hidden_meaning']}\n" + now
        fallback, max_s = f["correct"].format(meaning=scene["hidden_meaning"]), 3
    elif outcome == "retry":
        text = instruction + "\n" + who
        if not observer:
            text += f"Your helper's idea: {as_pip(picked_text, pip_name)}"
        fallback, max_s = f["retry"].format(speaker=scene["speaker"]), 2
        forbidden = _answer_words(scene)
    elif outcome == "hint":
        text = instruction + "\n" + who + f"Clue: {scene['hint']}"
        fallback, max_s = f["hint"].format(hint=scene["hint"]), 2
        forbidden = _answer_words(scene)
    else:  # reveal
        text = instruction + "\n" + who + f"What {scene['speaker']} really meant: {scene['hidden_meaning']}\n" + now
        fallback, max_s = f["reveal"].format(meaning=scene["hidden_meaning"]), 3
    return _ask(lang, pip_name, role, outcome, _with_name(text, child_name), fallback, max_s, forbidden,
                observer=observer)


def welcome(lang, pip_name, role, title, setting, child_name=None):
    """Host: Pip says hello on the welcome screen, before the story starts (observer stories)."""
    text = (EXAMPLES_OBSERVER["welcome"][0].split("\n")[0] + "\n" + f"Story: {title}\nPlace: {setting}")
    fallback = FALLBACK_OBSERVER[lang]["welcome"].format(pip=pip_name)
    if child_name:
        fallback = fallback.replace("Hi,", f"Hi {child_name},", 1).replace("Ciao,", f"Ciao {child_name},", 1)
    return _ask(lang, pip_name, role, "welcome", _with_name(text, child_name), fallback, 3, observer=True)


def finish_story(lang, pip_name, role, title, discoveries, child_name=None, observer=False):
    """Motivator: Pip thanks the child at the end of the story."""
    examples = EXAMPLES_OBSERVER if observer else EXAMPLES
    who = "characters" if observer else "customers"
    text = (examples["finish"][0].split("\n")[0] + "\n"
            f"Story: {title}\nWhat the {who} really meant: " + "; ".join(discoveries))
    fallback = (FALLBACK_OBSERVER if observer else FALLBACK)[lang]["finish"]
    if child_name:
        fallback = fallback.replace("!", f", {child_name}!", 1)
    return _ask(lang, pip_name, role, "finish", _with_name(text, child_name), fallback, 3, observer=observer)


# ---------- The exercise screen of observer stories (Figma "Exercise 1 · Hidden requests") ----------
# Here Pip is not on the screen: a narrator tells the story, the actor (e.g. Tommaso) is the face in the question
# bar. He describes each picture from the outside, gives hints and congratulates the child. The story file gives
# the facts of each picture ("picture") and a prepared sentence for each job, used when the LLM is not available.
JSON_ANSWER = 'Answer with JSON: {"speech": "what is said"}'
NO_MARKS = "Never use quotation marks, lists or emojis."
# words that place a picture on the screen: a hint must make the child think, not point at a picture
PLACES = ["left", "middle", "first picture", "last picture", "third picture", "second picture", "picture 1",
          "picture 2", "picture 3", "sinistra", "destra", "centro", "prima immagine", "ultima immagine",
          "terza immagine", "seconda immagine"]
VERDICT_WORDS = ["wrong", "right answer", "correct", "sbagliat", "giusta", "corrett"]


def _narrator(lang):
    return ("You are the narrator of a picture story for children aged 6 to 10 who practise language in therapy. "
            f"Use simple, warm {LANGUAGES[lang]} and the present tense. {NO_MARKS}\n{JSON_ANSWER}")


def _messages(system, text, lang):
    return [{"role": "system", "content": system},
            {"role": "user", "content": text + f"\nAnswer in {LANGUAGES[lang]}."}]


def _giveaway(scene) -> list[str]:
    """The actor doing the right thing, said directly ("Tommaso opens the door"): never before the child chose."""
    actor = scene.get("actor", "").lower()
    return [f"{actor} {w}" for w in _answer_words(scene)] if actor else _answer_words(scene)


def names_the_answer(speech: str, scene) -> str | None:
    """The actor's name and the right action in the same sentence ("So Tommaso should open the door"),
    in any order: that tells the child the answer."""
    actor = scene.get("actor", "").lower()
    for sentence in re.split(r"(?<=[.!?])\s+", speech.lower()):
        if actor and actor in sentence:
            for words in _answer_words(scene):
                if words.lower() in sentence:
                    return f"names the answer: {actor!r} + {words!r}"
    return None


def setup_scene(lang, setting, scene, picture):
    """Narrator, at the top of the screen: 2 sentences that set the scene, before the speaker's own sentence."""
    text = (f"Picture: {picture or scene['situation']}\n\nWrite exactly 2 short sentences (at most 30 words in total) "
            f"that set the scene. Mention the place: {setting}. Do not write what {scene['speaker']} says.")
    return _chat(_messages(_narrator(lang), text, lang), scene["situation"], 2,
                 _giveaway(scene) + [scene["quote"][:25]], required=[scene["speaker"]],
                 extra_check=lambda s: names_the_answer(s, scene))


def answer_phrases(scene) -> list[str]:
    """The right action, for texts said before the child chose (e.g. the description of the whole scene)."""
    return _answer_words(scene)


# "Tommaso helps Elena" in a picture where nobody helps her tells the child something false
HELP_WORDS = {"en": ["help"], "it": ["aiut"]}


def describe_picture(lang, scene, facts, fallback, forbidden=()):
    """The actor's face in the question bar describes one picture, from the outside (third person)."""
    names = " and ".join(n for n in (scene["speaker"], scene.get("actor")) if n)
    system = ("You are a friendly storyteller describing a picture from the outside to a child aged 6 to 10 who "
              f"practises language in therapy. Speak in the third person about {names}, calling them by name; "
              f"never use I, me or we. Use simple {LANGUAGES[lang]} and the present tense. {NO_MARKS} "
              f"Never say whether a picture is right or wrong.\n{JSON_ANSWER}")
    text = (f"Picture: {facts}\n\nDescribe what happens in this picture in exactly 2 short sentences, "
            "at most 30 words in total. Only say what the picture says: do not add actions, feelings or reasons "
            "that are not in it.")
    first_person = re.compile(r"\b(I|me|we|us|io|noi)\b")
    return _chat(_messages(system, text, lang), fallback, 2, VERDICT_WORDS + list(forbidden),
                 extra_check=lambda s: "speaks in first person" if first_person.search(s) else None)


def card_intro(lang, scene, facts, fallback):
    """Narrator, at the top of the chosen picture: one short sentence that ends with "says:"."""
    actor = scene.get("actor") or scene["speaker"]
    ending = "e dice:" if lang == "it" else "and says:"
    # the example has nothing to put down: "Leo puts down his comic" became "Tommaso puts down his pencil" in
    # pictures where he keeps drawing
    example = ("Leo guarda in alto verso lo scaffale e dice:" if lang == "it"
               else "Leo looks up at the high shelf and says:")
    text = (f"Picture: {facts}\n\nWrite ONE very short sentence (5 to 9 words) that says what {actor} does "
            f"in the picture, exactly as the picture says it, and ends with \"{ending}\". Do not write what "
            f"{actor} says. Example from another story: {example}")

    def ends_with_says(speech):
        if not speech.endswith(f" {ending}"):   # "Tommaso taps his pencil says:" is not a sentence
            return f"does not end with {ending!r}"
        count = len(speech.split())
        if count < 4:   # "Tommaso says:" alone tells nothing about the picture
            return "too short"
        return "too long" if count > 12 else None
    return _chat(_messages(_narrator(lang), text, lang), fallback, 1, [], required=[actor],
                 extra_check=ends_with_says)


def give_hint(lang, scene, picture, fallback, previous=()):
    """The actor's face gives a small clue that makes the child reason, without pointing at the right picture."""
    system = ("You are a friendly helper for children aged 6 to 10 who practise language and reasoning in therapy. "
              f"Use simple {LANGUAGES[lang]} and at most 2 short sentences (30 words). {NO_MARKS}\n{JSON_ANSWER}")
    text = (f"Story: {picture or scene['situation']} The child must choose which of three pictures shows what happens "
            f"next. The right picture is the one where {scene['correct_text']}\nClue: {scene['hint']}\n\n"
            f"Give the child a small hint that makes them reason about {scene['speaker']}'s problem and what a helpful "
            "friend would do. Do NOT say which picture is right, do not say left, middle, right, first or last, and "
            "do not describe the right picture directly. End with a question.")
    if previous:
        text += " Use different words from these earlier hints: " + " / ".join(previous)
    def clue_only(speech):
        if not speech.endswith("?"):
            return "does not end with a question"
        return names_the_answer(speech, scene)
    # the actor's name points at the picture where he helps ("Tommaso should open it for her"), and the right
    # action itself is the answer ("A helpful friend would open the door"): neither may be in a hint
    no_actor = [scene["actor"]] if scene.get("actor") else []
    return _chat(_messages(system, text, lang), fallback, 2, _answer_words(scene) + PLACES + no_actor,
                 extra_check=clue_only)


def congratulate(lang, scene, picture, fallback, child_name=None):
    """The actor (e.g. Tommaso) congratulates the child who chose the right picture."""
    actor = scene.get("actor") or "a friend"
    system = (f"You are {actor}, a friendly boy, talking to a child aged 6 to 10 who practises language in therapy. "
              f"Use simple, warm {LANGUAGES[lang]}. {NO_MARKS}\n{JSON_ANSWER}")
    text = (f"Story: {picture or scene['situation']} The child chose the right picture: the one where "
            f"{scene['correct_text']} Congratulate the child for helping {scene['speaker']} out of that situation "
            f"({scene['hidden_meaning']}). At most 2 short sentences, 28 words in total.")
    # the actor talks to the child: his own name in the sentence means he calls the child by it ("Great job, Tommaso!")
    own_name = re.compile(rf"\b{re.escape(actor)}\b", re.IGNORECASE)
    return _chat(_messages(system, _with_name(text, child_name), lang), fallback, 2, [], name=actor,
                 extra_check=lambda s: "uses its own name" if own_name.search(s) else None)
