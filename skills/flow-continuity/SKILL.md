---
name: flow-continuity
description: Use with Roohframe MCP to manage character reference versions, shot matching, ingredients or previous-frame continuity. Select for consistency problems and recurring characters.
---

# Flow Continuity

Check flow_characters for an existing version. When asked to save a new design, use flow_character_save with a unique name, description and up to three authorized filenames from Input. Never replace a changed reference silently.

Record fixed traits, lighting direction, lens distance, palette, wardrobe or material, and the side of frame the subject leaves. Keep the next entry pose physically consistent. Use flow_cast for eight-second actions. With linkFrames enabled only the first shot uses supplied ingredients and the next ones share generated boundary frames. Review each transmission using flow_plan and include linkedUploads in the scope. Without permission to transfer images, use a text-only plan and state the limitation.

For completed shots use flow_review to compare adjacent last and first frames. Check silhouette, joint count, material, eyeline and screen direction. Give shot numbers and frame indices to flow-editor for possible trims. A matching hash confirms the file only. Never regenerate to repair drift unless the user approves a new scope.
