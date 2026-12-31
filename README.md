# My Portfolio Website

Built a clean, minimalist portfolio website showcasing research, projects, and professional experience.

From scratch using vanilla HTML, CSS, and JavaScript.

## Overview

This portfolio features:
- **Responsive design** that works across desktop and mobile devices
- **System-aligned dark & light mode** with manual toggle and persistent preference
- **Interactive Notes Graph** connecting research papers, PDFs, and Markdown reading notes (read-only explorer for visitors, GitHub-synced workspace for owner)
- **Project filtering system** to browse projects by category (AI, Web, Design, Writing, Strategy, Finance)
- **Smooth animations** including grayscale-to-color transitions and subtle zoom effects
- **Performance optimized** with lazy-loading videos and zero external JS dependencies

## Structure

```
my-portfolio/
├── index.html          # Home page with bio, research, work, and skills
├── projects.html       # Projects showcase with category filtering
├── notes.html          # Interactive research notes & papers graph
├── styles.css          # Theme tokens, layout, and component styling
├── script.js           # Theme toggle controller and data-driven projects grid
├── notes.js            # Force-directed graph engine, Markdown reader, and GitHub sync
├── data/
│   └── notes.json      # Graph nodes (papers & notes), collections, and links
├── papers/             # Uploaded paper PDFs
├── images/             # Static images and logos
├── videos/             # Project demonstration videos
├── README.md           
└── LICENSE             # MIT License
```

## Features

### Interactive Elements
- **Smart video playback**: Videos only play when visible in viewport to save bandwidth
- **Project filtering**: Real-time filtering with custom-styled checkboxes
- **Hover effects**: Grayscale images/videos transform to color on hover with subtle zoom

### Design Philosophy
- **Typography-first**: Clean typography using Nunito Sans for readability
- **Minimal color palette**: Black text on white with violet (#6C63FF) accents
- **Content-focused**: No unnecessary decorations or distractions

## Technical Details

### CSS Features
- CSS Grid for responsive project layout
- Custom checkbox styling
- Smooth transitions and transforms
- Google Fonts integration

### JavaScript Features
- Intersection Observer API for video lazy-loading
- Event delegation for efficient filtering
- Smooth scroll navigation

### Performance
- No external JavaScript libraries or frameworks
- Optimized video formats (MP4)
- Minimal HTTP requests

## Local Development

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/my-portfolio.git
   ```

2. Open `index.html` in your browser or use a local server:
   ```bash
   python -m http.server 8000
   ```

3. Navigate to `http://localhost:8000`

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## License

MIT License - see LICENSE file for details