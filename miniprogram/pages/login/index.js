const { ROLES } = require("../../utils/constants")
const { upsertUser, ensureLogin } = require("../../utils/db")

Page({
  data: {
    roleIndex: 0,
    roleNames: ROLES.map((r) => r.name),
    phone: "",
    hasExperience: false,
    submitting: false
  },
  async onShow() {
    // 已有用户资料则直接进首页（避免每次都填写）
    const user = await ensureLogin()
    if (user) {
      wx.reLaunch({ url: "/pages/home/index" })
    }
  },
  onRoleChange(e) {
    this.setData({ roleIndex: Number(e.detail.value || 0) })
  },
  onPhoneInput(e) {
    this.setData({ phone: (e.detail.value || "").trim() })
  },
  onExperienceChange(e) {
    this.setData({ hasExperience: !!e.detail.value })
  },
  async onLogin() {
    if (this.data.submitting) return
    const phone = (this.data.phone || "").trim()
    // MVP 阶段使用手机号做线下联络，先做最基础的 11 位校验
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: "请输入11位手机号", icon: "none" })
      return
    }

    this.setData({ submitting: true })
    try {
      const role = ROLES[this.data.roleIndex] ? ROLES[this.data.roleIndex].id : "volunteer"
      // 头像/昵称用于增强可信度；用户拒绝授权时允许为空
      const profile = await this.getUserProfileSafe()
      const user = await upsertUser({
        role,
        phone,
        hasExperience: this.data.hasExperience,
        nickName: profile.nickName || "",
        avatarUrl: profile.avatarUrl || ""
      })
      const app = getApp()
      app.globalData.user = user
      wx.reLaunch({ url: "/pages/home/index" })
    } catch (e) {
      wx.showToast({ title: e && e.message ? e.message : "登录失败", icon: "none" })
    } finally {
      this.setData({ submitting: false })
    }
  },
  getUserProfileSafe() {
    return new Promise((resolve) => {
      if (!wx.getUserProfile) {
        resolve({})
        return
      }
      wx.getUserProfile({
        desc: "用于完善资料并进行匹配联络",
        success: (res) => {
          const info = (res && res.userInfo) || {}
          resolve({ nickName: info.nickName || "", avatarUrl: info.avatarUrl || "" })
        },
        fail: () => resolve({})
      })
    })
  }
})
