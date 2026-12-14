import { defineStore } from "pinia"
import { ref } from "vue"
import { localConfigKeyPrefix } from "@maarc/core/app/localConfig/common/keyPrefix"

export const useCommonLocalConfigStore = defineStore('commonLocalConfig',()=>{
    const showFaqOnTopbar = ref(true)
    return {
        showFaqOnTopbar
    }
},
{
    persist:{
        key: `${localConfigKeyPrefix}-common`
    }
})