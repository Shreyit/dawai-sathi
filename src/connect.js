// India contact and ordering links. Every link opens the person's phone, WhatsApp or a pharmacy site;
// nothing is dialled, sent or ordered until the person confirms there.

export const EMERGENCY = '112'
export const AMBULANCE = '108'
export const ESANJEEVANI = 'https://esanjeevani.mohfw.gov.in/'

// Search URLs checked on 2026-12-01 (HTTP 200 for "metformin").
export const PHARMACIES = [
  { id: '1mg', name: 'Tata 1mg', url: q => `https://www.1mg.com/search/all?name=${q}` },
  { id: 'pharmeasy', name: 'PharmEasy', url: q => `https://pharmeasy.in/search/all?name=${q}` },
  { id: 'apollo', name: 'Apollo 24|7', url: q => `https://www.apollopharmacy.in/search-medicines/${q}` },
  { id: 'netmeds', name: 'Netmeds', url: q => `https://www.netmeds.com/products?q=${q}` },
]

// Ten-digit Indian mobile (6–9 first digit) from input with optional +91, 91 or 0 prefix.
export function indianMobile(input) {
  const raw = String(input ?? '').trim()
  if (!/^\+?[\d\s()-]+$/.test(raw) || raw.indexOf('+') > 0) return null
  const digits = raw.replace(/\D/g, '')
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2)
    : digits.length === 11 && digits.startsWith('0') ? digits.slice(1)
    : digits
  return /^[6-9]\d{9}$/.test(local) ? local : null
}

export function telLink(phone) {
  const local = indianMobile(phone)
  return local ? `tel:+91${local}` : null
}

export function whatsappLink(phone, text = '') {
  const local = indianMobile(phone)
  const query = text ? `?text=${encodeURIComponent(text)}` : ''
  return local ? `https://wa.me/91${local}${query}` : `https://wa.me/${query}`
}

// Search term: the generic name without strength, e.g. "Metformin 500 mg" → "metformin".
export function searchTerm(generic) {
  return encodeURIComponent(String(generic ?? '').replace(/\s*\d.*$/, '').trim().toLowerCase())
}

export function pharmacyLinks(generic) {
  const q = searchTerm(generic)
  return PHARMACIES.map(pharmacy => ({ id: pharmacy.id, name: pharmacy.name, url: pharmacy.url(q) }))
}
