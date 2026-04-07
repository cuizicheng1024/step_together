const { ensureLogin, listActivities, applyToActivity } = require("../../../utils/db")
const { haversineDistanceKm, formatDistance } = require("../../../utils/location")

function formatDateTime(ts) {
  if (!ts) return ""
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

Page({
  data: {
    loading: true,
    activities: [],
    locationDenied: false,
    myLocation: null
  },
  async onShow() {
    // 跑者端列表：优先取定位用于距离排序；无定位也允许正常浏览
    const user = await ensureLogin()
    if (!user) {
      wx.reLaunch({ url: "/pages/login/index" })
      return
    }
    await this.requestLocation()
    await this.refresh()
  },
  requestLocation() {
    return new Promise((resolve) => {
      wx.getLocation({
        type: "gcj02",
        success: (res) => {
          this.setData({
            myLocation: { lat: res.latitude, lng: res.longitude },
            locationDenied: false
          })
          resolve(true)
        },
        fail: () => {
          // 用户拒绝定位：降级为默认顺序（按创建时间倒序）
          this.setData({ myLocation: null, locationDenied: true })
          resolve(false)
        }
      })
    })
  },
  async refresh() {
    this.setData({ loading: true })
    try {
      // 仅展示“可加入”的活动（WAITING）
      const list = await listActivities({ onlyJoinable: true })
      const myLoc = this.data.myLocation
      const normalized = (list || []).map((a) => {
        const distanceKm = myLoc ? haversineDistanceKm(myLoc, { lat: a.parkLat, lng: a.parkLng }) : null
        return {
          ...a,
          distanceKm,
          distanceText: distanceKm === null ? "" : `距离约 ${formatDistance(distanceKm)}`,
          startTimeText: formatDateTime(a.startTime)
        }
      })
      if (myLoc) normalized.sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0))
      this.setData({ activities: normalized })
    } catch (e) {
      wx.showToast({ title: "加载失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },
  openDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: `/pages/runner/activity-detail/index?id=${id}` })
  },
  async onJoin(e) {
    const id = e.currentTarget.dataset.id
    const parkName = e.currentTarget.dataset.park
    if (!id) return
    const ok = await new Promise((resolve) => {
      wx.showModal({
        title: "申请加入",
        content: `确认申请加入【${parkName}】的陪跑活动吗？`,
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
      // 申请加入时把跑者联系方式写入活动，供志愿者后续“联络确认”
      await applyToActivity(id, { nickName: user.nickName || "", phone: user.phone || "" })
      wx.showToast({ title: "已申请", icon: "success" })
      setTimeout(() => {
        wx.navigateTo({ url: "/pages/my/index" })
      }, 600)
    } catch (e2) {
      wx.showToast({ title: e2 && e2.message ? e2.message : "申请失败", icon: "none" })
      await this.refresh()
    }
  }
})
