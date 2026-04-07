const { ensureLogin, listActivities, autoCompleteIfNeeded } = require("../../../utils/db")
const { ACTIVITY_STATUS, STATUS_TAG_CLASS } = require("../../../utils/status")

function formatDateTime(ts) {
  if (!ts) return ""
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

Page({
  data: {
    loading: true,
    activities: []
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
    this.setData({ loading: true })
    try {
      const activities = await listActivities({ createdByMe: true })
      const normalized = await Promise.all(
        (activities || []).map(async (a) => {
          const updated = a && a._id ? await autoCompleteIfNeeded(a._id) : a
          const statusText = ACTIVITY_STATUS[(updated && updated.status) || "WAITING"] || ""
          const statusTagClass = STATUS_TAG_CLASS[(updated && updated.status) || "WAITING"] || "tag-gray"
          return {
            ...updated,
            startTimeText: formatDateTime(updated.startTime),
            statusText,
            statusTagClass
          }
        })
      )
      this.setData({ activities: normalized })
    } catch (e) {
      wx.showToast({ title: "加载失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },
  goCreate() {
    wx.navigateTo({ url: "/pages/volunteer/create-activity/index" })
  },
  openDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: `/pages/volunteer/activity-detail/index?id=${id}` })
  }
})

