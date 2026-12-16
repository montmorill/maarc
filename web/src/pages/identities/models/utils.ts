import { UserType } from "@/app/com/apiTypes"
import { getSiteConfig } from "@/app/siteConfig"

export function userTypeReadable(t?:UserType){
    if(t===UserType.Admin)
        return '管理'
    if(t===UserType.Member)
        return '正式用户'
    return '游客'
}

/**
 * 当前用户是否可以注册
 * 注册开关与最低用户类型由后端 config.yaml 的 server.Register 节点决定，经 /maarc/config 下发
 * @param userId 当前用户Id（未登录为0或undefined）
 * @param userType 当前用户Type
 */
export function canRegister(userId?:number, userType?:UserType):boolean{
    const { registrationEnabled, registrationRequireUserType } = getSiteConfig()
    if(!registrationEnabled)
        return false
    if(registrationRequireUserType <= UserType.Tourist)
        return true
    if(!userId)
        return false
    return (userType ?? 0) >= registrationRequireUserType
}