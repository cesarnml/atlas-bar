// The small pictures at the right end of the row. The greys read on light and dark.
const GREY = '#8c8c8c'
const HELD = '#5B86D6'
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22">${body}</svg>`

/** The reserve: what you set aside for later. */
export const PIG = svg(
  `<path fill="${GREY}" d="M9.8 6.2C5.9 6.2 3.2 8.6 3.2 11.8c0 2 1 3.6 2.6 4.6v2.4h2.7v-1.5c.9.1 1.8.1 2.7 0v1.5h2.7v-2.4c.9-.6 1.6-1.3 2-2.2h2.3v-4.1h-1.7c-.3-.8-.8-1.5-1.4-2.1l.3-2.7c-1.5 0-2.7.5-3.5 1.3-.7-.3-1.5-.4-2.3-.4z"/>` +
    `<path fill="none" stroke="${GREY}" stroke-width="1.3" stroke-linecap="round" d="M3.4 10.8C2 10.8 1.3 9.7 1.9 8.5"/>` +
    '<circle cx="14.4" cy="10.2" r=".9" fill="#2b2b2b"/><path stroke="#2b2b2b" stroke-width="1.2" stroke-linecap="round" d="M8.3 8.5h3"/>' +
    '<circle cx="9.8" cy="3.3" r="1.9" fill="#D9B23A"/>',
)

const SHEET = 'M7.6 1.6h5.3l2.5 2.5v6.2H7.6z'
const PAGE =
  `<path fill="#EDEDED" stroke="${GREY}" stroke-width=".7" stroke-linejoin="round" d="${SHEET}"/>` +
  `<path stroke="${GREY}" stroke-width=".9" stroke-linecap="round" d="M9.4 4.5h2.3M9.4 6.3h4.2M9.4 8.1h4.2"/>`
const OUTLINE = `<path fill="none" stroke="${HELD}" stroke-opacity=".75" stroke-dasharray="1.6 1.5" d="${SHEET}"/>`

/** Grey and empty when off, blue under the outline of a page when on, holding the page once there is one. */
export const hand = (isOn: boolean, hasPage: boolean) =>
  svg(
    `${hasPage ? PAGE : isOn ? OUTLINE : ''}<g transform="translate(0 ${isOn || hasPage ? 0 : -3.5})" fill="none" stroke="${isOn ? HELD : GREY}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">` +
      '<path d="M1.5 14.3 4.9 12.9C6.5 12.3 7.6 12.6 8.8 13.3H12.3C14.2 13.3 14.2 16 12.3 16H9.3"/>' +
      '<path d="M14 15.3 18.3 12.9C20 12.1 21.2 14.1 19.7 15.2L14.3 19C13.3 19.7 12.2 19.8 11.1 19.5L6.3 18.3 1.5 19.7"/></g>',
  )
