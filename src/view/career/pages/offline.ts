// The place for the offline copy (src/offline/save.ts), only in the alpha's build. It fills itself.
import { html, none } from '../html.ts';
/** Which version of the alpha this is. */
export const version = import.meta.env?.VITE_ALPHA === '1' ? html`<p class="version"><alpha-version></alpha-version></p>` : none;
export const offline = import.meta.env?.VITE_ALPHA === '1' ? html`<section><h2>Play without internet</h2><offline-copy></offline-copy></section>` : none;
