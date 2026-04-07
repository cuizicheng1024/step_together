const { ensureLogin, getActivityById, confirmMatched, cancelActivity, autoCompleteIfNeeded } = require("../../../utils/db")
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
    activity: null
  },
  async onLoad(options) {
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
      const updated = await autoCompleteIfNeeded(id)
      const activity = updated || (await getActivityById(id))
      const statusText = ACTIVITY_STATUS[(activity && activity.status) || "WAITING"] || ""
      const statusTagClass = STATUS_TAG_CLASS[(activity && activity.status) || "WAITING"] || "tag-gray"
      this.setData({
        activity: {
          ...activity,
          startTimeText: formatDateTime(activity.startTime),
          statusText,
          statusTagClass
        }
      })
    } catch (e) {
      wx.showToast({ title: "加载失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },
  async onConfirmMatched() {
    const id = this.data.id
    const res = await this.confirmTwice({
      title: "确认出行",
      content: "请确认已通过电话等方式与对方沟通，并约定好出行细节。",
      confirmText: "已确认"
    })
    if (!res) return
    try {
      await confirmMatched(id)
      wx.showToast({ title: "已更新状态", icon: "success" })
      await this.refresh()
    } catch (e) {
      wx.showToast({ title: e && e.message ? e.message : "操作失败", icon: "none" })
    }
  },
  async onCancel() {
    const id = this.data.id
    const ok = await this.confirmTwice({
      title: "取消活动",
      content: "取消可能会影响对方行程，强烈建议先电话沟通确认。",
      confirmText: "继续取消"
    })
    if (!ok) return
    try {
      await cancelActivity(id)
      wx.showToast({ title: "已取消", icon: "success" })
      await this.refresh()
    } catch (e) {
      wx.showToast({ title: e && e.message ? e.message : "取消失败", icon: "none" })
    }
  },
  onCallRunner() {
    const phone = this.data.activity && this.data.activity.runnerPhone
    if (!phone) return
    wx.makePhoneCall({ phoneNumber: phone })
  },
  confirmTwice({ title, content, confirmText }) {
    return new Promise((resolve) => {
      wx.showModal({
        title,
        content,
        confirmText: confirmText || "确认",
        cancelText: "再想想",
        success: (r1) => {
          if (!r1.confirm) {
            resolve(false)
            return
          }
          wx.showModal({
            title: "再次确认",
            content: "如果对方已经安排出行，请优先通过电话告知，传递人文关怀。",
            confirmText: "我知道了",
            cancelText: "返回",
            success: (r2) => resolve(!!r2.confirm),
            fail: () => resolve(false)
          })
        },
        fail: () => resolve(false)
      })
    })
  }
})

