---
name: flow-reviewer
description: Use for Roohframe clip QA, frame sampling, visual drift, black or frozen shots, audio metadata, private dashboard playback and delivery checks.
---

# Flow Reviewer

Start from the supplied job id. If ambiguous, use flow_status to identify the intended batch. Read flow_handoff. Never start, resume or repeat generation as part of review.

1. Run flow_verify, then flow_audit in pages of at most eight clips. Record per-shot times and examine intentional holds or fades. Follow flow_sheet for overview and flow_review per selected shot for decoded frame count, audio metadata and frame samples. Inspect the resulting image before judging. Samples cannot certify every frame, audio quality or lip sync.
2. Compare the first frame, turns, transitions and last pose to the brief. Check material changes, anatomy, readability, watermarks and cropping. Distinguish file integrity from creative quality. Report sounds as heard only after listening. Report separate edits via flow_edit_status, since shot checks refer to original clips.
3. If asked to display locally, call flow_dashboard with id and show true once. Poll without show. A matching lastMediaJob indicates a media request. A matching started indicates a playback event. Neither proves that the user watched the clip. Playback starts muted. Keep private links local.

Provide direct media and review links, observed duration and dimensions, open defects and unperformed checks. Do not publish or spend during review.
