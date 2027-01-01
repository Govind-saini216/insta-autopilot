#!/usr/bin/env python3
"""Voice + timing for a 3D story reel.

usage: python3 tools/story_voice.py <story.json> <out_dir>
writes <out_dir>/timing.json  {durs, spans, env, fps, total}  and  <out_dir>/audio.wav
Each scene: {"vo": Devanagari line, "speaker": sharma|priya|dev|doctor|robo|none, ...}
"""
import json, os, sys
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(__file__))
from voice import beat   # original beat, no copyrighted music

SR, FPS, LEAD, TAIL = 48000, 15, 0.2, 0.5
VOICES = {"sharma": "hm_omega", "dev": "hm_omega", "priya": "hf_alpha", "doctor": "hf_beta", "robo": "hm_psi", "none": "hm_psi"}


def main():
    story = json.load(open(sys.argv[1], encoding="utf-8")); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    d = os.environ.get("KOKORO_DIR", "models")
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(d, "kokoro.onnx"), os.path.join(d, "voices.bin"))
    lines = []
    for sc in story["scenes"]:
        sp = sc.get("speaker") or ("robo" if sc.get("type") in ("cards", "cta") else sc.get("who", "none"))
        a, sr = k.create(sc["vo"], voice=sc.get("voice") or VOICES.get(sp, "hm_psi"), speed=float(sc.get("speed", story.get("speed", 1.12))), lang="hi")
        a = a.astype(np.float32); nz = np.where(np.abs(a) > 0.01)[0]
        if len(nz): a = a[max(0, nz[0] - 240): nz[-1] + 240]
        n = int(len(a) * SR / sr); a = np.interp(np.arange(n) * sr / SR, np.arange(len(a)), a).astype(np.float32)
        lines.append(a / max(1e-6, np.abs(a).max()))
    durs = [round(max(2.4, len(a) / SR + LEAD + TAIL), 3) for a in lines]; durs[-1] += 1.0
    L = sum(durs); starts = np.cumsum([0] + durs[:-1])
    voice = np.zeros(int(L * SR) + SR, np.float32); spans = []
    for st, a in zip(starts, lines):
        o = int((st + LEAD) * SR); voice[o:o + len(a)] += a; spans.append([float(st + LEAD), float(st + LEAD + len(a) / SR)])
    nf = int(L * FPS) + 1
    env = np.array([float(np.sqrt(np.mean(voice[int(f / FPS * SR):int((f + 1) / FPS * SR)] ** 2))) for f in range(nf)])
    ref = np.percentile(env[env > 0.01], 85) if (env > 0.01).any() else 1
    env = np.convolve(np.clip(env / ref, 0, 1), [0.25, 0.5, 0.25], "same")
    bt = beat(L + 1)[:len(voice)]
    e2 = np.convolve(np.abs(voice), np.ones(2400) / 2400, "same")
    mix = bt * (1 - 0.6 * np.clip(e2 / 0.08, 0, 1)) * 0.26 + voice * 0.9
    mix = mix / max(1e-6, np.abs(mix).max()) * 0.95
    sf.write(os.path.join(out, "audio.wav"), np.stack([mix, mix], 1), SR)
    json.dump({"durs": durs, "spans": spans, "env": [round(x, 3) for x in env.tolist()], "fps": FPS, "total": L},
              open(os.path.join(out, "timing.json"), "w"))
    print(json.dumps({"total": round(L, 2), "scenes": len(durs)}))


if __name__ == "__main__":
    main()
