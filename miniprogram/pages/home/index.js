const { ensureLogin } = require("../../utils/db")
const { ROLES } = require("../../utils/constants")

Page({
  data: {
    role: "",
    roleName: ""
  },
  async onShow() {
    const user = await ensureLogin()
    if (!user) {
      wx.reLaunch({ url: "/pages/login/index" })
      return
    }
    const role = user.role || ""
    const roleName = (ROLES.find((r) => r.id === role) || {}).name || "未设置"
    this.setData({ role, roleName })
  },
  goCreate() {
    wx.navigateTo({ url: "/pages/volunteer/create-activity/index" })
  },
  goVolunteerList() {
    wx.navigateTo({ url: "/pages/volunteer/activities/index" })
  },
  goRunnerList() {
    wx.navigateTo({ url: "/pages/runner/activities/index" })
  },
  goMy() {
    wx.navigateTo({ url: "/pages/my/index" })
  }
})

