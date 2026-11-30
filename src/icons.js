const paths = {
  brand: '<path d="M12 20 4.5 13C-.2 8.7 5.8 2 12 7.3 18.2 2 24.2 8.7 19.5 13Z" fill="currentColor" stroke="none"/><path d="M4.5 11.8H8l1.8-3 2.7 6 2.3-3H19" stroke="#2b237b" stroke-width="1.5"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4m-8 8h2m4 0h2"/>',
  spark: '<path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z"/>',
  heart: '<path d="M20.5 12.7 12 21l-8.5-8.3A5.4 5.4 0 0 1 12 6.2a5.4 5.4 0 0 1 8.5 6.5Z"/><path d="M5 12h4l1.5-3 2.5 6 2-3h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m9.2 4 .6-2h4.4l.6 2 1.5.9 2-.5 2.2 3.8-1.4 1.5v1.8l1.4 1.5-2.2 3.8-2-.5-1.5.9-.6 2H9.8l-.6-2-1.5-.9-2 .5L3.5 13l1.4-1.5V9.7L3.5 8.2l2.2-3.8 2 .5Z" transform="translate(0 1)"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  muted: '<path d="M11 5 6 9H3v6h3l5 4zm5 5 5 5m0-5-5 5"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5 5-5"/>',
  speaker: '<rect x="3" y="5" width="18" height="14" rx="4"/><circle cx="15.5" cy="12" r="2.5"/><path d="M7 10h2m-2 4h2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a17 17 0 0 1 0 18 17 17 0 0 1 0-18Z"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  play: '<path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 1 0 14 0m-7 7v3m-3 0h6"/>',
  send: '<path d="m3 4 18 8-18 8 4-8-4-8zm4 8h14"/>',
  edit: '<path d="m14 5 5 5m-14 9 4-1L20 7l-4-4L5 14zm7 1h8"/>',
  book: '<path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v13"/>',
  shield: '<path d="m12 3 8 3v6c0 5-4 7-8 9-4-2-8-4-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-4.5"/>',
  pill: '<path d="M9 5a6 6 0 0 1 9 8l-5 6a6 6 0 0 1-9-8zm-3 6 9 8"/>',
  message: '<path d="M20 11.5a8 8 0 0 1-8 8H4l1.8-4A8 8 0 1 1 20 11.5Z"/><path d="M8 11h8m-8 4h5"/>',
  bag: '<path d="M5 7h14l2 13H3zM8 8V6a4 4 0 1 1 8 0v2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.6v.3"/><path d="M12 16.8v.2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
}
export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? ''}</svg>`
}
