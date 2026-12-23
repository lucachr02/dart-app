"""Erzeugt die Caller-Aufnahmen in audio/ (nur nötig, wenn sich Ansagen ändern sollen).

Stimmen: Kokoro (Apache 2.0, computererzeugt, keine echten Caller nachgeahmt).
Braucht: pip install kokoro-onnx soundfile pyworld "setuptools<80", dazu ffmpeg sowie
kokoro-v1.0.onnx und voices-v1.0.bin (Releases von thewh1teagle/kokoro-onnx).

Aufruf: caller-voices.py MODELLORDNER ARBEITSORDNER AUSGABEORDNER [clip-id ...]
"""
import json
import multiprocessing as mp
import subprocess
import sys
from pathlib import Path

import numpy as np

# Name: (Kokoro-Stimme, Sprechtempo, Tonhöhe, Lautmalerei/Dehnung)
VOICES = {
    'arthur': ('bm_george', 0.97, 1.00, 1.0),
    'lewis': ('bm_lewis', 0.92, 1.05, 0.9),
    'daniel': ('bm_daniel', 1.05, 1.06, 1.1),
    'fred': ('bm_fable', 1.00, 1.00, 1.35),
    'emma': ('bf_emma', 1.00, 1.03, 1.0),
}

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split()
ORD = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split()


def words(n):
    if n >= 100:
        return 'one hundred' + (f' and {words(n - 100)}' if n > 100 else '')
    if n < 20:
        return ONES[n]
    return TENS[n // 10] + (f'-{ONES[n % 10]}' if n % 10 else '')


def totals():
    """Alle mit drei Darts möglichen Punktzahlen"""
    one = {0, 25, 50} | {n * m for n in range(1, 21) for m in (1, 2, 3)}
    return sorted({a + b + c for a in one for b in one for c in one} - {0})


def clips():
    """id -> (Text, Energie 0..1)"""
    out = {}
    for n in totals():
        e = 1.0 if n == 180 else 0.8 if n >= 140 else 0.55 if n >= 100 else 0.25 if n >= 60 else 0.08
        out[f's{n}'] = (words(n).capitalize() + ('!' if n >= 60 else '.'), e)
        out[f'r{n}'] = (f'You require {words(n)}.', 0.05)
    out['none'] = ('No score.', 0.1)
    out['on'] = ('Game on!', 0.5)
    out['match'] = ('Game shot, and the match!', 0.8)
    out['leg'] = ('Game shot, and the leg!', 0.6)
    out['set'] = ('Game shot, and the set!', 0.7)
    for i, o in enumerate(ORD, 1):
        out[f'l{i}'] = (f'Game shot, and the {o} leg!', 0.6)
        if i <= 12:
            out[f't{i}'] = (f'Game shot, and the {o} set!', 0.7)
    return out


def trim(a, sr):
    env = np.convolve(np.abs(a), np.ones(240) / 240, 'same')
    on = np.where(env > env.max() * 0.02)[0]
    return a[max(0, on[0] - int(0.03 * sr)):on[-1] + int(0.05 * sr)]


def after_pause(a, sr):
    """Schneidet alles bis zur längsten Sprechpause weg"""
    env = np.convolve(np.abs(a), np.ones(480) / 480, 'same')
    quiet = np.concatenate([[0], (env < env.max() * 0.03).astype(int), [0]])
    d = np.diff(quiet)
    start, end = np.where(d == 1)[0], np.where(d == -1)[0]
    k = np.argmax((end - start) * (end < len(a) - 0.15 * sr))  # nicht die Stille am Schluss
    return a[max(start[k], end[k] - int(0.06 * sr)):]


def perform(a, sr, energy, pitch, drama):
    """Zieht das letzte Wort in die Länge und hebt die Stimme an, wie beim Ausrufen"""
    import pyworld as pw
    a = a.astype(np.float64)
    f0, t = pw.harvest(a, sr, f0_floor=60, f0_ceil=450)
    sp, ap = pw.cheaptrick(a, f0, t, sr), pw.d4c(a, f0, t, sr)
    n = len(f0)
    x = np.arange(n) / n
    late = np.clip((x - 0.5) / 0.15, 0, 1) * np.clip((0.94 - x) / 0.05, 0, 1)  # hinterer Teil ohne Auslaut
    voiced = np.convolve((f0 > 0).astype(float), np.ones(9) / 9, 'same')
    stretch = 1 + late * voiced * energy * 1.1 * drama
    pos = np.concatenate([[0], np.cumsum(stretch)[:-1]])
    idx = np.interp(np.arange(int(pos[-1])), pos, np.arange(n))
    near = np.minimum(np.round(idx).astype(int), n - 1)
    lo = idx.astype(int)
    w = (idx - lo)[:, None]
    hi = np.minimum(lo + 1, n - 1)
    f = f0[near]
    v = f > 0
    if v.any():
        mid = np.exp(np.log(f[v]).mean())
        y = np.linspace(0, 1, len(f))
        lift = pitch * (1 + energy * (0.12 + 0.22 * drama * np.sin(np.pi * np.clip((y - 0.35) / 0.65, 0, 1))))
        f = np.where(v, mid * (np.maximum(f, 1) / mid) ** (1 + 0.15 * energy) * lift, 0)
    mix = lambda m: np.ascontiguousarray(np.exp(np.log(m[lo] + 1e-16) * (1 - w) + np.log(m[hi] + 1e-16) * w))
    return pw.synthesize(f, mix(sp), np.clip(mix(ap), 0, 1), sr)


# Einzelne Aufnahmen, die sonst undeutlich wären: 'stimme/id': [Tempofaktor, Energie, Satzzeichen, Vorsatz, Schnitt in s]
# (Vorsatz: wird mitgesprochen und abgeschnitten, damit kurze Wörter einen Anlauf haben)
FIXES = Path(__file__).with_name('caller-fixes.json')

K = None


def init(model):
    global K
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    so = ort.SessionOptions()
    so.intra_op_num_threads = 1
    K = Kokoro.from_session(ort.InferenceSession(f'{model}/kokoro-v1.0.onnx', so, providers=['CPUExecutionProvider']), f'{model}/voices-v1.0.bin')


def make(job):
    import soundfile as sf
    name, cid, text, energy, work = job
    voice, speed, pitch, drama = VOICES[name]
    fix = json.loads(FIXES.read_text()).get(f'{name}/{cid}') if FIXES.exists() else None
    if fix:
        speed, energy, text = speed * fix[0], fix[1], text[:-1] + fix[2]
    out = Path(work) / name / f'{cid}.mp3'
    if out.exists():
        return
    out.parent.mkdir(parents=True, exist_ok=True)
    lead = fix[3] if fix and len(fix) > 3 else ''
    a, sr = K.create(lead + text, voice=voice, speed=speed * (1 - 0.18 * energy), lang='en-gb')
    if lead:
        a = trim(a, sr)
        a = a[int(fix[4] * sr):] if len(fix) > 4 else after_pause(a, sr)
        k = int(0.012 * sr)
        a[:k] = a[:k] * np.linspace(0, 1, k)
    a = perform(trim(a, sr), sr, energy, pitch, drama)
    # Druck wie übers Mikrofon, weicher Hall wie in der Halle, überall gleich laut
    a = np.tanh(a / np.abs(a).max() * 2)
    loud = lambda b: np.sqrt((b[np.abs(b) > 0.02] ** 2).mean())
    rng = np.random.default_rng(180)
    t = np.arange(int(0.55 * sr)) / sr
    ir = np.convolve(rng.standard_normal(len(t)), np.ones(6) / 6, 'same') * np.exp(-t / 0.11) * (t > 0.018)
    ir *= 0.2 / np.sqrt((ir ** 2).sum())
    a = np.concatenate([a, np.zeros(int(0.45 * sr))])
    n = 2 ** int(np.ceil(np.log2(len(a) + len(ir))))
    a = a + np.fft.irfft(np.fft.rfft(a, n) * np.fft.rfft(ir, n), n)[:len(a)]
    a *= 0.2 * (1 + 0.3 * energy) / loud(a)
    a = np.where(np.abs(a) > 0.6, np.sign(a) * (0.6 + 0.35 * np.tanh((np.abs(a) - 0.6) / 0.35)), a)
    a[-int(0.15 * sr):] *= np.linspace(1, 0, int(0.15 * sr))
    wav = out.with_suffix('.wav')
    sf.write(wav, a, sr)
    fx = 'highpass=f=110,equalizer=f=2600:t=q:w=1:g=3,volume=0.85,alimiter=limit=0.8:level=false'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', fx, '-ac', '1', '-ar', '24000', '-b:a', '40k', '-write_xing', '0', '-map_metadata', '-1', '-id3v2_version', '0', out], check=True)
    wav.unlink()


def main():
    model, work, target, *only = sys.argv[1:]
    todo = [(v, c, t, e, work) for c, (t, e) in clips().items() for v in VOICES if not only or c in only]
    with mp.Pool(4, init, (model,)) as pool:
        for _ in pool.imap_unordered(make, todo, chunksize=4):
            pass
    if only:
        return
    # Eine Datei pro Stimme: 4 Byte Kopflänge, JSON {id: [Start, Länge]}, dann alle MP3s
    for v in VOICES:
        index, blobs, pos = {}, [], 0
        for c in clips():
            b = (Path(work) / v / f'{c}.mp3').read_bytes()
            index[c] = [pos, len(b)]
            blobs.append(b)
            pos += len(b)
        head = json.dumps(index, separators=(',', ':')).encode()
        (Path(target) / f'{v}.bin').write_bytes(len(head).to_bytes(4, 'little') + head + b''.join(blobs))
        print(v, len(index), 'Clips', round((pos + len(head)) / 1e6, 2), 'MB')


if __name__ == '__main__':
    main()
