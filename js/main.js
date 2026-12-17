/* Juliana Abu Shakra — portfolio behaviour (no dependencies)

   Two modes:
   - Public mode (on *.github.io, or with ?mode=public in the address):
     missing images are hidden, panels show a plain colour block, and
     development notes are hidden.
   - Development mode (anywhere else, e.g. a local preview):
     missing images show a small labelled placeholder with the expected file
     path, and notes about facts still to confirm are visible.
*/
{
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const isPublic = params.get('mode') === 'public'
    || (params.get('mode') !== 'dev' && /\.github\.io$/.test(location.hostname))
    || root.dataset.mode === 'public';
  root.classList.add(isPublic ? 'is-public' : 'is-dev');

  // ---- Image slots ----
  const ICONS = {
    tablet: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M11 18h2"/>',
    sound: '<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>',
    nodes: '<rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/><path d="M6.5 9v4a2 2 0 0 0 2 2H14"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 8"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'
  };
  const handleMissing = (img) => {
    const fig = img.closest('figure.media');
    if (!fig || fig.dataset.done) return;
    fig.dataset.done = '1';
    // A slot with an HTML stand-in (e.g. a drawn workflow): swap it in.
    if (fig.dataset.fallbackId) {
      const alt = document.getElementById(fig.dataset.fallbackId);
      if (alt) { alt.hidden = false; fig.replaceWith(alt); return; }
    }
    if (isPublic && fig.dataset.fallback !== 'panel') {
      const box = fig.closest('[data-media-box]');
      fig.remove();
      if (box && !box.querySelector('figure.media')) box.remove();
      return;
    }
    fig.classList.add('missing');
    fig.querySelector('figcaption')?.toggleAttribute('hidden', isPublic);
    const ph = document.createElement('div');
    ph.className = 'ph';
    ph.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[fig.dataset.icon] || ICONS.image) + '</svg>';
    if (isPublic) {
      ph.setAttribute('aria-hidden', 'true');
    } else {
      ph.setAttribute('role', 'img');
      ph.setAttribute('aria-label', 'Placeholder: ' + (fig.dataset.label || img.alt));
      const t = document.createElement('span');
      t.textContent = fig.dataset.label || img.alt || 'Image';
      const p = document.createElement('code');
      p.textContent = img.getAttribute('src');
      ph.append(t, p);
    }
    fig.insertBefore(ph, img);
  };
  document.querySelectorAll('figure.media img').forEach((img) => {
    img.loading = 'eager';
    if (img.complete && img.naturalWidth === 0) handleMissing(img);
    else img.addEventListener('error', () => handleMissing(img), { once: true });
  });

  // ---- CV link: if the PDF has not been added yet, point CV links to LinkedIn on the public site ----
  const cvLinks = [...document.querySelectorAll('a[data-cv]')];
  if (cvLinks.length && location.protocol.startsWith('http')) {
    fetch(cvLinks[0].getAttribute('href'), { method: 'HEAD' })
      .then((r) => { if (!r.ok) throw new Error('missing'); })
      .catch(() => {
        if (!isPublic) return;
        cvLinks.forEach((a) => { a.href = 'https://www.linkedin.com/in/juliana-abu-shkara'; a.removeAttribute('download'); });
      });
  }

  // ---- Open an expandable section if a link points inside it ----
  const openFromHash = () => {
    const el = location.hash && document.getElementById(location.hash.slice(1));
    const d = el && el.closest('details');
    if (d) d.open = true;
  };
  openFromHash();
  addEventListener('hashchange', openFromHash);

  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
}
