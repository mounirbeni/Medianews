'use strict';
const sanitizeHtml = require('sanitize-html');

const EMBED_HOSTS = ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'www.dailymotion.com', 'w.soundcloud.com', 'www.facebook.com', 'open.spotify.com'];

const options = {
  allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'mark', 'a', 'ul', 'ol', 'li',
    'blockquote', 'cite', 'q', 'code', 'pre', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'figure', 'figcaption', 'img', 'iframe', 'video', 'audio', 'source', 'track', 'div', 'span'],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'srcset', 'sizes', 'alt', 'title', 'width', 'height', 'loading', 'data-media-id'],
    iframe: ['src', 'title', 'width', 'height', 'allow', 'allowfullscreen', 'loading', 'frameborder'],
    video: ['src', 'controls', 'poster', 'preload', 'width', 'height'],
    audio: ['src', 'controls', 'preload'],
    source: ['src', 'type'],
    track: ['src', 'kind', 'srclang', 'label', 'default'],
    th: ['colspan', 'rowspan', 'scope'], td: ['colspan', 'rowspan'],
    figure: ['class', 'data-media-id'], div: ['class'], span: ['class'], blockquote: ['class'], p: ['class'],
  },
  allowedClasses: { figure: ['media', 'embed', 'image'], div: ['embed', 'table-wrap', 'note'], span: ['highlight'], blockquote: ['quote', 'pull'], p: ['note'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'], iframe: ['https'] },
  allowedIframeHostnames: EMBED_HOSTS,
  allowProtocolRelative: false,
  transformTags: {
    a: (tag, attribs) => {
      const href = attribs.href || '';
      if (/^https?:\/\//i.test(href)) return { tagName: 'a', attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer' } };
      const { target, ...rest } = attribs;
      return { tagName: 'a', attribs: rest };
    },
    img: (tag, attribs) => ({ tagName: 'img', attribs: { ...attribs, loading: 'lazy', decoding: 'async' } }),
    iframe: (tag, attribs) => ({ tagName: 'iframe', attribs: { ...attribs, loading: 'lazy' } }),
    b: 'strong', i: 'em',
  },
  exclusiveFilter: (frame) => frame.tag === 'iframe' && !frame.attribs.src,
};
options.allowedAttributes.img.push('decoding');

const sanitizeRich = (html) => sanitizeHtml(String(html || ''), options);
const sanitizePlain = (s) => sanitizeHtml(String(s || ''), { allowedTags: [], allowedAttributes: {} });

// Convert a YouTube / Vimeo / Dailymotion page URL into an embeddable URL
function toEmbedUrl(url) {
  if (!url) return null;
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^m\./, 'www.');
  let m;
  if ((host === 'www.youtube.com' || host === 'youtube.com') && u.searchParams.get('v')) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.searchParams.get('v'))}`;
  if (host === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}`;
  if ((m = /^\/(embed|shorts)\/([\w-]+)/.exec(u.pathname)) && /youtube/.test(host)) return `https://www.youtube-nocookie.com/embed/${m[2]}`;
  if (host.endsWith('vimeo.com') && (m = /(\d+)/.exec(u.pathname))) return `https://player.vimeo.com/video/${m[1]}`;
  if (host.endsWith('dailymotion.com') && (m = /\/video\/([\w]+)/.exec(u.pathname))) return `https://www.dailymotion.com/embed/video/${m[1]}`;
  if (EMBED_HOSTS.includes(u.hostname) && u.protocol === 'https:') return u.toString();
  return null;
}

module.exports = { sanitizeRich, sanitizePlain, toEmbedUrl, EMBED_HOSTS };
