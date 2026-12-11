#!/usr/bin/env python3
"""
Yevlax Gənclər Evi — 10 Kadrlıq (80 san, 9:16) AI Podkast Video İstehsal Boru Xətti
====================================================================================
Claude Code üçün tam avtomatlaşdırılmış istehsal skripti.

İş axını:
  1. `images`   : Nano Banana (Gemini Image API) ilə Kadr 1-i yaradır, `refs/ref5_master_studiya.png`
                  kimi saxlayır, sonra Kadr 2–10-u referans kilidi ilə generasiya edir.
  2. `videos`   : Gemini Veo API ilə hər kadrdan 8 saniyəlik 9:16 video klip yaradır.
  3. `audio`    : ElevenLabs (`eleven_multilingual_v2`) ilə kişi/qadın səslərini yaradır
                  (ikili dialoq kadrlarını avtomatik bölüb 0.3 san pauza ilə birləşdirir).
  4. `assemble` : FFmpeg ilə 10 klipi, səsləri, fon musiqisini (9% səs) və Azərbaycan dilində
                  altyazıları birləşdirib final MP4 faylını hazırlayır.

Qovluq strukturu (skripti işlətməzdən əvvəl):
  ./yevlax_gencler_evi_10_kadr_promptlar.json
  ./refs/
      ref0_stil.png     # Referans videodan 00:05 skrinşotu (üslub üçün)
      ref1_oglan.jpg    # Oğlan əməkdaşın üz fotosu
      ref2_qiz.jpg      # Qız əməkdaşın üz fotosu
      ref3_loqo.jpg     # Yevlax Gənclər Evinin loqosu
      ref4_bina.jpg     # Yevlax Gənclər Evinin binası
  ./assets/
      bg_music.mp3      # (İstəyə bağlı) Sakit podkast fon musiqisi

Tələb olunan paketlər:
  python -m pip install -r requirements.txt   (Python 3.13+ üçün audioop-lts daxildir)

Mühit dəyişənləri (.env):
  GEMINI_API_KEY=...
  ELEVENLABS_API_KEY=...
  ELEVENLABS_MALE_VOICE_ID=...     # boş qalsa: Arif (az, gənc kişi)
  ELEVENLABS_FEMALE_VOICE_ID=...   # boş qalsa: Amalya (az, gənc qadın)

ref1_oglan.jpg / ref2_qiz.jpg yoxdursa, aparıcıların portreti AI ilə avtomatik yaradılır.

İstifadə:
  python build_yevlax_video.py --step images
  python build_yevlax_video.py --step videos
  python build_yevlax_video.py --step audio
  python build_yevlax_video.py --step assemble
  python build_yevlax_video.py --step all
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import time
from pathlib import Path
from typing import TYPE_CHECKING, Dict, List, Tuple

import requests
from dotenv import load_dotenv
from google import genai
from google.genai import types
from PIL import Image

# pydub yalnız səs mərhələsində lazımdır (Python 3.13+ üçün `audioop-lts` tələb edir)
if TYPE_CHECKING:
    from pydub import AudioSegment

load_dotenv()

# --- Konfiqurasiya ---
JSON_PATH = Path("yevlax_gencler_evi_10_kadr_promptlar.json")
REFS_DIR = Path("refs")
ASSETS_DIR = Path("assets")
OUT_DIR = Path("output")
FRAMES_DIR = OUT_DIR / "frames"
CLIPS_DIR = OUT_DIR / "clips"
AUDIO_DIR = OUT_DIR / "audio"
SUBS_PATH = OUT_DIR / "subtitles.srt"
FINAL_VIDEO = OUT_DIR / "yevlax_gencler_evi_final_9x16.mp4"

# Modellər (lazım olarsa .env-dən dəyişdirilə bilər)
IMAGE_MODEL = os.getenv("GEMINI_IMAGE_MODEL", "gemini-2.5-flash-image")
VIDEO_MODEL = os.getenv("GEMINI_VIDEO_MODEL", "veo-3.0-generate-001")
ELEVENLABS_MODEL = "eleven_multilingual_v2"
DEFAULT_MALE_VOICE = "ZQJv3hwvRAIC7fvWZ1Qr"    # ElevenLabs: Arif — Azerbaijani Narrator
DEFAULT_FEMALE_VOICE = "DZaip8UahF0Qri1FxU8M"  # ElevenLabs: Amalya — Warm & Friendly
VEO_PERSON_GENERATION = os.getenv("VEO_PERSON_GENERATION", "allow_adult")

SHOT_SEC = 8.0
INTRO_SILENCE_MS = 2000   # Kadr 1 zoom-out açılışı üçün
DIALOG_PAUSE_MS = 300
BGM_VOLUME = float(os.getenv("BGM_VOLUME", "0.09"))
SUB_FONT = os.getenv("SUB_FONT", "Noto Sans")

# Referans açarlarının fayl yollarına uyğunluğu
REF_FILES: Dict[str, Path] = {
    "Ref 0": REFS_DIR / "ref0_stil.png",
    "Ref 1": REFS_DIR / "ref1_oglan.jpg",
    "Ref 2": REFS_DIR / "ref2_qiz.jpg",
    "Ref 3": REFS_DIR / "ref3_loqo.jpg",
    "Ref 4": REFS_DIR / "ref4_bina.jpg",
    "Ref 5": REFS_DIR / "ref5_master_studiya.png",
}


def ensure_dirs() -> None:
    for d in (REFS_DIR, ASSETS_DIR, FRAMES_DIR, CLIPS_DIR, AUDIO_DIR):
        d.mkdir(parents=True, exist_ok=True)


def load_shots() -> List[dict]:
    if not JSON_PATH.exists():
        raise FileNotFoundError(f"JSON faylı tapılmadı: {JSON_PATH.resolve()}")
    with open(JSON_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    return data["kadrlar"]


def parse_ref_keys(ref_str: str) -> List[str]:
    """'Ref 5 (master_studiya.png) + Ref 2 (qiz.jpg)' sətrindən ['Ref 5', 'Ref 2'] çıxarır."""
    return re.findall(r"Ref\s+\d+", ref_str)


def get_gemini_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise EnvironmentError("GEMINI_API_KEY mühit dəyişəni təyin edilməyib.")
    return genai.Client(api_key=api_key)


# ---------------------------------------------------------------------------
# ADDIM 1: Nano Banana (Gemini Image) ilə 10 Kadr Fotosunun Generasiyası
# ---------------------------------------------------------------------------
# Real foto verilmədikdə istifadə olunan AI aparıcılar (uydurma şəxslər)
PERSONA_PROMPTS: Dict[str, str] = {
    "Ref 1": (
        "Photorealistic head-and-shoulders portrait of a fictional young Azerbaijani man, "
        "about 24 years old, short dark hair, neatly trimmed light beard, warm friendly smile, "
        "wearing a navy blue casual shirt. He is a youth podcast host. Soft studio lighting, "
        "neutral light-grey background, looking at camera, sharp focus, natural skin texture."
    ),
    "Ref 2": (
        "Photorealistic head-and-shoulders portrait of a fictional young Azerbaijani woman, "
        "about 23 years old, long dark-brown hair, natural makeup, confident warm smile, "
        "wearing a cream-coloured blouse. She is a youth podcast host. Soft studio lighting, "
        "neutral light-grey background, looking at camera, sharp focus, natural skin texture."
    ),
}


def save_first_image(response, out_path: Path, label: str) -> None:
    candidates = response.candidates or []
    parts = []
    if candidates and candidates[0].content is not None:
        parts = candidates[0].content.parts or []
    for part in parts:
        if part.inline_data is not None:
            out_path.write_bytes(part.inline_data.data)
            return
    reason = candidates[0].finish_reason if candidates else response.prompt_feedback
    raise RuntimeError(f"{label} üçün şəkil qaytarılmadı (səbəb: {reason}).")


def generate_personas(client: "genai.Client") -> None:
    """ref1/ref2 yoxdursa, aparıcıların portretini AI ilə yaradır."""
    for key, prompt in PERSONA_PROMPTS.items():
        path = REF_FILES[key]
        if path.exists():
            continue
        print(f"[PERSONA] {path} yoxdur — AI aparıcı portreti yaradılır...")
        response = client.models.generate_content(
            model=IMAGE_MODEL,
            contents=[prompt],
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE"],
                image_config=types.ImageConfig(aspect_ratio="3:4"),
            ),
        )
        save_first_image(response, path, key)
        print(f"[OK] {path}")


def generate_images(shots: List[dict], force: bool = False) -> None:
    client = get_gemini_client()
    generate_personas(client)

    for idx, shot in enumerate(shots, start=1):
        out_img = FRAMES_DIR / f"kadr_{idx:02d}.png"
        if out_img.exists() and not force:
            print(f"[SKIP] {out_img} artıq mövcuddur.")
            if idx == 1 and not REF_FILES["Ref 5"].exists():
                shutil.copy(out_img, REF_FILES["Ref 5"])
            continue

        ref_keys = parse_ref_keys(shot["Referans_Fotolar_NanoBanana"])
        contents: List[object] = []

        for key in ref_keys:
            path = REF_FILES.get(key)
            if path and path.exists():
                contents.append(Image.open(path))
            else:
                print(f"[XƏBƏRDARLIQ] {shot['Kadr']} üçün {key} ({path}) tapılmadı, ötürülür.")

        prompt = shot["NanoBanana_Foto_Promptu_EN"]
        contents.append(prompt)

        print(f"[FOTO] {shot['Kadr']} generasiya edilir (Referanslar: {ref_keys})...")
        response = client.models.generate_content(
            model=IMAGE_MODEL,
            contents=contents,
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE"],
                image_config=types.ImageConfig(aspect_ratio="9:16"),
            ),
        )

        saved = False
        candidates = response.candidates or []
        parts = []
        if candidates and candidates[0].content is not None:
            parts = candidates[0].content.parts or []
        if not parts:
            reason = candidates[0].finish_reason if candidates else response.prompt_feedback
            raise RuntimeError(
                f"{shot['Kadr']} üçün şəkil qaytarılmadı (səbəb: {reason}). "
                "Prompt və ya referans təhlükəsizlik filtrinə düşmüş ola bilər."
            )
        for part in parts:
            if part.inline_data is not None:
                with open(out_img, "wb") as f:
                    f.write(part.inline_data.data)
                saved = True
                break

        if not saved:
            raise RuntimeError(f"{shot['Kadr']} üçün şəkil qaytarılmadı.")

        print(f"[OK] Yadda saxlandı: {out_img}")

        # Kadr 1 avtomatik olaraq Ref 5 (master_studiya.png) kimi kilidlənir
        if idx == 1:
            shutil.copy(out_img, REF_FILES["Ref 5"])
            print(f"[MASTER] Kadr 1 -> {REF_FILES['Ref 5']} kimi saxlandı.")


# ---------------------------------------------------------------------------
# ADDIM 2: Gemini Veo ilə 10 × 8 Saniyəlik Video Kliplərin Generasiyası
# ---------------------------------------------------------------------------
def generate_videos(shots: List[dict], force: bool = False) -> None:
    client = get_gemini_client()

    for idx, shot in enumerate(shots, start=1):
        out_clip = CLIPS_DIR / f"kadr_{idx:02d}.mp4"
        if out_clip.exists() and not force:
            print(f"[SKIP] {out_clip} artıq mövcuddur.")
            continue

        frame_path = FRAMES_DIR / f"kadr_{idx:02d}.png"
        if not frame_path.exists():
            raise FileNotFoundError(
                f"Əvvəlcə fotoları yaradın: {frame_path} tapılmadı."
            )

        print(f"[VİDEO] {shot['Kadr']} (8 san, 9:16) generasiya edilir...")
        image_bytes = frame_path.read_bytes()

        operation = client.models.generate_videos(
            model=VIDEO_MODEL,
            prompt=shot["Gemini_Video_Promptu_EN"],
            image=types.Image(image_bytes=image_bytes, mime_type="image/png"),
            config=types.GenerateVideosConfig(
                aspect_ratio="9:16",
                duration_seconds=8,
                # Real insan fotoları ilə image-to-video üçün bəzi regionlarda tələb olunur
                person_generation=VEO_PERSON_GENERATION,
            ),
        )

        while not operation.done:
            print(f"  ... {shot['Kadr']} render olunur (10 san gözlənilir)")
            time.sleep(10)
            operation = client.operations.get(operation)

        if operation.error:
            raise RuntimeError(f"{shot['Kadr']} video xətası: {operation.error}")
        videos = (operation.response.generated_videos or []) if operation.response else []
        if not videos:
            raise RuntimeError(
                f"{shot['Kadr']} üçün video qaytarılmadı (filtr və ya kvota ola bilər)."
            )
        generated_video = videos[0]
        client.files.download(file=generated_video.video)
        generated_video.video.save(str(out_clip))
        print(f"[OK] Video saxlandı: {out_clip}")


# ---------------------------------------------------------------------------
# ADDIM 3: ElevenLabs (eleven_multilingual_v2) Səsləndirmə
# ---------------------------------------------------------------------------
def tts_elevenlabs(text: str, voice_id: str, out_mp3: Path) -> None:
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise EnvironmentError("ELEVENLABS_API_KEY mühit dəyişəni təyin edilməyib.")

    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    headers = {
        "xi-api-key": api_key,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }
    payload = {
        "text": text,
        "model_id": ELEVENLABS_MODEL,
        "voice_settings": {
            "stability": 0.50,
            "similarity_boost": 0.75,
            "style": 0.16,
            "use_speaker_boost": True,
        },
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=60)
    resp.raise_for_status()
    out_mp3.write_bytes(resp.content)


DIALOG_TAG_RE = re.compile(r"(\[OĞLAN\]:|\[QIZ\]:)")


def split_dialog(raw_text: str, default_speaker: str) -> List[Tuple[str, str]]:
    """Mətni [(spiker, mətn), ...] siyahısına bölür. Spiker: 'male' və ya 'female'."""
    segments: List[Tuple[str, str]] = []
    current = default_speaker
    for chunk in DIALOG_TAG_RE.split(raw_text):
        chunk = chunk.strip()
        if not chunk:
            continue
        if chunk == "[OĞLAN]:":
            current = "male"
        elif chunk == "[QIZ]:":
            current = "female"
        else:
            segments.append((current, chunk))
    return segments


def timings_path(idx: int) -> Path:
    return AUDIO_DIR / f"kadr_{idx:02d}.timings.json"


def generate_audio(shots: List[dict], force: bool = False) -> None:
    male_voice = os.getenv("ELEVENLABS_MALE_VOICE_ID") or DEFAULT_MALE_VOICE
    female_voice = os.getenv("ELEVENLABS_FEMALE_VOICE_ID") or DEFAULT_FEMALE_VOICE
    if not male_voice or not female_voice:
        raise EnvironmentError(
            "ELEVENLABS_MALE_VOICE_ID və ELEVENLABS_FEMALE_VOICE_ID təyin edilməlidir."
        )
    voices = {"male": male_voice, "female": female_voice}
    from pydub import AudioSegment

    for idx, shot in enumerate(shots, start=1):
        out_audio = AUDIO_DIR / f"kadr_{idx:02d}.mp3"
        if out_audio.exists() and timings_path(idx).exists() and not force:
            print(f"[SKIP] {out_audio} artıq mövcuddur.")
            continue

        raw_text = shot["ElevenLabs_Seslendirme_Metni_AZ"].strip()
        default_speaker = "female" if "qız" in shot["Seslendirme_Aparici"].lower() else "male"
        segments = split_dialog(raw_text, default_speaker)

        print(f"[SƏS] {shot['Kadr']} səsləndirilir ({len(segments)} seqment)...")

        lead_ms = INTRO_SILENCE_MS if idx == 1 else 0
        combined = AudioSegment.silent(duration=lead_ms)
        timings = []
        for seg_i, (speaker, text) in enumerate(segments, start=1):
            if seg_i > 1:
                combined += AudioSegment.silent(duration=DIALOG_PAUSE_MS)
            tmp_file = AUDIO_DIR / f"_tmp_{idx:02d}_{seg_i}.mp3"
            tts_elevenlabs(text, voices[speaker], tmp_file)
            seg = AudioSegment.from_mp3(tmp_file)
            tmp_file.unlink(missing_ok=True)
            start = len(combined)
            combined += seg
            timings.append({"speaker": speaker, "text": text,
                            "start_ms": start, "end_ms": len(combined)})

        combined.export(out_audio, format="mp3", bitrate="192k")
        timings_path(idx).write_text(
            json.dumps(timings, ensure_ascii=False, indent=2), encoding="utf-8"
        )

        total_s = len(combined) / 1000
        if total_s > SHOT_SEC:
            print(
                f"[XƏBƏRDARLIQ] {shot['Kadr']} səsi {total_s:.1f} san-dir, "
                f"{SHOT_SEC:.0f} san-dən uzundur — sonu kəsiləcək! Mətni qısaldın."
            )
        print(f"[OK] Səs saxlandı: {out_audio} ({total_s:.1f} san)")


# ---------------------------------------------------------------------------
# ADDIM 4: Altyazı (.srt) Yaratma və FFmpeg Final Montaj
# ---------------------------------------------------------------------------
def fmt_srt_time(seconds: float) -> str:
    total_ms = max(0, int(round(seconds * 1000)))
    hrs, rem = divmod(total_ms, 3_600_000)
    mins, rem = divmod(rem, 60_000)
    secs, ms = divmod(rem, 1000)
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def wrap_two_lines(text: str, limit: int = 42) -> str:
    """Uzun mətni təxminən bərabər iki sətrə bölür."""
    if len(text) <= limit:
        return text
    words = text.split()
    best, best_diff = text, None
    for i in range(1, len(words)):
        a, b = " ".join(words[:i]), " ".join(words[i:])
        diff = abs(len(a) - len(b))
        if best_diff is None or diff < best_diff:
            best, best_diff = f"{a}\n{b}", diff
    return best


def split_for_subs(text: str, max_chars: int = 84) -> List[str]:
    """Bir altyazı blokuna sığmayan mətni cümlə/söz sərhədlərində hissələrə bölür."""
    sentences = [s for s in re.split(r"(?<=[.!?…])\s+", text) if s]
    chunks: List[str] = []
    cur = ""
    for sent in sentences:
        for word in sent.split():
            cand = f"{cur} {word}".strip()
            if len(cand) > max_chars and cur:
                chunks.append(cur)
                cur = word
            else:
                cur = cand
        if len(cur) > max_chars * 0.5:
            chunks.append(cur)
            cur = ""
    if cur:
        chunks.append(cur)
    return chunks or [text]


def build_subtitles_srt(shots: List[dict]) -> Path:
    """Altyazıları hər seqmentin real səs vaxtına uyğun sinxronlaşdırır."""
    entries: List[Tuple[float, float, str]] = []

    for i, shot in enumerate(shots):
        idx = i + 1
        base = i * SHOT_SEC
        shot_end = base + SHOT_SEC - 0.05
        tp = timings_path(idx)
        if tp.exists():
            segs = json.loads(tp.read_text(encoding="utf-8"))
        else:
            # Ehtiyat: vaxt məlumatı yoxdursa, mətni kadr boyu bərabər payla
            text = DIALOG_TAG_RE.sub("", shot["ElevenLabs_Seslendirme_Metni_AZ"]).strip()
            lead = INTRO_SILENCE_MS if idx == 1 else 200
            segs = [{"text": text, "start_ms": lead, "end_ms": SHOT_SEC * 1000 - 200}]

        for seg in segs:
            s = base + seg["start_ms"] / 1000
            e = min(base + seg["end_ms"] / 1000, shot_end)
            if s >= shot_end:
                continue
            parts = split_for_subs(seg["text"])
            total_chars = sum(len(p) for p in parts)
            t = s
            for p in parts:
                dur = (e - s) * len(p) / total_chars
                entries.append((t, t + dur, wrap_two_lines(p)))
                t += dur

    lines: List[str] = []
    for n, (s, e, txt) in enumerate(entries, start=1):
        lines += [str(n), f"{fmt_srt_time(s)} --> {fmt_srt_time(e)}", txt, ""]
    SUBS_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"[OK] Altyazı faylı hazırlandı: {SUBS_PATH} ({len(entries)} blok)")
    return SUBS_PATH


def ffmpeg_filter_path(p: Path) -> str:
    """subtitles= filtri üçün yolu qaçırır (Windows sürücü hərfi, ':' və "'")."""
    s = str(p.resolve()).replace("\\", "/")
    return s.replace(":", "\\:").replace("'", "\\'")


def assemble_video(shots: List[dict]) -> None:
    total_sec = len(shots) * SHOT_SEC

    # Hər kadrın videosu + ElevenLabs səsi (Veo-nun öz səsi atılır), dəqiq 8 san
    synced_clips: List[Path] = []
    for idx in range(1, len(shots) + 1):
        clip = CLIPS_DIR / f"kadr_{idx:02d}.mp4"
        aud = AUDIO_DIR / f"kadr_{idx:02d}.mp3"
        synced = OUT_DIR / f"_synced_{idx:02d}.mp4"

        if not clip.exists() or not aud.exists():
            raise FileNotFoundError(f"Kadr {idx} üçün klip və ya səs çatışmır.")

        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(clip),
                "-i", str(aud),
                "-map", "0:v:0", "-map", "1:a:0",
                "-vf", f"fps=30,scale=1080:1920:force_original_aspect_ratio=increase,"
                       f"crop=1080:1920,tpad=stop_mode=clone:stop_duration={SHOT_SEC:g}",
                "-af", f"apad=whole_dur={SHOT_SEC:g}",
                "-t", f"{SHOT_SEC:g}",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "16",
                "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "192k",
                str(synced),
            ],
            check=True,
        )
        synced_clips.append(synced)

    # Bütün kadrları ardıcıl birləşdir (eyni parametrlər -> stream copy)
    concat_list = OUT_DIR / "_concat_list.txt"
    concat_list.write_text(
        "\n".join(f"file '{p.resolve()}'" for p in synced_clips),
        encoding="utf-8",
    )
    merged_video = OUT_DIR / "_merged_raw.mp4"
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "concat", "-safe", "0",
            "-i", str(concat_list),
            "-c", "copy",
            str(merged_video),
        ],
        check=True,
    )

    # Altyazılar + (varsa) fon musiqisi — hamısı bir filter_complex daxilində
    srt_path = build_subtitles_srt(shots)
    bgm_path = ASSETS_DIR / "bg_music.mp3"
    sub_style = (
        f"FontName={SUB_FONT},FontSize=15,Bold=1,PrimaryColour=&H00FFFFFF,"
        "OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=1,"
        "Alignment=2,MarginV=45"
    )
    sub_filter = f"subtitles=filename='{ffmpeg_filter_path(srt_path)}':force_style='{sub_style}'"
    fonts_dir = ASSETS_DIR / "fonts"
    if fonts_dir.exists():
        sub_filter += f":fontsdir='{ffmpeg_filter_path(fonts_dir)}'"

    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(merged_video)]
    if bgm_path.exists():
        cmd += ["-stream_loop", "-1", "-i", str(bgm_path)]
        fc = (
            f"[0:v]{sub_filter}[vout];"
            f"[1:a]volume={BGM_VOLUME},afade=t=out:st={total_sec - 4:g}:d=4[bgm];"
            "[0:a][bgm]amix=inputs=2:duration=first:normalize=0[aout]"
        )
    else:
        print("[MƏLUMAT] assets/bg_music.mp3 tapılmadı — fon musiqisiz render edilir.")
        fc = f"[0:v]{sub_filter}[vout];[0:a]anull[aout]"

    cmd += [
        "-filter_complex", fc,
        "-map", "[vout]", "-map", "[aout]",
        "-t", f"{total_sec:g}",
        "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k",
        "-movflags", "+faststart",
        str(FINAL_VIDEO),
    ]
    subprocess.run(cmd, check=True)

    print(f"[TAMAMLANDI] Final 9:16 video hazırdır: {FINAL_VIDEO.resolve()}")


def preflight(step: str) -> None:
    """İşə başlamazdan əvvəl çatışmayan faylları/açarları bir dəfəyə göstərir."""
    missing: List[str] = []
    if not JSON_PATH.exists():
        missing.append(str(JSON_PATH))
    if step in ("images", "all"):
        for key, path in REF_FILES.items():
            if key not in ("Ref 1", "Ref 2", "Ref 5") and not path.exists():
                missing.append(str(path))
    if step in ("images", "videos", "all") and not os.getenv("GEMINI_API_KEY"):
        missing.append("GEMINI_API_KEY (.env)")
    if step in ("audio", "all"):
        for var in ("ELEVENLABS_API_KEY",):
            if not os.getenv(var):
                missing.append(f"{var} (.env)")
    if step in ("assemble", "all") and not shutil.which("ffmpeg"):
        missing.append("ffmpeg (PATH-da)")
    if missing:
        raise SystemExit("Çatışmayanlar:\n  - " + "\n  - ".join(missing))


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Yevlax Gənclər Evi 10 kadrlıq AI video istehsal skripti"
    )
    parser.add_argument(
        "--step",
        choices=["images", "videos", "audio", "assemble", "all"],
        default="all",
        help="İcra ediləcək mərhələ",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Mövcud faylları yenidən generasiya et",
    )
    args = parser.parse_args()

    ensure_dirs()
    preflight(args.step)
    shots = load_shots()

    if args.step in ("images", "all"):
        generate_images(shots, force=args.force)
    if args.step in ("videos", "all"):
        generate_videos(shots, force=args.force)
    if args.step in ("audio", "all"):
        generate_audio(shots, force=args.force)
    if args.step in ("assemble", "all"):
        assemble_video(shots)


if __name__ == "__main__":
    main()
