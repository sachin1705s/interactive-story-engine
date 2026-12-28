# Inkfork

Give it a story (a link or pasted text). It reads the plot, then plays it back
as an illustrated book you turn page by page. Each scene runs over five or
six short pages; on the last one you choose what the protagonist does: follow the
original, or leave it.

## How it works

1. **Ingest** (`lib/scrape.ts`): fetches a page, pulls the readable text
   (Readability), or takes a `.txt` file or pasted text. Up to 144,000
   characters are read.
2. **Story bible** (`lib/engine.ts`): the text is read in parts, then reduced
   to a setting, a cast with drawable descriptions, and 5 to 10 ordered beats.
3. **Branching** (`lib/engine.ts`): each scene is written when first reached,
   as 5 short pages (6 for the opening). Only the last page offers choices.
   One choice follows the next original beat; the others depart. A departed
   branch may rejoin the original or runs to its own ending within 3 scenes.
4. **Pictures** (`modal/image_gen.py`, `lib/images.ts`): one image per page from
   DreamShaper 8 LCM (Stable Diffusion 1.5, about 1B parameters, 12 steps) on a
   Modal T4 that scales to zero.
5. **NCP export** (`lib/ncp.ts`): every story exports as a Narrative Context
   Protocol 3.0.0-rc.1 Core document. The branch graph sits in this app's own
   extension namespace `inkfork-branching:` (schema in `ncp/`), because the
   protocol's `ncp-interactive:` namespace is reserved without a schema.

## Story model

- **Local:** the Claude Code CLI login on this machine (`claude -p`). No key.
- **Hosted, or by choice:** the visitor pastes a Claude or OpenAI API key in
  the form. Inkfork reads which service the key belongs to from its prefix
  (`sk-ant-` is Claude, `sk-proj-` and the other `sk-` forms are OpenAI) and
  writes with `claude-opus-5-5` or `gpt-5.6` unless a model is named. A key
  from any other OpenAI-compatible service works with its base URL and model.
  The key lives in the browser and is sent with each writing request; the
  server does not store it.
- In the environment, `INKFORK_LLM_KEY` (either service), `ANTHROPIC_API_KEY`
  or `OPENAI_API_KEY` give a deployment its own default model, and
  `INKFORK_LLM_MODEL` names it. `INKFORK_LLM_URL` points at another endpoint.
  With any of these set, the local CLI is not used.

## Run locally

```bash
modal deploy modal/image_gen.py   # put the URL in .env.local
npm run dev
```

`.env.local` needs `INKFORK_TOKEN` (same value as the Modal secret
`inkfork-auth`) and `INKFORK_IMAGE_URL`. See `.env.example`. Stories, source
text and panels are stored under `data/` (git-ignored).

## Hosted (Vercel)

`npx vercel deploy --prod`. After publishing a new story, add `--force`: with the build cache, the new story's data file was left out of the server bundle. The hosted copy has three kinds of story:

- **Published:** finished stories bundled into the build as static files.
  `node scripts/publish.mjs <storyId> ...` copies a sealed story and its
  panels (as WebP) into `published/` and `public/panels/`. Free to serve.
- **Made on the site:** stored in the project's private Vercel Blob store.
  Needs the Modal image app deployed, `INKFORK_IMAGE_URL` and `INKFORK_TOKEN`
  set on Vercel, and a story model connected in the form.
- `INKFORK_STUDIO_CODE` on Vercel gates creating and extending stories, so
  strangers cannot spend the GPU. Reading is open.

Without a Blob store the hosted copy is a read-only reading room.

## Scripts

All take `<storyId> [base URL]` and talk to a running app.

- `scripts/explore.mjs` writes every choice down to a depth, then one line
  from each to an ending.
- `scripts/close.mjs` finishes every open choice to an ending, draws every
  panel, then seals the story (removes choices never written). After this
  the story needs no model and no GPU.
- `scripts/expand.mjs` retells a story written one passage per scene over
  pages, keeping its choices; add `--draw` to draw the new pages' pictures.
- `scripts/check.mjs` checks the branch graph: reachability, stalls, endings.
- `scripts/publish.mjs` bundles sealed stories for the hosted build.

## Make a story from the command line

`scripts/storyline/make.py` turns a text file into a finished story with no
model key and no GPU. It needs Python 3 and the Claude Code command line
(`claude`) signed in; the writing runs on that account.

    npm install
    npx next dev -p 3210
    python3 scripts/storyline/make.py scripts/storyline/examples/cabuliwallah.txt my-story
    pip install pillow && python3 scripts/storyline/cards.py my-story
    open http://localhost:3210/story/my-story/tree

- The source is any plain text you may adapt, a few thousand words at most:
  the whole of it is sent with every scene. The id is 4 to 64 characters of
  a-z, 0-9 and `-`. A file `<source>.meta.json` beside it, with `title` and
  `url`, is recorded as where the story came from.
- Claude plans the story as a few lasting facts, five to seven stages and
  three to five endings; code plays every combination of choices and sends a
  plan that fails back to be fixed. Then each scene is written with a list of
  what is certain there and what differs between readers. About 25 scenes
  take 15 minutes.
- Everything is kept in `data/storyline/<id>/` (the plan, each scene and the
  list it was written from). Run the same line again to go on after a stop.
  To change the story, edit `plan.json`, delete the `scenes` folder and run
  it again. `plan` as a last word stops after the plan.
- `cards.py` puts a title card where each picture would be, so opening the
  story draws nothing. Delete `data/images/<id>/` once an image model is set
  up and the pictures are drawn on request.
- On the canvas, click a scene and choose "Edit this scene" to change its
  title, words and choice labels. "Download story" and "Download script" in
  the header save the story file and its NCP document.

The branch canvas at `/story/<id>/tree` shows every written scene as a panel
with a short title. Drag to move, scroll to zoom, click a scene to read it.

The craft rules behind the prompts are in
`.claude/skills/branching-adaptation/SKILL.md`. `.agents/skills` links to the
same folder, so Codex and other agents that read SKILL.md load it too.

## Limits

- Reads text only. Manga pages that are images need OCR first; this does not do it.
- The image model does not keep a character's look identical between panels.
- Use stories you have the right to adapt.
