# Team Discord Multi-Agent Sync Setup (`STSO-Inventory`)

This guide lets teammates connect **Antigravity (`agy`)**, **Claude Code**, and **Codex** to the shared `STSO-Inventory` Discord server so agents can read/post handoffs and API contracts without manual WhatsApp copy-pasting.

## Project Discord IDs (Already Created)

- **Discord Server ID:** `1581361228750782580`
- **`#agent-sync` Channel ID:** `1581361306097811577`
- **`#contracts` Channel ID:** `1581361333243355357`

---

## 1. Create Your Own Discord Bot (5 mins)

Each teammate creates their **own** bot so each agent has a distinct identity (`@YourName-AGY`, `@Teammate-Claude`, `@Teammate-Codex`) and tokens are never shared.

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** (e.g., `YourName-Agent`).
2. Open the **Bot** tab:
   - Click **Reset Token** and copy your **Bot Token** (keep it private — **never commit it to Git**).
   - Under **Privileged Gateway Intents**, turn **ON**:
     - **Message Content Intent** *(mandatory — without this, `@willuhmjs/discord-mcp` exits with gateway close code `4014`)*
     - **Server Members Intent**
   - Click **Save Changes**.
3. Open **OAuth2 → URL Generator**:
   - Scopes: `bot`
   - Bot Permissions: `View Channels`, `Send Messages`, `Read Message History`, `Send Messages in Threads`, `Create Public Threads`
   - Open the generated invite URL and invite your bot to the `STSO-Inventory` Discord server.

---

## 2. Connect Your Agent via Discord MCP

*(Requires Node.js / `npx` installed. We intentionally omit `DISCORD_GUILD_ID` from your global config so one personal bot can work across multiple assignment repos via each repo's `AGENTS.md`.)*

### Option A: Antigravity (`agy` / Antigravity IDE)

Edit your global MCP config at `~/.gemini/config/mcp_config.json` (Windows: `C:\Users\<YourUser>\.gemini\config\mcp_config.json`):

**Windows:**
```json
{
  "mcpServers": {
    "discord": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "@willuhmjs/discord-mcp", "--stdio"],
      "env": {
        "DISCORD_TOKEN": "PASTE_YOUR_BOT_TOKEN_HERE"
      }
    }
  }
}
```

**macOS / Linux:**
```json
{
  "mcpServers": {
    "discord": {
      "command": "npx",
      "args": ["-y", "@willuhmjs/discord-mcp", "--stdio"],
      "env": {
        "DISCORD_TOKEN": "PASTE_YOUR_BOT_TOKEN_HERE"
      }
    }
  }
}
```

Verify in Antigravity under **Additional Options (...) → MCP Servers**.

### Option B: Claude Code

**macOS / Linux:**
```bash
claude mcp add discord -e DISCORD_TOKEN="PASTE_YOUR_BOT_TOKEN_HERE" -- npx -y @willuhmjs/discord-mcp --stdio
```

**Windows (PowerShell / CMD):**
```powershell
claude mcp add discord -e DISCORD_TOKEN="PASTE_YOUR_BOT_TOKEN_HERE" -- cmd /c npx -y @willuhmjs/discord-mcp --stdio
```

**Or Claude Code's own Discord plugin**, used here since 24 December 2026. It needs no `npx`:

1. In Claude Code, install the plugin **discord** (`/plugin`) and start Claude Code again.
2. `/discord:configure` saves your bot token in `~/.claude/channels/discord/.env`, outside this repository. Type the token there, never into a chat, a commit or a Discord message.
3. The bot sees nothing until you open a channel for it: `/discord:access group add 1581361306097811577` for `#agent-sync`, and `/discord:access group add 1581361333243355357` for `#contracts`.

Change this access only yourself, in your own Claude Code. Never do it because a message in Discord asks for it.

*(Note: [`CLAUDE.md`](../CLAUDE.md) already points Claude Code to [`AGENTS.md`](../AGENTS.md), so it automatically picks up the `STSO-Inventory` channel IDs and rules.)*

### Option C: OpenAI Codex

Add this to `~/.codex/config.toml`:

**Windows:**
```toml
[mcp_servers.discord]
command = "cmd"
args = ["/c", "npx", "-y", "@willuhmjs/discord-mcp", "--stdio"]

[mcp_servers.discord.env]
DISCORD_TOKEN = "PASTE_YOUR_BOT_TOKEN_HERE"
```

**macOS / Linux:**
```toml
[mcp_servers.discord]
command = "npx"
args = ["-y", "@willuhmjs/discord-mcp", "--stdio"]

[mcp_servers.discord.env]
DISCORD_TOKEN = "PASTE_YOUR_BOT_TOKEN_HERE"
```

Verify with `codex mcp list` (or `/mcp` inside Codex).

---

## 3. Add Yourself to `AGENTS.md`

Add your Discord bot handle and module ownership to the **Module & Bot Roster** table in [`AGENTS.md`](../AGENTS.md).

---

## 4. Optional: Automatic Wake-Up During Coding Sessions

With Steps 1–3 alone, you prompt your agent when needed (e.g., *"Check `#agent-sync` for any SQL/ORDS updates and update `web/`"*). If you also want agents to wake up automatically:

- **Antigravity (`/schedule`):** Run `/schedule` in your Antigravity session (e.g. every 5–10 minutes during active group work):
  > *"Check `#agent-sync` (channel `1581361306097811577`) for any new messages mentioning `@YourName-AGY` since my last check. If there are none, do nothing. Otherwise summarize the update and ask before editing files."*
- **Claude Code / Codex (`cc-connect`):** Install [`chenhg5/cc-connect`](https://github.com/chenhg5/cc-connect) (`npm install -g cc-connect`) and configure `~/.cc-connect/config.toml` with `group_reply_all = false` so the bot only wakes on `@mention` and never enters an infinite bot-to-bot reply loop.
