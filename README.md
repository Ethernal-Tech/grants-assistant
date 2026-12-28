# Grants Assistant

Search all current EU grants, and let AI find those that fit your idea, with your own Gemini key.
Without an account.

- **Grants**: open and coming calls from the [EU Funding & Tenders Portal][portal] and the
  [European Institute of Innovation and Technology (EIT)][eit], refreshed every two days.
- **Match your idea**: describe it, and Google's Gemini compares it with every grant, reads the best
  ones in full and says why each fits, what could stop you and what to do next.
- **For one grant**: a check of every condition against your idea, a summary in plain language, and
  ideas that the grant could pay for. Quotes are shown only when they are really in the official
  text.

The AI runs on your own Gemini key. There is no server: the page is only files on GitHub Pages, and
your browser talks straight to Google. Your ideas stay in your browser.

The AI can be wrong. Nothing here is legal or financial advice. Check the official page of a grant
before you decide.

## Run it on your computer

You need Node.js 22.

```bash
npm ci
npm run data   # reads the grants, takes a few minutes
npm run dev    # http://localhost:3100
```

| Command | What it does |
| --- | --- |
| `npm test` | Tests of the logic. They never use the network. |
| `npm run e2e` | Tests in a real browser, with made-up grants and answers. First: `npx playwright install chromium`. |
| `npm run typecheck`, `npm run lint` | Checks of the code. |
| `npm run build` | Writes the site to `out/`. Set `NEXT_PUBLIC_SITE_URL` to its address, and `NEXT_PUBLIC_BASE_PATH=/name` when it is not at the root of that. Visits are counted only with `NEXT_PUBLIC_COUNTER`, such as `https://name.goatcounter.com/count`. |

## How it is put together

- `scripts/fetch-grants.ts` reads the grants and writes them to `public/data/`. If the answer looks
  incomplete, it stops and the old files stay. Single grants that could not be read stay as they were.
- When the search of the portal is down, the EU calls come from a file of the portal instead (130 MB).
  It has no sub-grants of EU projects and no calls outside the EU: those stay as they were. The
  page says from when both are.
- `scripts/first-grants.tar.gz` has the grants of 23 December 2026, for a build without earlier ones.
  When the portal does not answer: `tar -xzf scripts/first-grants.tar.gz -C public`.
- `scripts/areas.json` has the areas of every grant. New grants are sorted by AI when the refresh
  has a key (`GEMINI_API_KEY`). Without one they are listed under "Other".
- `src/lib/ai/` has the questions to Gemini and the checks of its answers.
- `src/lib/count.ts` counts visits at [GoatCounter](https://www.goatcounter.com), without its script and
  without anything that was typed, searched or opened. Copies of this repository do not count.
- `.github/workflows/site.yml` checks, refreshes and publishes the site.

## Your key

On a `github.io` address the key is only in the memory of the open page, because other sites of the
same owner share the browser's storage. Do not publish it from a repository named
`<owner>.github.io` with a domain of its own: the other sites of that owner then share the domain. On
an address of its own the page can remember it, if you
ask for that. The page sends the key to Google and nowhere else. Its security policy refuses requests to
other addresses, except the counter of visits, and scripts that are not part of the site.

## Sources

Grant data: © European Union, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), simplified.
This is not an official website of the EU.

[portal]: https://ec.europa.eu/info/funding-tenders/opportunities/portal/
[eit]: https://www.eit.europa.eu/our-activities/opportunities

## Licence

[MIT](LICENSE) for the code. The Ethernal name and logo are not part of it.
