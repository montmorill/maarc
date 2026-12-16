<script lang="ts" setup>
import { guideInfo } from '@maarc/core/app/guideInfo';
import { onMounted, ref } from 'vue';

const githubUrl = 'https://github.com/montmorill/maarc'

const show = ref(false)
onMounted(()=>window.setTimeout(()=>{show.value = true}, 10))
</script>

<template>
    <div v-show="show" class="derive-page">
        <header class="hero">
            <h1 class="hero-title">Fork MAARC</h1>
            <p class="hero-desc">
                MAARC 开源免费，支持 Linux 服务器等环境部署
            </p>
            <p class="hero-desc">
                如果你和你的创作团队需要一个自主可控且不被打扰的环境，可以 Fork 一份本项目代码，根据自己的需求和喜好随意修改它，并把它运行在自己的服务器上。
            </p>
            <div class="hero-actions">
                <a class="btn primary" :href="githubUrl" target="_blank" rel="noopener">GitHub 获取代码</a>
            </div>
        </header>

        <section class="section features">
            <div class="feature">
                <span class="feature-icon">🔧</span>
                <h3 class="feature-title">自由定制</h3>
                <p class="feature-text">代码完全开源，可根据团队需求随意修改功能、样式与业务逻辑，可自由选择是否闭源或收费</p>
            </div>
            <div class="feature">
                <span class="feature-icon">🐳/🪟</span>
                <h3 class="feature-title">跨平台后端</h3>
                <p class="feature-text">支持在 Linux 或 Windows 部署，使用 Bun + Elysia + Drizzle，可切换数据库适配</p>
            </div>
            <div class="feature">
                <span class="feature-icon">🔄</span>
                <h3 class="feature-title">持续维护</h3>
                <p class="feature-text">可从主分支同步，获取新功能和修复补丁</p>
            </div>
        </section>

        <footer class="footer">
            <p>开发/部署遇到问题：{{ guideInfo.findHelp }}</p>
        </footer>
    </div>
</template>

<style scoped>

a {
    color: var(--md-sys-color-primary);
    text-decoration: underline;
}
</style>
