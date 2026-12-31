# Lays the voice, the music and the small sounds under the film:  python3 film/cut/sound.py OUT.wav
# All times are seconds. The music runs at 120 beats a minute, so its own changes fall on whole seconds.
import subprocess, sys, pathlib
import numpy as np
SR, LENGTH = 48000, 31.5
here = pathlib.Path(__file__).parent / 'sound'

def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(here / name), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()

def fade(x, into, out):
    a, b = int(into * SR), int(out * SR)
    if a: x[:a] *= np.sin(np.linspace(0, np.pi / 2, a))[:, None]
    if b: x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b))[:, None]
    return x

def lay(track, x, at, gain=1.0):
    i = round(at * SR); x = x[: max(0, len(track) - i)]; track[i:i + len(x)] += x * gain

def part(x, start, end): return x[int(start * SR):int(end * SR)].copy()
def empty(): return np.zeros((round(LENGTH * SR), 2), np.float32)
def db(v): return 10 ** (v / 20)

# Voice: [start in the recording, end in the recording, start in the film]. Each starts about 0.2 s after its cut.
LINES = [(0.10, 1.90, 0.35), (2.30, 3.85, 2.68), (4.38, 5.45, 5.18), (5.74, 7.82, 6.45), (8.17, 9.85, 9.18), (10.00, 11.42, 11.18), (11.63, 13.35, 15.20),
         (13.70, 14.48, 18.18), (14.63, 15.34, 19.68), (15.55, 16.30, 21.18), (16.53, 18.10, 22.70), (18.49, 19.12, 26.35), (19.50, 20.46, 27.70), (20.71, 21.60, 28.85)]
voice, take = empty(), load('voice.mp3')
take *= db(np.interp(np.arange(len(take)) / SR, [17.68, 17.74, 18.0, 18.06], [0, 13, 13, 0]))[:, None]  # the k of "Mac", which a phone speaker loses
for a, b, at in LINES:
    line = part(take, a, b); loud = np.sort(np.abs(line).max(1))[-len(line) // 3:]  # every line, even a single word, is brought to the same level
    lay(voice, fade(line, 0.02, 0.09), at, 0.2 / np.sqrt((loud ** 2).mean()))

# Music: the beat arrives with "This is Dayline", it opens up on "Good to go", stops at 25, leaves a quiet moment, then one low note for the name.
music, song = empty(), load('music.mp3')
lay(music, fade(part(song, 3.0, 28.95), 0.03, 0.75), 0)
lay(music, fade(part(song, 7.985, 13.7), 0.004, 3.6), 26.0, db(4))
# It steps back while someone is speaking.
level = np.abs(voice).max(1); gate = np.convolve((level > 0.012).astype(np.float32), np.ones(int(0.4 * SR)) / int(0.4 * SR), 'same')
room = np.interp(np.arange(len(music)) / SR, [12.8, 13.2, 22, 22.6, 24.6, 26], [-9, -13, -13, -19, -19, -11])  # further back in the loud half
music *= db(room * np.clip(gate * 2.4, 0, 1))[:, None]

small, whoosh, tap = empty(), load('whoosh.mp3'), load('tap.mp3')
peak = lambda x: int(np.argmax(np.convolve(np.abs(x).max(1), np.ones(480) / 480, 'same'))) / SR
whoosh /= np.abs(whoosh).max(); tap /= np.abs(tap).max()
for i, cut in enumerate([2.5, 5, 9, 11, 13, 15, 18, 19.5, 21, 22.5]): lay(small, whoosh if i % 2 else whoosh[:, ::-1], max(0, cut - peak(whoosh)), db(-26))
for at in [2.6, 5.1, 9.1, 11.1, 15.1, 18.1, 19.6, 21.1, 22.6]: lay(small, tap, max(0, at + 0.1 - peak(tap)), db(-31))

mix = voice + music * db(1) + small
if '--parts' in sys.argv:
    for name, x in (('voice', voice), ('music', music * db(1)), ('small', small)):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', f'{sys.argv[1]}.{name}.wav'], input=x.tobytes(), check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000', '-c:a', 'pcm_s16le', sys.argv[1]], input=mix.tobytes(), check=True)
