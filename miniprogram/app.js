const { ensureLogin } = require("./utils/db")

App({
  globalData: {
    user: null
  },
  onLaunch() {
    if (wx.cloud && wx.cloud.init) {
      wx.cloud.init({
        traceUser: true
      })
    }
  },
  async ensureLogin() {
    const user = await ensureLogin()
    this.globalData.user = user
    return user
  }
})
