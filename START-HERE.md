# Roohframe Flow MCP 4.1 • Start here

For Codex and Claude Code. Use a private, writable folder on your own computer. The live integration uses an unpacked Chrome extension. It needs your own signed-in Google Flow Pro account and available credits. This is an independent community tool.

## Windows

1. Extract the entire ZIP. Keep the extracted folder in a permanent location. Install Node.js 24 with npm and FFmpeg with ffprobe. Check that node, npm, ffmpeg and ffprobe run in a new terminal.
2. Review the source. Run Setup.cmd from the extracted folder. It downloads locked npm dependencies, checks the local MCP, creates project settings and starts the account wizard.
3. Enter the exact display name shown for your signed-in Google account. Leave the second field empty for one account. Never enter passwords, email, recovery codes or keys. A blank first field skips Chrome pairing.
4. In your existing Chrome profile, open chrome://extensions, enable Developer mode and select Load unpacked. Pick the printed .flow-local/extension/pro1 folder. Only install pro2 in the second matching profile. Click the extension icon to reconnect. Leave Chrome running.
5. Open this extracted folder as a trusted project in Codex or Claude Code and review the MCP permission prompt. Restart the session if needed. The project must stay in place for the registered native host.

## Local studio

For editing without Chrome, skip pairing in step 3 and continue at step 5. Run Dashboard.cmd to open the local viewer. Keep the console open while watching. See [V4.md](V4.md) for a first edit, optional transcription and a private dashboard link. A fresh installation does not include media, account data or speech models.

## Upgrading

Use a new folder. Keep old jobs in their original installation. Do not copy private databases, generated extensions or setup files. V4 uses its own Chrome connector and requires one separate pairing. Disable older connectors for the same account before live testing.

## First test

Paste this in Codex

```text
$roohframe-flow Run flow_health. Plan two 4-second shots of the same folded bird flying over a lake with flow_storyboard. Use pro1 and maxCredits 0. Do not open Flow or generate anything.
```

In Claude Code, use /roohframe-flow followed by the same instruction. For a live balance check, ask for flow_check on pro1. Verify the account before authorizing any generation.

## Pehli baar setup

ZIP extract karke Setup.cmd chalao. Pehle account ka display name likho. Sirf ek account hai toh doosra khaali chhod do. Chrome mein Load unpacked se sahi folder chuno. Isi project ko Codex ya Claude Code mein kholo. Pehle flow_health aur flow_plan test karo. Generate tabhi karo jab prompts, photo aur credit limit check kar li ho.

## Offline trial

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run offline
npm run doctor
npm run demo
```

The first command downloads dependencies. The remaining commands in this example do not contact Google. Run npm run setup when ready to pair Chrome. Linux and macOS users can run the same commands in a terminal. Native host registration on those platforms is experimental and targets standard Google Chrome locations only.

For a recording-driven project and optional per-profile UTC caps see STUDIO.md. For troubleshooting and removal see README.md. Read PRIVACY.md before connecting your account.
