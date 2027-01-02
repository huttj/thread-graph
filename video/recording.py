"""Cuts one recording of the whole script into the scenes of script.json.

Use: python video/recording.py <sound file> <words.json>, where words.json is a list of [word, start, end] from a speech model.
It writes one WAV file for each scene and starts.json into /tmp/thread-graph-video/voice, in place of video/voice.py.
"""
import difflib, json, pathlib, re, subprocess, sys
import numpy as np
import soundfile

RATE = 48000
out = pathlib.Path("/tmp/thread-graph-video/voice")
out.mkdir(parents=True, exist_ok=True)
heard = [(re.sub(r"\W", "", w.lower()), a, b) for w, a, b in json.load(open(sys.argv[2]))]
script = json.loads((pathlib.Path(__file__).parent / "script.json").read_text())
plan = []  # Each word of the script: the word, its scene, and if a sentence starts with it.
for part in script:
    for sentence in re.split(r"(?<=[.!?])\s+", part["say"]):
        for i, w in enumerate(sentence.split()):
            plan.append((re.sub(r"\W", "", w.lower()), part["id"], i == 0))
place = {}
for a, b, n in difflib.SequenceMatcher(None, [p[0] for p in plan], [h[0] for h in heard], autojunk=False).get_matching_blocks():
    place.update({a + k: b + k for k in range(n)})
def start_of(i):
    """Where word i of the script starts in the recording, and where the word before it ends."""
    k = next(j for j in range(i, len(plan)) if j in place)
    j = max(0, place[k] - (k - i))
    return j
first = {part["id"]: next(i for i, p in enumerate(plan) if p[1] == part["id"]) for part in script}
def cut_before(i):
    j = start_of(i)
    return 0.0 if j == 0 else (max(heard[j - 1][2], heard[j][1] - 0.35) + heard[j][1]) / 2
sound = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32)
cuts = [cut_before(first[part["id"]]) for part in script] + [len(sound) / RATE]
starts = {"cut": True}
for part, a, b in zip(script, cuts, cuts[1:]):
    piece = sound[int(a * RATE):int(b * RATE)].copy()
    edge = int(0.006 * RATE)
    piece[:edge] *= np.linspace(0, 1, edge)
    piece[-edge:] *= np.linspace(1, 0, edge)
    soundfile.write(out / f"{part['id']}.wav", piece, RATE)
    starts[part["id"]] = [round(max(0, heard[start_of(i)][1] - a), 3) for i, p in enumerate(plan) if p[1] == part["id"] and p[2]]
    print(f"{part['id']}: {a:.2f} to {b:.2f}, sentences at {starts[part['id']]}")
(out / "starts.json").write_text(json.dumps(starts))
