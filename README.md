# Pet Adoption Platform

A full-stack, mobile-first web app that connects people rehoming pets with people who want to adopt. It covers the whole adoption journey: find a pet near you, chat with the owner, apply, sign an agreement, hand the pet over and send follow-up updates. It also has a community forum and an AI customer-service assistant.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS 4 · Redux Toolkit + Zustand · Fastify 5 · Prisma · MySQL · WebSocket · Zhipu GLM

> **History:** built June – August 2026 (23 commits) in a private repository, then moved here with a fresh history so that local config files and keys would not be carried over.

<p align="center">
  <img src="docs/screenshots/01-home.jpg" width="200" alt="Home – pets near you" />
  <img src="docs/screenshots/02-pet-detail.jpg" width="200" alt="Pet detail" />
  <img src="docs/screenshots/03-forum.jpg" width="200" alt="Community forum" />
</p>
<p align="center">
  <img src="docs/screenshots/04-ai-chat.jpg" width="200" alt="AI customer service" />
  <img src="docs/screenshots/05-publish.jpg" width="200" alt="Publish a pet" />
  <img src="docs/screenshots/06-profile.jpg" width="200" alt="Profile" />
</p>

## Features

**Discover**
- Location-aware home feed. The app detects your city with AMap (browser geolocation, then IP as a fallback), filters by district and distance radius, and shows how far away each pet is.
- Filters by species and breed, image galleries, favourites and sharing.

**Adoption workflow**
- Apply to adopt. The owner reviews incoming applications and approves or rejects them.
- **Online adoption agreement.** Both sides sign on a canvas signature pad, and the signed agreement is generated as a PDF in the browser with `pdf-lib`.
- Handover confirmation and post-adoption follow-ups with photos, so the original owner can see how the pet is doing.

**Community and messaging**
- Masonry-style forum with categories, likes, comments, favourites, follows and a "same city" tab.
- Real-time one-to-one chat and notifications over **WebSocket**.

**AI customer service**
- Chat assistant powered by **Zhipu GLM** (`glm-4-flash` for text, `glm-4v-flash` when the user sends an image).
- **Human handoff.** Typing "人工" or tapping the button opens a live session with an admin, with the history carried over.

**Safety and moderation**
- Images are checked **in the browser** with `nsfwjs` / TensorFlow.js before upload, so unsafe images never reach the server.
- Sensitive-word filtering on posts, comments and chat messages, on the server.
- JWT auth with a token blacklist on logout, email verification codes (nodemailer) and password reset.

## Architecture

```mermaid
flowchart LR
  subgraph Client["React 19 SPA (Vite)"]
    UI[Pages & components<br/>Tailwind CSS]
    State[Redux Toolkit + Zustand]
    NSFW[nsfwjs / tfjs<br/>image check]
    PDF[pdf-lib<br/>agreement PDF]
  end

  subgraph Server["Fastify 5 API (Node.js)"]
    REST[REST routes<br/>auth · pets · posts · applications<br/>messages · notifications · feedback]
    WS[WebSocket<br/>chat & notifications]
    Filter[Content filter]
    Auth[JWT plugin]
  end

  DB[(MySQL<br/>Prisma ORM)]
  GLM[Zhipu GLM API]
  AMAP[AMap API]
  SMTP[SMTP]

  UI --> State
  Client -- HTTPS / JSON --> REST
  Client <-- WebSocket --> WS
  Client --> AMAP
  REST --> Auth
  REST --> Filter
  REST --> DB
  WS --> DB
  REST --> GLM
  REST --> SMTP
```

The data model has 19 Prisma models. Among them are `User`, `Pet`, `Post`, `Comment`, `Application`, `AdoptionAgreement`, `AdoptionHandover`, `AdoptionFollowup`, `Message`, `Notification`, `AiChatMessage`, `HumanSession` and `Feedback`. See [`server/prisma/schema.prisma`](server/prisma/schema.prisma).

## Project structure

```
.
├── src/                 # React front end
│   ├── pages/           # route-level pages (Home, Forum, Chat, Apply, Agreement, ...)
│   ├── components/
│   ├── store.ts         # Redux Toolkit store
│   ├── stores/          # Zustand stores
│   └── lib/             # API client, helpers
├── server/              # Fastify back end
│   ├── src/routes/      # REST + WebSocket routes
│   ├── src/plugins/     # JWT auth
│   ├── src/utils/       # mailer, content filter, seed scripts
│   └── prisma/          # schema.prisma
└── docs/screenshots/
```

## Getting started

**Requirements:** Node.js 20+, MySQL 8.

```bash
# 1. Back end
cd server
npm install
cp .env.example .env          # fill in DATABASE_URL, JWT_SECRET, ...
npx prisma db push            # create tables
npx tsx src/utils/seed.ts     # optional: demo pets
npm run dev                   # http://localhost:4000

# 2. Front end (new terminal, project root)
npm install
cp .env.example .env.local    # fill in VITE_API_BASE_URL and AMap keys
npm run dev                   # http://localhost:3500
```

The app is designed for a mobile viewport. Open it in your browser's device mode, at 375 × 812 for example.

Some features need your own API keys: AI chat needs `ZHIPU_API_KEY`, the map and location need the AMap keys, and email codes need SMTP. The rest of the app works without them.

## What I focused on

- **End-to-end ownership.** I designed and built the database schema, the API, real-time messaging and the UI myself.
- **A real business workflow,** not just CRUD: a multi-step adoption process with role-based states, from applicant to owner and from pending to approved, signed, handed over and followed up.
- **Moderation on the client,** using an ML model in the browser, to save server cost and avoid ever storing unsafe uploads.
- **An LLM integration with a fallback to people,** which is what a real support team needs.

## License

MIT
