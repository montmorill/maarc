<script setup lang="ts">
import { guideInfo } from '@maarc/core/app/guideInfo';
import NewestSaves from '../components/NewestSaves.vue';
import { onMounted } from 'vue';
import { appVersionCheck } from '@/app/appVersionCheck';
import SearchSaveEntrance from '../components/SearchSaveEntrance.vue';
import { useEnteredCanvasFromStore } from '@/app/globalStores/enteredCanvasFrom';
import { useUserInfoStore } from '@/app/globalStores/userInfo';
import { getSiteConfig } from '@/app/siteConfig';

const { setEnteredFrom } = useEnteredCanvasFromStore()
const userInfoStore = useUserInfoStore()
const site = getSiteConfig()
const welcome = site.welcome

onMounted(()=>{
    appVersionCheck()
    setEnteredFrom()
})
</script>

<template>
<div class="welcome">
    <h1>欢迎</h1>
    <p>{{ welcome || 'MAARC是用于快速绘制抽象线路图的工具' }}</p>
    <p v-if="guideInfo.findHelp">遇到问题：{{ guideInfo.findHelp }}</p>
    <p v-if="guideInfo.extra" class="guideExtra" v-html="guideInfo.extra"></p>
</div>
<div class="marginedSection">
    <NewestSaves></NewestSaves>
    <div v-if="userInfoStore.isLoginedTourist" class="userTypeNote">当前账号为游客，作品无法公开展示</div>
</div>
<div v-if="userInfoStore.isAdmin" class="marginedSection">
    <div class="userTypeNote">当前账号为管理，请监视以下游客情况（不要随意给人转正）</div>
    <NewestSaves :for-auditor="true"></NewestSaves>
</div>
<div class="marginedSection">
    <SearchSaveEntrance></SearchSaveEntrance>
</div>
</template>

<style scoped>
.marginedSection{
    margin: var(--md-sys-spacing-4) auto;
}
.userTypeNote{
    text-align: center;
    color: var(--md-sys-color-secondary);
}
.welcome{
    overflow-wrap: anywhere;
    h1, p{
        text-align: center;
        color: var(--md-sys-color-on-surface-variant);
        margin-bottom: 0.5em;
        white-space: pre-wrap;
        font-size: 14px;
        &.guideExtra {
            font-size: 14px;
        }
    }
    h1{
        font-size: 30px;
        padding-top: 10px;
        padding-bottom: 6px;
        margin-bottom: 6px;
    }
}
</style>
