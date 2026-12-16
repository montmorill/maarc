<script setup lang="ts">
import { useRouter } from 'vue-router';
import { TopbarModel, TopbarModelItem } from '@/app/topbar/topbarModel';
import { ref } from 'vue';
import foldImg from '@maarc/core/assets/ui/fold.svg';
import { SwipeListener } from '@/utils/eventUtils/swipe'

const router = useRouter();
const props = defineProps<{
    data: TopbarModel
}>();
function clickHandler(item: TopbarModelItem){
    if(item.children){
        item.childrenShow = !item.childrenShow;
        return;
    }
    if(item.beforeJump)
        item.beforeJump()
    if(item.link){
        toggleFold('fold')
        router.push(item.link);
    }
}

const folded = ref<boolean>(true);
function toggleFold(force:"fold"|"extend"|"toggle"= "toggle"){
    if(force=="toggle"){
        folded.value = !folded.value;
    }
    else if(force=="fold"){
        folded.value = true;
    }
    else if(force=="extend"){
        folded.value = false;
    }
    if(!folded.value){
        props.data.items.forEach(i=>{
            i.childrenShow = false;
        });
        swl = new SwipeListener((n)=>{
            if(n=="right"){
                toggleFold('fold');
            }
        },"hor",100)
        swl.startListen()
    }
    else{
        swl?.stopListen()
        swl = undefined;
    }
}
defineExpose({
    toggleFold
});

let swl: SwipeListener|undefined
</script>

<template>
<div class="topbarBodyVertical" :class="{folded}">
    <div v-for="i in data.items" class="topbarItem">
        <div class="topbarText" @click="clickHandler(i)">
            <span>{{ i.title }}</span>
            <img v-show="i.children" :src="foldImg" :class="{activeSubFoldImg:i.childrenShow}"/>
        </div>
        <div v-if="i.children && i.childrenShow" class="topbarSubItemList">
            <div v-for="si in i.children" @click="clickHandler(si)">
                {{ si.title }}
            </div>
        </div>
    </div>
</div>
<div class="cover" :class="{folded}" @click="toggleFold('fold')">

</div>
</template>

<style scoped lang="scss">
@use '@/styles/globalValues';
@use '@maarc/core/styles/safeArea.scss' as safe;

$topbar-body-vert-width: 220px;
.notifExists{
    position: absolute;
    top: 9px;
    left: 46px;
}
.topbarBodyVertical{
    position: fixed;
    top: 0;
    right: 0;
    height: 100vh;
    width: $topbar-body-vert-width;
    box-sizing: border-box;
    transition: right var(--md-sys-motion-duration-medium2) var(--md-sys-motion-easing-emphasized);
    box-shadow: var(--md-sys-elevation-level3);
    background-color: var(--md-sys-color-surface-container-low);
    border-radius: var(--md-sys-shape-corner-large) 0 0 var(--md-sys-shape-corner-large);
    z-index: 960;
    padding-top: globalValues.$topbar-height-total;
    padding-right: safe.$safe-right;
    display: flex;
    flex-direction: column;
    user-select: none;
}
.topbarBodyVertical.folded{
    right: -$topbar-body-vert-width;
    box-shadow: none;
}
.topbarText{
    display: flex;
    justify-content: space-between;
    align-items: center;
    img{
        width: 14px;
        height: 14px;
        transform: rotate(90deg);
        object-fit: contain;
        transition: transform var(--md-sys-motion-duration-short4) var(--md-sys-motion-easing-standard);
    }
    img.activeSubFoldImg{
        transform: rotate(0deg);
    }
}
.topbarItem{
    position: relative;
    padding: 12px 16px;
    font-size: var(--md-sys-typescale-title-small-size);
    line-height: var(--md-sys-typescale-title-small-line-height);
    font-weight: 500;
    border-top: 1px solid var(--md-sys-color-outline-variant);
    color: var(--md-sys-color-on-surface);
    cursor: pointer;
    transition: background-color var(--md-sys-motion-duration-short3) var(--md-sys-motion-easing-standard);
    &:hover{
        background-color: var(--md-sys-color-surface-container-high);
    }
}
.topbarSubItemList{
    font-size: var(--md-sys-typescale-body-medium-size);
    line-height: var(--md-sys-typescale-body-medium-line-height);
    margin: 8px 0 0 8px;
    div{
        border-top: 1px solid var(--md-sys-color-outline-variant);
        padding: 10px 12px;
        color: var(--md-sys-color-on-surface-variant);
        border-radius: var(--md-sys-shape-corner-small);
        &:hover{
            background-color: var(--md-sys-color-surface-container-high);
            color: var(--md-sys-color-on-surface);
        }
    }
}
.cover{
    position: fixed;
    left: 0;
    right: 0;
    top: 0;
    bottom: 0;
    transition: left var(--md-sys-motion-duration-medium2) var(--md-sys-motion-easing-standard),
        opacity var(--md-sys-motion-duration-medium2) var(--md-sys-motion-easing-standard);
    background-color: var(--md-sys-color-scrim);
    opacity: 0.32;
    z-index: 800;
}
.cover.folded{
    left: 100vw;
    opacity: 0;
}
</style>