# Match Breakdown

Short football analysis videos (YouTube Shorts), built from real match stats:
stat graphics with a voiceover. No match footage, club badges or player photos.

## Make a video

1. Create a folder in `episodes/`, named `<date>-<home>-<away>`.
2. Write `episode.json` in it (copy an existing one). Every number must come
   from a published match report; list the reports under `sources`.
3. Run:

   ```bash
   python3 make_short.py episodes/<folder>/episode.json
   ```

The video is written to `episodes/<folder>/out/short.mp4` (1080x1920, 30 fps).

## Slide kinds

`score`, `stats`, `timeline`, `table`, `big`, `points`. Each slide has a
`title`, an optional `sub`, and a `voice` line that is read aloud.

## Needs

macOS (`say` voices), Google Chrome, ffmpeg, Python 3.

## History

This repository used to hold the Aicha Shop order site. Its last version is
commit `be61e78`.
