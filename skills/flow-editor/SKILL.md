---
name: flow-editor
description: Use Roohframe for offline editing of local MP4s or completed Flow clips, verified subtitle tracks, Hindi captions, music beds, and voice-led assembly.
---

# Flow Editor

For a job use flow_handoff and flow_verify. Otherwise use flow_import with an ordered list of matching 16:9 or 9:16 files under Input. Never send files to Google while editing.

Use flow_export to retain compatible shot sound. For replacement narration first compare flow_audio_plan duration with the clip total. Only the last shot may be trimmed by flow_finish. Reject a mismatch and explain the duration needed. Use a separate audio plan for an authorized bed.

If transcription is wanted, run flow_transcribe and poll flow_caption_status. Review the timed draft against the original audio. Check Hindi or Urdu spelling, names, pauses and repeated choruses manually. Preserve user-supplied lyrics and flag unresolved words. Save verified cues via flow_caption_save. Keep audioHash, captionId and captionHash paired.

Render flow_finish with size preview first. Start bedDb at -24 when mixing cleared music. Use dip only when a visual pause serves the story. Poll flow_edit_status with the same renderId. Pass the output path, renderId and check list to flow-reviewer. Keep originals and report which audio was replaced.
