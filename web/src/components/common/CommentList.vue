<script setup lang="ts">
import { useApiStore } from '@/app/com/apiStore'
import { SaveCommentType, type SaveCommentDto } from '@/app/com/apiTypes'
import { useUserInfoStore } from '@/app/globalStores/userInfo'
import { computed, ref, watch } from 'vue'
import Prompt from '@maarc/core/components/common/Prompt.vue'

const props = defineProps<{
    saveId: number
    isOwner?: boolean
}>()

const emit = defineEmits<{
    (e: 'close'): void
}>()

const api = useApiStore()
const userInfoStore = useUserInfoStore()
const comments = ref<SaveCommentDto[]>([])
const loading = ref(false)
const hasMore = ref(true)
const skip = ref(0)
const take = 20

const content = ref('')
const commentType = ref<SaveCommentType>(SaveCommentType.Rule)
const typeOptions = computed(() => {
    const opts = []
    if (props.isOwner) {
        opts.push({ label: '规则', value: SaveCommentType.Rule })
    }
    if (userInfoStore.isAdmin) {
        opts.push({ label: '警告', value: SaveCommentType.Warn })
    }
    return opts
})

const canSendAny = computed(() => typeOptions.value.length > 0)

watch(typeOptions, (opts) => {
    if (opts.length > 0 && !opts.find(o => o.value === commentType.value)) {
        commentType.value = opts[0].value
    }
}, { immediate: true })

async function loadComments(reset = false) {
    if (loading.value) return
    loading.value = true
    if (reset) {
        skip.value = 0
        comments.value = []
        hasMore.value = true
    }
    const res = await api.saveComment.get(props.saveId, skip.value, take)
    if (res) {
        if (res.length < take) {
            hasMore.value = false
        }
        comments.value.push(...res)
        skip.value += res.length
    }
    loading.value = false
}

async function submitComment() {
    const text = content.value.trim()
    if (!text) return
    const res = await api.saveComment.add(props.saveId, text, commentType.value)
    if (res) {
        content.value = ''
        await loadComments(true)
    }
}

async function deprecateComment(id: number) {
    if (!window.confirm('确定要标记此留言为已废弃吗？')) return
    const res = await api.saveComment.setDeprecated(id)
    if (res) {
        await loadComments(true)
    }
}

const canSubmit = computed(() => content.value.trim().length > 0)
const helpShow = ref(false)

loadComments(true)
</script>

<template>
    <Prompt bg-click-close close-btn @close="emit('close')">
        <button class="lite helpBtn" @click="helpShow = true">使用帮助</button>
        <h2>存档留言</h2>
        <div class="commentList">
            <div class="list">
                <div v-for="c in comments" :key="c.id" class="item" :class="{
                    rule: c.type === SaveCommentType.Rule,
                    warn: c.type === SaveCommentType.Warn,
                    deprecated: c.deprecated
                }">
                    <div class="meta">
                        <span class="author">{{ c.authorUserName || '未知用户' }}</span>
                        <span class="time">{{ c.created }}</span>
                        <span v-if="c.type === SaveCommentType.Rule" class="tag ruleTag">规则</span>
                        <span v-if="c.type === SaveCommentType.Warn" class="tag warnTag">警告</span>
                        <span v-if="!c.deprecated && c.ownerUserId === userInfoStore.userInfo.id" class="deprecateBtn" @click="deprecateComment(c.id!)">×</span>
                    </div>
                    <div class="content">
                        <s v-if="c.deprecated">{{ c.content }}</s>
                        <template v-else>{{ c.content }}</template>
                    </div>
                </div>
                <div v-if="comments.length === 0 && !loading" class="empty">暂无留言</div>
                <div v-if="loading" class="loading">加载中...</div>
            </div>
            <div v-if="hasMore && !loading" class="loadMore">
                <button class="minor" @click="loadComments()">加载更多</button>
            </div>
            <div v-if="canSendAny" class="controls">
                <select v-model="commentType">
                    <option v-for="opt in typeOptions" :key="opt.value" :value="opt.value">
                        {{ opt.label }}
                    </option>
                </select>
                <textarea v-model="content" rows="3" placeholder="输入留言内容..."></textarea>
                <button :disabled="!canSubmit" @click="submitComment" class="ok">发送</button>
            </div>
        </div>
    </Prompt>
    <Prompt v-if="helpShow" bg-click-close close-btn @close="helpShow = false">
        <h2>使用帮助</h2>
        <p class="helpText">作为存档所有者，你可以在此创建本存档的协作规则，其他协作者进入时必然会看到你创建的规则。如果有不遵守者，你可以向管理员举报。</p>
    </Prompt>
</template>

<style scoped>
.commentList {
    display: flex;
    flex-direction: column;
    gap: var(--md-sys-spacing-3);
    width: 100%;
    max-width: 360px;
    min-width: 0;
}
.list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 220px;
    overflow-y: auto;
}
.item {
    min-width: 0;
    padding: var(--md-sys-spacing-2) var(--md-sys-spacing-3);
    border-radius: var(--md-sys-shape-corner-small);
    background-color: var(--md-sys-color-surface-container-low);
}
.item.rule {
    background-color: var(--md-sys-color-info-container);
    border-left: 3px solid var(--md-sys-color-primary);
}
.item.warn {
    background-color: var(--md-sys-color-error-container);
    border-left: 3px solid var(--md-sys-color-error);
}
.meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--md-sys-spacing-2);
    align-items: center;
    font-size: var(--md-sys-typescale-body-small-size);
    color: var(--md-sys-color-on-surface-variant);
    margin-bottom: 4px;
}
.content {
    min-width: 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
}
.author {
    font-weight: bold;
    color: var(--md-sys-color-on-surface);
}
.tag {
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 4px;
}
.ruleTag {
    background-color: var(--md-sys-color-primary);
    color: var(--md-sys-color-on-primary);
}
.warnTag {
    background-color: var(--md-sys-color-error);
    color: var(--md-sys-color-on-error);
}
.item.deprecated {
    filter: saturate(0.5);
}
.deprecateBtn {
    margin-left: auto;
    cursor: pointer;
    color: var(--md-sys-color-on-surface-variant);
    font-size: 14px;
    line-height: 1;
    padding: 2px 4px;
    border-radius: 4px;
}
.deprecateBtn:hover {
    color: var(--md-sys-color-error);
    background-color: var(--md-sys-color-surface-container-low);
}
.empty,
.loading {
    text-align: center;
    color: var(--md-sys-color-on-surface-variant);
    padding: 20px;
}
.loadMore {
    text-align: center;
}
.controls {
    display: flex;
    flex-direction: column;
    gap: var(--md-sys-spacing-2);
    padding-top: var(--md-sys-spacing-3);
    border-top: 1px solid var(--md-sys-color-outline-variant);
    align-items: stretch;
    min-width: 0;
}
.controls select {
    width: auto;
    max-width: 100%;
    align-self: flex-start;
}
.controls textarea {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
}
.controls button {
    align-self: center;
    min-width: 96px;
}
h2 {
    text-align: center;
    margin-bottom: 10px;
}
.helpBtn {
    position: absolute;
    top: 10px;
    right: 10px;
    font-size: 12px;
    padding: 2px 8px;
}
.helpText {
    font-size: 14px;
    line-height: 1.6;
    color: var(--md-sys-color-on-surface);
    max-width: min(280px, 100%);
    text-indent: 2em;
    overflow-wrap: anywhere;
}
</style>
