<script lang="ts" setup>
import { storeToRefs } from 'pinia';
import ConfigSection from './shared/ConfigSection.vue';
import SchemaConfigForm from './shared/SchemaConfigForm.vue';
import { useConfigStore } from '@maarc/core/models/stores/configStore';
import { useEnvStore } from '@maarc/core/models/stores/envStore';
import { useSaveStore } from '@maarc/core/models/stores/saveStore';
import { carpetConfigSchema } from '@maarc/core/models/schemas';
import type { SchemaActionPayload, SchemaCommitPayload } from './shared/schemaFormContext';
import { debounce } from '@maarc/core/utils/lang/debounce';
import { watch } from 'vue';

const cs = useConfigStore()
const { config } = storeToRefs(cs)
const envStore = useEnvStore()
const saveStore = useSaveStore()

type CarpetField = 'carpet' | 'carpetWidth' | 'carpetOpacity'
const carpetFieldNames: Record<CarpetField, string> = {
    carpet: '开关',
    carpetWidth: '宽度',
    carpetOpacity: '不透明度',
}
function resetAllLinesCarpet(field: CarpetField){
    if(!window.confirm(`确认将所有线路的白边${carpetFieldNames[field]}恢复为跟随全局？\n所有线路已单独设置的该项都将丢失。`))
        return
    saveStore.save?.lines.forEach(l=>{
        l[field] = undefined
    })
    envStore.rerender([], [])
}
function resetAllTextTagsCarpet(field: CarpetField){
    if(!window.confirm(`确认将所有标签的白边${carpetFieldNames[field]}恢复为跟随全局？\n所有标签已单独设置的该项都将丢失。`))
        return
    saveStore.save?.textTags.forEach(t=>{
        t[field] = undefined
    })
    envStore.rerender([], [])
}
function onSchemaAction(action: SchemaActionPayload){
    if(action.name !== 'carpetReset')
        return
    const { target, field } = action.payload as { target: 'line' | 'tag', field: CarpetField }
    if(target === 'line')
        resetAllLinesCarpet(field)
    else
        resetAllTextTagsCarpet(field)
}

watch(() => [
    config.value.lineCarpet,
    config.value.lineCarpetWiden,
    config.value.lineCarpetOpacity,
    config.value.textTagCarpet,
    config.value.textTagCarpetWidth,
    config.value.textTagCarpetOpacity,
], debounce(() => envStore.rerender([], []), 500))

watch(() => config.value.staNameCarpet,
    debounce(() => envStore.rerender([], []), 500),
    { deep: true })

function onSchemaCommit(payload: SchemaCommitPayload){
    if(payload.path[0] === 'staNameCarpet' && payload.path[1] === 'color')
        envStore.rerender([], [])
}
</script>

<template>
<ConfigSection :title="'白边'">
    <SchemaConfigForm :schema="carpetConfigSchema" :model="config"
        @action="onSchemaAction" @commit="onSchemaCommit" />
</ConfigSection>
</template>
