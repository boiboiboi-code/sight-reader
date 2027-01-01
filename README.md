# Sight Reader

A web app for learning to sight-read at the piano. It shows music, listens through the phone's microphone, and turns notes green or red. No build step and no server: open `index.html` from any HTTPS host. Progress is stored on the phone only, and audio never leaves it.

- `js/levels.js`: the 92 levels and the lesson texts. Each level is a short recipe (keys, rhythms, ranges, tempo).
- `js/music.js`: writes new music from a recipe.
- `js/listener.js`, `js/model.js`: note detection, a strike detector plus a small neural network (53,465 numbers).
- `js/judge.js`: decides right, wrong, unsure and on time. The thresholds are at the top.
- `js/render.js`: draws the music with [VexFlow](https://github.com/vexflow/vexflow) (MIT, in `vendor/`).
- `js/tunes.js`: reward pieces, all public domain.
- `sw.js`: offline support. Change `V` whenever any file changes, or phones keep the old version.

The network was trained on mixtures of sampled pianos: Salamander Grand (Alexander Holm, CC BY), and the FluidR3 and MusyngKite piano samples from [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts). No samples are included here.
