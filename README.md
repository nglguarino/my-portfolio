# My Portfolio Website

Built a clean, minimalist portfolio website showcasing research, projects, and professional experience.

From scratch using vanilla HTML, CSS, and JavaScript.

## Overview

This portfolio features:
- **Responsive design** that works across desktop and mobile devices
- **Project filtering system** to browse projects by category (AI, Web, Design, Writing, Strategy, Finance)
- **Smooth animations** including grayscale-to-color transitions and subtle zoom effects
- **Performance optimized** with lazy-loading videos and minimal dependencies

## Structure

```
my-portfolio/
├── index.html          # Home page with bio, research, and skills
├── projects.html       # Projects showcase with filtering
├── styles.css          # All styling and animations
├── script.js           # Interactive features and filtering logic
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