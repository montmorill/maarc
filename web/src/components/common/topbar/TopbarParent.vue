<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { TopbarModel } from '@/app/topbar/topbarModel';
import { getTopbarData } from '@/app/topbar/topbarData';
import itemsImg from '@/assets/ui/items.svg';
import defaultAvatar from '@/assets/defaultAvatar.svg'
import TopbarBodyHorizontal from './TopbarBodyHorizontal.vue';
import TopbarBodyVertical from './TopbarBodyVertical.vue';
import { storeToRefs } from 'pinia';
import { useRouter } from 'vue-router';
import { useUserInfoStore } from '@/app/globalStores/userInfo';
import { useSavesRoutesJump } from '@/pages/saves/routes/routesJump';

const topbarModel = ref<TopbarModel>();
const { userInfo } = storeToRefs(useUserInfoStore())
const router = useRouter();
const { mySavesRoute } = useSavesRoutesJump()
onMounted(async()=>{
    topbarModel.value = await getTopbarData();
})

const topbarBodyVert = useTemplateRef("topbarBodyVert")
function toggleFold(){
    topbarBodyVert.value?.toggleFold();
}
</script>

<template>
<div class="topbarParent">
    <div class="logo" @click="router.push('/')">
        <img src="/maarc-logo.svg" alt="maarcLogo" />
        <div class="logoText">
            <div class="logoText1">MAARC</div>
            <div class="logoText2">线路图画布</div>
        </div>
    </div>
    <div v-if="topbarModel" class="topbarHori">
        <TopbarBodyHorizontal :data="topbarModel"></TopbarBodyHorizontal>
    </div>
    <div class="right">
        <RouterLink v-if="!!userInfo?.id" :to="mySavesRoute()" class="avt">
            <img :src="defaultAvatar"/>
        </RouterLink>
        <div class="foldBtn">
            <img :src="itemsImg" @click="toggleFold"/>
        </div>
    </div>
</div>
<div class="topbarParentShadow"></div>
<div v-if="topbarModel" class="topbarVert">
    <TopbarBodyVertical :data="topbarModel" ref="topbarBodyVert"></TopbarBodyVertical>
</div>
</template>

<style scoped lang="scss">
@use '@/styles/globalValues';
@use '@maarc/core/styles/safeArea.scss' as safe;

$topbar-logo-area-width: 128px;

.notifExists{
    position: absolute;
    top: -1px;
    right: -1px;
}
.logo{
    width: $topbar-logo-area-width;
    height: 48px;
    position: absolute;
    left: 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    img{
        object-fit: contain;
        height: 36px;
        width: 36px;
        border-radius: var(--md-sys-shape-corner-small);
    }
    .logoText{
        flex-grow: 1;
        margin-right: 10px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        text-align: left;
        gap: 0;
        color: var(--md-sys-color-on-surface);
        .logoText1{
            font-size: var(--md-sys-typescale-title-medium-size);
            line-height: var(--md-sys-typescale-title-medium-line-height);
            font-weight: 600;
            letter-spacing: var(--md-sys-typescale-title-medium-tracking);
        }
        .logoText2{
            font-size: var(--md-sys-typescale-label-small-size);
            line-height: var(--md-sys-typescale-label-small-line-height);
            color: var(--md-sys-color-on-surface-variant);
        }
    }
}
.topbarParent{
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: globalValues.$topbar-height-total;
    padding: safe.$safe-top safe.$safe-right 0 safe.$safe-left;
    box-sizing: border-box;
    z-index: 1000;
    display: flex;
    justify-content: left;
    align-items: center;
    background-color: var(--md-sys-color-surface);
    border-bottom: 1px solid var(--md-sys-color-outline-variant);
}
.topbarParentShadow{
    display: none;
}
.right{
    position: absolute;
    right: calc(12px + #{safe.$safe-right});
    display: flex;
    justify-content: right;
    gap: 8px;
    align-items: center;
    .avt{
        display: inline-flex;
        border-radius: var(--md-sys-shape-corner-full);
        img{
            width: 36px;
            height: 36px;
            border-radius: var(--md-sys-shape-corner-full);
            object-fit: contain;
            border: 1px solid var(--md-sys-color-outline-variant);
        }
    }
    .foldBtn{
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 40px;
        width: 40px;
        padding: 0;
        border-radius: var(--md-sys-shape-corner-full);
        background-color: transparent;
        cursor: pointer;
        position: relative;
        transition: background-color var(--md-sys-motion-duration-short4) var(--md-sys-motion-easing-standard);
        &:hover{
            background-color: var(--md-sys-color-surface-container-high);
        }
        img{
            width: 22px;
            height: 22px;
            object-fit: contain;
        }
    }
    img{
        cursor: pointer;
    }
}
.topbarHori{
    display: none;
    margin-left: calc($topbar-logo-area-width + 14px);
}
@media screen and (min-width: 650px){
    .foldBtn{
        display: none;
    }
    .topbarHori{
        display: block;
    }
    .topbarVert{
        display: none;
    }
}
</style>