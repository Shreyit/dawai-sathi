import { handle } from '../server/speech.js'

export const POST = request => handle('understand', request)
