<script setup lang="ts">
import NewestSaves from '../components/NewestSaves.vue';
import { onMounted } from 'vue';
import { appVersionCheck } from '@/app/appVersionCheck';
import SearchSaveEntrance from '../components/SearchSaveEntrance.vue';
import { useEnteredCanvasFromStore } from '@/app/globalStores/enteredCanvasFrom';
import { useUserInfoStore } from '@/app/globalStores/userInfo';

const { setEnteredFrom } = useEnteredCanvasFromStore()
const userInfoStore = useUserInfoStore()

onMounted(()=>{
    appVersionCheck()
    setEnteredFrom()
})
</script>

<template>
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
</style>
