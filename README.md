# OfficeCowork

OfficeCowork is an MVP online Office collaboration platform. It imports `.docx`
documents into version-controlled Markdown sections, edits Markdown only, and
previews generated `.docx` snapshots through OnlyOffice.

## Development

```bash
cp .env.example .env
docker compose up -d postgres
pnpm install
pnpm db:generate
pnpm db:push
pnpm db:seed
pnpm dev
```

Open `http://localhost:3000/documents`, create a document, then edit it in
the generated workbench.

The local database is intentionally exposed on `127.0.0.1:15432` so test and
local runs use the project-owned PostgreSQL container instead of any host
PostgreSQL process on port 5432.

Agent editing is provider-backed. Add a real OpenAI-compatible provider in
`/admin/agents`, set its secret env var name such as `OPENAI_API_KEY`, then
restart the app with that env var present. Without an enabled provider and
agent, Agent requests return a configuration error instead of fabricated edits.

## Verification

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

## OfficeCLI

The import pipeline expects `officecli` in worker environments:

```bash
curl -fsSL https://d.officecli.ai/install.sh | bash
officecli --version
```
