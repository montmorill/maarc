<script lang="ts" setup>
import { getSiteConfig } from '@/app/siteConfig';
const site = getSiteConfig()
const footerLinkLeft = site.footerLinkLeft
const footerLinkRight = site.footerLinkRight
</script>

<template>
    <div class="footer">
        <div v-html="footerLinkLeft"></div>
        <div v-html="footerLinkRight"></div>
    </div>
</template>

<style scoped>
.footer{
    min-height: 48px;
    height: auto;
    padding: var(--md-sys-spacing-4) 0 var(--md-sys-spacing-2);
    width: 100%;
    background-color: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface-variant);
    z-index: 100;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--md-sys-spacing-2) var(--md-sys-spacing-3);
    box-sizing: border-box;
    & > div{
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--md-sys-spacing-2);
        min-width: 0;
    }
    & :nth-child(1){
        justify-content: flex-start;
        flex-shrink: 0;
    }
    & :nth-child(2){
        justify-content: flex-end;
    }
}
</style>
<style>
.footer {
    a{
        font-size: var(--md-sys-typescale-body-small-size);
        line-height: var(--md-sys-typescale-body-small-line-height);
        color: var(--md-sys-color-on-surface-variant);
        text-decoration: none;
        &:hover {
            color: var(--md-sys-color-primary);
            text-decoration: underline;
        }
    }
}
</style>