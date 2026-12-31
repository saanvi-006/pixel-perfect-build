# PrepNest — Level 1 Frontend (Beginner · Text Only)

React and TanStack Start frontend for the [Study Companion](https://github.com/saanvi-006/study-companion) Level 1 FastAPI backend (paste notes, Tutor and Feynman chat, quizzes, flashcards, exports, and settings).

## PrepNest Repositories & Live Deployments

| Tier | Level | Live App | Frontend Repo | Backend |
| --- | --- | --- | --- | --- |
| **Beginner** | Level 1 (Text only) | https://study-companion-level1.vercel.app/ | [pixel-perfect-build](https://github.com/saanvi-006/pixel-perfect-build) | [study-companion](https://github.com/saanvi-006/study-companion) (`level1/`) |
| **Intermediate** | Level 2 (Documents & RAG) | https://study-companion-level2.vercel.app/ | [companion-frontend-level2](https://github.com/saanvi-006/companion-frontend-level2) | [study-companion](https://github.com/saanvi-006/study-companion) (`level2/`) |
| **Advanced** | Level 3 (Production RAG & Voice) | https://study-companion-level3.vercel.app/ | [companion-frontend-level3](https://github.com/saanvi-006/companion-frontend-level3) | [study-companion](https://github.com/saanvi-006/study-companion) (`level3/`) |

## Local development

```sh
# 1. In the backend's level1/ folder
python -m uvicorn main:app --port 8000
# 2. Here
bun install
bun run dev
```

Settings are in `.env.example`. Checks: `bun run test`, `bun run lint`, `bun run build`.

Security note: the login token is kept in localStorage, which any script running on the page could read.
