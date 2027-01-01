# How the videos are made

Everything here is a script, so the videos can be rebuilt when the app changes. Nothing in this folder is used by the app itself.
The finished videos that the site shows live in `/media`.

You need Python 3 with Playwright and Pillow, Google Chrome, ffmpeg, and (for the reel only) Node.

## The tutorial (English and Polish)

The tutorial films the **real app** with made-up data, then lays the screens out with captions.

1. **Serve the app and this folder**, each from its own terminal:

       python3 -m http.server 8766      # run in the repository root
       python3 -m http.server 8767      # run in tools/video

2. **Photograph the screens.** `capture.py` opens the app in Chrome at phone size, swaps Supabase for `stub.js`
   (a stand-in that answers from `fixtures.py`), pins the date to 14 January 2027, clicks through the app and saves
   `shots/*.png`, plus the positions of the things that get tapped (`shots/rects_*.json`).

       python3 capture.py            # all screens
       python3 capture.py group      # one part: join, goals, today, calendar, group or profile

   `capture_pl.py` and `fixtures_pl.py` do the same in Polish into `shots_pl/`.

3. **Build the timeline.** The script, captions and the order of screens are in `timeline.py` (English) and
   `timeline_pl.py` (Polish).
   - Without a voice: `python3 timeline.py` or `python3 timeline_pl.py` writes `tl.json` / `tl_pl.json` with
     estimated timings.
   - With a voice: put one MP3 per part in `voice/` (English) or `voice_pl/` (Polish) and run
     `timeline_voice.py` / `timeline_voice_pl.py`. Each screen change is placed on the pause between two sentences.
     The pause times are written in those files (`FIXED` and `B`); they belong to one particular recording, so
     **measure them again for a new recording** (`ffmpeg -i clip.mp3 -af silencedetect=noise=-38dB:d=0.2 -f null -`).

4. **Render.** `stage.html` draws one frame for any moment (`window.setT(seconds)`); `trender.py` steps through
   the timeline at 30 frames a second and pipes the pictures to ffmpeg. Frames that did not change are reused,
   so a full render takes about three minutes.

       python3 trender.py v                              # English, vertical 1080 x 1920  -> tut_v.mp4
       python3 trender.py h                              # English, landscape 1920 x 1080 -> tut_h.mp4
       python3 trender.py v tl_pl.json shots_pl pl       # Polish                         -> pl_v.mp4

   `python3 tshot.py v 12 40 95` draws a few single frames into `/tmp/stage_v.jpg` for a quick look first.

5. **Sound.** `python3 music.py tl.json music.wav` writes the backing track (made from scratch in code, so there is
   nothing to license). Mix voice and music with ffmpeg: each clip is delayed to its start time from `tl.json`
   (`audio`), the music is turned down to about 30%, and the result goes through a limiter. Then join picture and
   sound with `ffmpeg -i tut_v.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac out.mp4`.

6. **Publish.** Shrink to 1280 x 720 and 720 x 1280 (`-crf 27`), save as `/media/tour-landscape.mp4`,
   `/media/tour-vertical.mp4` (Polish: add `-pl`) and take a frame as the preview picture with the same name and `.jpg`.

## The Instagram reel (`reel/`)

`reel/reel.html` is a 1080 x 1920 animated page with a 3D character; `render.py` films it scene by scene and
`music.py` writes its soundtrack. `graphic.html` is the matching still image.

- Run `npm install three` in `reel/` and serve that folder on port 8765.
- The character is "Michelle", a free Adobe Mixamo model. It is not stored here. Download `Michelle.glb` from the
  three.js project (`examples/models/gltf/Michelle.glb`) into `reel/model/`.
- Chrome needs `--use-angle=swiftshader --enable-unsafe-swiftshader` to draw 3D without a graphics card.

## Good to know

- The app's security policy blocks Playwright's `wait_for_function`; the scripts poll with `evaluate` instead.
- Toast messages stay on screen for about three seconds. Wait before the next photograph or they appear in it.
- If the app's wording changes, the button names in `capture.py` / `capture_pl.py` must change with it.
