#!/usr/bin/env bash
# Starts the whole Pip app with ONE command: Ollama (LLM) + backend + frontend.
# Usage:  ./start.sh        (stop everything with Ctrl+C)
set -e
cd "$(dirname "$0")"

MODEL="${LLM_MODEL:-qwen2.5:3b}"

say() { printf "\n\033[1;35m%s\033[0m\n" "$1"; }

say "1/4  Checking that uv, npm and ollama are installed..."
for tool in uv npm ollama; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing: $tool"
    case $tool in
      uv)     echo "Install it with:  brew install uv" ;;
      npm)    echo "Install it with:  brew install node" ;;
      ollama) echo "Download it from https://ollama.com/download" ;;
    esac
    exit 1
  fi
done
echo "All good."

say "2/4  Starting Ollama (the LLM)..."
if ! curl -s http://localhost:11434/api/tags >/dev/null 2>&1; then
  open -a Ollama 2>/dev/null || (ollama serve >/tmp/pip-ollama.log 2>&1 &)
  for i in $(seq 1 30); do
    curl -s http://localhost:11434/api/tags >/dev/null 2>&1 && break
    sleep 1
  done
fi
if ! ollama list | grep -q "$MODEL"; then
  echo "Downloading $MODEL (only the first time, about 2 GB)..."
  ollama pull "$MODEL"
fi
echo "Ollama is running with $MODEL."

say "3/4  Installing packages (slow only the first time)..."
# Python 3.13: the voice package (onnxruntime) doesn't exist for newer Python yet.
# uv downloads 3.13 by itself if it's not on the Mac.
(cd backend && uv sync --extra voice --python 3.13)
# always run it: fast when nothing changed, and it repairs a broken or half-finished install
(cd frontend && npm install --no-audit --no-fund)

say "4/4  Starting backend and frontend..."
# Ctrl+C stops both servers together
trap 'trap - EXIT; echo; echo "Stopping..."; kill 0' INT TERM EXIT

# no --reload here: on a Mac it also watches backend/.venv and keeps restarting the server.
# Changed backend code? Press Ctrl+C and run ./start.sh again.
(cd backend && uv run uvicorn main:app) &
(cd frontend && npm run dev -- --open) &

sleep 3
echo ""
echo "  App:      http://localhost:5173"
echo "  Child:    My Pip -> code PIP001 -> Let's explore"
echo "  Therapist: emma@example.com / littlesteps2026"
echo "  Stop:     Ctrl+C"
echo ""
wait
