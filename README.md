# Eventra — Multi-Agent AI Event Planner

**Eventra** is an AI-powered event planning and risk-auditing workspace built for the **PromptWars x Syntax Squad** hackathon by **Hack2skill**. Instead of relying on a single LLM response, Eventra orchestrates a self-auditing **Agent Trio** that plans, stress-tests, and reconciles event logistics before execution.

## 🚀 Live Demo
- **Deployed App:** [Launch Eventra][(https://eventra-the-agent-trio-ai-event-planner.ai.studio)]
- **Quick Judge Access:** Click **Enter as a Guest** on the login screen for instant 1-click access.

## 🧠 How the Agent Trio Works
Eventra runs a structured **2-round JSON pipeline** powered by `gemini-3.5-flash-lite`:

1. **Mastermind (The Architect):** Evaluates event type, guest count, Day/Night/24-Hour shift windows, and live/historical Open-Meteo weather forecasts to lock in an Indoor, Hybrid, or Open-Air venue strategy.
2. **Workhorse (The Executor — v1):** Generates the itemized budget split, 12-hour AM/PM run-of-show schedule, and phase-wise smart checklist.
3. **Devil's Advocate (The Auditor):** Runs strict budget math checks and risk audits to catch missing setup buffers, unallocated contingency reserves, and weather/curfew clashes—sending fixes back to Workhorse to produce a reconciled **v2 plan** with **Backup Options (Plan B)**.

## ✨ Key Features
- **Single AI vs. Agent Trio Catch Scorecard:** Quantifies exact budget overruns prevented and timing clashes fixed between v1 and v2.
- **Open-Meteo Weather & Venue Advisory:** Uses keyless 16-day live forecasts and 5-year historical climate averages to recommend venue setups.
- **Chaos Mode Stress-Tester:** Simulates a 20% budget cut, +50 extra guests, or a 30-minute Chief Guest delay with inline before/after schedule diffs.
- **Lock-and-Rebalance Overrides:** Freeze confirmed costs or schedule blocks while the agents rebalance remaining items.
- **Built-In Prompt X-Ray:** Inspect the exact system prompts and JSON schemas directly inside the app.
- **Post-Event Execution Review:** Rate executed plans, tag highlights, and export schedules/budgets as `.md` or `.csv`.

## 🛠️ Prompt Architecture
- **Mastermind Prompt:** Enforces shift boundary rules, weather-based venue classification (`Indoor Venue Required`, `Hybrid / Covered Setup`, `Open-Air Friendly`), and structured JSON blueprint generation.
- **Workhorse Prompt:** Enforces zero-overlap 12-hour AM/PM timestamps, mandatory 8–10% contingency allocation, and lock-preservation constraints.
- **Devil's Advocate Prompt:** Enforces arithmetic verification, buffer auditing, and actionable Plan B contingency generation.
