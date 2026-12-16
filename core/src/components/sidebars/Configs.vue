<script setup lang="ts">
import { useTemplateRef } from 'vue';
import SideBar from '../common/SideBar.vue';
import { enableContextMenu, disableContextMenu } from '@maarc/core/utils/eventUtils/contextMenu';
import TextTagConfig from './configs/TextTagConfig.vue';
import LineGroupConfig from './configs/LineGroupConfig.vue';
import LineStylesConfig from './configs/LineStylesConfig.vue';
import EditorConfig from './configs/EditorConfig.vue';
import FaqAsConfig from './configs/FaqAsConfig.vue';
import TextTagIconConfig from './configs/TextTagIconConfig.vue';
import PinyinConvertConfig from './configs/PinyinConvertConfig.vue';
import SaveConfigReuse from './configs/SaveConfigReuse.vue';
import CloudSvgConfig from './configs/CloudSvgConfig.vue';
import BgRefImageConfig from './configs/BgRefImageConfig.vue';
import FontConfig from './configs/FontConfig.vue';
import PatternsConfig from './configs/PatternsConfig.vue';
import LineWidthMappedConfig from './configs/LineWidthMappedConfig.vue';
import CarpetConfig from './configs/CarpetConfig.vue';
import EtcConfig from './configs/EtcConfig.vue';
import FreeSegmentConfig from './configs/FreeSegmentConfig.vue';
import ColorsConfig from './configs/ColorsConfig.vue';
import DataSourcesConfig from './configs/DataSourcesConfig.vue';
import AboutConfig from './configs/AboutConfig.vue';

const sidebar = useTemplateRef('sidebar')
defineExpose({
    comeOut: ()=>{sidebar.value?.extend()},
    fold: ()=>{sidebar.value?.fold()}
})
</script>

<template>
<SideBar ref="sidebar" @extend="enableContextMenu()" @fold="disableContextMenu()" :enforce-y-scroll="true">
<LineStylesConfig></LineStylesConfig>

<LineGroupConfig></LineGroupConfig>

<LineWidthMappedConfig></LineWidthMappedConfig>

<CarpetConfig></CarpetConfig>

<TextTagConfig></TextTagConfig>

<TextTagIconConfig></TextTagIconConfig>

<PatternsConfig></PatternsConfig>

<FontConfig></FontConfig>

<ColorsConfig></ColorsConfig>

<EditorConfig></EditorConfig>

<PinyinConvertConfig></PinyinConvertConfig>

<BgRefImageConfig></BgRefImageConfig>

<DataSourcesConfig></DataSourcesConfig>

<CloudSvgConfig></CloudSvgConfig>

<SaveConfigReuse></SaveConfigReuse>

<FaqAsConfig></FaqAsConfig>

<FreeSegmentConfig></FreeSegmentConfig>

<EtcConfig></EtcConfig>

<AboutConfig></AboutConfig>

</SideBar>
</template>
<style scoped lang="scss">
:deep(.md-drawer) {
    table {
        width: 100%;
    }
    td, th {
        overflow-wrap: anywhere;
    }
    table input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=number]) {
        width: 100%;
        max-width: 100%;
        min-width: 0;
    }
    table input[type=number] {
        width: 100px;
        max-width: 100%;
        min-width: 0;
    }
    table select {
        max-width: 100%;
        min-width: 0;
    }
    .dsModal {
        width: 100%;
        max-width: 100%;
    }
}
</style>
