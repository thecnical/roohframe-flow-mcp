# Roohframe Flow Studio 4.0

See [V4.md](V4.md) for character profiles, caption tracks, imports and soundtrack controls.

Use the installation steps in START-HERE.md. Keep this version separate from v3.1, v3.0 and v2. Finish old jobs in their original folder. The native Chrome host for this release is com.roohframe.flow.v4.

## Offline demo

Run these commands from the project folder after installing dependencies.

    npm run doctor
    npm run demo:linked
    npm run test:studio

The demo plans two linked shots. The studio tests create temporary local audio and video samples, simulate the browser adapter and test editing without contacting Flow.

## From recording to edit

Put an authorized MP3, WAV, M4A, AAC, FLAC, OGG or Opus recording directly in Input. Use up to 128 MiB and 800 seconds. Your FFmpeg build must recognize its duration and decode the recording. Invoke $roohframe-flow in Codex or /roohframe-flow in Claude Code, then try this prompt.

> Sirf offline plan banao. Input/voice.wav ko flow_audio_plan se measure karo. Har shot ka action suggest karo aur same outfit aur light direction rakho. Google ko kuch upload mat karo. Pehle timeline aur total clips dikhao.

1. Keep the returned audioHash, audio filename, strategy and timeline. Listen to the performance. Supply one action per shot, a shared continuity description, aspect, account, unused key and authorized maxCredits to flow_direct. Review its request with flow_plan.
2. Use flow_health, then flow_check for an authorized live check. Inspect flow_budget, the exact image list and linkedUploads. Obtain authorization for prompt text, reference and frame uploads and the credit cap. Only then use flow_run with the same request, planId and approved true. The hash checks for changes. The client controls approval.
3. Monitor flow_wait or flow_status. Clients that request progress can receive completed shot counts during flow_wait. Cancelling a wait leaves the worker running. Use flow_pause for a requested stop. If a submission is uncertain, collect by the same job ID. Do not repeat the click.
4. Use flow_verify and flow_sheet. Start with first 1 and limit 20. Continue from last + 1 while more is true. Read the JPEG from left to right. Midpoint frames do not establish continuity throughout a clip.
5. Start flow_finish with id, audio, audioHash and size preview, hd or full. Pass id and renderId to flow_edit_status. Wait for done before using the file. A local re-edit creates a separate output without spending credits. Never regenerate paid clips to retry an edit.

## Timing and character continuity

The pauses strategy favors cuts within quiet intervals of at least 220 ms at −36 dB. The fewest strategy minimizes clip count. The ingredients strategy uses only eight-second shots. These cues measure audio duration and silence. They do not establish speech, beat or lip timing.

Lite text and frame shots use 4, 6 or 8 seconds. A 9.37-second recording can use a 6-second shot followed by a 4-second shot with 0.63 seconds trimmed at the end. For repeated photos use references with the ingredients strategy. With linkFrames off, each shot uses those photos. With linkFrames on, only the first uses the photos. Later shots upload the preceding verified clip's last frame. Each is a separate generation with its own quote. This is distinct from native Extend. Character identity may drift.

flow_finish uses the first audio stream from the supplied recording in place of generated sound. It keeps the recording speed and converts clips to 30 fps. All ratios must match. It may hold a final frame briefly to fill a short clip. The audio must reach the last shot without exceeding the planned sequence. Output uses H.264 and 48 kHz AAC. The short side is 540, 720 or 1080 pixels. Scaling cannot restore missing detail. Use flow_export for compatible clips when keeping generated audio.

## Optional daily reservation limits

Create .flow-local/limits.json inside your own install. An example is {"pro1":50,"pro2":0}. This allows 50 credits in reservations per UTC calendar day for pro1 and stops new preparation on pro2. Omitted aliases have no extra daily limit. Existing batch caps apply. Unknown click outcomes still count. Each installation tracks only its own reservations. Other devices, service refunds and direct use of Google are outside that count. Check the actual balance separately.

## Scope

Tests use a simulated browser adapter. They cannot verify the live Google interface, specific account access or pricing. Linux and macOS pairing remain experimental.

References • [Google Flow models](https://support.google.com/flow/answer/16352836?hl=en) · [Frames](https://support.google.com/flow/answer/16353334) · [Credits](https://support.google.com/flow/answer/16526234?hl=en) · [MCP progress](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress) · [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html)
