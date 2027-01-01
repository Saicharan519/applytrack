# ApplyTrack

Personal Internship & Fresher Job Application Tracker built with **React + Vite + TypeScript**.

## Features
- **Multi-Portal Tracking**: Pre-loaded color-coded tags for **Hiredoor**, **CareerLift**, **FreshersHunt**, **Internshala**, **Unstop**, **Wellfound**, LinkedIn, Naukri, Direct Career Site, plus custom portals.
- **Smart Duplicate Detection**: Normalizes company names (e.g. strips `Pvt. Ltd.`, `Technologies`, `India`, handles aliases like `TCS` / `Tata Consultancy Services`) and warns immediately while typing in **Quick Add**.
- **Company History Grouping**: Automatically groups multiple applications to the same company across different portals and roles.
- **Multiple Views**: Sortable **Table**, **Companies** (grouped), **Pipeline** (drag-and-drop Kanban), and **Insights** (portal conversion, status breakdown, weekly activity, resume stats).
- **Backup & Import**: One-click **CSV / JSON export** and **import** with duplicate preview before merging.
- **Local-First & Private**: All records are stored in your browser's `localStorage` — no backend or sign-in required.
- **Keyboard Shortcuts**: `N` to Quick Add, `/` to Search, `Esc` to close modals.

## Local Development
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```
