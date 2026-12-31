const PROJECT_FILTERS = [
    { id: 'ai', value: 'AI', label: 'AI' },
    { id: 'web', value: 'Web', label: 'Web' },
    { id: 'design', value: 'Design', label: 'Product Design' },
    { id: 'writing', value: 'Writing', label: 'Writing' },
    { id: 'strategy', value: 'Strategy', label: 'Strategy Consulting' },
    { id: 'finance', value: 'Finance', label: 'Finance' }
];

const PROJECTS = [
    {
        tags: ['Finance'],
        video: 'videos/f6.mp4',
        title: 'Computing the VaR for an equi-balanced portfolio composed by TSLA and GM assets',
        subtitle: 'Formulas implemented through Excel VBA (2024)'
    },
    {
        tags: ['Finance'],
        video: 'videos/f5.mp4',
        title: 'Monte Carlo and Multiple Step Euler-scheme simulation for pricing path-dependent options',
        subtitle: 'Formulas implemented through Excel VBA (2024)'
    },
    {
        tags: ['Finance'],
        image: 'images/greeks.png',
        alt: 'Greeks of an ATM Call Option',
        title: 'Computing the Greeks of an ATM Call option',
        subtitle: "Formulas implemented through Excel VBA, and compared the Greeks obtained with Refinitiv's ones (2024)"
    },
    {
        tags: ['Finance'],
        video: 'videos/f3.mp4',
        title: 'Comparing Black-Scholes and Leisen-Reimer model convergence rate',
        subtitle: 'Formulas implemented through Excel VBA (2024)'
    },
    {
        tags: ['Finance'],
        video: 'videos/f2.mp4',
        title: 'Computing the discount factor and the implicit dividend on GM’s call and put options',
        subtitle: 'Box-spread strategy and put-call parity formula for European options, obtained negative implied dividend value, and proved the non-optimality of the model (2024)'
    },
    {
        tags: ['Finance'],
        video: 'videos/f1.mp4',
        title: 'Pricing TSLA call options through a simple binomial model',
        subtitle: 'Built upon the historical market data, for 3-months and 6-months to maturity call options (2024)'
    },
    {
        tags: ['Design'],
        video: 'videos/cubbit.mp4',
        title: "Collaborative interface for Cubbit's web app",
        subtitle: 'Designed in Figma (2022)'
    },
    {
        tags: ['Design'],
        video: 'videos/blink.mp4',
        title: 'Check-out integrations for Blink (YC W21)',
        subtitle: 'Designed in Figma (2022)'
    },
    {
        tags: ['Design'],
        video: 'videos/destock.mp4',
        title: "Sketching DeStock's wireframe",
        subtitle: 'First UI/UX project in Figma (2021)'
    },
    {
        tags: ['Writing'],
        image: 'images/sf.png',
        alt: 'On venture capital and startup funding',
        title: '"On venture capital and startup funding" | Starting Finance',
        subtitle: 'Published an article on the best practices for fundraising (2021)'
    },
    {
        tags: ['Strategy'],
        image: 'images/hacking.gif',
        alt: 'Hacking The City',
        title: '"Hacking The City" | Tondo LAB',
        subtitle: 'Traceable and transparent supply chain for Esselunga (2021)'
    },
    {
        tags: ['Strategy'],
        video: 'videos/hacking1.mp4',
        title: 'Hackathon "Fondazione Università degli Studi di Padova" | Confcommercio',
        subtitle: 'Developed a digital platform concept to drive the digital transformation of Italian SMEs (2020)'
    }
];

function initThemeToggle() {
    const toggle = document.getElementById('theme-toggle');
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const syncToggleUI = () => {
        const isDark = document.documentElement.dataset.theme === 'dark';
        if (toggle) {
            toggle.setAttribute('aria-checked', String(isDark));
        }
    };

    const applyTheme = (theme, persist = false) => {
        document.documentElement.dataset.theme = theme;
        if (persist) {
            localStorage.setItem('theme', theme);
        }
        syncToggleUI();
        window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
    };

    syncToggleUI();

    if (toggle) {
        toggle.addEventListener('click', () => {
            const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            applyTheme(next, true);
        });
    }

    mediaQuery.addEventListener('change', (e) => {
        if (!localStorage.getItem('theme')) {
            applyTheme(e.matches ? 'dark' : 'light', false);
        }
    });
}

function initProjectsPage() {
    const filtersEl = document.getElementById('project-filters');
    const gridEl = document.getElementById('project-grid');
    if (!filtersEl || !gridEl) return;

    filtersEl.innerHTML = PROJECT_FILTERS.map(({ id, value, label }) => `
        <input type="checkbox" id="filter-${id}" value="${value}" class="project-filter">
        <label for="filter-${id}">${label}</label>
    `).join('');

    const cards = PROJECTS.map((project) => {
        const card = document.createElement('article');
        card.className = 'project-card';
        card.dataset.tags = project.tags.join(',');

        const mediaMarkup = project.video
            ? `<video class="hover-video" muted loop playsinline preload="metadata"><source src="${project.video}" type="video/mp4"></video>`
            : `<img src="${project.image}" alt="${project.alt || project.title}" loading="lazy">`;

        card.innerHTML = `
            <div class="media-container">${mediaMarkup}</div>
            <div class="project-info">
                <h3></h3>
                <p></p>
            </div>
        `;
        card.querySelector('h3').textContent = project.title;
        card.querySelector('p').textContent = project.subtitle;
        gridEl.appendChild(card);
        return { card, tags: project.tags };
    });

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(({ target, isIntersecting }) => {
            if (isIntersecting) {
                target.play().catch(() => {});
            } else {
                target.pause();
            }
        });
    }, { threshold: 0.1 });

    gridEl.querySelectorAll('.hover-video').forEach((video) => observer.observe(video));

    const checkboxes = Array.from(filtersEl.querySelectorAll('.project-filter'));
    const filterProjects = () => {
        const selected = checkboxes.filter((cb) => cb.checked).map((cb) => cb.value);
        cards.forEach(({ card, tags }) => {
            const visible = selected.length === 0 || selected.some((tag) => tags.includes(tag));
            card.hidden = !visible;
            if (!visible) {
                const video = card.querySelector('video');
                if (video) video.pause();
            }
        });
    };

    checkboxes.forEach((cb) => cb.addEventListener('change', filterProjects));
}

document.addEventListener('DOMContentLoaded', () => {
    initThemeToggle();
    initProjectsPage();
});
