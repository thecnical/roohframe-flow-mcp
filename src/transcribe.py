"""Offline speech recognition with a user-installed local CTranslate2 model."""
import json
import sys
from faster_whisper import WhisperModel

model, wav, language = sys.argv[1:]
asr = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
segments, info = asr.transcribe(wav, language=None if language == "auto" else language,
                                word_timestamps=True, beam_size=3, condition_on_previous_text=False)
words = [dict(start=round(w.start,3), end=round(w.end,3), word=w.word,
              confidence=round(w.probability,3)) for s in segments for w in (s.words or [])]
print(json.dumps(dict(words=words, language=info.language), ensure_ascii=True))
