import { mySavesName, searchSaveName, saveFoldersName, saveWarnsName, userFavoritesName, recycleBinName } from "@/pages/saves/routes/routesNames";
import { TopbarModel, TopbarModelItem } from "./topbarModel";
import { aboutName, loginName, userCreditName, userHistoriesName, userListName } from "@/pages/identities/routes/routesNames";
import { userFileList, userFileMarket } from "@/pages/files/routes/routesNames";
import { useUserListLocalConfigStore } from "../localConfig/userListLocalConfig";

export async function getTopbarData(): Promise<TopbarModel> {
    const userList = useUserListLocalConfigStore()
    const items: TopbarModelItem[] = [
        {
            title: "主页",
            link: "/",
        },
        {
            title: "作品",
            children: [
                {
                    title: "我的作品",
                    link: { name: mySavesName }
                },
                {
                    title: "我的目录",
                    link: { name: saveFoldersName }
                },
                {
                    title: "我的收藏",
                    link: { name: userFavoritesName }
                },
                {
                    title: "搜索作品",
                    link: { name: searchSaveName }
                },
                {
                    title: "问题提醒",
                    link: { name: saveWarnsName }
                },
                {
                    title: "回收站",
                    link: { name: recycleBinName }
                }
            ]
        },
        {
            title: "资源",
            children: [
                {
                    title: "我的资源",
                    link: { name: userFileList }
                },
                {
                    title: "资源广场",
                    link: { name: userFileMarket }
                }
            ]
        },
        {
            title: "用户",
            children: [
                {
                    title: "用户列表",
                    link: { name: userListName }
                },
                {
                    title: "个人信息设置",
                    link: { name: userListName },
                    beforeJump: ()=>{
                        userList.openingSelfEdit = 'info'
                    }
                },
                {
                    title: "作品授权管理",
                    link: { name: userListName },
                    beforeJump: ()=>{
                        userList.openingSelfEdit = 'saveAuthGrant'
                    }
                },
                {
                    title: "资源授权管理",
                    link: { name: userListName },
                    beforeJump: ()=>{
                        userList.openingSelfEdit = 'fileAuthGrant'
                    }
                },
                {
                    title: "系统操作记录",
                    link: { name: userHistoriesName }
                },
                {
                    title: "信用分",
                    link: { name: userCreditName }
                },
                {
                    title: "关于",
                    link: { name: aboutName }
                }
            ]
        },
        {
            title: "登录",
            link: { name: loginName }
        }
    ]

    const model:TopbarModel = {
        items: items
    }
    return model;
}
