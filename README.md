# ApplyTrack

Personal Internship & Fresher Job Application Tracker built with **React + Vite + TypeScript**, **Firebase Auth (Google Sign-In)**, **Cloud Firestore**, and a **Chrome Extension (Manifest V3)** floating widget.

## Live App
- **Cloud Run (Cloud Sync):** https://applytrack-132463762444.asia-east1.run.app
- **GitHub Pages (Static):** https://saicharan519.github.io/applytrack/

## Features
### Web App (`src/`)
- **Multi-Portal Tracking**: Color-coded tags for **Hiredoor**, **CareerLift**, **FreshersHunt**, **Internshala**, **Unstop**, **Wellfound**, LinkedIn, Naukri, Direct Career Site, plus custom portals.
- **Real-Time Cloud Sync**: Sign in with Google to sync applications, status updates, custom portals, and theme across laptop and phone via Cloud Firestore (`applytrack-db`).
- **Smart Duplicate Detection**: Normalizes company names (strips `Pvt. Ltd.`, `Technologies`, `India`, handles aliases like `TCS` / `Tata Consultancy Services`) and warns immediately while typing.
- **Fast Search-to-Apply**: Type a company name → press **`Enter`** (or click **`Apply: <company>`**) → opens Quick Add pre-filled → clears search box automatically after saving.
- **Date Sort Tie-Breaker & Hover Time**: Same-date applications sort alphabetically by Company Name (`A → Z`), and hovering over any date reveals the exact applied time.
- **Multiple Views**: Sortable **Table**, **Companies** (grouped), **Pipeline** (drag-and-drop Kanban), and **Insights** (portal conversion, status breakdown, weekly activity, resume stats).
- **Backup & Import**: One-click **CSV / JSON export** and **import** with duplicate preview before merging.
- **Keyboard Shortcuts**: `N` to Quick Add, `/` to Search, `Esc` to close modals.

### Chrome Extension (`extension/` — v1.1.0)
A movable floating widget over every website synced with the exact same Cloud Firestore database:
- **Default list = last 3 days** (today, yesterday, and 2 days ago) with day group headers and counts.
- **Search = full history** regardless of date, with clear (`×`) button and **`Enter` to Apply**.
- **Resizable Search card** (drag bottom-right corner grip) — position, size, and open/collapsed state sync across all tabs.
- **Auto-detects portal & page URL** from the active tab.
- **Quick delete (`×`)** on cards and **exact time on hover** over dates.
- **Shortcuts**: **`Alt + A`** to open/collapse, toolbar icon to show/hide.

#### Install Extension in Chrome
1. Open Chrome and go to **`chrome://extensions`**.
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the **`extension`** folder from this repo.
4. Click the **`AT`** pill on any webpage → click **Sign in with Google** once.

## Local Development
```bash
npm install
npm run dev
```

## Build & Start Server
```bash
npm run build
npm start
```
