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

Open `http://localhost:3000/documents/demo/workbench`.

The local database is intentionally exposed on `127.0.0.1:15432` so test and
demo runs use the project-owned PostgreSQL container instead of any host
PostgreSQL process on port 5432.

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
