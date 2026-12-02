// Theme: an explicit choice is stored; otherwise the system preference applies (see the inline head script).
const themeToggle = document.querySelector('.theme-toggle');

if (themeToggle) {
  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const currentTheme = () => root.dataset.theme || (systemDark.matches ? 'dark' : 'light');
  // The media-scoped tag (ink, for the mobile header) stays fixed; only the default follows the theme.
  const themeColor = document.querySelector('meta[name="theme-color"]:not([media])');
  const sync = () => {
    const dark = currentTheme() === 'dark';
    themeToggle.setAttribute('aria-pressed', String(dark));
    themeColor?.setAttribute('content', dark ? '#8e0b0b' : '#df0000');
  };

  themeToggle.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {}
    sync();
  });

  systemDark.addEventListener('change', sync);
  sync();
}

// Mobile navigation
const navToggle = document.querySelector('.nav-toggle');
const navList = document.getElementById('primary-nav');

if (navToggle && navList) {
  const setOpen = (open) => {
    navToggle.setAttribute('aria-expanded', String(open));
    navList.classList.toggle('is-open', open);
  };

  navToggle.addEventListener('click', () => {
    setOpen(navToggle.getAttribute('aria-expanded') !== 'true');
  });

  navList.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      navToggle.focus();
    }
  });
}

// Release spotlight. The cover sharpens once loaded (instantly with reduced motion; see styles), and the
// countdown follows the visitor's own date, the way streaming services release at local midnight.
// The build renders the state for its own date, so this keeps the page right without a rebuild.
const spotlight = document.querySelector('[data-spotlight]');

if (spotlight) {
  const cover = spotlight.querySelector('[data-spotlight-cover]');
  const img = cover?.querySelector('img');
  if (img) {
    const loaded = () => cover.classList.add('is-loaded');
    if (img.complete) loaded();
    else {
      img.addEventListener('load', loaded, { once: true });
      img.addEventListener('error', loaded, { once: true });
    }
  }

  const [y, m, d] = spotlight.dataset.releaseDate.split('-').map(Number);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  // Rounded so a daylight-saving change in between doesn't knock a day off.
  const days = Math.round((new Date(y, m - 1, d) - todayStart) / 864e5);

  const dots = spotlight.querySelector('[data-countdown-dots]');
  const text = spotlight.querySelector('[data-countdown-text]');
  const label = spotlight.querySelector('[data-cta-label]');

  if (days > 0) {
    dots.hidden = false;
    dots.querySelectorAll('.dot-grid__dot').forEach((dot, i) => dot.classList.toggle('is-lit', i < days));
    text.textContent = days === 1 ? '1 day to go' : `${days} days to go`;
    label.textContent = 'Pre-save';
  } else {
    dots.hidden = true;
    text.textContent = 'Out now';
    label.textContent = 'Listen now';
  }
}

// Click-to-load YouTube embeds. Without JS the trigger is a plain link to YouTube.
document.querySelectorAll('.video[data-youtube-id]').forEach((video) => {
  const trigger = video.querySelector('.video__trigger');
  if (!trigger) return;

  trigger.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1) return;
    event.preventDefault();

    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.dataset.youtubeId)}?autoplay=1&rel=0`;
    iframe.title = video.dataset.title || 'YouTube video player';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allowFullscreen = true;

    trigger.replaceWith(iframe);
    video.classList.add('is-playing');
    iframe.focus();
  });
});

// Contact form → Formspree. Without JS the form posts directly and Formspree shows its own confirmation.
const form = document.querySelector('[data-contact-form]');

if (form) {
  const status = form.querySelector('[data-form-status]');
  const submit = form.querySelector('button[type="submit"]');
  const submitLabel = submit.textContent;

  const setStatus = (message, state) => {
    status.textContent = message;
    status.dataset.state = state;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    submit.disabled = true;
    submit.textContent = 'Sending…';
    form.setAttribute('aria-busy', 'true');
    setStatus('', '');

    try {
      const fields = new FormData(form);
      const response = await fetch(form.action, {
        method: 'POST',
        body: fields,
        headers: { Accept: 'application/json' },
      });

      if (response.ok) {
        // Count the sent message in Google Analytics. Only the inquiry type goes with it,
        // never the name, email or message.
        window.gtag?.('event', 'generate_lead', { inquiry_type: String(fields.get('inquiry_type') || 'unknown') });
        form.reset();
        setStatus('Thanks — your message has been sent.', 'success');
      } else {
        const data = await response.json().catch(() => ({}));
        const detail = Array.isArray(data.errors) ? data.errors.map((e) => e.message).join(' ') : '';
        setStatus(detail || 'Something went wrong sending your message. Please try again.', 'error');
      }
    } catch {
      setStatus('Your message could not be sent. Check your connection and try again.', 'error');
    } finally {
      submit.disabled = false;
      submit.textContent = submitLabel;
      form.removeAttribute('aria-busy');
    }
  });
}

// Cookie choice. Google Analytics loads only after "Allow" (window.loadAnalytics, in the page
// head). The choice is kept in this browser; Cookie settings (footer, /privacy/) reopens it.
const consent = document.querySelector('[data-consent]');

if (consent) {
  const key = 'analytics-consent';
  const saved = () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const statusText = document.querySelector('[data-consent-status]');
  const showStatus = () => {
    if (!statusText) return;
    const choice = saved();
    statusText.textContent =
      choice === 'granted' ? 'Visit statistics are on in this browser.' : choice === 'denied' ? 'Visit statistics are off in this browser.' : 'You haven’t chosen yet, so nothing is tracked.';
  };

  // Google Analytics' own cookies (_ga, _ga_<id>), removed when someone switches it off.
  const clearAnalyticsCookies = () => {
    const names = document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((n) => n === '_ga' || n.startsWith('_ga_'));
    const host = location.hostname.replace(/^www\./, '');
    for (const name of names) {
      for (const domain of ['', `; domain=${host}`, `; domain=.${host}`]) document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
    }
  };

  const choose = (choice) => {
    try {
      localStorage.setItem(key, choice);
    } catch {}
    if (choice === 'granted') {
      window.loadAnalytics?.();
    } else {
      window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
      clearAnalyticsCookies();
    }
    consent.hidden = true;
    showStatus();
  };

  consent.querySelectorAll('[data-consent-choice]').forEach((button) => {
    button.addEventListener('click', () => choose(button.dataset.consentChoice));
  });

  // Reopened on purpose: move focus into the banner so keyboard users land on the choice.
  document.querySelectorAll('[data-consent-open]').forEach((button) => {
    button.addEventListener('click', () => {
      consent.hidden = false;
      consent.querySelector('[data-consent-choice]').focus();
    });
  });

  if (!saved()) consent.hidden = false;
  showStatus();
}
