const { ROLES } = require("../../utils/constants")
const { ensureLogin, upsertUser, listActivities, autoCompleteIfNeeded } = require("../../utils/db")
const { ACTIVITY_STATUS, STATUS_TAG_CLASS } = require("../../utils/status")

function formatDateTime(ts) {
  if (!ts) return ""
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

Page({
  data: {
    user: {},
    roleNames: ROLES.map((r) => r.name),
    roleIndex: 0,
    phone: "",
    hasExperience: false,
    saving: false,
    listTitle: "我的记录",
    loadingList: true,
    activities: []
  },
  async onShow() {
    // 进入“我的”时拉取用户资料，并根据身份切换列表：志愿者=我发布的活动；跑者=我的报名
    const user = await ensureLogin()
    if (!user) {
      wx.reLaunch({ url: "/pages/login/index" })
      return
    }
    const roleIndex = Math.max(
      0,
      ROLES.findIndex((r) => r.id === (user.role || "volunteer"))
    )
    this.setData({
      user,
      roleIndex,
      phone: user.phone || "",
      hasExperience: !!user.hasExperience,
      listTitle: user.role === "runner" ? "我的报名" : "我发布的活动"
    })
    await this.refreshList()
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
  async onSave() {
    if (this.data.saving) return
    const phone = (this.data.phone || "").trim()
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: "请输入11位手机号", icon: "none" })
      return
    }
    const role = ROLES[this.data.roleIndex] ? ROLES[this.data.roleIndex].id : "volunteer"
    this.setData({ saving: true })
    try {
      // 保存资料：云环境写入 users 集合；游客/无云环境写入本地 storage
      const updated = await upsertUser({
        ...this.data.user,
        role,
        phone,
        hasExperience: this.data.hasExperience
      })
      const app = getApp()
      app.globalData.user = updated
      this.setData({
        user: updated,
        listTitle: updated.role === "runner" ? "我的报名" : "我发布的活动"
      })
      wx.showToast({ title: "已保存", icon: "success" })
      await this.refreshList()
    } catch (e) {
      wx.showToast({ title: e && e.message ? e.message : "保存失败", icon: "none" })
    } finally {
      this.setData({ saving: false })
    }
  },
  async refreshList() {
    this.setData({ loadingList: true })
    try {
      // 列表数据来源同一套 activities：通过查询条件切出“我的发布/我的报名”
      const role = (this.data.user && this.data.user.role) || "volunteer"
      const activities = await listActivities(role === "runner" ? { appliedByMe: true } : { createdByMe: true })
      const normalized = await Promise.all(
        (activities || []).map(async (a) => {
          // 仅在详情/列表刷新时做一次自动完成判定，避免后台定时任务
          const updated = a && a._id ? await autoCompleteIfNeeded(a._id) : a
          const statusText = ACTIVITY_STATUS[(updated && updated.status) || "WAITING"] || ""
          const statusTagClass = STATUS_TAG_CLASS[(updated && updated.status) || "WAITING"] || "tag-gray"
          return { ...updated, startTimeText: formatDateTime(updated.startTime), statusText, statusTagClass }
        })
      )
      this.setData({ activities: normalized })
    } catch (e) {
      wx.showToast({ title: "加载失败", icon: "none" })
    } finally {
      this.setData({ loadingList: false })
    }
  },
  openActivity(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    const role = (this.data.user && this.data.user.role) || "volunteer"
    const url = role === "runner" ? `/pages/runner/activity-detail/index?id=${id}` : `/pages/volunteer/activity-detail/index?id=${id}`
    wx.navigateTo({ url })
  },
  onLogout() {
    // 退出：清掉 openId（以及 mockOpenId），回到登录页
    wx.removeStorageSync("openId")
    wx.removeStorageSync("mockOpenId")
    getApp().globalData.user = null
    wx.reLaunch({ url: "/pages/login/index" })
  }
})
