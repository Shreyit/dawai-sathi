import { defineConfig, loadEnv } from 'vite'
import { handle } from './server/speech.js'

// Serves the same /api handlers in dev that Vercel serves in production.
function speechApi(env) {
  const middleware = async (req, res, next) => {
    const match = req.url?.match(/^\/api\/(health|tts|stt|translate|understand)(?:\?|$)/)
    if (!match) return next()
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks)
    const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body })
    const response = await handle(match[1], request, env)
    res.statusCode = response.status
    response.headers.forEach((value, name) => res.setHeader(name, value))
    res.end(Buffer.from(await response.arrayBuffer()))
  }
  return {
    name: 'speech-api',
    configureServer: server => { server.middlewares.use(middleware) },
    configurePreviewServer: server => { server.middlewares.use(middleware) },
  }
}

export default defineConfig(({ mode }) => ({
  // DAWAI_OFFLINE=1 ignores provider keys, so tests never call paid APIs.
  plugins: [speechApi(process.env.DAWAI_OFFLINE === '1' ? {} : { ...process.env, ...loadEnv(mode, process.cwd(), '') })],
}))
