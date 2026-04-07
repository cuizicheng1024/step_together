const { ensureLogin, getOpenId, getActivityById, applyToActivity, withdrawApplication, autoCompleteIfNeeded } = require("../../../utils/db")
const { ACTIVITY_STATUS, STATUS_TAG_CLASS } = require("../../../utils/status")

function formatDateTime(ts) {
  if (!ts) return ""
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

Page({
  data: {
    id: "",
    loading: true,
    activity: null,
    canJoin: false,
    canWithdraw: false
  },
  onLoad(options) {
    this.setData({ id: options.id || "" })
  },
  async onShow() {
    const user = await ensureLogin()
    if (!user) {
      wx.reLaunch({ url: "/pages/login/index" })
      return
    }
    await this.refresh()
  },
  async refresh() {
    const id = this.data.id
    if (!id) return
    this.setData({ loading: true })
    try {
      const openId = await getOpenId()
      const updated = await autoCompleteIfNeeded(id)
      const activity = updated || (await getActivityById(id))
      const statusText = ACTIVITY_STATUS[(activity && activity.status) || "WAITING"] || ""
      const statusTagClass = STATUS_TAG_CLASS[(activity && activity.status) || "WAITING"] || "tag-gray"
      const canJoin = activity.status === "WAITING"
      const canWithdraw = activity.status === "PENDING_CONTACT" && activity.runnerOpenId === openId
      this.setData({
        activity: { ...activity, startTimeText: formatDateTime(activity.startTime), statusText, statusTagClass },
        canJoin,
        canWithdraw
      })
    } catch (e) {
      wx.showToast({ title: "加载失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },
  async onJoin() {
    const id = this.data.id
    const ok = await new Promise((resolve) => {
      wx.showModal({
        title: "申请加入",
        content: "提交申请后，志愿者将与你联络确认。",
        confirmText: "确认加入",
        cancelText: "取消",
        success: (r) => resolve(!!r.confirm),
        fail: () => resolve(false)
      })
    })
    if (!ok) return
    try {
      const app = getApp()
      const user = app.globalData.user || (await ensureLogin())
      await applyToActivity(id, { nickName: user.nickName || "", phone: user.phone || "" })
      wx.showToast({ title: "已申请", icon: "success" })
      await this.refresh()
    } catch (e) {
      wx.showToast({ title: e && e.message ? e.message : "申请失败", icon: "none" })
      await this.refresh()
    }
  },
  async onWithdraw() {
    const id = this.data.id
    const ok = await new Promise((resolve) => {
      wx.showModal({
        title: "撤回申请",
        content: "撤回后活动将重新开放给其他人。",
        confirmText: "确认撤回",
        cancelText: "取消",
        success: (r) => resolve(!!r.confirm),
        fail: () => resolve(false)
      })
    })
    if (!ok) return
    try {
      await withdrawApplication(id)
      wx.showToast({ title: "已撤回", icon: "success" })
      await this.refresh()
    } catch (e) {
      wx.showToast({ title: e && e.message ? e.message : "撤回失败", icon: "none" })
      await this.refresh()
    }
  },
  onCallVolunteer() {
    const phone = this.data.activity && this.data.activity.volunteerPhone
    if (!phone) return
    wx.makePhoneCall({ phoneNumber: phone })
  }
})

