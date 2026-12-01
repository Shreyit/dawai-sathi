import {
  Ambulance, AudioLines, BookOpen, ExternalLink, MessageCircle, Phone, ShoppingCart, Siren, UserPlus, CalendarClock, ChevronDown, CircleCheck, CircleHelp, House, Info, Languages,
  MessageCircleHeart, MessageSquareText, Mic, PencilLine, Pill, Play, Search, SendHorizontal, Settings,
  ShieldCheck, ShoppingBag, Speaker, Square, Stethoscope, Users, Volume2, VolumeX, X,
} from 'lucide'

const set = {
  home: House, calendar: CalendarClock, chat: MessageCircleHeart, family: Users, settings: Settings,
  search: Search, volume: Volume2, muted: VolumeX, 'check-circle': CircleCheck, speaker: Speaker,
  globe: Languages, chevron: ChevronDown, play: Play, mic: Mic, send: SendHorizontal, edit: PencilLine,
  book: BookOpen, shield: ShieldCheck, pill: Pill, message: MessageSquareText, bag: ShoppingBag, close: X,
  help: CircleHelp, phone: Phone, whatsapp: MessageCircle, external: ExternalLink, cart: ShoppingCart,
  siren: Siren, ambulance: Ambulance, 'user-plus': UserPlus, stop: Square, wave: AudioLines, doctor: Stethoscope, info: Info,
}

const attrs = values => Object.entries(values).map(([name, value]) => `${name}="${value}"`).join(' ')

export function icon(name) {
  const node = set[name] ?? []
  const body = node.map(([tag, values]) => `<${tag} ${attrs(values)}/>`).join('')
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
}
