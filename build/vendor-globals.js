// Entry of bin/vendor.bundle.js.
//
// The prototype is a set of classic scripts that expect these libraries as
// globals, exactly as the former vendor <script> tags provided them. Bundling
// them here keeps that contract while the packages themselves come from npm.
import * as d3 from 'd3';
import * as PIXI from 'pixi.js';
import Quill from 'quill';
import DOMPurify from 'dompurify';
import Papa from 'papaparse';
import mammoth from 'mammoth';
import * as htmlToImage from 'html-to-image';
import i18next from 'i18next';
import i18nResources from 'virtual:geneo-i18n-resources';

globalThis.d3 = d3;
globalThis.PIXI = PIXI;
globalThis.Quill = Quill;
globalThis.DOMPurify = DOMPurify;
globalThis.Papa = Papa;
globalThis.mammoth = mammoth;
globalThis.htmlToImage = htmlToImage;
globalThis.i18next = i18next;
globalThis.GENEO_I18N_RESOURCES = i18nResources;
