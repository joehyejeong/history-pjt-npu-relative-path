import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // 패키지 시 file:// 로 로드할 때 스크립트/에셋 경로가 맞도록
  plugins: [react()],
})