# LLM Run Annotator

A full-stack tool for browsing and annotating LLM conversation threads from [LangSmith](https://smith.langchain.com).

I vibe-coded this in ~1.5 days with AI assistance to solve a real need on our team -- we needed a way to quickly review LLM conversation quality, leave feedback, and build datasets for evaluation. LangSmith's built-in UI didn't cut it for our annotation workflow, so I built this.

The code is fully AI-generated. It works for what we needed, but don't expect it to be perfectly clean or production-hardened.

## Features

- Browse conversation threads from a LangSmith project
- Navigate turn-by-turn through conversations
- Submit quality feedback (good/bad + comments) back to LangSmith
- Create datasets from single turns or full threads
- Automated sentiment evaluation via GPT-4.1

## Tech stack

Angular 19 + Angular Material frontend, Hono (Node.js) backend, LangSmith SDK, OpenAI SDK.

## Setup

```bash
npm install
cp .env.example .env   # fill in your LangSmith keys
npm run dev             # starts frontend (localhost:4200) + backend (localhost:3001)
```

See `.env.example` for all configuration options.

## License

MIT
