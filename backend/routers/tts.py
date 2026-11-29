"""
Pip's voice: turns text into speech. Three options, tried in this order:

  1. ElevenLabs  - very natural, online, needs your own free key (ELEVENLABS_API_KEY in backend/.env)
  2. Piper       - free, open source, runs on the laptop, no key and no account. Works for everyone.
                   Installed with:  uv sync --extra voice
  3. Browser     - if neither works, this endpoint says so and the screen uses the browser's built-in voice.

    POST /api/tts   {"text": "...", "language": "en" | "it", "speaker": "pip" | "female" | "male"}  ->  audio
    GET  /api/tts/status                                                                          ->  which voice is used

"speaker" is whose voice it is: Pip's own voice, or a girl's / boy's voice for the characters of the story
(which one each character has is written in the story file, "characters"). "customer" (old name) = "male".

Every sentence is saved in data/tts_cache/ after the first time, so it's only generated once.
When the server starts, warm_up() loads all the Piper voices in the background (see main.py).

Settings (environment variables or backend/.env), all optional:
    ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID (Pip), ELEVENLABS_MODEL
    ELEVENLABS_FEMALE_VOICE_ID, ELEVENLABS_MALE_VOICE_ID   the characters' voices
                                                            (ELEVENLABS_CUSTOMER_VOICE_ID still works for "male")
    PIPER_VOICE_EN, PIPER_VOICE_IT                          Pip's Piper voices
    PIPER_FEMALE_VOICE_EN, PIPER_FEMALE_VOICE_IT            the girls' Piper voices
    PIPER_MALE_VOICE_EN, PIPER_MALE_VOICE_IT                the boys' Piper voices
                                                            (PIPER_CUSTOMER_VOICE_EN/IT still work for "male")
Listen to all Piper voices: https://rhasspy.github.io/piper-samples/
"""

import hashlib
import io
import os
import subprocess
import sys
import threading
import wave
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

router = APIRouter(prefix="/api", tags=["voice"])

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CACHE_DIR = DATA_DIR / "tts_cache"
VOICES_DIR = DATA_DIR / "piper_voices"      # Piper voice files are downloaded here the first time (needs internet once)


class TTSRequest(BaseModel):
    text: str
    language: str = "en"
    speaker: str = "pip"     # "pip", "female" or "male" ("customer" = "male")


def _who(speaker: str) -> str:
    """Whose voice: "pip", "female" or "male". Anything else (e.g. the old "customer") is a boy's voice."""
    return speaker if speaker in ("pip", "female") else "male"


# ---------------------------------------------------------------- ElevenLabs (optional, online)
ELEVEN_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
ELEVEN_DEFAULT_VOICE = "JBFqnCBsd6RMkjVDRZzb"   # "George", a ready-made ElevenLabs voice
ELEVEN_DEFAULT_FEMALE = "21m00Tcm4TlvDq8ikWAM"  # "Rachel", a ready-made ElevenLabs voice


def _eleven_settings(speaker: str):
    key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    pip_voice = os.getenv("ELEVENLABS_VOICE_ID", ELEVEN_DEFAULT_VOICE).strip()
    who = _who(speaker)
    if who == "female":
        voice = os.getenv("ELEVENLABS_FEMALE_VOICE_ID", ELEVEN_DEFAULT_FEMALE).strip()
    elif who == "male":
        voice = (os.getenv("ELEVENLABS_MALE_VOICE_ID") or os.getenv("ELEVENLABS_CUSTOMER_VOICE_ID", "")).strip()
    else:
        voice = ""
    model = os.getenv("ELEVENLABS_MODEL", "eleven_flash_v2_5").strip()
    return key, (voice or pip_voice), model


def _elevenlabs(text: str, speaker: str) -> bytes | None:
    key, voice, model = _eleven_settings(speaker)
    if not key:
        return None
    try:
        r = httpx.post(
            ELEVEN_URL.format(voice_id=voice),
            params={"output_format": "mp3_44100_128"},
            headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
            json={"text": text, "model_id": model},
            timeout=30,
        )
    except httpx.HTTPError as error:
        print(f"[tts] ElevenLabs not reachable ({type(error).__name__}), trying Piper")
        return None
    if r.status_code != 200:
        # 401 = wrong key, 402/429 = no credits left / too many requests, 422 = wrong voice or model id
        print(f"[tts] ElevenLabs error {r.status_code}: {r.text[:200]} - trying Piper")
        return None
    return r.content


# ---------------------------------------------------------------- Piper (free, local, for everyone)
PIPER_DEFAULTS = {
    ("en", "pip"): "en_US-lessac-medium",
    ("en", "female"): "en_US-amy-medium",
    ("en", "male"): "en_US-ryan-medium",
    ("it", "pip"): "it_IT-paola-medium",
    ("it", "female"): "it_IT-paola-medium",   # Piper has only one Italian girl's voice (Pip's): see PIPER_PITCH
    ("it", "male"): "it_IT-riccardo-x_low",
}
# Higher voice for these: the sound is played a bit faster (and the speech made a bit slower first, so the speed
# stays the same). This way an Italian girl in the story doesn't sound exactly like Pip.
PIPER_PITCH = {("it", "female"): 1.18}
_piper_voices = {}
_piper_lock = threading.Lock()

try:
    from piper import PiperVoice, SynthesisConfig   # installed with: uv sync --extra voice
    PIPER_INSTALLED = True
except ImportError:
    PIPER_INSTALLED = False


def _piper_voice(language: str, speaker: str) -> tuple[str, float]:
    """The Piper voice (name) and how much higher it is played (1 = as it is)."""
    lang = "it" if language == "it" else "en"
    who = _who(speaker)
    if who == "pip":
        name = os.getenv(f"PIPER_VOICE_{lang.upper()}")
    elif who == "female":
        name = os.getenv(f"PIPER_FEMALE_VOICE_{lang.upper()}")
    else:
        name = os.getenv(f"PIPER_MALE_VOICE_{lang.upper()}") or os.getenv(f"PIPER_CUSTOMER_VOICE_{lang.upper()}")
    if name and name.strip():   # a voice chosen in .env is used as it is
        return name.strip(), 1.0
    return PIPER_DEFAULTS[(lang, who)], PIPER_PITCH.get((lang, who), 1.0)


def _download_piper_voice(name: str) -> Path:
    """Downloads a Piper voice (.onnx + .onnx.json, about 20-60 MB) the first time it's needed."""
    model = VOICES_DIR / f"{name}.onnx"
    if model.is_file() and Path(str(model) + ".json").is_file():
        return model
    VOICES_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[tts] downloading Piper voice {name} (only the first time)...")
    # 1) Piper's own downloader
    subprocess.run([sys.executable, "-m", "piper.download_voices", name],
                   cwd=VOICES_DIR, check=False, timeout=600)
    if model.is_file() and Path(str(model) + ".json").is_file():
        return model
    # 2) Backup: download the two files directly from Hugging Face (rhasspy/piper-voices)
    lang_code, speaker_name, quality = name.split("-", 2)
    base = (f"https://huggingface.co/rhasspy/piper-voices/resolve/main/"
            f"{lang_code.split('_')[0]}/{lang_code}/{speaker_name}/{quality}/{name}")
    for suffix in (".onnx", ".onnx.json"):
        r = httpx.get(base + suffix, follow_redirects=True, timeout=600)
        r.raise_for_status()
        (VOICES_DIR / f"{name}{suffix}").write_bytes(r.content)
    return model


def _higher(audio: bytes, pitch: float) -> bytes:
    """The same WAV played `pitch` times faster: a higher voice."""
    with wave.open(io.BytesIO(audio), "rb") as src:
        params, frames = src.getparams(), src.readframes(src.getnframes())
    out = io.BytesIO()
    with wave.open(out, "wb") as dst:
        dst.setparams(params._replace(framerate=round(params.framerate * pitch)))
        dst.writeframes(frames)
    return out.getvalue()


def _piper(text: str, language: str, speaker: str) -> bytes | None:
    if not PIPER_INSTALLED:
        return None
    name, pitch = _piper_voice(language, speaker)
    try:
        with _piper_lock:
            if name not in _piper_voices:
                _piper_voices[name] = PiperVoice.load(str(_download_piper_voice(name)))
            voice = _piper_voices[name]
            buffer = io.BytesIO()
            with wave.open(buffer, "wb") as wav_file:
                # slower speech first, so that after playing it higher the speed is normal again
                config = SynthesisConfig(length_scale=voice.config.length_scale * pitch) if pitch != 1 else None
                voice.synthesize_wav(text, wav_file, syn_config=config)
        audio = buffer.getvalue()
        return _higher(audio, pitch) if pitch != 1 else audio
    except Exception as error:   # no internet for the first download, wrong voice name...
        print(f"[tts] Piper failed ({type(error).__name__}: {error}) - the browser voice will be used")
        return None


def warm_up():
    """Loads (and the first time downloads) every Piper voice of the game, in the background when the server
    starts, so the first sentence of each voice doesn't wait for it. Nothing to do with ElevenLabs."""
    if _provider() != "piper":
        return
    names = {_piper_voice(lang, who)[0] for lang in ("en", "it") for who in ("pip", "female", "male")}
    for name in sorted(names):
        try:
            with _piper_lock:
                if name not in _piper_voices:
                    _piper_voices[name] = PiperVoice.load(str(_download_piper_voice(name)))
        except Exception as error:   # no internet for the first download...: tried again when it is needed
            print(f"[tts] could not load Piper voice {name} ({type(error).__name__}: {error})")
    print(f"[tts] Piper voices ready: {', '.join(sorted(n for n in names if n in _piper_voices))}")


# ---------------------------------------------------------------- the endpoints
def _provider() -> str:
    if _eleven_settings("pip")[0]:
        return "elevenlabs"
    if PIPER_INSTALLED:
        return "piper"
    return "browser"


@router.get("/tts/status")
def tts_status():
    """Which voice is used. elevenlabs=true shows the 'Voice: ElevenLabs' credit on the screen."""
    provider = _provider()
    return {"provider": provider, "available": provider != "browser", "elevenlabs": provider == "elevenlabs"}


@router.post("/tts")
def text_to_speech(req: TTSRequest):
    text = req.text.strip()[:600]           # Pip's sentences are short; this keeps it fast
    if not text:
        raise HTTPException(400, "No text")
    provider = _provider()
    if provider == "browser":
        raise HTTPException(503, "No voice installed (run: uv sync --extra voice) - using the browser voice")

    # Already made this exact sentence before? Then reuse it.
    if provider == "elevenlabs":
        voice_id = _eleven_settings(req.speaker)[1]
    else:
        name, pitch = _piper_voice(req.language, req.speaker)
        voice_id = name if pitch == 1 else f"{name}@{pitch}"
    name = hashlib.sha256(f"{provider}|{voice_id}|{text}".encode("utf-8")).hexdigest()[:32]
    for ext, media in ((".mp3", "audio/mpeg"), (".wav", "audio/wav")):
        cached = CACHE_DIR / f"{name}{ext}"
        if cached.is_file():
            return Response(cached.read_bytes(), media_type=media)

    audio, ext, media = None, ".mp3", "audio/mpeg"
    if provider == "elevenlabs":
        audio = _elevenlabs(text, req.speaker)
    if audio is None:                        # no ElevenLabs, or it failed: Piper
        audio, ext, media = _piper(text, req.language, req.speaker), ".wav", "audio/wav"
    if audio is None:
        raise HTTPException(503, "Voice not available - using the browser voice")

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    (CACHE_DIR / f"{name}{ext}").write_bytes(audio)
    return Response(audio, media_type=media)
