<script lang="ts" setup>
import { useExportLocalConfigStore } from '@maarc/core/app/localConfig/exportLocalConfig';
import ConfigSection from '../../configs/shared/ConfigSection.vue';
import SchemaConfigForm from '../../configs/shared/SchemaConfigForm.vue';
import { exportWatermarkSchema } from '@maarc/core/models/schemas';
import { watch } from 'vue';
import { useMainCvsDispatcher } from '@maarc/core/models/cvs/dispatchers/mainCvsDispatcher';
import { storeToRefs } from 'pinia';

const mainCvsDispatcher = useMainCvsDispatcher()
const store = useExportLocalConfigStore()
const { watermark: cfg } = storeToRefs(store)
watch(cfg, () => {
    configChangeHandler()
}, {deep:true})

let configApplyTimer = 0
function configChangeHandler(){
    clearTimeout(configApplyTimer)
    configApplyTimer = window.setTimeout(() => {
        mainCvsDispatcher.renderMainCvs({suppressRenderedCallback:true})
    }, 600)
}
</script>

<template>
<ConfigSection :title="'自定义水印'">
    <template v-if="cfg">
        <SchemaConfigForm :schema="exportWatermarkSchema" :model="cfg" />
        <div class="watermarkReset">
            <button class="minor" @click="store.watermarkReset()">恢复默认值</button>
        </div>
    </template>
</ConfigSection>
</template>

<style lang="scss" scoped>
.watermarkReset{
    margin-top: 6px;
}
</style>
