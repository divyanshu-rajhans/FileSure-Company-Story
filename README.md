# FileSure

FileSure is a company filings dashboard that turns a local JSON filing dataset into a readable company overview. It presents the company’s history, financial results, corporate events, and data quality findings, with links back to the source filing rows.

The included `filings.json` is fictional demo data. It is not a source of real company information.

## Features

- **Overview:** company profile, short generated story, financial journey, key milestones, quality summary, charts, and plain-language chart insights.
- **Financials:** annual revenue and profit/loss, revenue growth, source links, and comparisons between selected years.
- **Timeline and filings:** searchable and filterable event history and filing register, with original filing details and links between related records.
- **Data quality:** explains normalization and reconciliation, missing or conflicting accounts, unusual figures, and rejected rows.
- **FAQs:** explains the dataset’s figures and quality handling.
- **FileSure assistant:** answers questions using validated company snapshot tools and links cited filing IDs to source filings. Chat requires a Groq API key.
- **Responsive UI:** small-screen layouts, touch-friendly chart interactions, and charts loaded separately from the main page bundle.

## Tech stack

- Next.js 16 App Router and React 19
- TypeScript with strict type checking
- Tailwind CSS 4
- Zod for input and snapshot validation
- Recharts for financial charts
- Groq SDK for optional assistant responses
- Node.js built-in test runner through `tsx`

## Architecture

```mermaid
flowchart TD
  A[filings.json] --> B[File dataset source]
  B --> C[JSON envelope and row validation]
  C --> D[Normalize dates and money]
  D --> E[Reconcile duplicates, revisions, and conflicts]
  E --> F[Build financial years, timeline, summary, and quality flags]
  F --> G[Validate and write company snapshot]
  G --> H[Server-rendered dashboard pages]
  H --> I[Overview, financials, timeline, filings, quality, FAQs]
  I --> J[Client interactions and lazy-loaded charts]

  K[Browser chat] --> L[POST /api/chat]
  L --> M[Validate request and load snapshot]
  M --> N[Groq tool-calling loop]
  N --> O[Deterministic snapshot tools]
  O --> N
  N --> P[Grounded reply with filing links]
```

### Why it is structured this way

- **One snapshot feeds every page.** Ingestion, normalization, reconciliation, and analytics happen in a shared pipeline. Pages use the same result, so displayed values and assistant tools share the same definitions.
- **Raw and normalized values are kept together.** Canonical filings retain reported source fields and source row numbers alongside normalized dates and integer-paise amounts. That makes calculations consistent while keeping the original evidence inspectable.
- **The snapshot is built before the app starts.** `predev` and `prebuild` generate a versioned, schema-checked JSON snapshot. Page rendering then reads a prepared artifact instead of rerunning reconciliation and analytics for each component.
- **Calculations stay deterministic.** Financial summaries, comparisons, flags, and chart insights are implemented in TypeScript. The assistant calls these functions through tools rather than being asked to do arithmetic from prose.
- **Charts are a separate client bundle.** Recharts is dynamically imported near the chart viewport. This keeps the heavier visualization code out of the initial page bundle and leaves the rest of the dashboard server-rendered.

## Data preprocessing pipeline

The build pipeline starts in `scripts/build-company-snapshot.ts` and runs through `src/company`:

1. **Read the source.** `src/company/ingestion/source.ts` reads the selected JSON file. The default is the repository’s `filings.json`.
2. **Validate the envelope and each row.** Zod schemas check the company name, supported filing forms, dates, financial-year format, units, and form-specific fields. A bad envelope makes the dataset invalid. Bad individual rows are recorded with their source row and issues while valid rows continue.
3. **Normalize values.** Dates become ISO `YYYY-MM-DD`. Rupees, lakhs, and crores become integer paise. Monetary values that cannot be represented as a safe whole number of paise are rejected; the reported value and unit remain available in the source record.
4. **Reconcile filings.** Equivalent duplicate records with the same filing ID are merged while retaining all source rows. A clearly marked, uniquely newer revision for the same form and financial year can supersede an older filing. Ambiguous or conflicting versions remain visible as conflicts.
5. **Derive analytics.** The pipeline builds annual account statuses, margins, eligible revenue growth, a dated event timeline, a short executive summary, and quality flags.
6. **Validate and write the snapshot.** The result is checked against the snapshot schema and written to `generated/company-snapshot.json` using a temporary file and rename. `generated/` is build output and is ignored by Git.

The snapshot records a SHA-256 fingerprint of the source file and a schema version. Routes load and validate the snapshot in `src/company/snapshot/load.ts`.

## How data inconsistencies are handled

FileSure keeps uncertainty visible instead of silently selecting a convenient value.

- **Rejected rows:** rows that fail validation or safe currency conversion are excluded from calculations and listed in Data quality with field-level issues.
- **Equivalent duplicates:** normalized-equivalent rows sharing an ID are represented once for calculations, with every original row retained as a source.
- **Conflicting IDs:** different content under one filing ID is retained as conflicted. It is not used as a selected account.
- **Revisions:** a revision is selected only when the later filing is uniquely newest, has an explicit supported revision note (`revised`, `amended`, `revised filing`, or `amended filing`), and the group has no other conflict. Otherwise, the filings stay conflicted.
- **Missing accounts:** financial-year rows with no selected accounts in the observed reporting range are represented as missing. Growth is not inferred across missing or conflicted prior years.
- **Revenue review flags:** a three-times-or-greater isolated spike or trough between adjacent reported years is flagged. A three-times-or-greater adjacent step change is also flagged. Growth or comparison values affected by these flags are withheld where the code marks them unsafe.
- **Loan chronology:** a repayment is flagged when its normalized lender and exact amount match a selected registration that is dated later than the repayment. The flag says the relationship and loan status are undetermined; it does not infer that the records are the same loan.

These anomaly checks are review heuristics, not an audit opinion. They do not correct reported figures.

## Chatbot implementation

The assistant UI is in `src/components/dashboard/company-chat.tsx`; the endpoint is `src/app/api/chat/route.ts`.

The browser sends a bounded conversation to `POST /api/chat`. The server validates it, loads the current snapshot, and calls the configured Groq model. The model has five read-only tools: company overview, financials, year comparison, filings, and data quality. Tool arguments are validated with Zod, and results come from snapshot data and the same deterministic analytics used by the dashboard. The system instructions ask the model to cite filing IDs, explain unavailable or flagged figures, and avoid inventing causes or giving legal or investment advice. The server returns source links only for cited IDs found in tool evidence.

Tool use is bounded to four model rounds and at most six tool calls in a round. The request schema allows up to 20 user/assistant messages, each up to 4,000 characters; the endpoint also rejects request bodies over 50 KB. The Groq client has a 15-second timeout and automatic retries disabled.

## Security

- `GROQ_API_KEY` is read only by the server route. Do not put it in a `NEXT_PUBLIC_` variable or commit a real key.
- The endpoint validates the request shape and size, checks a present `Origin` header against its own origin, and returns non-cacheable chat responses.
- Only predefined tools can be called. Tool inputs are schema-validated, tool-call loops are bounded, and model text is rendered as React text rather than injected HTML.
- User text, filing notes, history, and tool output are explicitly treated as untrusted instructions by the assistant prompt. This is a defense-in-depth measure, not a guarantee against model prompt injection.
- The current endpoint has **no user authentication or rate limiting**. Add deployment-level abuse controls before exposing it to untrusted or high-volume traffic. An absent `Origin` header is allowed, so the origin check is not authentication.
- The sample filing dataset is fictional. Treat real company records and any deployed API credentials according to the hosting environment’s privacy and secret-management requirements.

## Testing and checks

Run the existing checks from the project root:

```bash
npm test
npm run typecheck
npm run build
```

`npm test` runs the Node test files in `tests/`. Coverage includes schema and ingestion contracts, date and paise normalization, duplicate and revision reconciliation, financial-year and comparison behavior, anomaly flags, snapshot/quality reporting, dashboard rendering, and chatbot validation and tool grounding.

`npm run typecheck` runs TypeScript without emitting files. `npm run build` first rebuilds the company snapshot and then runs the Next.js production build.

## Local setup

Requirements: Node.js and npm compatible with the versions used by the project dependencies.

1. Install packages:

   ```bash
   npm install
   ```

2. Optional: configure the assistant. Create `.env.local` in the project root with:

   ```dotenv
   GROQ_API_KEY=your_groq_api_key
   GROQ_MODEL=openai/gpt-oss-120b
   ```

   `.env.example` contains the variable names and default model. The dashboard works without a key; chat responds with a setup message until a valid key is configured.

3. Start development. The `predev` hook builds the snapshot from `filings.json` before Next.js starts:

   ```bash
   npm run dev
   ```

4. Open the local URL shown by Next.js, normally `http://localhost:3000`.

5. For a production build and local production server:

   ```bash
   npm run build
   npm run start
   ```

To build a snapshot from another JSON file directly, pass its path to the snapshot script:

```bash
npm run snapshot:build -- path/to/filings.json
```

The `predev` and `prebuild` hooks use the default root `filings.json`. To use a different dataset with those commands, place the desired input at that path or update the scripts for your environment.

## Current limitations

- The app builds one company snapshot from one local JSON file. It does not include a database, multi-tenant company registry, upload workflow, or automated source refresh.
- Revenue anomaly thresholds are fixed heuristics, not calibrated per industry or company. They can flag legitimate changes and can miss other issues.
- Loan chronology uses exact normalized lender and amount matching. It cannot establish loan identity, repayment status, or legal meaning.
- Financial comparisons intentionally return unavailable values when account status or review flags make the comparison unreliable. The app does not estimate missing accounts or repair figures.
- The assistant depends on an external Groq service, can be unavailable due to model access or rate limits, and has no authentication or application-level rate limit today.
- No persistence is implemented for chat conversations; history is held in the current browser component state.

## Future scalability

For larger or live datasets, useful next steps would be adding a versioned database-backed snapshot store, a multi-company key and access model, ingestion jobs with audit logs, and configurable source adapters. Review thresholds could become explicit, versioned policy settings with analyst feedback. The chat endpoint could add authentication, per-user quotas, request monitoring, and stricter deployment controls. The current separation between ingestion, normalized records, analytics, snapshot schema, routes, and UI gives those changes clear seams without putting model-specific behavior into the financial calculations.
