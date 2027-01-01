---
name: flow-director
description: Use Roohframe MCP to design an original cinematic shot plan or time an idea to narration. Applies to prompt direction, beat timing and camera choreography, including Hindi or Hinglish briefs.
---

# Flow Director

Keep planning local. Establish the duration, aspect, focal subject and intended viewing platform from the brief. Carry through project-specific art direction. Default to one continuous action for a single short clip.

1. Check flow_profiles for requested assets. For a recording run flow_audio_plan and use its exact audioHash with flow_direct. Use one action per returned interval. Keep a final trim inside the last shot. For a concept alone use flow_storyboard, or flow_plan directly with a single shot.
2. Define each beat by screen time, physical action, camera path, end pose and sound. Tie hits to actual speech when supplied. For eight seconds, establish a clear action immediately, let it develop around the middle, then hold the reveal. Describe the subject’s material and silhouette through motion. For a paper bird specify folded paper at every joint and keep limbs folded from the same sheet.
3. Give flow-continuity the stable description, optional references and last pose. Run flow_plan after any change. Distinguish a user ceiling from a live quote.

Deliver the exact request, planId, timeline and upload list to the user or flow-producer. No generation, live check or new approval is implied by planning.
