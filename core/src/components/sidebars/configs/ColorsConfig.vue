<script setup lang="ts">
import { configDefault, useConfigStore } from '@maarc/core/models/stores/configStore';
import { colorsConfigSchema } from '@maarc/core/models/schemas';
import ConfigSection from './shared/ConfigSection.vue';
import SchemaConfigForm from './shared/SchemaConfigForm.vue';
import { useEnvStore } from '@maarc/core/models/stores/envStore';
import { storeToRefs } from 'pinia';
import { Config } from '@maarc/core/models/config';

const cs = useConfigStore()
const { config } = storeToRefs(cs)
const envStore = useEnvStore()

function recover(){
    const obj:Partial<Config> = {
        bgColor: configDefault.bgColor,
        staNameColor: configDefault.staNameColor,
        staNameSubColor: configDefault.staNameSubColor,
        ptStaFillColor: configDefault.ptStaFillColor
    }
    Object.assign(cs.config, obj)
    envStore.rerender([], [])
}
function setToDark(){
    const obj:Partial<Config> = {
        bgColor: '#222233',
        staNameColor: '#ffffff',
        staNameSubColor: '#dddddd',
        ptStaFillColor: '#111122'
    }
    Object.assign(cs.config, obj)
    envStore.rerender([], [])
}
</script>

<template>
<ConfigSection :title="'颜色设置'">
    <div class="colorActions">
        <button @click="recover">恢复默认浅色</button>
        <button @click="setToDark">设为深色</button>
    </div>
    <SchemaConfigForm :schema="colorsConfigSchema" :model="config"
        @commit="envStore.rerender([], [])" />
</ConfigSection>
</template>

<style scoped lang="scss">
.colorActions{
    display: flex;
    justify-content: center;
    gap: 4px;
    margin: 4px 0;
}
</style>
