import {
  Ambulance, AudioLines, BookOpen, ExternalLink, Phone, ShoppingCart, Siren, UserPlus, CalendarClock, ChevronDown, CircleCheck, CircleHelp, House, Info, Languages,
  MessageCircleHeart, MessageSquareText, Mic, PencilLine, Pill, Play, Search, SendHorizontal, Settings,
  ShieldCheck, ShoppingBag, Speaker, Square, Stethoscope, Users, Volume2, VolumeX, X,
} from 'lucide'

const set = {
  home: House, calendar: CalendarClock, chat: MessageCircleHeart, family: Users, settings: Settings,
  search: Search, volume: Volume2, muted: VolumeX, 'check-circle': CircleCheck, speaker: Speaker,
  globe: Languages, chevron: ChevronDown, play: Play, mic: Mic, send: SendHorizontal, edit: PencilLine,
  book: BookOpen, shield: ShieldCheck, pill: Pill, message: MessageSquareText, bag: ShoppingBag, close: X,
  help: CircleHelp, phone: Phone, external: ExternalLink, cart: ShoppingCart,
  siren: Siren, ambulance: Ambulance, 'user-plus': UserPlus, stop: Square, wave: AudioLines, doctor: Stethoscope, info: Info,
}

const attrs = values => Object.entries(values).map(([name, value]) => `${name}="${value}"`).join(' ')

export function icon(name) {
  // WhatsApp mark from Bootstrap Icons, MIT. See wiki/log.md for the source.
  if (name === 'whatsapp') return '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.929 7.929 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93a7.898 7.898 0 0 0-2.327-5.607zM7.994 14.521a6.573 6.573 0 0 1-3.354-.919l-.24-.144-2.494.654.666-2.433-.156-.25a6.56 6.56 0 0 1-1.009-3.503c0-3.626 2.957-6.587 6.591-6.587a6.53 6.53 0 0 1 4.66 1.932 6.546 6.546 0 0 1 1.928 4.659c-.004 3.639-2.961 6.591-6.592 6.591zm3.615-4.928c-.197-.1-1.17-.579-1.353-.647-.182-.065-.315-.1-.445.1-.133.197-.513.646-.627.775-.114.133-.232.149-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.373-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.1-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34l-.38-.007a.728.728 0 0 0-.529.247c-.182.198-.692.677-.692 1.654 0 .977.711 1.916.81 2.049.1.133 1.398 2.136 3.391 2.997.472.205.84.326 1.13.418.475.152.906.13 1.248.08.38-.057 1.17-.48 1.334-.943.167-.464.167-.86.117-.943-.049-.084-.182-.133-.38-.232z"/></svg>'
  const node = set[name] ?? []
  const body = node.map(([tag, values]) => `<${tag} ${attrs(values)}/>`).join('')
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
}
