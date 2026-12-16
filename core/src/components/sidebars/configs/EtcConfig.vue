<script setup lang="ts">
import { useSaveStore } from '@maarc/core/models/stores/saveStore';
import ConfigSection from './shared/ConfigSection.vue';
import SchemaConfigNode from './shared/SchemaConfigNode.vue';
import { etcConfigSchema } from '@maarc/core/models/schemas';
import { useEnvStore } from '@maarc/core/models/stores/envStore';
import { useConfigStore } from '@maarc/core/models/stores/configStore';
import { storeToRefs } from 'pinia';
import { useNameEditStore } from '@maarc/core/models/stores/nameEditStore';
import { onMounted, onUnmounted, ref } from 'vue';
import { useBrowserInfoStore } from '@maarc/core/app/globalStores/browserInfo';

const saveStore = useSaveStore()
const envStore = useEnvStore() //envStore.rerender() 默认会自动造成“阻止未保存离开”
const configStore = useConfigStore()
const { config } = storeToRefs(configStore)
const nameEditStore = useNameEditStore()

function removeDanglingPointLinks(){
    saveStore.removeDanglingPointLinks()
    envStore.rerender([], [])
}
function removeRepeatPt(){
    envStore.removeRepeatPtOnLines()
}
const browserInfoStore = useBrowserInfoStore()
const { browserInfo } = storeToRefs(browserInfoStore)
const visibilityChangedTimes = ref(0)
function visibilityChangedHandler(){
    if(document.visibilityState==='visible'){
        visibilityChangedTimes.value += 1
    }
}

onMounted(()=>{
    document.addEventListener('visibilitychange', visibilityChangedHandler)
})
onUnmounted(()=>{
    document.removeEventListener('visibilitychange', visibilityChangedHandler)
})
</script>

<template>
<ConfigSection :title="'杂项'">
<table class="fullWidth">
    <tbody>
    <tr>
        <td>
            暂停<br/>使用
            <!-- <button @click="removeNoLinePoints">执行</button> -->
        </td>
        <td>
            <b>清除无线路车站</b>
            <div class="explain">仅限无站名的车站</div>
        </td>
    </tr>
    <tr>
        <td>
            <button @click="removeDanglingPointLinks">执行</button>
        </td>
        <td>
            <b>清除残留车站连线</b>
        </td>
    </tr>
    <tr>
        <td>
            <button @click="removeRepeatPt">执行</button>
        </td>
        <td>
            <b>修复线路节点重复问题</b>
        </td>
    </tr>
    <tr>
        <td>
            <button @click="nameEditStore.optimizeAllNamePos()">执行</button>
        </td>
        <td>
            <b>重置所有站名位置</b>
        </td>
    </tr>
    <SchemaConfigNode :schema="etcConfigSchema" :root="config" :path="[]" root-mode />
    <tr v-if="browserInfo">
        <td colspan="2" class="browserInfo">
            <div>
                软件 {{ browserInfo.browser.name }}
                <span class="ver">{{ browserInfo.browser.version }}</span>
            </div>
            <div>
                引擎 {{ browserInfo.engine.name }}
                <span class="ver">{{ browserInfo.engine.version }}</span>
            </div>
            <div>
                平台 {{ browserInfo.platform.type }}
                <span class="ver">{{ browserInfo.platform.model }}</span>
            </div>
            <div>
                系统 {{ browserInfo.os.name }}
                <span class="ver">{{ browserInfo.os.version }}</span>
            </div>
            <div>
                <span class="ver">{{ browserInfoStore.ua }}</span>
                <br/>
                <span class="ver">是百度app：{{ browserInfoStore.isBaiduApp }}</span>
                <br/>
                <span class="ver">是QQ内置：{{ browserInfoStore.isQQBuiltIn }}</span>
            </div>
        </td>
    </tr>
    <tr>
        <td colspan="2">
            visibilityChanged：
            {{ visibilityChangedTimes }}
        </td>
    </tr>
    <tr>
        <td colspan="2">
            <button class="lite" @click="configStore.writeConfigToSave();console.log({...saveStore.save})">打印存档到控制台</button>
        </td>
    </tr>
</tbody></table>
</ConfigSection>
</template>

<style scoped lang="scss">
.browserInfo{
    text-align: left;
    &>div{
        margin: 10px 0px 10px 0px;
    }
    .ver{
        font-size: 14px;
        color: var(--md-sys-color-on-surface-variant);
    }
}
</style>