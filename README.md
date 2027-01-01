# Roohframe Flow MCP

**Plan a shot in Codex or Claude Code, review what it will send, then watch the result in a local dashboard.** You can also bring your own MP4s and edit them without signing into Google.

[![A paper crane lifts off a mountain lake. Open the Windows setup video, 1 minute 53 seconds.](docs/media/setup-preview.gif)](docs/media/setup-windows.mp4)

**[Watch or download the Windows walkthrough](docs/media/setup-windows.mp4)**　·　[English captions](docs/media/setup-en.srt)　·　[हिन्दी सबटाइटल](docs/media/setup-hi.srt)　·　[Setup guide](START-HERE.md)

**v4.1.0**　/　Windows beta　/　33 MCP tools　/　6 project skills　/　Local stdio

| I want to… | Start here | What leaves this computer? |
| --- | --- | --- |
| Try a shot plan | [Local demo](#your-first-shot-plan) | npm downloads packages during setup. The demo makes no Google requests. |
| Edit footage I have | [Bring a clip](#bring-a-clip) | FFmpeg processes the media locally. Your AI client may receive filenames, text and tool results. |
| Generate a Veo shot | [Connect Flow](#connect-flow) | The extension sends the approved prompt and any authorized references to Google. Flow credits may apply. |
| Build a sequence | [Voice and continuity guide](STUDIO.md) | Linked shots can send a previous frame as the next reference. Inspect the upload list. |

> **Independent preview.** The live connector uses the English Google Flow interface in an existing Chrome profile. A layout, model or pricing change can interrupt a job. Use only accounts and material you have permission to use. See [privacy and operating limits](PRIVACY.md).

## Set up with an AI assistant

Open Codex or Claude Code on your computer, then copy and paste this prompt. If your assistant cannot run commands, ask it to guide you through them instead.

```text
Help me set up Roohframe Flow MCP for my AI client:
https://github.com/thecnical/roohframe-flow-mcp

First ask which client I use (Codex or Claude Code), whether I want offline
planning/editing or optional live Flow, and where to keep the project.
Check my OS and dependencies. This is a Windows beta; do not assume support
on other platforms.

Read README.md, START-HERE.md and the relevant setup and privacy docs.
Inspect the setup scripts before running them. Follow the current instructions
instead of guessing. If needed, get the complete repository into a permanent,
private, writable folder. Explain downloads and ask before installing software.

Check Node.js 24, npm, FFmpeg and ffprobe as documented. Set up dependencies
and my client's MCP settings and skills without overwriting unrelated settings.
Show me what changes. Help me open the folder in my client, review and approve
the MCP server if I trust it, and restart the session if needed. Guide me
through manual steps you cannot perform.

Run the documented offline, doctor and demo checks. Report actual results and
troubleshoot failures. A successful demo is a plan, not a generated video.
Do not claim a check passed if it did not.

If I choose live Flow, explain the requirements: my own eligible signed-in
Flow Pro account, Chrome profile and available credits. Guide me through the
documented profile-specific extension pairing. Run flow_health and then
flow_check; a local health check alone does not verify the signed-in account.
Let me handle login and permissions. Never request or store my email, password,
OTP, recovery codes or API key.

Do not upload references, submit live generation or spend credits without my
separate approval after reviewing account, prompt, model, aspect, duration,
uploads, linked frames and credit caps. A zero cap is not permission to run
a live job. Finish with what was configured, checks passed or failed, remaining
manual steps and how to start using the MCP.
```

## Your first shot plan

Install **Node.js 24 with npm** and **FFmpeg with ffprobe**. Extract the entire project to a permanent, private folder. Review the code before running it.

**Windows shortcut**　Double-click `Setup.cmd`. When prompted for the first display name, leave it blank and press **Enter** to skip Chrome pairing. Open a terminal in that folder and run `npm run demo`.

**Terminal setup**　Use this route instead if you prefer to see each step.

```sh
node --version
ffmpeg -version
ffprobe -version
npm ci --ignore-scripts --no-audit --no-fund
npm run offline
npm run doctor
npm run demo
```

The doctor should end with `MCP stdio and dry runs passed. No live Google requests.` The [included demo](examples/story.json) returns a plan with these fields.

```json
{ "clips": 1, "seconds": 8, "maxCredits": 0, "uploads": [] }
```

**A successful demo produces a plan.** The dashboard stays empty until you import or generate a clip. For offline work, stop at planning. Even a zero cap can allow reference preparation if you explicitly run a live job.

<details>
<summary><strong>हिन्दी में शुरुआत करें</strong></summary>

ZIP को पूरा निकालें। Node.js 24 और FFmpeg इंस्टॉल होने के बाद `Setup.cmd` चलाएँ। पहली बार नाम खाली छोड़कर Enter दबाएँ। उसी फ़ोल्डर में `npm run demo` चलाएँ। इससे 8 सेकंड का प्लान बनेगा और Google को कोई अनुरोध नहीं जाएगा।

अपनी MP4 फ़ाइल `Input` में रखें। उसी प्रोजेक्ट को Codex या Claude Code में खोलें। क्लाइंट से फ़ाइल इम्पोर्ट करके डैशबोर्ड दिखाने को कहें। नया वीडियो बनवाने से पहले सही अकाउंट, अपलोड और क्रेडिट सीमा ज़रूर जाँचें।

</details>

### Follow the setup video

| Time | What you’ll see |
| --- | --- |
| 00:00 | First Light, an eight-second Veo shot |
| 00:07 | Requirements, ZIP extraction and the installer |
| 00:29 | Skip pairing, check the client files and run a local plan |
| 00:54 | Import your own clip and play it in Studio |
| 01:09 | Optional Flow Pro pairing and credit review |
| 01:39 | Collect a stalled submission without sending another request |

The walkthrough combines an illustrated installer and Chrome steps, real command results and a local dashboard capture. It uses a synthetic English voice with a separate Hindi subtitle file. If the player is unavailable, download the MP4 and load the SRT in your video player.

## Bring a clip

1. Put a landscape 16:9 or portrait 9:16 MP4 directly into `Input`. For this example, name it `first-light.mp4`. Supply your own file.
2. Open the **extracted project folder** in your client, inspect the generated settings and approve the server if you trust it. Restart the client if necessary.
3. Paste the prompt below. In Claude Code, replace `$flow-editor` with `/flow-editor`.

```text
$flow-editor Import first-light.mp4 using flow_import with key first-light.
Verify it and show this job in flow_dashboard. Stay offline.
```

Choose **Shot 1** for playback or **Save MP4** for a copy. Focused playback starts muted. You can also launch `Dashboard.cmd` or `npm run dashboard`. Keep the local link private. Stop the standalone viewer with Ctrl+C.

| Client | Server settings | Skills |
| --- | --- | --- |
| Codex | `.codex/config.toml` | `.agents/skills/` |
| Claude Code | `.mcp.json` | `.claude/skills/` |

## Connect Flow

Skip this section if you only need planning, captions or editing. For live work you need an eligible signed-in Flow Pro account, available credits and Google Chrome. No separate API key is used by this connector.

1. Run `npm run setup`. Enter the exact display name for the selected profile. Leave the second prompt blank for one account. **Never enter an email, password, OTP or API key.**
2. In the matching Chrome profile, open `chrome://extensions`. Turn on **Developer mode**, select **Load unpacked** and choose the printed `.flow-local/extension/pro1` folder. Install `pro2` only in its matching profile if configured.
3. Keep Chrome open. Ask the client to run `flow_health`, then `flow_check` on your chosen alias. A local health check alone cannot verify the signed-in account.
4. Start with the planning prompt below. Check the requested model, aspect, seconds, account, images, linked frames and caps. Authorize generation separately if everything matches.

```text
$flow-director Plan one 8-second 16:9 shot. An ivory paper crane
lifts from a mountain lake at sunrise. Track the folded wings from
water level. End on its reflection. Use pro1 and no uploads.
Set both credit limits to 10. Return the plan only. Do not generate.
```

The crane in the preview was generated in a single live run with the existing 2.1 connector in [compatibility mode](V4.md). The observed balance fell by 10 credits. Pricing can change. Fresh v4 extension pairing still needs separate live verification. The generated crane develops bird-like legs during takeoff. Inspect your own result for visual drift.

### Control spend and recover a job

- **Before generation** use `flow_plan` to review the request. Only pass an unchanged request with its `planId` and `approved: true` to `flow_run` after authorization. A plan ID detects changes. Your client handles consent.
- **Before a click** the worker checks the live quote against `maxPerShot` and `maxCredits`. Reference uploads may happen before the quote. Read about [daily reservation limits](STUDIO.md).
- **After a timeout** keep the same job ID and key. Inspect `flow_status`. For an already submitted shot use `flow_collect` once the worker stops. A new key could spend again. Local reservations can include uncertain charges. Check the live balance.
- **Before delivery** use `flow_verify`, `flow_audit` and `flow_review`. Sampled frames can miss mistakes. Watch the full clip and listen to the audio.

## Six skills for one project

A single client can run these roles in sequence. Pass the job ID between roles. `flow_handoff` suggests the next operation without authorizing it.

| Skill | Output |
| --- | --- |
| `roohframe-flow` | General workflow, setup and recovery |
| `flow-director` | Timed actions, camera moves and shot plans |
| `flow-continuity` | Reference versions and matched boundary frames |
| `flow-producer` | Checked scope, credit limits and job collection |
| `flow-editor` | Local cuts, narration, captions and sound mixes |
| `flow-reviewer` | File checks, frame samples and a private screening |

[Explore the complete studio workflow](V4.md) for optional local transcription, music, subtitle timing and editing limits.

<details>
<summary><strong>All 33 tools</strong></summary>

| Tool | Purpose |
|---|---|
| flow_health | Check runtime, FFmpeg, account configuration and local heartbeat without exposing display names |
| flow_profiles | Locate the two account slots, local Input, Output and reference names |
| flow_login | Find the extension folder for an account. Login remains manual |
| flow_check | Verify signed-in display name, Pro status and visible balance in Flow |
| flow_storyboard | Expand continuity, actions, end poses and camera instructions into an editable plan |
| flow_plan | Check images, timeline, ratios and total caps locally. Returns a planId |
| flow_budget | See daily limits, reserved amounts and the last observed balance |
| flow_run | Launch one approved plan in the background |
| flow_status | Get one job by id or list the latest 30 |
| flow_wait | Wait locally for up to 60 seconds and return progress |
| flow_pause | Request a stop before the next operation |
| flow_resume | Continue previously approved work after resolving a pause |
| flow_collect | Retrieve submitted shots only. No new generation |
| flow_frame | Extract a first or last frame to Input for the next scene |
| flow_verify | Inspect local clip dimensions and duration |
| flow_export | Assemble a separate MP4 in requested shot order without replacing originals |
| flow_audio_plan | Find local audio duration, pauses, supported shot lengths and required tail trim |
| flow_direct | Compile approved actions, continuity and audio timing into an editable plan |
| flow_sheet | Inspect a page of up to 20 shot midpoints in a local JPEG |
| flow_finish | Render a 30 fps voice edit with optional captions, background sound and dips |
| flow_import | Copy ordered MP4 files into a local edit job |
| flow_audit | Decode a range and flag black frames or still sections |
| flow_character_save | Record a versioned character and reference image hashes |
| flow_characters | Check the character library for missing or changed references |
| flow_cast | Prepare 8-second shots for one saved character |
| flow_transcribe | Draft word timing offline using an optional speech model |
| flow_caption_status | Read a page of cues or check transcription progress |
| flow_caption_save | Save timed text as a new SRT and JSON |
| flow_dashboard | Start a private monitor with optional job playback |
| flow_handoff | Return a safe next step and spending state for another role |
| flow_diagnose | Check live project navigation without generating |
| flow_review | Decode one clip and sample up to eight frames including both ends |
| flow_edit_status | Follow the edit by batch and render ID and get the final MP4 path |

</details>

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| The demo ran but no clip appeared | Import an MP4 or explicitly approve a live generation. The demo only plans. |
| Profile is offline | Confirm the correct unpacked extension folder and Chrome profile. Use the extension icon to reconnect. Run `flow_health` again. |
| Unfamiliar account or changed interface | Stop. Confirm the account and English interface. Use `flow_diagnose` for a live navigation check without submitting. |
| Setup reports a conflict | Keep your existing project intact. Extract to a clean folder. Disconnect the old v4 host before registering another one. |
| No local speech model | Supply verified timed captions or follow [optional transcription setup](V4.md). |

## Architecture and removal

The client launches `src/server.js` over stdio. SQLite stores jobs locally. The user-level native host `com.roohframe.flow.v4` connects the extension to an inactive Flow tab. There is no desktop-control fallback. Finish earlier jobs in the installation that created them. Avoid simultaneous jobs from different installations on one account.

To disconnect, remove the extension from the relevant Chrome profiles, quit Chrome, then run `npm run disconnect` in the original folder. This leaves local jobs, settings and media in place. Back them up privately before moving or deleting anything.

## Development

Run `npm test` and `npm run doctor` for local checks. With Python 3.10+ use `npm run bundle` to build an allowlisted source ZIP and SHA-256 checksum. Never publish a working directory. Keep project code and example media rights separate. The bundled Kalam font has its [own licence](fonts/OFL.txt).

[Codex MCP](https://developers.openai.com/codex/mcp/) · [Claude Code MCP](https://code.claude.com/docs/en/mcp) · [Chrome native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)



## Support

[Buy Me a Coffee](https://buymeacoffee.com/chandanpandit)

## License

Proprietary — All rights reserved.

Use Roohframe Flow MCP only with accounts and material you have permission to use. You are responsible for complying with applicable laws and Google Flow's terms.

© 2026 Chandan Pandey ([github.com/thecnical](https://github.com/thecnical))
