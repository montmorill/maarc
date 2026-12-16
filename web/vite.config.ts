import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { appVersionMark } from '@aurouscia/vite-app-version'
import fullReload from 'vite-plugin-full-reload'
import { resolve } from 'path'

const __dirname = import.meta.dirname

// 开发代理目标：默认指向线上后端，连接本地后端时可用环境变量 DEV_PROXY_TARGET 覆盖
// 例如 PowerShell: $env:DEV_PROXY_TARGET = "http://localhost:5250"; bun run dev:web
const devProxyTarget = process.env.DEV_PROXY_TARGET || 'http://localhost:5250'

// https://vitejs.dev/config/
export default defineConfig(() => {
  return {
    plugins: [
      vue(),
      appVersionMark(),
      fullReload([
        "../core/src/**", "src/app/**", "src/models/**", "src/utils/**"
      ]),
    ],
    server: {
      host: '127.0.0.1',
      port: 5173,
      cors: {
        origin: ['http://127.0.0.1:5173', 'http://localhost:5173'],
        credentials: true
      },
      allowedHosts: [
        '127.0.0.1',
        'localhost'
      ],
      proxy: {
        '/proxy': {
          target: devProxyTarget,
          changeOrigin: true,
        },
        '/api': {
          target: devProxyTarget,
          changeOrigin: true,
        },
        '/sudo': {
          target: devProxyTarget,
          changeOrigin: true,
        },
        '/chat': {
          target: devProxyTarget,
          changeOrigin: true,
          ws: true,
        },
        '/collab': {
          target: devProxyTarget,
          changeOrigin: true,
          ws: true,
        },
        '/mini': {
          target: devProxyTarget,
          changeOrigin: true,
        },
        '/save-svg': {
          target: devProxyTarget,
          changeOrigin: true,
        },
        '/userfile': {
          target: devProxyTarget,
          changeOrigin: true,
        }
      }
    },
    build:{
      emptyOutDir:true,
      outDir:"../server/dist",
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          // Vite 8 起 function 形式的 manualChunks 部分失效（vite#23153），改用 rolldown 原生 codeSplitting
          codeSplitting: {
            groups: [
              { name: 'au', test: /node_modules[\\/]@aurouscia/, priority: 60 },
              { name: 'svgo', test: /node_modules[\\/]svgo/, priority: 50 },
              // 拼音词典经动态 import 懒加载，独立命名 chunk
              { name: 'pinyin', test: /node_modules[\\/]pinyin-pro/, priority: 40 },
              { name: 'jyutping', test: /node_modules[\\/](?:to-jyutping|jyutping-data)/, priority: 40 },
              // node_modules 组优先级须高于 core：core 捕获模块时会递归带入其依赖，
              // 优先占位可防止 @maarc/core 的依赖（pako/pinia 等）被拖进 core chunk
              { name: 'libs', test: /node_modules/, priority: 30 },
              { name: 'core', test: /(?:^|[\\/])core[\\/]src[\\/]/, priority: 10 },
            ]
          }
        }
      },
      target: ['es2020', 'ios14'],
    },
    resolve:{
      alias:{
        '@': resolve(__dirname, './src')
      }
    },
  }
})