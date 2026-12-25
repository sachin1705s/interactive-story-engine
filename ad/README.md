# Ten Minutes: the interactive fashion ad

A viewer types a first name, picks a top, bottoms and shoes, sees the outfit, and the
actor thanks them by name. Everything is made ahead except that last clip.

    python3 ad/server.py                 play it at http://localhost:4470
    AD_LIVE=off python3 ad/server.py     same, but the backup ending always plays (spends nothing)
    python3 ad/make.py [stage] [--go]    stills, voice, clips, site; without --go it only lists what is missing
    python3 ad/check.py [clip ...]       transcript and frame sheet of each clip, to check against the script

- `brief.py` holds the ad: actor, room, clothes, lines, prompts, blocked names. Change it, delete the files that should change, run `make.py`.
- `lib.py` holds the Machgen and ElevenLabs calls. Keys are read from `.env.local` (`MACHGEN_API_KEY_AD`, `ELEVENLABS_API_KEY`).
- `server.py` serves `player/index.html`, the media, and makes the live ending.
- Everything made lands in `data/ads/ten-minutes/` (`live/usage.jsonl` logs every live ending with its timings and cost).

## How the pieces are made

- Pictures: MiniMax-H3-Image on Machgen. One actor still and nine product stills are the references for every other picture.
- Clips filmed ahead: Kling-v3 image-to-video, 720p, from a start frame (a few no-face clips are still MiniMax-H3). The live ending is MiniMax-H3, because it is ready in about 15 seconds.
- Voice: one ElevenLabs voice. Clips with no face on screen are filmed silent and the line is laid over. Clips where she talks to camera are spoken by the video model (its own lip sync), then ElevenLabs speech-to-speech changes the voice into the ad's voice.
- Live ending: same as a talking clip, with the name in the line. It starts when the top is picked, because the ending is framed waist up and needs only the name and the top. Measured: 21 to 27 seconds, $0.24.

## Not done

- Impersonas is not connected (`reserve_with_impersonas`, `report_to_impersonas` in `server.py` are empty). The face is made up.
- Machgen's audio-driven lip sync (A2V) answered 403 for this key. With it, the ElevenLabs line could drive the mouth directly and the name would be said exactly as ElevenLabs says it.
- The 9-of-10 name test has not been run.

## In this repository

- `machgen.py` is the Machgen client, copied from Inkfork Video so `ad/` runs on its own here.
- `python3 ad/export.py public/ads/ten-minutes` copies the finished ad into the site as plain files; the `/ad` page embeds it. That copy has no server, so it plays the ready-made ending and the name is not spoken.
- The "AI-generated" tag on the clips is off (`MARK_ON` in `lib.py`). The brief asks for it on anything that goes out.
