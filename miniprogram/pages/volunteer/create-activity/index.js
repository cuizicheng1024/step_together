const { PARKS } = require("../../../utils/constants")
const { ensureLogin, createActivity } = require("../../../utils/db")

// 默认使用当天日期作为 picker 初始值
function todayYmd() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 将 date/time picker 的字符串组合成时间戳（毫秒）
function toTimestamp(dateStr, timeStr) {
  if (!dateStr || !timeStr) return 0
  const [y, m, d] = dateStr.split("-").map((x) => Number(x))
  const [hh, mm] = timeStr.split(":").map((x) => Number(x))
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0).getTime()
}

Page({
  data: {
    dateValue: todayYmd(),
    timeValue: "07:00",
    parkIndex: 0,
    parkNames: PARKS.map((p) => p.name),
    requireExperience: false,
    submitting: false
  },
  async onShow() {
    const user = await ensureLogin()
    if (!user) wx.reLaunch({ url: "/pages/login/index" })
  },
  onDateChange(e) {
    this.setData({ dateValue: e.detail.value })
  },
  onTimeChange(e) {
    this.setData({ timeValue: e.detail.value })
  },
  onParkChange(e) {
    this.setData({ parkIndex: Number(e.detail.value || 0) })
  },
  onRequireExperienceChange(e) {
    this.setData({ requireExperience: !!e.detail.value })
  },
  async onSubmit() {
    if (this.data.submitting) return
    const user = await ensureLogin()
    if (!user) {
      wx.reLaunch({ url: "/pages/login/index" })
      return
    }
    const park = PARKS[this.data.parkIndex]
    if (!park) {
      wx.showToast({ title: "请选择公园", icon: "none" })
      return
    }
    const startTime = toTimestamp(this.data.dateValue, this.data.timeValue)
    if (!startTime || startTime < Date.now() - 60 * 1000) {
      wx.showToast({ title: "请选择未来时间", icon: "none" })
      return
    }

    this.setData({ submitting: true })
    try {
      // 创建活动：云环境写入 activities 集合；游客/无云环境写入本地 activities 列表
      await createActivity({
        startTime,
        parkId: park.id,
        parkName: park.name,
        parkLat: park.lat,
        parkLng: park.lng,
        requireExperience: this.data.requireExperience,
        volunteerNickName: user.nickName || "",
        volunteerPhone: user.phone || ""
      })
      wx.showToast({ title: "发布成功", icon: "success" })
      setTimeout(() => {
        wx.navigateBack()
      }, 600)
    } catch (e) {
      wx.showToast({ title: e && e.message ? e.message : "发布失败", icon: "none" })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
