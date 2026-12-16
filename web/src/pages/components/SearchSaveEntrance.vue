<script lang="ts" setup>
import { onMounted, ref } from 'vue';
import { useSavesRoutesJump } from '../saves/routes/routesJump';
import { useRouter } from 'vue-router';
import { getSiteConfig } from '@/app/siteConfig';

const router = useRouter()
const { searchSaveRoute } = useSavesRoutesJump()
const search = ref('')
function jump(){
    if(!search.value) return
    router.push(searchSaveRoute(search.value))
}

const recommendList = ref<string[]>([])
const hotSearch = getSiteConfig().hotSearch
onMounted(()=>{
    if(hotSearch && typeof hotSearch == 'string'){
        if(hotSearch == '*'){
            recommendList.value = [
                '北京', '上海', '广州', '杭州', '成都', '武汉'
            ]
        }
        else {
            recommendList.value = hotSearch.split(',')
        }
    }
})
</script>

<template>
<div class="searchSave">
    <div class="inputContainer">
        <input v-model="search" placeholder="搜索存档名称" @keyup.enter="jump"/>
        <button @click="jump">搜索</button>
    </div>
    <div class="recommend" v-if="recommendList.length">
        <span>推荐搜索：</span>
        <span v-for="item in recommendList" :key="item" @click="search=item;jump()" class="recommend-item">
            {{ item }}
        </span>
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
.recommend{
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--md-sys-spacing-1) var(--md-sys-spacing-2);
    max-width: 100%;
    margin-top: var(--md-sys-spacing-2);
    font-size: var(--md-sys-typescale-body-medium-size);
    span{
        color: var(--md-sys-color-on-surface-variant);
        white-space: nowrap;
    }
    .recommend-item{
        color: var(--md-sys-color-primary);
        cursor: pointer;
        margin: 0;
        &:hover{
            text-decoration: underline;
        }
    }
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