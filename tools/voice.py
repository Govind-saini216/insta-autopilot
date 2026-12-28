#!/usr/bin/env python3
"""Builds the audio track for one reel: Hindi voice per scene (Kokoro TTS) + a soft original beat.

usage: python3 tools/voice.py <reel.json> <out_dir>
prints JSON: {"durs": [seconds per scene], "audio": "<path to wav>", "voice": true|false}

Scene length = max(scene.dur, voice length + pause), so the video waits for the voice.
Model files are looked up in $KOKORO_DIR (kokoro.onnx + voices.bin). Without them the reel
still gets the beat, just no voice.
"""
import json, os, sys
import numpy as np
import soundfile as sf

SR = 48000
LEAD, TAIL = 0.15, 0.45          # silence before / after each voice line (s)
VOICE = os.environ.get("KOKORO_VOICE", "hm_omega")   # Hindi male
SPEED = float(os.environ.get("KOKORO_SPEED", "1.12"))


def tts_lines(lines):
    d = os.environ.get("KOKORO_DIR", "models")
    onnx, voices = os.path.join(d, "kokoro.onnx"), os.path.join(d, "voices.bin")
    if not (os.path.exists(onnx) and os.path.exists(voices)):
        print("voice.py: model files missing, beat only", file=sys.stderr)
        return None
    from kokoro_onnx import Kokoro
    k = Kokoro(onnx, voices)
    out = []
    for line in lines:
        if not line:
            out.append(None); continue
        s, sr = k.create(line, voice=VOICE, speed=SPEED, lang="hi")
        s = s.astype(np.float32)
        nz = np.where(np.abs(s) > 0.01)[0]
        if len(nz):
            s = s[max(0, nz[0] - 240): nz[-1] + 240]
        # resample to 48 kHz (linear is fine for speech)
        n = int(len(s) * SR / sr)
        s = np.interp(np.arange(n) * sr / SR, np.arange(len(s)), s).astype(np.float32)
        out.append(s)
    return out


def beat(L, bpm=124, seed=3):
    """Original synth beat (kick, clap, hats, bass, chord stabs) - no copyrighted music."""
    n = int(L * SR); out = np.zeros(n, np.float32); rng = np.random.default_rng(seed)
    b = 60 / bpm

    def add(sig, st, g=1.0):
        o = int(st * SR)
        if o >= n: return
        e = min(n, o + len(sig)); out[o:e] += sig[: e - o] * g

    tt = lambda d: np.arange(int(d * SR)) / SR
    t1 = tt(0.35); kick = np.sin(2 * np.pi * np.cumsum(45 + 120 * np.exp(-t1 * 28)) / SR) * np.exp(-t1 * 9)
    t2 = tt(0.25); clap = rng.standard_normal(len(t2)) * np.exp(-t2 * 22) * 0.5
    t3 = tt(0.05); hat = np.diff(rng.standard_normal(len(t3)), prepend=0) * np.exp(-t3 * 70) * 0.25
    roots = [110.0, 87.31, 130.81, 98.0]
    for bar in range(int(L / (4 * b)) + 1):
        for q in range(4):
            st = (bar * 4 + q) * b
            add(kick, st, 0.9)
            if q in (1, 3): add(clap, st, 0.5)
            add(hat, st + b / 2, 0.6); add(hat, st + b / 4, 0.25); add(hat, st + 3 * b / 4, 0.25)
        r = roots[bar % 4]
        for e in range(8):
            d = tt(b / 2 * 0.9)
            sig = (np.sign(np.sin(2 * np.pi * r / 2 * d)) * 0.5 + np.sin(2 * np.pi * r / 2 * d) * 0.5) * np.exp(-d * 6) * np.minimum(1, d * 200)
            add(sig.astype(np.float32), bar * 4 * b + e * b / 2 + b / 4, 0.22)
        for st in (bar * 4 * b, bar * 4 * b + 1.5 * b):
            d = tt(b * 0.7)
            ch = sum(np.sin(2 * np.pi * r * 2 * m * d + np.sin(2 * np.pi * 3 * d)) for m in (1, 1.189, 1.498))
            add((ch * np.exp(-d * 5) * 0.12).astype(np.float32), st)
    t = np.arange(n) / SR
    out *= 0.35 + 0.65 * np.minimum(1, ((t % b) / b) * 4)      # sidechain pump
    out = np.tanh(out * 1.3); out /= max(1e-6, np.abs(out).max())
    f = int(0.05 * SR); out[:f] *= np.linspace(0, 1, f)
    fo = min(n, int(1.0 * SR)); out[-fo:] *= np.linspace(1, 0, fo)
    return out


def main():
    reel = json.load(open(sys.argv[1], encoding="utf-8"))
    out_dir = sys.argv[2]; os.makedirs(out_dir, exist_ok=True)
    scenes = reel["scenes"]
    lines = [s.get("vo") for s in scenes]
    voices = None
    if any(lines):
        try:
            voices = tts_lines(lines)
        except Exception as e:                       # never block a post because of TTS
            print(f"voice.py: TTS failed ({e}), beat only", file=sys.stderr)
    durs = []
    for i, s in enumerate(scenes):
        base = float(s.get("dur", 3))
        v = voices[i] if voices else None
        durs.append(round(max(base, (len(v) / SR + LEAD + TAIL) if v is not None else 0), 3))
    L = sum(durs) + 0.3
    starts = np.cumsum([0] + durs[:-1])
    vtrack = np.zeros(int(L * SR), np.float32)
    if voices:
        for st, v in zip(starts, voices):
            if v is None: continue
            o = int((st + LEAD) * SR); vtrack[o:o + len(v)] += v[: len(vtrack) - o]
        vtrack /= max(1e-6, np.abs(vtrack).max())
    bt = beat(L)
    if voices:
        env = np.convolve(np.abs(vtrack), np.ones(2400) / 2400, "same")
        bt = bt * (1 - 0.55 * np.clip(env / 0.08, 0, 1)) * 0.30
    else:
        bt = bt * 0.6
    mix = bt + vtrack * 0.95
    mix = mix / max(1e-6, np.abs(mix).max()) * 0.95
    wav = os.path.join(out_dir, f"{reel.get('id', 'reel')}_audio.wav")
    sf.write(wav, np.stack([mix, mix], 1), SR)
    print(json.dumps({"durs": durs, "audio": wav, "voice": bool(voices)}))


if __name__ == "__main__":
    main()
