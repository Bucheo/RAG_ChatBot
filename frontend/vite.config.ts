import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// PDF 뷰어(pdf.js)가 실행 중에 읽는 글꼴·문자표를 /pdfjs/ 아래에 제공한다
function pdfjsAssets(): Plugin {
  const root = join(import.meta.dirname, 'node_modules/pdfjs-dist')
  const folders = ['cmaps', 'standard_fonts', 'wasm']
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use('/pdfjs', (req, res, next) => {
        const [, folder, file] = (req.url ?? '').split('?')[0].split('/')
        // 정해 둔 폴더 안의 실제 파일만 내려준다
        if (!folders.includes(folder) || !readdirSync(join(root, folder)).includes(file)) return next()
        if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm')
        if (file.endsWith('.js')) res.setHeader('Content-Type', 'text/javascript')
        res.end(readFileSync(join(root, folder, file)))
      })
    },
    generateBundle() {
      for (const folder of folders) {
        for (const file of readdirSync(join(root, folder))) {
          this.emitFile({ type: 'asset', fileName: `pdfjs/${folder}/${file}`, source: readFileSync(join(root, folder, file)) })
        }
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssets()],
  // 상위 디렉터리(C:/Users/Park)에 있는 손상된 package.json 때문에
  // postcss-load-config가 파일 시스템을 거슬러 올라가며 탐색하다 실패하는 것을 막기 위해
  // 빈 인라인 PostCSS 설정을 명시(@tailwindcss/vite 플러그인이 자체적으로 CSS를 처리하므로 불필요한 탐색 차단)
  css: { postcss: {} },
  server: {
    // /api 요청을 인증 백엔드(server/index.js, 4000번 포트)로 프록시.
    // 브라우저 입장에서는 같은 출처(5173)로만 보이므로 CORS 설정과 세션 쿠키 SameSite 이슈를 피할 수 있다.
    // 인증(/api/auth)은 Node 서버(4000), 나머지 RAG API(/api/rooms, /api/documents, /api/chat)는 FastAPI(8000).
    // 더 구체적인 경로를 먼저 둬야 한다.
    proxy: {
      "/api/auth": { target: "http://localhost:4000", changeOrigin: true },
      "/api": { target: "http://localhost:8000", changeOrigin: true },
    },
  },
})
