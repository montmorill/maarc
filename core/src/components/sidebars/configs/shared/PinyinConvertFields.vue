<script setup lang="ts">
import { PinyinConvertConfig } from '@maarc/core/models/config';
import { pinyinConvertSchema } from '@maarc/core/models/schemas';
import SchemaConfigNode from './SchemaConfigNode.vue';
import { ref } from 'vue';

/**
 * 拼音转换设置表格（存档默认设置与各个预设共用）。
 * 由 pinyinConvertSchema 生成表单，直接就地改写 settings 的字段。
 */
defineProps<{
    settings:PinyinConvertConfig
}>()

const rulesNoteExpanded = ref(false)
</script>

<template>
<tbody>
    <SchemaConfigNode :schema="pinyinConvertSchema" :root="settings" :path="[]" root-mode />
    <tr>
        <td colspan="2">
            <button type="button" class="lite" @click="rulesNoteExpanded = !rulesNoteExpanded">
                {{ rulesNoteExpanded ? '收起自定义规则说明': '展开自定义规则说明' }}
            </button>
            <div v-show="rulesNoteExpanded" class="smallNote">
                <p>根据个人需求添加更多翻译规则，例如:</p>
                <p class="example-p">大学:University、会展中心:Expo Center</p>
                <p class="example-p">南站:South Rwy Sta、城市名:城市英文名</p>
                <p>^表示开头处、$表示结尾处，例如:</p>
                <p class="example-p">^省:provincial、站$:Rwy Sta</p>
                <p>^$在右侧同样可以使用，例如:</p>
                <p class="example-p">北$:^North、东$:^East</p>
                <p class="example-p">李家村东→East LiJiaCun</p>
                <p>值首尾的下划线表示强制空格，“中英空格”关闭时仍生效:</p>
                <p class="example-p">公园:_Park、北$:^North_</p>
            </div>
        </td>
    </tr>
</tbody>
</template>

<style lang="scss" scoped>
textarea{
    width: 180px;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
    height: 180px;
}
select{
    max-width: 100%;
    min-width: 0;
}
.smallNote{
    text-align: left;
    overflow-wrap: anywhere;
}
.example-p{
    margin-left: 10px;
}
</style>
