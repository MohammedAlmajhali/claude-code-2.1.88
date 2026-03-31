# Quick Start — Claude Code

> Modified build of Claude Code v2.1.88 source code with custom branding.
> All source code is the intellectual property of **Anthropic and Claude**.
> This repository is for **technical research and educational purposes only**.

## Prerequisites

- **Node.js** >= 18
- **npm** >= 9
- **API Key** — Anthropic API key or compatible endpoint

## Step 1: Install Dependencies

```bash
npm install
```

## Step 2: Build from Source

```bash
node scripts/build.mjs
```

This will:
1. Copy `src/` to `build-src/`
2. Transform source (replace `feature()` flags, `MACRO` constants)
3. Create stubs for 108 missing internal modules
4. Bundle everything with esbuild into `dist/cli.js` (~27MB)

Build takes ~30 seconds on first run.

## Step 3: Run

### Option A: Using Anthropic API Key

```bash
ANTHROPIC_API_KEY=your-key-here node dist/cli.js
```

### Option B: Using a Compatible API Endpoint

```bash
ANTHROPIC_AUTH_TOKEN=your-token \
ANTHROPIC_BASE_URL=https://your-api-endpoint.com/v1 \
API_TIMEOUT_MS=3000000 \
node dist/cli.js
```

### Non-Interactive Mode (single prompt)

```bash
node dist/cli.js -p "Your question here"
```

## Customizing

### How to Edit the Interface

![Mohammed Code](assets/logo.png)

The UI is built with **React/Ink** (terminal UI framework). Here's how to modify common parts:


#### 1. Change the App Name

Edit these files, then run `node scripts/build.mjs`:

| File | What it controls |
|------|-----------------|
| `src/components/LogoV2/LogoV2.tsx` | Main title bar (border title) |
| `src/components/LogoV2/CondensedLogo.tsx` | Compact logo text |
| `src/components/LogoV2/WelcomeV2.tsx` | Welcome message |
| `src/components/LogoV2/feedConfigs.tsx` | Feed/changelog messages |
| `src/components/LogoV2/GuestPassesUpsell.tsx` | Share/invite messages |
| `src/constants/system.ts` | System prompt (how the AI introduces itself) |

Search for the app name in those files and replace it, then rebuild.

#### 2. Change Colors

In `src/components/LogoV2/LogoV2.tsx`, look for `color("claude", ...)` — change `"claude"` to any Ink color: `"green"`, `"blue"`, `"yellow"`, `"cyan"`, `"red"`, etc.

#### 3. Change the Welcome Screen

Edit `src/components/LogoV2/WelcomeV2.tsx` and `src/components/LogoV2/LogoV2.tsx`. The welcome message, layout, and displayed info are all there.

#### 4. Modify Tools

Tools are in `src/tools/`. Each tool has:
- `prompt.ts` — AI-facing description
- `*.tsx` — UI rendering
- The main tool logic file

#### 5. Modify Commands

Slash commands are in `src/commands/`. Each subfolder is a command.

#### 6. Modify the System Prompt

- `src/constants/system.ts` — Main system prompt
- `src/constants/tools.ts` — Tool descriptions sent to the AI
- `src/constants/prompts.ts` — Additional prompt constants

### Rebuild After Any Change

```bash
node scripts/build.mjs
```

## Troubleshooting

### Build Fails

- Make sure you ran `npm install` first
- Check Node.js version: `node --version` (must be >= 18)
- If you get "Dynamic require" errors, the build script should handle them automatically

### Runtime Errors

- **Missing API key**: Set `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN`
- **Module not found**: Run `npm install` to ensure all dependencies are installed
- **Permission errors**: Claude Code needs permission to execute commands and access files

## Project Structure

```
├── src/                  # Source code (edit this)
│   ├── main.tsx          # Entry point
│   ├── query.ts          # Main AI loop
│   ├── components/       # React/Ink UI components
│   │   └── LogoV2/       # Branding & welcome screen
│   ├── tools/            # 40+ tool implementations
│   ├── commands/         # Slash commands
│   ├── constants/        # System prompts, tool descriptions
│   ├── services/         # API client, analytics, MCP
│   └── utils/            # Utilities
├── scripts/
│   └── build.mjs        # Build script
├── dist/
│   └── cli.js            # Built output (don't edit)
├── node_modules/         # Dependencies
└── package.json
```

## Key Files for Customization

| Want to change... | Edit this file |
|------------------|---------------|
| App name / branding | `src/components/LogoV2/LogoV2.tsx` |
| Welcome message | `src/components/LogoV2/WelcomeV2.tsx` |
| AI personality | `src/constants/system.ts` |
| Tool descriptions | `src/constants/tools.ts` |
| Permission prompts | `src/components/permissions/` |
| Input prompt style | `src/components/PromptInput/` |
| Color theme | `src/utils/settings/` |
