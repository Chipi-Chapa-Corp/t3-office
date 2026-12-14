import array
import math
import random
import subprocess
import wave
from pathlib import Path

SAMPLE_RATE = 44100
TWO_PI = 2.0 * math.pi
OUTPUT_DIR = Path(__file__).resolve().parent.parent / "packages" / "web" / "public" / "sounds"


def one_pole_alpha(cutoff_hz: float, sample_rate: int = SAMPLE_RATE) -> float:
    return 1.0 - math.exp(-TWO_PI * cutoff_hz / sample_rate)


def soft_limit(sample: float, threshold: float = 0.78) -> float:
    abs_val = abs(sample)
    if abs_val <= threshold:
        return sample
    excess = (abs_val - threshold) / (1.0 - threshold)
    limited = threshold + (1.0 - threshold) * math.tanh(excess)
    return limited if sample >= 0.0 else -limited


def remove_dc(channel: array.array) -> None:
    count = len(channel)
    if count == 0:
        return
    mean = sum(channel) / count
    for i in range(count):
        channel[i] -= mean


def compute_stereo_rms(left: array.array, right: array.array) -> float:
    count = len(left)
    if count == 0:
        return 0.0
    energy = 0.0
    for i in range(count):
        l_val = left[i]
        r_val = right[i]
        energy += l_val * l_val + r_val * r_val
    return math.sqrt(energy / (2.0 * count))


def compute_stereo_peak(left: array.array, right: array.array) -> float:
    peak = 0.0
    for i in range(len(left)):
        l_abs = abs(left[i])
        r_abs = abs(right[i])
        if l_abs > peak:
            peak = l_abs
        if r_abs > peak:
            peak = r_abs
    return peak


def scale_stereo(left: array.array, right: array.array, gain: float) -> None:
    for i in range(len(left)):
        left[i] *= gain
        right[i] *= gain


def limit_stereo(left: array.array, right: array.array, threshold: float = 0.8) -> None:
    for i in range(len(left)):
        left[i] = soft_limit(left[i], threshold)
        right[i] = soft_limit(right[i], threshold)


def encode_stereo_ogg(ogg_path: Path, left: array.array, right: array.array) -> None:
    ogg_path.parent.mkdir(parents=True, exist_ok=True)
    wav_path = ogg_path.with_suffix(".wav")
    count = len(left)
    pcm = array.array("h", [0]) * (count * 2)
    for i in range(count):
        l_clamped = max(-1.0, min(1.0, left[i]))
        r_clamped = max(-1.0, min(1.0, right[i]))
        pcm[2 * i] = int(round(l_clamped * 32767.0))
        pcm[2 * i + 1] = int(round(r_clamped * 32767.0))
    try:
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(pcm.tobytes())
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-hide_banner",
                "-loglevel",
                "error",
                "-i",
                str(wav_path),
                "-c:a",
                "libvorbis",
                "-q:a",
                "5",
                str(ogg_path),
            ],
            check=True,
        )
    finally:
        if wav_path.exists():
            wav_path.unlink()


def generate_pink_veil_channel(rng: random.Random, n_samples: int, fade_samples: int) -> array.array:
    total = n_samples + fade_samples
    warmup = 1024
    raw = array.array("d", [0.0]) * total
    lp_alpha = one_pole_alpha(4100.0)
    hp_alpha = one_pole_alpha(150.0)
    b0 = 0.0
    b1 = 0.0
    b2 = 0.0
    lp1 = 0.0
    lp2 = 0.0
    hp = 0.0
    for i in range(-warmup, total):
        w = rng.uniform(-1.0, 1.0)
        b0 = 0.99765 * b0 + w * 0.099046
        b1 = 0.96300 * b1 + w * 0.2965164
        b2 = 0.57000 * b2 + w * 1.0526913
        pink = (b0 + b1 + b2 + w * 0.1848) * 0.14
        lp1 += lp_alpha * (pink - lp1)
        lp2 += lp_alpha * (lp1 - lp2)
        hp += hp_alpha * (lp2 - hp)
        sample = lp2 - hp
        if i >= 0:
            raw[i] = sample
    out = array.array("d", [0.0]) * n_samples
    body_len = n_samples - fade_samples
    for i in range(body_len):
        out[i] = raw[fade_samples + i]
    for i in range(fade_samples):
        w = (i + 1.0) / (fade_samples + 1.0)
        angle = w * math.pi * 0.5
        out[body_len + i] = raw[n_samples + i] * math.cos(angle) + raw[i] * math.sin(angle)
    remove_dc(out)
    rms = math.sqrt(sum(v * v for v in out) / max(1, n_samples))
    if rms > 1e-9:
        scale = 0.06 / rms
        for i in range(n_samples):
            out[i] *= scale
    return out


def add_foliage_droplet(
    rng: random.Random,
    left: array.array,
    right: array.array,
    n_samples: int,
) -> None:
    start = rng.randrange(n_samples)
    dur_sec = rng.uniform(0.004, 0.012)
    length = max(24, int(dur_sec * SAMPLE_RATE))
    f1 = rng.uniform(1600.0, 4800.0)
    f2 = f1 * rng.uniform(1.24, 1.42)
    tau_tone = rng.uniform(0.0012, 0.0031)
    tau_splash = rng.uniform(0.0018, 0.0048)
    attack_sec = rng.uniform(0.00025, 0.00055)
    amp = rng.uniform(0.045, 0.19) * (rng.uniform(0.55, 1.0) ** 1.4)
    pan = rng.uniform(-0.92, 0.92)
    pan_angle = (pan + 1.0) * math.pi * 0.25
    gain_l = math.cos(pan_angle) * amp
    gain_r = math.sin(pan_angle) * amp
    itd_samples = int(round(pan * 11.0))
    lp_hi = one_pole_alpha(min(6200.0, f1 * 1.45))
    lp_lo = one_pole_alpha(max(700.0, f1 * 0.42))
    s_hi = 0.0
    s_lo = 0.0
    phase1 = rng.uniform(0.0, TWO_PI)
    phase2 = rng.uniform(0.0, TWO_PI)
    inc1 = TWO_PI * f1 / SAMPLE_RATE
    inc2 = TWO_PI * f2 / SAMPLE_RATE
    for i in range(length):
        t = i / SAMPLE_RATE
        attack = 1.0 if t >= attack_sec else 0.5 - 0.5 * math.cos(math.pi * t / attack_sec)
        tail = 1.0 - (i / length) ** 3
        env_tone = attack * math.exp(-t / tau_tone) * tail
        env_splash = attack * math.exp(-t / tau_splash) * tail
        w = rng.uniform(-1.0, 1.0)
        s_hi += lp_hi * (w - s_hi)
        s_lo += lp_lo * (s_hi - s_lo)
        splash = (s_hi - s_lo) * 1.9
        tone = math.sin(phase1) * 0.72 + math.sin(phase2) * 0.28
        phase1 += inc1
        phase2 += inc2
        val = tone * env_tone * 0.62 + splash * env_splash * 0.58
        idx_l = (start + i) % n_samples
        idx_r = (start + i + itd_samples) % n_samples
        left[idx_l] += val * gain_l
        right[idx_r] += val * gain_r


def add_glass_droplet(
    rng: random.Random,
    left: array.array,
    right: array.array,
    n_samples: int,
) -> None:
    start = rng.randrange(n_samples)
    dur_sec = rng.uniform(0.006, 0.014)
    length = max(32, int(dur_sec * SAMPLE_RATE))
    f0 = rng.uniform(900.0, 2400.0)
    chirp = rng.uniform(0.14, 0.32)
    tau_chirp = dur_sec * rng.uniform(0.32, 0.58)
    tau_env = rng.uniform(0.0022, 0.0052)
    attack_sec = rng.uniform(0.00035, 0.00075)
    amp = rng.uniform(0.055, 0.18) * (rng.uniform(0.6, 1.0) ** 1.3)
    pan = rng.uniform(-0.75, 0.75)
    pan_angle = (pan + 1.0) * math.pi * 0.25
    gain_l = math.cos(pan_angle) * amp
    gain_r = math.sin(pan_angle) * amp
    itd_samples = int(round(pan * 8.0))
    phase = 0.0
    splash_lp = one_pole_alpha(3800.0)
    splash_hp = one_pole_alpha(1200.0)
    sp_hi = 0.0
    sp_lo = 0.0
    for i in range(length):
        t = i / SAMPLE_RATE
        attack = 1.0 if t >= attack_sec else 0.5 - 0.5 * math.cos(math.pi * t / attack_sec)
        tail = 1.0 - (i / length) ** 3
        freq = f0 * (1.0 + chirp * (1.0 - math.exp(-t / tau_chirp)))
        phase += TWO_PI * freq / SAMPLE_RATE
        bubble = math.sin(phase) * attack * math.exp(-t / tau_env) * tail
        w = rng.uniform(-1.0, 1.0)
        sp_hi += splash_lp * (w - sp_hi)
        sp_lo += splash_hp * (sp_hi - sp_lo)
        micro_splash = (sp_hi - sp_lo) * attack * math.exp(-t / 0.0012) * 0.45
        val = bubble * 0.85 + micro_splash
        idx_l = (start + i) % n_samples
        idx_r = (start + i + itd_samples) % n_samples
        left[idx_l] += val * gain_l
        right[idx_r] += val * gain_r


def add_roof_droplet(
    rng: random.Random,
    left: array.array,
    right: array.array,
    n_samples: int,
) -> None:
    start = rng.randrange(n_samples)
    dur_sec = rng.uniform(0.008, 0.016)
    length = max(40, int(dur_sec * SAMPLE_RATE))
    f0 = rng.uniform(380.0, 850.0)
    f_over = f0 * rng.uniform(1.42, 1.62)
    tau_body = rng.uniform(0.0032, 0.0064)
    tau_over = tau_body * 0.55
    attack_sec = rng.uniform(0.0007, 0.0013)
    amp = rng.uniform(0.06, 0.17) * (rng.uniform(0.6, 1.0) ** 1.2)
    pan = rng.uniform(-0.62, 0.62)
    pan_angle = (pan + 1.0) * math.pi * 0.25
    gain_l = math.cos(pan_angle) * amp
    gain_r = math.sin(pan_angle) * amp
    itd_samples = int(round(pan * 7.0))
    phase1 = 0.0
    phase2 = rng.uniform(0.0, TWO_PI)
    for i in range(length):
        t = i / SAMPLE_RATE
        attack = 1.0 if t >= attack_sec else 0.5 - 0.5 * math.cos(math.pi * t / attack_sec)
        tail = 1.0 - (i / length) ** 3
        freq = f0 * (1.0 - 0.09 * (1.0 - math.exp(-t / 0.004)))
        phase1 += TWO_PI * freq / SAMPLE_RATE
        phase2 += TWO_PI * f_over / SAMPLE_RATE
        body = math.sin(phase1) * math.exp(-t / tau_body)
        over = math.sin(phase2) * math.exp(-t / tau_over) * 0.3
        val = (body + over) * attack * tail
        idx_l = (start + i) % n_samples
        idx_r = (start + i + itd_samples) % n_samples
        left[idx_l] += val * gain_l
        right[idx_r] += val * gain_r


def generate_rain_asmr() -> Path:
    rng = random.Random(20261214)
    n_samples = SAMPLE_RATE * 10
    fade_samples = SAMPLE_RATE
    left = generate_pink_veil_channel(rng, n_samples, fade_samples)
    right = generate_pink_veil_channel(rng, n_samples, fade_samples)

    total_droplets = 2200
    foliage_count = int(total_droplets * 0.65)
    glass_count = int(total_droplets * 0.25)
    roof_count = total_droplets - foliage_count - glass_count

    for _ in range(foliage_count):
        add_foliage_droplet(rng, left, right, n_samples)
    for _ in range(glass_count):
        add_glass_droplet(rng, left, right, n_samples)
    for _ in range(roof_count):
        add_roof_droplet(rng, left, right, n_samples)

    remove_dc(left)
    remove_dc(right)

    target_rms = 10.0 ** (-14.0 / 20.0)
    current_rms = compute_stereo_rms(left, right)
    if current_rms > 1e-9:
        scale_stereo(left, right, target_rms / current_rms)
    limit_stereo(left, right, 0.78)
    post_rms = compute_stereo_rms(left, right)
    if post_rms > 1e-9:
        scale_stereo(left, right, target_rms / post_rms)
    limit_stereo(left, right, 0.86)

    out_path = OUTPUT_DIR / "rain_asmr.ogg"
    encode_stereo_ogg(out_path, left, right)
    return out_path


def generate_thunder(
    index: int,
    seed: int,
    duration_sec: float,
    swells: list[tuple[float, float, float, float]],
    stereo_offset_ms: float,
    right_leads: bool,
) -> Path:
    rng = random.Random(seed)
    n_samples = int(round(duration_sec * SAMPLE_RATE))
    offset_samples = int(round(stereo_offset_ms * SAMPLE_RATE / 1000.0))
    raw_len = n_samples + offset_samples

    shared = array.array("d", [0.0]) * raw_len
    scatter_l = array.array("d", [0.0]) * raw_len
    scatter_r = array.array("d", [0.0]) * raw_len

    brown_c = 0.0
    brown_l = 0.0
    brown_r = 0.0
    hp_alpha = one_pole_alpha(24.0)
    hp_c = 0.0
    hp_l = 0.0
    hp_r = 0.0

    for i in range(raw_len):
        brown_c = 0.9965 * brown_c + rng.uniform(-1.0, 1.0) * 0.065
        brown_l = 0.9958 * brown_l + rng.uniform(-1.0, 1.0) * 0.065
        brown_r = 0.9958 * brown_r + rng.uniform(-1.0, 1.0) * 0.065
        hp_c += hp_alpha * (brown_c - hp_c)
        hp_l += hp_alpha * (brown_l - hp_l)
        hp_r += hp_alpha * (brown_r - hp_r)
        shared[i] = brown_c - hp_c
        scatter_l[i] = brown_l - hp_l
        scatter_r[i] = brown_r - hp_r

    left = array.array("d", [0.0]) * n_samples
    right = array.array("d", [0.0]) * n_samples

    lp_l1 = lp_l2 = lp_l3 = 0.0
    lp_r1 = lp_r2 = lp_r3 = 0.0
    sub_l1 = sub_l2 = 0.0
    sub_r1 = sub_r2 = 0.0
    sub_alpha = one_pole_alpha(52.0)

    fade_in_sec = 0.4
    tail_sec = 2.4
    tail_start_sec = max(fade_in_sec, duration_sec - tail_sec)

    for i in range(n_samples):
        t = i / SAMPLE_RATE
        env = 0.0
        weighted_cutoff = 0.0
        for center, rise, fall, weight in swells:
            dt = t - center
            width = rise if dt < 0.0 else fall
            bump = weight * math.exp(-0.5 * (dt / width) ** 2)
            env += bump
            cutoff_here = 128.0 - min(62.0, center * 10.5)
            weighted_cutoff += bump * cutoff_here
        cutoff = max(42.0, min(130.0, weighted_cutoff / max(env, 1e-6)))
        alpha = one_pole_alpha(cutoff)

        if right_leads:
            idx_l = i + offset_samples
            idx_r = i
        else:
            idx_l = i
            idx_r = i + offset_samples

        in_l = shared[idx_l] * 0.72 + scatter_l[idx_l] * 0.28
        in_r = shared[idx_r] * 0.72 + scatter_r[idx_r] * 0.28

        lp_l1 += alpha * (in_l - lp_l1)
        lp_l2 += alpha * (lp_l1 - lp_l2)
        lp_l3 += alpha * (lp_l2 - lp_l3)

        lp_r1 += alpha * (in_r - lp_r1)
        lp_r2 += alpha * (lp_r1 - lp_r2)
        lp_r3 += alpha * (lp_r2 - lp_r3)

        sub_l1 += sub_alpha * (in_l - sub_l1)
        sub_l2 += sub_alpha * (sub_l1 - sub_l2)
        sub_r1 += sub_alpha * (in_r - sub_r1)
        sub_r2 += sub_alpha * (sub_r1 - sub_r2)

        fade_in = 1.0 if t >= fade_in_sec else 0.5 - 0.5 * math.cos(math.pi * t / fade_in_sec)
        if t <= tail_start_sec:
            fade_out = 1.0
        else:
            u = (t - tail_start_sec) / tail_sec
            fade_out = math.exp(-3.4 * u) * (0.5 + 0.5 * math.cos(math.pi * min(1.0, u)))

        master_env = env * fade_in * fade_out
        left[i] = (lp_l3 * 0.72 + sub_l2 * 0.55) * master_env
        right[i] = (lp_r3 * 0.72 + sub_r2 * 0.55) * master_env

    left[-1] = 0.0
    right[-1] = 0.0
    remove_dc(left)
    remove_dc(right)

    fade_end = min(220, n_samples // 10)
    for k in range(fade_end):
        w = 0.5 + 0.5 * math.cos(math.pi * (k + 1) / fade_end)
        left[n_samples - fade_end + k] *= w
        right[n_samples - fade_end + k] *= w
        w_in = 0.5 - 0.5 * math.cos(math.pi * k / fade_end)
        left[k] *= w_in
        right[k] *= w_in

    target_rms = 10.0 ** (-17.5 / 20.0)
    current_rms = compute_stereo_rms(left, right)
    if current_rms > 1e-9:
        scale_stereo(left, right, target_rms / current_rms)
    peak = compute_stereo_peak(left, right)
    if peak > 0.72:
        scale_stereo(left, right, 0.72 / peak)

    out_path = OUTPUT_DIR / f"thunder_{index}.ogg"
    encode_stereo_ogg(out_path, left, right)
    return out_path


def generate_key_switch(
    index: int,
    seed: int,
    stem_hz: float,
    body_hz: float,
    shell_hz: float,
    box_hz: float,
    body_weight: float,
) -> Path:
    rng = random.Random(seed)
    dur_sec = 0.095
    n_samples = int(round(dur_sec * SAMPLE_RATE))
    left = array.array("d", [0.0]) * n_samples
    right = array.array("d", [0.0]) * n_samples

    stem_lp = one_pole_alpha(min(4600.0, stem_hz * 1.35))
    stem_hp = one_pole_alpha(max(1300.0, stem_hz * 0.68))
    box_lp = one_pole_alpha(box_hz * 1.25)
    box_hp = one_pole_alpha(box_hz * 0.62)

    st_hi_l = st_lo_l = 0.0
    st_hi_r = st_lo_r = 0.0
    bx_hi_l = bx_lo_l = 0.0
    bx_hi_r = bx_lo_r = 0.0

    phase_stem = 0.0
    phase_body = 0.0
    phase_shell = 0.0
    phase_box = 0.0

    for i in range(n_samples):
        t = i / SAMPLE_RATE

        w_l = rng.uniform(-1.0, 1.0)
        w_r = w_l * 0.78 + rng.uniform(-1.0, 1.0) * 0.22

        st_hi_l += stem_lp * (w_l - st_hi_l)
        st_lo_l += stem_hp * (st_hi_l - st_lo_l)
        st_hi_r += stem_lp * (w_r - st_hi_r)
        st_lo_r += stem_hp * (st_hi_r - st_lo_r)

        bx_hi_l += box_lp * (w_l - bx_hi_l)
        bx_lo_l += box_hp * (bx_hi_l - bx_lo_l)
        bx_hi_r += box_lp * (w_r - bx_hi_r)
        bx_lo_r += box_hp * (bx_hi_r - bx_lo_r)

        stem_attack = 1.0 if t >= 0.00025 else 0.5 - 0.5 * math.cos(math.pi * t / 0.00025)
        stem_env = stem_attack * math.exp(-t / 0.00095) if t < 0.006 else 0.0
        phase_stem += TWO_PI * stem_hz / SAMPLE_RATE
        stem_tone = math.sin(phase_stem) * 0.42
        stem_l = (stem_tone + (st_hi_l - st_lo_l) * 1.15) * stem_env * 0.28
        stem_r = (stem_tone + (st_hi_r - st_lo_r) * 1.15) * stem_env * 0.28

        t_body = max(0.0, t - 0.0008)
        body_attack = (
            0.0
            if t < 0.0008
            else (1.0 if t_body >= 0.00085 else 0.5 - 0.5 * math.cos(math.pi * t_body / 0.00085))
        )
        body_freq = body_hz * (1.0 - 0.13 * (1.0 - math.exp(-t_body / 0.007)))
        shell_freq = shell_hz * (1.0 - 0.08 * (1.0 - math.exp(-t_body / 0.005)))
        phase_body += TWO_PI * body_freq / SAMPLE_RATE
        phase_shell += TWO_PI * shell_freq / SAMPLE_RATE
        body_env = body_attack * math.exp(-t_body / 0.0086)
        shell_env = body_attack * math.exp(-t_body / 0.0056)
        thock = (math.sin(phase_body) * body_env * 0.92 + math.sin(phase_shell) * shell_env * 0.46) * body_weight

        t_box = max(0.0, t - 0.0032)
        box_attack = (
            0.0
            if t < 0.0032
            else (1.0 if t_box >= 0.0018 else 0.5 - 0.5 * math.cos(math.pi * t_box / 0.0018))
        )
        box_env = box_attack * math.exp(-t_box / 0.0115)
        phase_box += TWO_PI * box_hz / SAMPLE_RATE
        box_mode = math.sin(phase_box) * 0.28
        cushion_l = (box_mode + (bx_hi_l - bx_lo_l) * 0.95) * box_env * 0.34
        cushion_r = (box_mode + (bx_hi_r - bx_lo_r) * 0.95) * box_env * 0.34

        if t > 0.075:
            u = min(1.0, (t - 0.075) / 0.02)
            tail_win = 0.5 + 0.5 * math.cos(math.pi * u)
        else:
            tail_win = 1.0

        left[i] = (stem_l + thock * 1.02 + cushion_l) * tail_win
        right[i] = (stem_r + thock * 0.98 + cushion_r) * tail_win

    remove_dc(left)
    remove_dc(right)

    fade_out_samples = 220
    for k in range(fade_out_samples):
        w = 0.5 + 0.5 * math.cos(math.pi * (k + 1) / fade_out_samples)
        left[n_samples - fade_out_samples + k] *= w
        right[n_samples - fade_out_samples + k] *= w
    left[-1] = 0.0
    right[-1] = 0.0

    peak = compute_stereo_peak(left, right)
    if peak > 1e-9:
        scale_stereo(left, right, 0.65 / peak)

    out_path = OUTPUT_DIR / f"key_{index}.ogg"
    encode_stereo_ogg(out_path, left, right)
    return out_path


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    generated: list[Path] = []
    generated.append(generate_rain_asmr())

    thunder_configs = [
        (
            1,
            30101,
            5.6,
            [(1.05, 0.42, 0.95, 0.92), (2.25, 0.48, 1.05, 0.68), (3.45, 0.55, 1.15, 0.46)],
            15.0,
            False,
        ),
        (
            2,
            30202,
            6.5,
            [
                (0.95, 0.38, 0.85, 0.84),
                (1.95, 0.44, 0.95, 0.96),
                (3.15, 0.52, 1.1, 0.62),
                (4.25, 0.6, 1.2, 0.38),
            ],
            22.0,
            True,
        ),
        (
            3,
            30303,
            7.4,
            [
                (1.15, 0.48, 0.95, 0.78),
                (2.15, 0.46, 0.92, 0.94),
                (3.25, 0.5, 1.05, 0.74),
                (4.45, 0.56, 1.18, 0.52),
                (5.35, 0.62, 1.25, 0.34),
            ],
            27.0,
            False,
        ),
    ]
    for cfg in thunder_configs:
        generated.append(generate_thunder(*cfg))

    key_configs = [
        (1, 40101, 2450.0, 188.0, 388.0, 710.0, 1.0),
        (2, 40202, 2680.0, 202.0, 418.0, 770.0, 0.96),
        (3, 40303, 2320.0, 178.0, 368.0, 665.0, 1.04),
        (4, 40404, 2860.0, 214.0, 444.0, 835.0, 0.94),
        (5, 40505, 2540.0, 194.0, 402.0, 740.0, 0.98),
        (6, 40606, 2120.0, 158.0, 342.0, 595.0, 1.14),
    ]
    for cfg in key_configs:
        generated.append(generate_key_switch(*cfg))

    for path in generated:
        print(f"generated {path.name} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
