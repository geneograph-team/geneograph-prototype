// Entry of bin/vendor.bundle.js.
//
// The prototype is a set of classic scripts that expect these libraries as
// globals, exactly as the former vendor <script> tags provided them. Bundling
// them here keeps that contract while the packages themselves come from npm.
// Libraries only some sessions need are dynamic imports instead: Rollup emits
// each as its own chunk under vendor/chunks/, fetched on first use.
import * as d3 from 'd3';
import * as PIXI from 'pixi.js';
import Quill from 'quill';
import DOMPurify from 'dompurify';
import Papa from 'papaparse';
import * as htmlToImage from 'html-to-image';
import i18next from 'i18next';
import i18nResources from 'virtual:geneo-i18n-resources';

globalThis.d3 = d3;
globalThis.PIXI = PIXI;
globalThis.Quill = Quill;
globalThis.DOMPurify = DOMPurify;
globalThis.Papa = Papa;
globalThis.loadMammoth = () => import('mammoth').then(module => module.default || module);
// PostHog loads only on the hosted demo, after core/analytics.js has checked the
// address. The no-external build never fetches further PostHog scripts.
globalThis.loadPostHog = () => import('posthog-js/no-external').then(module => module.default);
// The single-thread build: the default one starts Web Workers from stringified functions,
// which do not survive minification.
globalThis.loadXlsxReader = () => import('read-excel-file/universal-single-thread').then(module => module.default);
// Writes canvas PDFs. jsPDF's own HTML and SVG helpers (html2canvas, canvg) become
// separate chunks that the app never requests.
globalThis.loadPdfWriter = () => Promise.all([import('jspdf'), import('svg2pdf.js')])
    .then(([{ jsPDF }, { svg2pdf }]) => ({ jsPDF, svg2pdf }));
globalThis.htmlToImage = htmlToImage;
globalThis.i18next = i18next;
globalThis.GENEO_I18N_RESOURCES = i18nResources;
