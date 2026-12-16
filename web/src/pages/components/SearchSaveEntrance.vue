<script lang="ts" setup>
import { ref } from 'vue';
import { useSavesRoutesJump } from '../saves/routes/routesJump';
import { useRouter } from 'vue-router';

const router = useRouter()
const { searchSaveRoute } = useSavesRoutesJump()
const search = ref('')
function jump(){
    if(!search.value) return
    router.push(searchSaveRoute(search.value))
}

</script>

<template>
<div class="searchSave">
    <div class="inputContainer">
        <input v-model="search" placeholder="搜索存档名称" @keyup.enter="jump"/>
        <button @click="jump">搜索</button>
    </div>
</div>
</template>

<style scoped>
.searchSave{
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    min-width: 0;
    padding: var(--md-sys-spacing-2) 0;
}
.inputContainer{
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--md-sys-spacing-2);
    width: 100%;
    min-width: 0;
    input{
        flex: 1 1 180px;
        width: auto;
        max-width: 320px;
        min-width: 0;
        margin: 0;
    }
    button{
        margin: 0;
        flex-shrink: 0;
    }
}
</style>