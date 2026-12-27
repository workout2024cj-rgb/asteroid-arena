# How to start the agent team

You need a computer with Claude Code installed (Mac, Windows with WSL, or Linux) and Node.js 18 or newer.

1. **Unzip** this folder somewhere, like `Documents/asteroid-arena`.
2. **Open a terminal in that folder** and run `npm install` (this installs `ws`).
3. **Start Claude Code** in that folder: `claude`
   - The `.claude/settings.json` in this folder already turns on agent teams (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`) and pre-approves safe commands (node, npm, git), so the team isn't constantly stopping to ask permission.
   - If Claude Code asks whether you trust this folder, say yes; otherwise the settings won't load.
   - To avoid approving file edits one by one, press **Shift+Tab** until the mode says it auto-accepts edits.
4. Pick the strongest model for the lead with `/model` (the team members are told to use Sonnet, which saves your usage).
5. **Paste everything in `PROMPT.md`** into Claude Code and press Enter.
6. Let it run. Check in now and then:
   - `TEAM_CHAT.md` is the team's group chat log.
   - In the terminal, the agent panel under the prompt shows each teammate. Use the arrow keys plus Enter to open one and talk to it.

**When it's done**, everything you need is in the `dist/` folder. `dist/UPLOAD_STEPS.md` tells you which files to replace on GitHub.

**If it stops early** (usage limit): `dist/` always holds the last working version, so you can still upload it. When your limit resets, start `claude` in the same folder again and say: *"Read PROMPT.md, TEAM_CHAT.md and BACKLOG.md. Reset the clock (`date +%s > .team/start`) and continue as the lead from where the team stopped. Spawn a fresh team."*
