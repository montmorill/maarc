<script setup lang="ts">

interface ToolItem {
    name: string
    url: string
    author: string
    desc: string
    isNew?: boolean
}

const list: ToolItem[] = [
    {
        name: '滨蜀的小工具合集',
        url: 'http://binshu.jowei19.com',
        author: '滨蜀',
        desc: '包括实际走向绘图器在内的多种实用工具'
    },
    {
        name: '随机地名生成器',
        isNew: true,
        url: 'http://wiki.jowei19.com/#/w/di-ming-sheng-cheng-qi',
        author: '南京精灵的灵芝',
        desc: '随机组合字符生成地名'
    },
    {
        name: 'MAARC-轨交棋转换器',
        url: 'http://railchess.jowei19.com/#/aarcConverter',
        author: 'SlinkierApple13',
        desc: '将maarc存档转换为可游玩的轨交棋地图'
    },
    {
        name: 'RMP-MAARC转换器',
        url: 'http://binshu.jowei19.com/aarc/aarcrmp.html',
        author: '滨蜀',
        desc: 'RMP-MAARC存档格式转换器'
    },
    {
        name: 'MAARC-FicCloud转换器',
        url: 'http://wiki.jowei19.com/#/w/bsdazmdcq',
        author: '滨蜀',
        desc: 'MAARC-FicCloud转换器'
    },
    {
        name: '地形图生成器',
        url: 'http://mapgen.jowei19.com',
        author: 'Au',
        desc: '生成指定参数的地形图，可用于线路图背景'
    }
]
</script>

<template>
<div class="app-tools">
    <div class="problem-notice">如使用遇到问题，请联系工具的作者</div>
    <div class="tools-grid">
        <a
            v-for="item in list"
            :key="item.url"
            class="tool-card"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
        >
            <div class="tool-header">
                <div class="tool-name">{{ item.name }}</div>
                <span v-if="item.isNew" class="tool-new-badge">NEW</span>
            </div>
            <div class="tool-author">作者：{{ item.author }}</div>
            <div class="tool-desc">{{ item.desc }}</div>
        </a>
    </div>
</div>
</template>

<style scoped lang="scss">
.app-tools {
    padding: var(--md-sys-spacing-5);
    max-width: 1200px;
    margin: 0 auto;
    box-sizing: border-box;
    overflow-wrap: anywhere;
}
.problem-notice {
    margin-bottom: var(--md-sys-spacing-5);
    padding: var(--md-sys-spacing-3) var(--md-sys-spacing-4);
    background-color: var(--md-sys-color-warning-container);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--md-sys-shape-corner-small);
    color: var(--md-sys-color-on-warning-container);
    font-size: 14px;
    box-shadow: var(--md-sys-elevation-level1);
}
.tools-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
    gap: var(--md-sys-spacing-5);
    margin-bottom: 200px;
}
.tool-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: var(--md-sys-spacing-5);
    background-color: var(--md-sys-color-surface);
    border-radius: var(--md-sys-shape-corner-medium);
    box-shadow: var(--md-sys-elevation-level2);
    text-decoration: none;
    color: inherit;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.tool-card:hover {
    transform: translateY(-4px);
    box-shadow: var(--md-sys-elevation-level3);
}
.tool-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
}
.tool-name {
    font-size: 18px;
    font-weight: 600;
    color: var(--md-sys-color-on-surface);
    min-width: 0;
}
.tool-new-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px 8px;
    background-color: var(--md-sys-color-error);
    color: var(--md-sys-color-on-error);
    font-size: 11px;
    font-weight: 700;
    border-radius: var(--md-sys-shape-corner-full);
    box-shadow: var(--md-sys-elevation-level1);
    flex-shrink: 0;
}
.tool-author {
    font-size: 13px;
    color: var(--md-sys-color-on-surface-variant);
    margin-bottom: 12px;
}
.tool-desc {
    font-size: 14px;
    color: var(--md-sys-color-on-surface-variant);
    line-height: 1.5;
    flex-grow: 1;
    overflow-wrap: anywhere;
}
</style>
