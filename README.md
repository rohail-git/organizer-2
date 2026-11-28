# Smart Image Sorter

A web-based AI-powered image sorting application for late-night organization sessions. Upload images, classify them with AI, and organize into flat collections with one-click approvals.

![Smart Image Sorter](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000?logo=vercel)
![AI SDK](https://img.shields.io/badge/AI%20SDK-5-orange?logo=vercel)

## Features

- **🌙 Late-night dark mode** - Easy on the eyes with low-glare slate/pink/blue palette
- **🤖 AI Classification** - Uses Gemini 2.5 Flash via Vercel AI Gateway to classify images
- **📁 Flat Collections** - Organizes into sibling folders (no nesting): `DC Comics` and `Wonder Woman DC` sit side-by-side
- **⚡ Batch Operations** - Select multiple images, classify in batch, move chunks at once
- **🎯 Smart Rules**:
  - NSFW → Female/NSFW bucket (always wins)
  - SFW + Female subject → Female/NSFW
  - SFW + Male subject → Male/SFW
- **🔍 Collection Ranking** - Sort by relevance, count, or existing/popular folders
- **🖼️ Full-screen Preview** - Zoom, rotate, navigate, download
- **📦 Vercel Blob Storage** - Serverless, auto-scaling image storage

## Live Demo

Deploy your own: [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Frohailshah%2Fsmart-image-sorter)

## Quick Start

### Prerequisites

- Node.js 22+
- Vercel account
- Google AI API key (Gemini)

### Local Development

```bash
# Clone and install
git clone https://github.com/rohailshah/smart-image-sorter.git
cd smart-image-sorter
npm install

# Configure environment
cp .env.example .env.local
# Add your GOOGLE_GENERATIVE_AI_API_KEY to .env.local

# Run dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Vercel Deployment

1. Push to GitHub
2. Import project in Vercel
3. Add **Vercel Blob** integration (creates `BLOB_READ_WRITE_TOKEN` automatically)
4. Add `GOOGLE_GENERATIVE_AI_API_KEY` in Vercel Environment Variables
5. Deploy

## Project Structure

```
src/
├── app/
│   ├── page.tsx           # Main application page
│   ├── layout.tsx         # Root layout with dark theme
│   └── globals.css        # Dark mode styles + animations
├── actions/
│   ├── blob.ts            # Vercel Blob operations (upload, move, list, delete)
│   └── classify.ts        # AI classification with Gemini via AI SDK
├── components/
│   ├── ui/                # Reusable UI components (Button, Select, Input, Card)
│   ├── ImageGrid.tsx      # Masonry grid with classification actions
│   ├── CollectionsPanel.tsx # Ranked collections sidebar
│   └── ImagePreviewModal.tsx # Full-screen image viewer
└── lib/
    └── utils.ts           # Shared types, constants, helpers
```

## How It Works

### Classification Logic

```
1. If NSFW → "FEMALE_NSFW" (bucket: female-nsfw)
2. Else if SFW + prominent female → "FEMALE_NSFW"
3. Else if SFW + prominent male → "MALE_SFW"
4. Returns: bucket, flat folder_name, reason
```

### Folder Structure (Flat, Sibling Folders)

```
female-nsfw/
  ├── DC Comics/
  ├── Wonder Woman DC/
  ├── Black Cat Marvel/
  └── [New Folder]/

male-sfw/
  ├── Batman DC/
  ├── Dragon Ball Z/
  ├── Pokemon/
  └── [New Folder]/
```

### Collection Ranking Modes

| Mode | Description |
|------|-------------|
| **Relevance + Amount** | Count × 2 + existing folder bonus |
| **Count (Amount)** | Pure image count |
| **Existing / Popular** | Existing folders first, then by count |

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Enter` | Approve current classification |
| `Arrow Keys` | Navigate in preview modal |
| `+/-` | Zoom in/out in preview |
| `0` | Reset zoom/rotation |
| `Esc` | Close preview modal |

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `BLOB_READ_WRITE_TOKEN` | Yes | Vercel Blob token (auto-added by integration) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Yes | Google AI Studio API key for Gemini |

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Styling**: Tailwind CSS 4 + custom dark theme
- **AI**: Vercel AI SDK 5 + Google Gemini 2.5 Flash
- **Storage**: Vercel Blob (public access)
- **Validation**: Zod schemas
- **Icons**: Lucide React

## License

MIT License - feel free to use and modify.

## Credits

Built with [Vercel](https://vercel.com), [AI SDK](https://sdk.vercel.ai), [Gemini](https://ai.google.dev), and late-night coding sessions.