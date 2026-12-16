<script setup lang="ts">
import { useRouter } from 'vue-router';
import { TopbarModel, TopbarModelItem } from '@/app/topbar/topbarModel';

const router = useRouter();
defineProps<{
    data: TopbarModel
}>();
function clickHandler(item: TopbarModelItem){
    if(item.beforeJump)
        item.beforeJump()
    if(item.link)
        router.push(item.link);
}
</script>
<template>
<div class="topbarBodyHorizontal">
    <div v-for="i in data.items" class="topbarItem">
        <div class="topbarText" @click="clickHandler(i)">
            {{ i.title }}
        </div>
        <div v-if="i.children" class="topbarSubItemList">
            <div v-for="si in i.children" @click="clickHandler(si)">
                {{ si.title }}
            </div>
        </div>
    </div>
</div>
</template>

<style scoped lang="scss">
.notifExists{
    position: absolute;
    top: 6px;
    right: 6px;
}
.topbarBodyHorizontal{
    display: flex;
    justify-content: left;
    align-items: center;
    gap: 4px;
    user-select: none;
    padding-left: 6px;
}
.topbarText {
    cursor: pointer;
    font-size: var(--md-sys-typescale-title-small-size);
    line-height: var(--md-sys-typescale-title-small-line-height);
    font-weight: 500;
    color: var(--md-sys-color-on-surface-variant);
    padding: 8px 12px;
    border-radius: var(--md-sys-shape-corner-full);
    transition: color var(--md-sys-motion-duration-short4) var(--md-sys-motion-easing-standard),
        background-color var(--md-sys-motion-duration-short4) var(--md-sys-motion-easing-standard);
}
.topbarItem{
    position: relative;
    border-radius: var(--md-sys-shape-corner-full);
    &:hover{
        background-color: var(--md-sys-color-surface-container-high);
        .topbarSubItemList{
            display: flex;
        }
        .topbarText{
            color: var(--md-sys-color-on-surface);
        }
    }
}
.topbarSubItemList{
    position: absolute;
    display: none;
    flex-direction: column;
    top: 100%;
    left: 0;
    min-width: 148px;
    padding: 8px;
    background-color: var(--md-sys-color-surface-container-low);
    border: 1px solid var(--md-sys-color-outline-variant);
    box-shadow: var(--md-sys-elevation-level2);
    border-radius: var(--md-sys-shape-corner-medium);
    z-index: 100;
    white-space: nowrap;
    div{
        cursor: pointer;
        font-size: var(--md-sys-typescale-body-medium-size);
        line-height: var(--md-sys-typescale-body-medium-line-height);
        color: var(--md-sys-color-on-surface-variant);
        border-radius: var(--md-sys-shape-corner-small);
        margin: 0;
        padding: 10px 12px;
        transition: background-color var(--md-sys-motion-duration-short3) var(--md-sys-motion-easing-standard);
        &:hover {
            color: var(--md-sys-color-on-surface);
            background-color: var(--md-sys-color-surface-container-high);
        }
    }
}
</style>