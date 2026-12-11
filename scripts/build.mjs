// Generates the static pages from data/content.mjs. No dependencies; run with `npm run build:html`.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  site,
  listenLinks,
  followLinks,
  releases,
  spotlightReleaseId,
  featuredReleaseIds,
  features,
  residencies,
  appearances,
} from '../data/content.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const placeholders = JSON.parse(await readFile(join(root, 'data/image-placeholders.json'), 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const year = today.slice(0, 4);

// ---------- helpers ----------

const esc = (value = '') =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const html = (strings, ...values) =>
  strings.reduce((out, str, i) => {
    const value = values[i - 1];
    return out + (Array.isArray(value) ? value.join('') : value ?? '') + str;
  });

const formatDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d || 1));
  const options = d
    ? { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
    : { month: 'long', year: 'numeric', timeZone: 'UTC' };
  return date.toLocaleDateString('en-US', options);
};

const formatMonth = (iso) => {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};

const time = (iso) => html`<time datetime="${iso}">${formatDate(iso)}</time>`;

const ext = (url, label, className = 'text-link', context = '') =>
  html`<a class="${className}" href="${esc(url)}" target="_blank" rel="noopener">${label}${context ? html`<span class="visually-hidden">: ${esc(context)}</span>` : ''}<span class="visually-hidden"> (opens in a new tab)</span></a>`;

const arrow = html`<span aria-hidden="true"> ↗</span>`;

// Escaped title with any trailing parenthetical set in italics: "Too Good <em>(Like Way)</em>".
const releaseTitle = (title) => esc(title).replace(/\(([^)]+)\)$/, '<em>($1)</em>');

const youtubeWatchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
const youtubeThumb = (id) => `https://i.ytimg.com/vi/${id}/sddefault.jpg`;

const releaseById = Object.fromEntries(releases.map((r) => [r.id, r]));

const spotlight = spotlightReleaseId && releaseById[spotlightReleaseId];
if (spotlightReleaseId && !spotlight) throw new Error(`spotlightReleaseId references unknown release "${spotlightReleaseId}"`);
if (spotlight && !placeholders[spotlight.id]) throw new Error(`No placeholder for "${spotlight.id}"; run \`npm run build:images\``);
const spotlightPath = spotlight ? `/${spotlight.id}/` : '';

const isUnreleased = (release) => release.releaseDate > today;

const platformFields = [
  ['appleMusicUrl', 'Apple Music'],
  ['youtubeUrl', 'YouTube'],
  ['youtubeMusicUrl', 'YouTube Music'],
  ['bandcampUrl', 'Bandcamp'],
  ['soundcloudUrl', 'SoundCloud'],
];

const isUpcoming = (appearance) => appearance.date > today;

const appearanceHeading = (a) => (a.title.includes(a.venue) ? a.title : `${a.title} — ${a.venue}`);

// Display version of the heading with an italic "at": "Open Decks Night <em>at</em> Kingdom".
const appearanceTitle = (a) =>
  a.title.includes(a.venue)
    ? esc(a.title).replace(' at ', ' <em>at</em> ')
    : html`${esc(a.title)} <em>at</em> ${esc(a.venue)}`;

// "Just In Your Mind" → "just - in - your - mind"
const spokenName = site.pronunciation.toLowerCase().split(/\s+/).join(' - ');

// ---------- components ----------

const faviconPath = (await readFile(join(root, 'favicon.svg'), 'utf8')).match(/<path[^>]*\sd="([^"]+)"/)[1];
const maskMark = html`<svg class="mask-mark" viewBox="-11.5 0 1115 1115" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="${faviconPath}"/></svg>`;

const navItems = [
  ['Music', '/#music'],
  ['Live', '/#live'],
  ['About', '/#about'],
  ['Contact', '/#contact'],
];

// The homepage hero carries the full wordmark, so its header shows the mask alone.
const siteHeader = ({ wordmark = true } = {}) => html`
  <header class="site-header">
    <div class="container site-header__inner">
      <a class="wordmark" href="/" aria-label="JSTNURMIND — home">${maskMark}${wordmark ? html`<span aria-hidden="true">JSTNURMIND</span>` : ''}</a>
      <div class="site-header__actions">
      <nav class="site-nav" aria-label="Primary">
        <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-nav">
          <span class="nav-toggle__bars" aria-hidden="true"></span><span class="nav-toggle__label">Menu</span>
        </button>
        <ul class="nav-list" id="primary-nav">
          ${navItems.map(([label, href]) => html`<li><a href="${href}">${label}</a></li>`)}
        </ul>
      </nav>
      <button class="icon-button theme-toggle" type="button" aria-pressed="false" aria-label="Dark theme" title="Toggle dark theme">
        <svg class="icon-moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20.5 14.4A8.5 8.5 0 0 1 9.6 3.5a8.5 8.5 0 1 0 10.9 10.9z"/></svg>
        <svg class="icon-sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/></svg>
      </button>
      </div>
    </div>
  </header>`;

// Section heading row: display title plus an optional "more" link on the right.
const sectionHead = ({ id, title, more }) => html`
  <div class="section-head">
    <h2 class="section-title" id="${id}-title">${title}</h2>
    ${more ? html`<a class="more-link" href="${more.href}">${more.label} <span aria-hidden="true">→</span></a>` : ''}
  </div>`;

const hero = () => html`
  <section class="hero" aria-labelledby="hero-title">
    <div class="container hero__inner">
      <h1 class="hero__title" id="hero-title">JSTNURMIND</h1>
      <figure class="hero__media">
        <img src="${site.portrait.src}" width="${site.portrait.width}" height="${site.portrait.height}"
          alt="${esc(site.portrait.alt)}" fetchpriority="high" decoding="async">
      </figure>
      <div class="hero__text">
        <p class="pronunciation"><span class="pronunciation__label">Pronunciation</span> <span class="pronunciation__value">${esc(spokenName)}</span></p>
        <p class="hero__lede">${esc(site.description)}</p>
        <div class="hero__actions">
          ${ext(listenLinks[0].url, 'Listen on Spotify', 'button button--primary')}
          <a class="button button--outline hero__secondary" href="#music">Selected music <span aria-hidden="true">↓</span></a>
        </div>
      </div>
    </div>
  </section>`;

// Decorative and duplicated for a seamless loop, so hidden from assistive tech; the genres are in the page metadata.
// The track slides by exactly one run, so each run must be wider than the viewport or a gap opens at the end of
// every cycle. Three passes of the genres (~3300px at desktop size) covers screens up to that width.
const genreBanner = () => {
  const passes = Array.from({ length: 3 }, () => site.bannerGenres).flat();
  const run = html`<span class="marquee__run">${passes.map((g) => html`${esc(g)} <span class="marquee__sep">×</span> `)}</span>`;
  return html`
  <div class="marquee" aria-hidden="true">
    <div class="marquee__track">${run}${run}</div>
  </div>`;
};

// variant: 'lead' and 'row' on the homepage, 'grid' on /music/.
const releaseCard = (release, { variant = 'grid', headingTag = 'h3' } = {}) => {
  const primaryUrl = release.spotifyUrl || release.smartLinkUrl;
  const newTabNote = release.spotifyUrl ? ' (opens Spotify in a new tab)' : ' (opens in a new tab)';
  const links = [
    ...(release.spotifyUrl ? [ext(release.spotifyUrl, html`Spotify${arrow}`, 'release__primary', release.title)] : []),
    ...(variant === 'grid'
      ? release.smartLinkUrl
        ? [ext(release.smartLinkUrl, release.spotifyUrl ? 'Other platforms' : isUnreleased(release) ? 'Pre-save' : 'Listen now', '', release.title)]
        : []
      : platformFields.filter(([key]) => release[key]).map(([key, label]) => ext(release[key], label, '', release.title))),
  ];

  return html`
    <article class="release release--${variant}">
      <a class="release__art" href="${esc(primaryUrl)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">
        <img src="${release.artwork}" width="800" height="800" alt="" ${variant === 'lead' ? '' : 'loading="lazy"'} decoding="async">
      </a>
      <div class="release__body">
        ${release.releaseDate ? html`<p class="release__date">${time(release.releaseDate)}</p>` : ''}
        <${headingTag} class="release__title"><a href="${esc(primaryUrl)}" target="_blank" rel="noopener">${releaseTitle(release.title)}<span class="visually-hidden">${newTabNote}</span></a></${headingTag}>
        ${links.length ? html`<ul class="release__links">${links.map((l) => html`<li>${l}</li>`)}</ul>` : ''}
      </div>
    </article>`;
};

// Whole days from the build date to an ISO date; index.js redoes this with the visitor's own date.
const daysUntil = (iso) => Math.round((Date.parse(iso) - Date.parse(today)) / 864e5);

const countdownText = (days) => (days > 1 ? `${days} days to go` : days === 1 ? '1 day to go' : 'Out now');

// One dot per remaining day, so countdowns longer than this start with every dot lit.
const countdownDots = 16;

// Upcoming-release spotlight: the cover in a nested rounded frame over a blurred copy of itself, a dot-grid
// countdown and the pre-save link. Rendered for the build date; index.js switches the countdown to
// "Out now" and the button to "Listen now" on release day, so the page needn't be rebuilt for it.
// The same smart link backs the button before and after release; swap it in the data if it needs to change.
const spotlightSection = ({ headingTag = 'h2', priority = false, more } = {}) => {
  const r = spotlight;
  const { base, widths, alt } = r.cover;
  const days = daysUntil(r.releaseDate);
  const out = days <= 0;
  const srcset = (type) => widths.map((w) => `${base}-${w}.${type} ${w}w`).join(', ');
  const sizes = '(min-width: 48rem) 30rem, calc(100vw - 2.5rem)';
  return html`
  <section class="spotlight" style="--placeholder: url(${placeholders[r.id]})" aria-labelledby="spotlight-title" data-spotlight data-release-date="${r.releaseDate}">
    <div class="spotlight__backdrop" aria-hidden="true"></div>
    <div class="container spotlight__inner">
      <div class="spotlight__frame">
        <picture class="spotlight__cover" data-spotlight-cover>
          <source type="image/avif" srcset="${srcset('avif')}" sizes="${sizes}">
          <source type="image/webp" srcset="${srcset('webp')}" sizes="${sizes}">
          <img src="${base}-800.webp" width="${widths.at(-1)}" height="${widths.at(-1)}" alt="${esc(alt)}"
            ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
        </picture>
      </div>
      <div class="spotlight__text">
        <p class="spotlight__kicker">New release</p>
        <${headingTag} class="spotlight__title" id="spotlight-title">${releaseTitle(r.title)}</${headingTag}>
        <p class="spotlight__artist">${esc(site.name)}</p>
        <p class="spotlight__date">${time(r.releaseDate)}</p>
        <div class="spotlight__countdown">
          <span class="dot-grid" data-countdown-dots aria-hidden="true"${out ? ' hidden' : ''}>${Array.from(
            { length: countdownDots },
            (_, i) => html`<span class="dot-grid__dot${i < days ? ' is-lit' : ''}"></span>`,
          )}</span>
          <p class="spotlight__status" data-countdown-text>${countdownText(days)}</p>
        </div>
        <div class="spotlight__actions">
          ${ext(r.smartLinkUrl, html`<span data-cta-label>${out ? 'Listen now' : 'Pre-save'}</span>`, 'button spotlight__cta', r.title)}
          ${more ? html`<a class="more-link" href="${more.href}">${more.label} <span aria-hidden="true">→</span></a>` : ''}
        </div>
      </div>
    </div>
    <div class="spotlight__grain" aria-hidden="true"></div>
  </section>`;
};

// One row of a listing: date or label, display title, optional trailing link.
const listRow = ({ label, title, link = '', headingTag = 'h3' }) => html`
  <li class="list-row">
    <p class="list-row__label">${label}</p>
    <${headingTag} class="list-row__title">${title}</${headingTag}>
    <div class="list-row__link">${link}</div>
  </li>`;

// Label logo (linking to the channel), then the featured track and a link to the feature video.
const featureCard = (f) => html`
  <li class="feature">
    <a class="feature__logo" href="${esc(f.channelUrl)}" target="_blank" rel="noopener">
      ${f.logo
        ? html`<img class="${f.logo.mono ? 'feature__logo-img feature__logo-img--mono' : 'feature__logo-img'}" src="${f.logo.src}" width="${f.logo.width}" height="${f.logo.height}" alt="${esc(f.channel)}" loading="lazy" decoding="async">`
        : html`<span class="feature__logo-text">${esc(f.channel)}</span>`}
      <span class="visually-hidden"> on YouTube (opens in a new tab)</span>
    </a>
    <h4 class="feature__title">${releaseTitle(f.title)}</h4>
    <p class="feature__link">${ext(youtubeWatchUrl(f.youtubeId), html`Watch the feature${arrow}`, '', `${f.title} on ${f.channel}`)}</p>
  </li>`;

const selectedReleases = () => {
  const [lead, ...rest] = featuredReleaseIds.map((id) => {
    const release = releaseById[id];
    if (!release) throw new Error(`featuredReleaseIds references unknown release "${id}"`);
    return release;
  });
  return html`
  <section class="section" id="music" aria-labelledby="music-title">
    <div class="container">
      ${sectionHead({ id: 'music', title: 'Selected <em>music</em>', more: { href: '/music/', label: `All ${releases.length} releases` } })}
      <div class="featured-releases">
        ${releaseCard(lead, { variant: 'lead' })}
        <div class="featured-releases__side">${rest.map((r) => releaseCard(r, { variant: 'row' }))}</div>
      </div>
      ${features.length
        ? html`
      <div class="subsection">
        <h3 class="subsection-label">Featured on</h3>
        <ul class="features">${features.map(featureCard)}</ul>
      </div>`
        : ''}
    </div>
  </section>`;
};

const appearanceRow = (a, { headingTag = 'h3' } = {}) => {
  const heading = appearanceHeading(a);
  const link = a.youtubeId
    ? ext(youtubeWatchUrl(a.youtubeId), html`Watch${arrow}`, '', heading)
    : a.ticketUrl
      ? ext(a.ticketUrl, html`Tickets${arrow}`, '', heading)
      : '';
  return listRow({
    label: html`${isUpcoming(a) ? 'Upcoming · ' : ''}${time(a.date)}`,
    title: appearanceTitle(a),
    link,
    headingTag,
  });
};

const residencyRow = (r) =>
  listRow({
    label: `${r.episodes[0].date.slice(0, 4)} · ${esc(r.season.replace('Season ', 'S'))}`,
    title: html`${esc(r.name)} <em>— ${esc(r.station.replace(/ Radio$/, ''))} residency</em>`,
    link: ext(r.playlistUrl, html`Season${arrow}`, '', `${r.name}, ${r.station} ${r.season}`),
  });

const liveSection = () => {
  const upcoming = appearances.filter(isUpcoming).reverse();
  const recent = appearances.filter((a) => !isUpcoming(a)).slice(0, 4);
  const posterSet = appearances.find((a) => a.poster);
  return html`
  <section class="section section--ruled" id="live" aria-labelledby="live-title">
    <div class="container">
      ${sectionHead({ id: 'live', title: 'Live <em>&amp;</em> on air', more: { href: '/live/', label: 'Full archive' } })}
      <div class="live">
        <ul class="list live__list">
          ${upcoming.map((a) => appearanceRow(a))}
          ${recent.map((a) => appearanceRow(a))}
          ${residencies.map(residencyRow)}
        </ul>
        ${posterSet
          ? html`
        <figure class="live__poster">
          <img src="${posterSet.poster.src}" width="${posterSet.poster.width}" height="${posterSet.poster.height}" alt="${esc(posterSet.poster.alt)}" loading="lazy" decoding="async">
          <figcaption>${esc(posterSet.venue)} — ${formatMonth(posterSet.date)}</figcaption>
        </figure>`
          : ''}
      </div>
    </div>
  </section>`;
};

const about = () => html`
  <section class="section section--ruled about" id="about" aria-labelledby="about-title">
    <div class="container about__inner">
      <figure class="about__media">
        <img src="${site.maskImage.src}" width="${site.maskImage.width}" height="${site.maskImage.height}"
          alt="${esc(site.maskImage.alt)}" loading="lazy" decoding="async">
      </figure>
      <div class="about__text">
        <h2 class="subsection-label" id="about-title">About<span class="visually-hidden"> JSTNURMIND</span></h2>
        <p class="about__quote">${esc(site.pullQuote)}</p>
        <p class="body-large">${esc(site.bio[0])}</p>
        <dl class="facts">
          <div><dt>From</dt><dd>New York City</dd></div>
          <div><dt>Based in</dt><dd>${esc(site.location.city)}, Texas</dd></div>
          <div><dt>Practice</dt><dd>Producer / DJ</dd></div>
        </dl>
      </div>
    </div>
  </section>`;

const contact = () => html`
  <section class="section section--ruled" id="contact" aria-labelledby="contact-title">
    <div class="container contact">
      <div class="contact__intro">
        <h2 class="section-title" id="contact-title">Contact</h2>
        <p class="body-large">For bookings, collaborations, features, and other inquiries.</p>
      </div>
      <form class="contact-form" action="${site.contact.formspreeEndpoint}" method="POST" data-contact-form>
        <input type="hidden" name="_subject" value="New inquiry from jstnurmind.com">
        <div class="field">
          <label for="contact-name">Name</label>
          <input id="contact-name" name="name" type="text" autocomplete="name" required maxlength="120">
        </div>
        <div class="field">
          <label for="contact-email">Email</label>
          <input id="contact-email" name="email" type="email" autocomplete="email" required maxlength="200">
        </div>
        <div class="field field--full">
          <label for="contact-type">Inquiry type</label>
          <select id="contact-type" name="inquiry_type" required>
            <option value="" disabled selected>Select one</option>
            ${site.contact.inquiryTypes.map((t) => html`<option>${esc(t)}</option>`)}
          </select>
        </div>
        <div class="field field--full">
          <label for="contact-message">Message</label>
          <textarea id="contact-message" name="message" rows="6" required maxlength="5000"></textarea>
        </div>
        <div class="field--trap" aria-hidden="true">
          <label for="contact-gotcha">Leave this field empty</label>
          <input id="contact-gotcha" type="text" name="_gotcha" tabindex="-1" autocomplete="off">
        </div>
        <div class="contact-form__footer field--full">
          <button class="button button--primary" type="submit">Send message</button>
          <p class="form-status" role="status" aria-live="polite" data-form-status></p>
        </div>
      </form>
    </div>
  </section>`;

const siteFooter = () => html`
  <footer class="site-footer">
    <div class="container site-footer__inner">
      <a class="site-footer__wordmark" href="/">JSTNURMIND</a>
      <nav aria-label="Listen and follow">
        <ul class="footer-links">${[...listenLinks, ...followLinks].map((l) => html`<li>${ext(l.url, esc(l.label), 'footer-link')}</li>`)}</ul>
      </nav>
      <nav aria-label="Site">
        <ul class="footer-links footer-links--site">
          <li><a class="footer-link" href="/music/">All releases</a></li>
          <li><a class="footer-link" href="/live/">Live &amp; radio archive</a></li>
          <li><a class="footer-link" href="/#contact">Contact</a></li>
          <li><a class="footer-link" href="/privacy/">Privacy</a></li>
          <li><button class="footer-link footer-link--button" type="button" data-consent-open>Cookie settings</button></li>
        </ul>
      </nav>
      <p class="site-footer__legal">© ${year} JSTNURMIND · New York roots, based in Austin, TX</p>
    </div>
  </footer>`;

// ---------- structured data ----------

const artistNode = () => ({
  '@type': ['Person', 'MusicGroup'],
  '@id': `${site.url}/#artist`,
  name: site.name,
  alternateName: site.alternateNames,
  description: site.description,
  image: site.url + site.portrait.src,
  genre: site.genres,
  foundingLocation: { '@type': 'Place', name: site.origin },
  address: { '@type': 'PostalAddress', addressLocality: site.location.city, addressRegion: site.location.region },
  url: site.url,
  sameAs: [...listenLinks, ...followLinks].map((l) => l.url),
});

const albumNode = (r) => ({
  '@type': 'MusicAlbum',
  name: r.title,
  datePublished: r.releaseDate,
  url: r.spotifyUrl || r.smartLinkUrl,
  sameAs: platformFields.map(([key]) => r[key]).filter(Boolean),
  image: site.url + r.artwork,
  byArtist: { '@id': `${site.url}/#artist` },
});

const albumNodes = () => releases.map(albumNode);

const eventNodes = () =>
  appearances.map((a) => ({
    '@type': 'MusicEvent',
    name: `JSTNURMIND — ${appearanceHeading(a)}`,
    startDate: a.date,
    eventStatus: 'https://schema.org/EventScheduled',
    location: {
      '@type': 'Place',
      name: a.venue,
      address: { '@type': 'PostalAddress', addressLocality: site.location.city, addressRegion: site.location.region },
    },
    ...(a.youtubeId ? { url: youtubeWatchUrl(a.youtubeId) } : {}),
    ...(a.poster ? { image: site.url + a.poster.src } : {}),
    performer: { '@id': `${site.url}/#artist` },
  }));

const residencyNodes = () =>
  residencies.map((r) => ({
    '@type': 'CreativeWorkSeries',
    name: `${r.name} — ${r.station} ${r.season}`,
    url: r.playlistUrl,
    startDate: r.episodes.at(-1).date,
    endDate: r.episodes[0].date,
    creator: { '@id': `${site.url}/#artist` },
  }));

const jsonLd = (graph) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2)}</script>`;

// Asks before Google Analytics runs. Hidden until index.js finds no saved choice (or the visitor
// opens Cookie settings); without JavaScript it never shows, and Analytics never loads either.
const consentBanner = html`
  <section class="consent" role="region" aria-labelledby="consent-title" data-consent hidden>
    <div class="container consent__inner">
      <div class="consent__text">
        <h2 class="consent__title" id="consent-title">Can I count your visit?</h2>
        <p>If you allow it, Google Analytics counts visits and which music links get clicked, using cookies. Nothing is tracked unless you say yes. <a class="consent__link" href="/privacy/">Privacy</a></p>
      </div>
      <div class="consent__actions">
        <button class="button consent__allow" type="button" data-consent-choice="granted">Allow</button>
        <button class="button consent__decline" type="button" data-consent-choice="denied">No thanks</button>
      </div>
    </div>
  </section>`;

// ---------- layout ----------

// Square share image for most platforms; X uses the 16:9 `wide` one.
const defaultShare = {
  image: site.shareImage.square,
  width: site.shareImage.squareSize,
  height: site.shareImage.squareSize,
  wide: site.shareImage.wide,
  alt: 'JSTNURMIND in the red faceted mask',
};

const layout = ({ path, title, description, body, graph, preloadImage, headerWordmark = true, share = defaultShare }) => {
  const url = site.url + path;
  return html`<!DOCTYPE html>
<!-- Generated by scripts/build.mjs from data/content.mjs. Edit those files, not this one. -->
<html lang="en">

<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <!-- Google Analytics (GA4 property G-NC100BPMWZ, served through container GTM-P242WMBS) loads
       only after a visitor picks Allow in the cookie banner (index.js). Until then no Google script
       runs and no cookie is set. Ad storage stays denied either way. -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    window.loadAnalytics = function () {
      if (window.analyticsLoaded) return;
      window.analyticsLoaded = true;
      gtag('consent', 'update', { analytics_storage: 'granted' });
      gtag('js', new Date());
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-P242WMBS';
      document.head.appendChild(s);
    };
    try { if (localStorage.getItem('analytics-consent') === 'granted') window.loadAnalytics(); } catch (e) {}
  </script>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#101010" media="(max-width: 47.99rem)">
  <meta name="theme-color" content="#df0000">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="JSTNURMIND">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${site.url}${share.image}">
  <meta property="og:image:width" content="${share.width}">
  <meta property="og:image:height" content="${share.height}">
  <meta property="og:image:alt" content="${esc(share.alt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@jstnurmind">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${site.url}${share.wide}">
  <meta name="twitter:image:alt" content="${esc(share.alt)}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="preload" as="font" type="font/ttf" href="/assets/fonts/Instrument_Serif/InstrumentSerif-Regular.ttf" crossorigin>
  ${preloadImage ? html`<link rel="preload" as="image" href="${preloadImage}" fetchpriority="high">` : ''}
  <script>(()=>{const d=document.documentElement;d.classList.add('js');let t;try{t=localStorage.getItem('theme')}catch(e){}if(t==='dark'||t==='light')d.dataset.theme=t})()</script>
  <link rel="stylesheet" href="/styles.css">
  <script defer src="/index.js"></script>
  ${jsonLd(graph)}
</head>

<body>
  <a class="skip-link" href="#main">Skip to content</a>
  ${siteHeader({ wordmark: headerWordmark })}
  <main id="main">
    ${body}
  </main>
  ${siteFooter()}
  ${consentBanner}
</body>

</html>
`;
};

// ---------- pages ----------

const homePage = () =>
  layout({
    path: '/',
    title: 'JSTNURMIND | Electronic Music Producer & DJ | Austin, TX',
    description:
      'Discover JSTNURMIND, a masked electronic music producer and DJ from New York City, based in Austin, Texas. Explore music, live sets, and releases.',
    preloadImage: site.portrait.src,
    headerWordmark: false,
    graph: [
      { '@type': 'WebSite', '@id': `${site.url}/#website`, url: `${site.url}/`, name: site.name },
      artistNode(),
      ...albumNodes(),
      ...eventNodes(),
      ...residencyNodes(),
    ],
    body: [
      hero(),
      genreBanner(),
      spotlight ? spotlightSection({ more: { href: spotlightPath, label: 'Release page' } }) : '',
      selectedReleases(),
      liveSection(),
      about(),
      contact(),
    ].join(''),
  });

const spotlightPage = () =>
  layout({
    path: spotlightPath,
    title: `${spotlight.title} | JSTNURMIND`,
    description: isUnreleased(spotlight)
      ? `${spotlight.title}, the new release from JSTNURMIND, out ${formatDate(spotlight.releaseDate)}. Pre-save it now.`
      : `${spotlight.title}, the new release from JSTNURMIND. Out now on all platforms.`,
    share: {
      image: spotlight.shareImage.src,
      width: 1200,
      height: 630,
      wide: spotlight.shareImage.src,
      alt: spotlight.shareImage.alt,
    },
    graph: [artistNode(), albumNode(spotlight)],
    body: spotlightSection({ headingTag: 'h1', priority: true, more: { href: '/music/', label: 'All releases' } }),
  });

const pageIntro = ({ title, intro }) => html`
  <section class="page-intro">
    <div class="container">
      <h1 class="section-title">${title}</h1>
      ${intro ? html`<p class="body-large">${esc(intro)}</p>` : ''}
    </div>
  </section>`;

const videoEmbed = ({ youtubeId, title }) => html`
  <div class="video" data-youtube-id="${esc(youtubeId)}" data-title="${esc(title)}">
    <a class="video__trigger" href="${youtubeWatchUrl(youtubeId)}" target="_blank" rel="noopener">
      <img src="${youtubeThumb(youtubeId)}" width="640" height="480" alt="" loading="lazy" decoding="async"
        onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${esc(youtubeId)}/hqdefault.jpg'">
      <span class="video__play" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>
      <span class="visually-hidden">Play “${esc(title)}”</span>
    </a>
  </div>`;

// Archive card on /live/: video (or poster), date, title, link.
const mediaCard = ({ media, label, title, link = '', headingTag = 'h3' }) => html`
  <article class="media-card">
    ${media}
    <div class="media-card__body">
      <p class="media-card__label">${label}</p>
      <${headingTag} class="media-card__title">${title}</${headingTag}>
      ${link ? html`<p class="media-card__link">${link}</p>` : ''}
    </div>
  </article>`;

const appearanceCard = (a) => {
  const heading = appearanceHeading(a);
  return mediaCard({
    media: a.youtubeId
      ? videoEmbed({ youtubeId: a.youtubeId, title: `JSTNURMIND — ${heading}, ${a.city}` })
      : a.poster
        ? html`<div class="poster"><img src="${a.poster.src}" width="${a.poster.width}" height="${a.poster.height}" alt="${esc(a.poster.alt)}" loading="lazy" decoding="async"></div>`
        : '',
    label: html`${isUpcoming(a) ? 'Upcoming · ' : ''}${time(a.date)} · ${esc(a.city)}`,
    title: appearanceTitle(a),
    link: a.youtubeId
      ? ext(youtubeWatchUrl(a.youtubeId), html`Watch on YouTube${arrow}`, '', heading)
      : a.ticketUrl
        ? ext(a.ticketUrl, html`Tickets${arrow}`, '', heading)
        : '',
  });
};

const musicPage = () =>
  layout({
    path: '/music/',
    title: 'Discography | JSTNURMIND',
    description: `Every JSTNURMIND release, from ${releases.at(-1).title} to ${releases[0].title}. Stream on Spotify and other platforms.`,
    graph: [artistNode(), ...albumNodes()],
    body: html`
    ${pageIntro({ title: 'Discography', intro: 'Every JSTNURMIND release, newest first.' })}
    <section class="section section--tight" aria-label="All releases">
      <div class="container">
        <div class="release-grid">
          ${releases.map((r) => releaseCard(r, { variant: 'grid', headingTag: 'h2' }))}
        </div>
      </div>
    </section>`,
  });

const livePage = () => {
  const upcoming = appearances.filter(isUpcoming).reverse();
  const past = appearances.filter((a) => !isUpcoming(a));
  return layout({
    path: '/live/',
    title: 'Live & Radio Archive | JSTNURMIND',
    description:
      'Live DJ sets and radio appearances by JSTNURMIND in Austin, Texas, including the Shared Frequencies Radio residencies Otherworld and Real Magic.',
    graph: [artistNode(), ...eventNodes(), ...residencyNodes()],
    body: html`
    ${pageIntro({ title: 'Live <em>&amp;</em> on air', intro: 'Live sets and radio appearances, newest first.' })}
    ${upcoming.length
      ? html`
    <section class="section section--tight" aria-labelledby="upcoming-title">
      <div class="container">
        <h2 class="archive-title" id="upcoming-title">Upcoming</h2>
        <ul class="list">${upcoming.map((a) => appearanceRow(a))}</ul>
      </div>
    </section>`
      : ''}
    <section class="section section--tight" aria-labelledby="sets-title">
      <div class="container">
        <h2 class="archive-title" id="sets-title">Live sets</h2>
        <div class="media-grid">${past.map(appearanceCard)}</div>
      </div>
    </section>
    ${residencies.map(
      (r) => html`
    <section class="section section--tight section--ruled" aria-labelledby="${r.id}-title">
      <div class="container">
        <div class="archive-header">
          <div>
            <p class="archive-header__label">${esc(r.station)} · ${esc(r.season)} · ${esc(r.period)}</p>
            <h2 class="archive-title" id="${r.id}-title">${esc(r.name)}</h2>
          </div>
          ${ext(r.playlistUrl, html`Full season playlist${arrow}`, 'more-link')}
        </div>
        <div class="media-grid">
          ${r.episodes.map((ep) =>
            mediaCard({
              media: videoEmbed({ youtubeId: ep.youtubeId, title: `JSTNURMIND — ${r.name}, ${r.station} ${r.season} (${formatDate(ep.date)})` }),
              label: esc(r.season),
              title: html`${esc(r.name)} <em>— ${formatDate(ep.date)}</em>`,
              link: ext(youtubeWatchUrl(ep.youtubeId), html`Watch on YouTube${arrow}`, '', `${r.name}, ${formatDate(ep.date)}`),
            }),
          )}
        </div>
      </div>
    </section>`,
    )}`,
  });
};

const privacyPage = () =>
  layout({
    path: '/privacy/',
    title: 'Privacy | JSTNURMIND',
    description: 'What jstnurmind.com records, and how to change your cookie choice.',
    graph: [artistNode()],
    body: html`
    ${pageIntro({ title: 'Privacy', intro: 'What this site records, in plain words.' })}
    <section class="section section--tight privacy" aria-label="Privacy details">
      <div class="container privacy__inner">
        <h2 class="privacy__heading">Visit statistics</h2>
        <p>Only if you allow it, Google Analytics records which pages you view, roughly where you are (country and city), your device and browser, the site or app that sent you here, and which music links you click. It uses cookies to tell one visit from the next. I use it to see whether people find the music, nothing else: there are no ads or ad tracking on this site, and Google Analytics doesn't store IP addresses.</p>
        <p>If you don't allow it, Google's script never loads and no cookies are set.</p>
        <p class="privacy__choice"><span data-consent-status>Your choice is saved in this browser.</span> <button class="button consent__allow" type="button" data-consent-open>Change cookie settings</button></p>

        <h2 class="privacy__heading">Contact form</h2>
        <p>When you send a message, what you type (name, email, inquiry type and message) goes to Formspree, which emails it to me so I can reply. It isn't used for anything else or added to a mailing list.</p>

        <h2 class="privacy__heading">Questions</h2>
        <p>Ask anything, or ask me to delete a message you sent, through the <a class="text-link" href="/#contact">contact form</a>.</p>
        <p class="privacy__updated">Last updated ${time(today)}.</p>
      </div>
    </section>`,
  });

const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${site.url}/</loc>
    <lastmod>${today}</lastmod>
    <image:image><image:loc>${site.url}${site.portrait.src}</image:loc></image:image>
    <image:image><image:loc>${site.url}${site.maskImage.src}</image:loc></image:image>
  </url>
${spotlight
  ? `  <url>
    <loc>${site.url}${spotlightPath}</loc>
    <lastmod>${today}</lastmod>
    <image:image><image:loc>${site.url}${spotlight.cover.base}-${spotlight.cover.widths.at(-1)}.webp</image:loc></image:image>
  </url>
`
  : ''}  <url>
    <loc>${site.url}/music/</loc>
    <lastmod>${today}</lastmod>
${releases.map((r) => `    <image:image><image:loc>${site.url}${r.artwork}</image:loc></image:image>`).join('\n')}
  </url>
  <url>
    <loc>${site.url}/live/</loc>
    <lastmod>${today}</lastmod>
  </url>
  <url>
    <loc>${site.url}/privacy/</loc>
    <lastmod>${today}</lastmod>
  </url>
</urlset>
`;

const llms = () => `# JSTNURMIND

> JSTNURMIND (pronounced "${site.pronunciation}") is a masked producer and DJ, originally from New York City and based in Austin, Texas. His music moves between alternative hip-hop, house, techno, and other corners of underground electronic music.

Official website: ${site.url}

- [Discography](${site.url}/music/)
- [Live & radio archive](${site.url}/live/)
- [Contact](${site.url}/#contact)
${spotlight
  ? `
## New release

- [${spotlight.title}](${site.url}${spotlightPath}), ${isUnreleased(spotlight) ? 'out' : 'released'} ${formatDate(spotlight.releaseDate)}. [${isUnreleased(spotlight) ? 'Pre-save' : 'Listen'}](${spotlight.smartLinkUrl})
`
  : ''}
## Listen and follow

${[...listenLinks, ...followLinks].map((l) => `- [${l.label}](${l.url})`).join('\n')}

## Selected music

${featuredReleaseIds.map((id) => `- [${releaseById[id].title}](${releaseById[id].spotifyUrl})`).join('\n')}

## Featured on

${features.map((f) => `- [JSTNURMIND — ${f.title}](${youtubeWatchUrl(f.youtubeId)}), featured by [${f.channel}](${f.channelUrl})`).join('\n')}

## Discography

${releases.map((r) => `- [${r.title}](${r.spotifyUrl || r.smartLinkUrl}) (${formatDate(r.releaseDate)})`).join('\n')}

## Radio residencies

${residencies
  .map(
    (r) =>
      `- [${r.name}, ${r.station} ${r.season}](${r.playlistUrl}) (${r.period}): ${r.episodes
        .map((ep) => `[${formatDate(ep.date)}](${youtubeWatchUrl(ep.youtubeId)})`)
        .join(', ')}`,
  )
  .join('\n')}

## Live appearances

${appearances
  .map((a) => {
    const label = `${appearanceHeading(a)}, ${a.city}`;
    return `- ${a.youtubeId ? `[${label}](${youtubeWatchUrl(a.youtubeId)})` : label} (${formatDate(a.date)})`;
  })
  .join('\n')}
`;

// ---------- write ----------

const outputs = {
  'index.html': homePage(),
  ...(spotlight ? { [`${spotlight.id}/index.html`]: spotlightPage() } : {}),
  'music/index.html': musicPage(),
  'live/index.html': livePage(),
  'privacy/index.html': privacyPage(),
  'sitemap.xml': sitemap(),
  'llms.txt': llms(),
};

for (const [file, contents] of Object.entries(outputs)) {
  const target = join(root, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n'));
  console.log(`wrote ${file}`);
}
