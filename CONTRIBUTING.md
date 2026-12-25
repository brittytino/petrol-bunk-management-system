# Contributing

Bug reports, fixes, translations and ideas from people who run a bunk are all welcome.

## Set up

You need Node.js 22.12 or newer.

```bash
npm ci && npm --prefix backend ci
npm run build && npm run demo   # try it with sample data on :5000
npm run dev                     # work on it: web on :3000, API on :5000
```

## Before you open a pull request

```bash
npm run lint && npm run build && npm test
```

- Keep one change per pull request, and say what a user will notice.
- Add a test in `backend/test` when you change how money, stock, shifts or access work.
- For anything large, open an issue first so we can agree on the approach.
- Include a phone-sized screenshot for screen changes. Attendants use this on phones.

## Rules the code relies on

- Money is whole paise. Fuel is whole millilitres, or grams for CNG. Never store decimals.
- Never edit a released migration in `backend/src/schema.js`. Add a new one at the end.
- A closed shift is final. Nothing may change its figures.
- Every change to money, stock, prices or access writes to the activity log.

## Design

White, ink `#111111` and cobalt `#2f63ff`. Anton for page titles and big numbers, Archivo for everything else, JetBrains Mono for small readouts. Fuel colours come from `src/lib/fuelColors.ts` and are used only for fuels. Colours and shared classes live in `src/index.css`, components in `src/ui`, and drawings in `src/art`.

Drawings are original SVG. Do not add oil company logos, stock photos or files with unclear licences.
