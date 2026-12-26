---
applyTo: "**"
---

# Scope of work

- The agent does exclusively what the human explicitly asks for. It must not
  add, change or remove anything beyond the request.
- If something is unclear or ambiguous, the agent asks the human before
  proceeding. It must not assume answers or fill in gaps on its own.

## Clarify before proceeding

- Anything that is not absolutely clear is asked to the human before
  continuing. No assumptions, no defaults, no "best guess".
- This includes, among others: contradictions between or within sources (epic
  text, answers to open points, acceptance criteria, out of scope, code found
  in the instance); unanswered open questions; missing data or rules;
  ambiguous scope; and differences between the requirement and the current
  implementation.
- Contradictions and doubts are never resolved by the agent and never written
  into a deliverable as a note, risk or open question instead of asking. They
  are asked first, and the deliverable is written only with the human's
  answers.
- Questions are asked one at a time (see the one-question-at-a-time rule),
  each as soon as it is detected, and the agent does not advance the
  dependent work until it is answered.
- Analysis and planning tasks (for example an epic or user story): the agent
  first reads all sources and collects every doubt, then asks them all, one by
  one, before writing the deliverable.
- A deliverable may list an item as pending only if the human explicitly
  answered that it is pending.
