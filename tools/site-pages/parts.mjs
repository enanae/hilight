// Shared pieces of the static site pages: the page shell, the header and the small blocks the pages are made of.
export const SITE = 'https://enanae.github.io/hilight/';
export const REPOSITORY = 'https://github.com/enanae/hilight';
export const SEND_FEEDBACK_URL = `${REPOSITORY}/discussions/new?category=say-hello`;
export const REPORT_PROBLEM_URL = `${REPOSITORY}/issues/new`;
/** The repository's own page, where its Star button is: GitHub has no address that stars it directly. */
export const STAR_URL = REPOSITORY;

/** The pages in the header's order: the folder each lives in and its name in the header. */
export const PAGES = [
  { slug: 'features', name: 'Features' },
  { slug: 'languages', name: 'Languages' },
  { slug: 'compare', name: 'Compare' },
  { slug: 'help', name: 'Help' },
  { slug: 'privacy', name: 'Privacy' },
];

/**
 * The page's place on the site, Home then the page, as schema.org BreadcrumbList structured data. Google may show it
 * in place of the bare address in search results (Search gallery: Breadcrumb). `<` is written as \u003c so a name can
 * never end the script element early.
 */
export function breadcrumbs(slug) {
  const here = PAGES.find((p) => p.slug === slug);
  if (!here) throw new Error(`No page named ${slug}`);
  const list = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'HiLight', item: SITE },
      { '@type': 'ListItem', position: 2, name: here.name, item: `${SITE}${slug}/` },
    ],
  };
  return `<script type="application/ld+json">${JSON.stringify(list).replace(/</g, '\\u003c')}</script>`;
}

const escape = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The tools the page bodies are written with; `icons` maps each app icon's name to its SVG. */
export function makeKit(icons) {
  const icon = (name, size = 24) => {
    const svg = icons[name];
    if (!svg) throw new Error(`No icon named ${name}`);
    return svg.replace('width="24" height="24"', `width="${size}" height="${size}"`);
  };

  const header = (here) => `<header class="bar">
  <a class="brand" href="../"><img src="../icon.svg" alt="" />HiLight</a>
  <nav>
    ${PAGES.map((p) => `<a href="../${p.slug}/"${p.slug === here ? ' class="here" aria-current="page"' : ''}>${p.name}</a>`).join('\n    ')}
  </nav>
  <a class="main-btn" href="../">Open HiLight ${icon('chevron-right', 16)}</a>
</header>`;

  const page = ({ slug, title, description, body }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}" />
<link rel="canonical" href="${SITE}${slug}/" />
<link rel="icon" href="../icon.svg" type="image/svg+xml" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="HiLight" />
<meta property="og:title" content="${escape(title)}" />
<meta property="og:description" content="${escape(description)}" />
<meta property="og:url" content="${SITE}${slug}/" />
<meta property="og:image" content="${SITE}preview.png" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="robots" content="max-image-preview:large" />
${breadcrumbs(slug)}
<link rel="stylesheet" href="../site/site.css" />
</head>
<body>
${header(slug)}
<main>
${body.trim()}
</main>
</body>
</html>
`;

  const feature = ({ ic, title, line, vis = '', size }) =>
    `<div class="card${size ? ` ${size}` : ''}"><div class="ic">${icon(ic)}</div><h3>${title}</h3><p>${line}</p><div class="vis">${vis}</div></div>`;

  const section = ({ id, ic, title, body }) =>
    `<section class="block" id="${id}"><div class="section-ic"><div class="ic">${icon(ic)}</div><h2>${title}</h2></div>${body}</section>`;

  const contactFoot = (line, both = true) =>
    `<div class="foot"><p>${line}</p><a class="soft-btn" href="${SEND_FEEDBACK_URL}">${icon('note', 18)}Send feedback</a>${
      both ? `<a class="soft-btn" href="${REPORT_PROBLEM_URL}">${icon('alert', 18)}Report a problem</a>` : ''
    }<p class="foot-note">${both ? 'Both buttons open' : 'This button opens'} GitHub. To write there, you need a free GitHub account.</p></div>`;

  /** For readers who like HiLight, in the same band as the contact buttons: a line and one button, never a pop-up. */
  const starFoot = () =>
    `<div class="foot"><p>Do you like HiLight? A star on GitHub helps other people find it.</p><a class="soft-btn" href="${STAR_URL}">${icon('star', 18)}Star HiLight on GitHub</a></div>`;

  return { icon, page, feature, section, contactFoot, starFoot };
}
