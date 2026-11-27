#!/usr/bin/env node
// يخدم dist/ محلياً مع سياسة Content-Security-Policy من vercel.json **إلزامية** (بدل Report-Only).
// الغاية: رؤية أي مخالفة للسياسة (تظهر في console المتصفح) قبل تفعيلها فعلاً على Vercel.
// التشغيل بعد `npm run build`:  npm run csp:preview   ثم افتح العنوان المطبوع وجرّب التطبيق (حتى الواجهة العربية والتصدير).
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
if (!existsSync(join(dist, 'index.html'))) {
  console.error('FAIL dist/index.html is missing (run `npm run build` first)')
  process.exit(1)
}
const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'))
const csp = (config.headers ?? []).flatMap((rule) => rule.headers).find((header) => /^Content-Security-Policy(-Report-Only)?$/.test(header.key))?.value
if (!csp) {
  console.error('FAIL no Content-Security-Policy header in vercel.json')
  process.exit(1)
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }
const port = Number(process.env.PORT ?? 4190)

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  let file = resolve(dist, `.${decodeURIComponent(url.pathname)}`)
  // لا نخرج من dist أبداً (منع اجتياز المسار)، والمسارات المجهولة تعود إلى index.html كما في Vercel
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
  response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream')
  response.setHeader('Content-Security-Policy', csp)
  response.end(readFileSync(file))
}).listen(port, '127.0.0.1', () => {
  console.log(`Serving dist/ at http://127.0.0.1:${port}/ with the CSP ENFORCED:\n${csp}`)
})
