<script lang="ts" setup>
import { storeToRefs } from 'pinia';
import ConfigSection from './shared/ConfigSection.vue';
import SchemaConfigForm from './shared/SchemaConfigForm.vue';
import { useConfigStore } from '@maarc/core/models/stores/configStore';
import { useEnvStore } from '@maarc/core/models/stores/envStore';
import { textTagConfigSchema } from '@maarc/core/models/schemas';
import { debounce } from '@maarc/core/utils/lang/debounce';
import { watch } from 'vue';

const { config } = storeToRefs(useConfigStore())
const envStore = useEnvStore()

// 必须在注册 watch 之前补齐默认值，否则挂载时会多触发一次全量重绘
config.value.textTagPlain.fontSize ??= 1
config.value.textTagPlain.subFontSize ??= 1

config.value.textTagForLine.padding ??= 1
config.value.textTagForLine.fontSize ??= 1
config.value.textTagForLine.subFontSize ??= 1
config.value.textTagForLine.width ??= 0

config.value.textTagForTerrain.fontSize ??= 1
config.value.textTagForTerrain.subFontSize ??= 1

watch(() => [
    config.value.textTagPlain.fontSize,
    config.value.textTagPlain.subFontSize,
    config.value.textTagForLine.fontSize,
    config.value.textTagForLine.subFontSize,
    config.value.textTagForLine.padding,
    config.value.textTagForLine.edgeAnchorOutsidePadding,
    config.value.textTagForLine.anchorX,
    config.value.textTagForLine.anchorY,
    config.value.textTagForLine.textAlign,
    config.value.textTagForLine.width,
    config.value.textTagForLineDropCap,
    config.value.textTagForLineDropCapDetect,
    config.value.textTagForTerrain.fontSize,
    config.value.textTagForTerrain.subFontSize,
], debounce(() => envStore.rerender([], []), 500))
</script>

<template>
<ConfigSection :title="'文本标签'">
    <SchemaConfigForm :schema="textTagConfigSchema" :model="config" />
    <div class="explain textTagNote">
        <p>以上设置对所有标签生效<br/>（设置过非0/非默认值的除外）</p>
    </div>
</ConfigSection>
</template>

<style lang="scss" scoped>
.textTagNote{
    text-align: left;
    margin-top: 4px;
}
</style>
