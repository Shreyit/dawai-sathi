import { handle } from '../server/speech.js'

export const GET = request => handle('health', request)
