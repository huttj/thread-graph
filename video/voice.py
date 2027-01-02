"""Makes the voiceover of the demo video on this machine, with Kokoro (Apache 2.0): one WAV file for each part of script.json.

Needs `pip install kokoro-onnx soundfile`, and the files kokoro-v1.0.onnx and voices-v1.0.bin of that project.
Use: python video/voice.py <folder with the two files> [voice]
"""
import json, pathlib, re, sys
import numpy as np
import soundfile
from kokoro_onnx import Kokoro

folder, voice = pathlib.Path(sys.argv[1]), (sys.argv[2:] or ["af_heart"])[0]
out = pathlib.Path("/tmp/thread-graph-video/voice")
out.mkdir(parents=True, exist_ok=True)
kokoro = Kokoro(str(folder / "kokoro-v1.0.onnx"), str(folder / "voices-v1.0.bin"))
starts = {}
for part in json.loads((pathlib.Path(__file__).parent / "script.json").read_text()):
    sounds, at = [], 0
    starts[part["id"]] = []
    for sentence in re.split(r"(?<=[.!?])\s+", part["say"]):  # One by one, so that the film knows when each sentence starts.
        sound, rate = kokoro.create(sentence, voice=voice, speed=1.05, lang="en-us")
        starts[part["id"]].append(round(at / rate, 3))
        sounds += [sound, np.zeros(int(0.1 * rate), dtype=sound.dtype)]
        at += len(sound) + int(0.1 * rate)
    soundfile.write(out / f"{part['id']}.wav", np.concatenate(sounds[:-1]), rate)
    print(f"{part['id']}: {at / rate:.1f} s", flush=True)
(out / "starts.json").write_text(json.dumps(starts))
