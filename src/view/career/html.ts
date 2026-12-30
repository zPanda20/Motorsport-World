// Small templates. Everything put into a template is escaped unless it is a template itself.
export class Html { constructor(readonly text: string) {} toString() { return this.text; } }
type Part = Html | string | number | boolean | null | undefined | readonly Part[];

const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const write = (v: Part): string => v === null || v === undefined || typeof v === 'boolean' ? ''
  : v instanceof Html ? v.text : Array.isArray(v) ? v.map(write).join('')
  : String(v).replace(/[&<>"']/g, c => escapes[c]);

export function html(strings: TemplateStringsArray, ...values: Part[]) {
  return new Html(strings.reduce((all, s, i) => all + write(values[i - 1]) + s));
}
export const none = html``;
